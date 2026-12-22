import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { compressImageAssets as compressStoredImageAssets } from '../assets/assetCompression';
import {
    defaultTypeForMedia,
    imageLimitError,
    MAX_FILE_BYTES,
    MAX_HEADER_PROBE_BYTES,
    MAX_TOTAL_ASSET_BYTES,
    mediaKindForAsset,
    mediaKindForAssetType,
    mediaKindForExtension,
    mimeForExtension,
    typeOptionsForMedia,
    validateAssetFile,
} from '../assets/media';
import {
    detectAnimation,
    readImageDimensions,
    sniffMedia,
    stripTrailingData,
} from '../assets/mediaProbe';
import { createAssetUri, makeUniqueAssetName, makeUniqueUri } from '../assets/paths';
import { removeAssetReferencesInData } from '../assets/references';
import { createThumbnail } from '../assets/thumbnails';
import {
    clearAssets as clearStoredAssets,
    clearOrphanAssets,
    deleteAsset as deleteStoredAsset,
    getAsset,
    putAsset,
} from '../storage/assetStore';
import { dataUrlToBlob } from '../utils/blob';
import { pruneAssetCache } from '../hooks/assetUrlCache';
import { useCardStore } from './cardStoreContext';

const AssetContext = createContext();

function hasMainIcon(assets) {
    return assets.some((asset) => asset.type === 'icon' && asset.name === 'main');
}

/** Reads the first block of a file and classifies it by magic bytes, never by name or MIME. */
async function probeHead(blob) {
    try {
        const bytes = new Uint8Array(await blob.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        const detected = sniffMedia(bytes);
        return {
            animated: detected?.kind === 'image' ? Boolean(detectAnimation(bytes)?.animated) : false,
            detected,
            dimensions: detected?.kind === 'image' ? readImageDimensions(bytes) : null,
        };
    } catch {
        return {animated: false, detected: null, dimensions: null};
    }
}

/**
 * Keeps the file-name validation but upgrades `ext`/`mime` when the bytes are recognised. A local
 * add always creates a new URI, so changing the extension here cannot desync an existing card.
 */
function applyProbe(validation, probe) {
    if (!probe.detected) return {...validation, recognized: false};
    return {
        ...validation,
        ext: probe.detected.ext,
        mediaKind: probe.detected.kind,
        mime: probe.detected.mime,
        recognized: true,
    };
}

function applyMain(assets, targetUri) {
    const target = assets.find((asset) => asset.uri === targetUri);
    if (!target || (target.type !== 'icon' && target.type !== 'background')) return assets;

    const demotedNames = assets
        .filter((asset) => asset.type === target.type && asset.uri !== targetUri && asset.name !== 'main')
        .map((asset) => asset.name);

    return assets.map((asset) => {
        if (asset.type !== target.type) return asset;
        if (asset.uri === targetUri) return {...asset, name: 'main'};
        if (asset.name === 'main') {
            const demotedName = makeUniqueAssetName(`${asset.type}-alt`, demotedNames);
            demotedNames.push(demotedName);
            return {...asset, name: demotedName};
        }
        return asset;
    });
}

function chooseFallbackMain(assets, type, excludeUri) {
    const sameType = assets.filter((asset) => asset.type === type);
    if (sameType.length === 0) return assets;
    if (sameType.some((asset) => asset.name === 'main')) return assets;
    // A renamed asset must not immediately become main again; prefer another candidate.
    const candidate = sameType.find((asset) => asset.uri !== excludeUri) ?? sameType[0];
    return assets.map((asset) => (
        asset === candidate ? {...asset, name: 'main'} : asset
    ));
}

/** Rewrites an embedded URI inside every string value while preserving unknown card fields. */
function replaceUriInValue(value, oldUri, newUri) {
    if (typeof value === 'string') {
        return value.includes(oldUri) ? value.split(oldUri).join(newUri) : value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => replaceUriInValue(item, oldUri, newUri));
    }
    if (value && typeof value === 'object') {
        const next = {};
        for (const [key, item] of Object.entries(value)) {
            // defineProperty preserves a literal "__proto__" extension key without invoking
            // the prototype setter, so custom fields survive the round-trip unchanged.
            Object.defineProperty(next, key, {
                configurable: true,
                enumerable: true,
                value: replaceUriInValue(item, oldUri, newUri),
                writable: true,
            });
        }
        return next;
    }
    return value;
}

export function AssetProvider({children}) {
    const { cardData, patchCardData } = useCardStore();
    const [assetVersion, setAssetVersion] = useState(0);
    const [busy, setBusy] = useState(false);

    const bumpVersion = useCallback(() => setAssetVersion((value) => value + 1), []);

    // Replaced or deleted assets bump the version; drop their object URLs once nothing renders them.
    useEffect(() => {
        pruneAssetCache(assetVersion);
    }, [assetVersion]);

    const addFiles = useCallback(async (files, optionsList = []) => {
        if (!files?.length) return [];

        setBusy(true);
        const currentAssets = cardData?.data?.assets ?? [];
        const reserved = new Set(currentAssets.map((asset) => asset.uri));
        const prepared = [];
        const writtenUris = [];
        const added = [];

        try {
            // Validate and prepare the whole batch before writing anything, so one bad file
            // cannot leave previously written blobs orphaned in IndexedDB.
            for (let index = 0; index < files.length; index++) {
                const file = files[index];
                const options = optionsList[index] ?? {};
                const baseValidation = validateAssetFile(file);
                if (!baseValidation.ok) {
                    throw new Error(`${file.name}: ${baseValidation.errors.join(' ')}`);
                }
                const probe = await probeHead(file);
                if (!probe.detected) {
                    throw new Error(`${file.name}: the file is not a recognised image, audio or video.`);
                }
                const limitError = imageLimitError(probe.dimensions, probe.animated);
                if (limitError) throw new Error(`${file.name}: ${limitError}`);
                const validation = applyProbe(baseValidation, probe);

                const mediaKind = validation.mediaKind;
                const type = options.type || defaultTypeForMedia(mediaKind, hasMainIcon(currentAssets));
                const name = options.name?.trim() || file.name.replace(/\.[^.]+$/, '') || 'asset';
                const baseUri = createAssetUri({type, name, ext: validation.ext});
                const uri = makeUniqueUri(baseUri, reserved);
                reserved.add(uri);

                prepared.push({
                    file,
                    options,
                    validation,
                    mediaKind,
                    type,
                    name,
                    uri,
                    thumb: await createThumbnail(file, mediaKind),
                });
            }

            for (const item of prepared) {
                await putAsset({
                    uri: item.uri,
                    blob: item.file,
                    thumb: item.thumb ?? undefined,
                    mime: item.validation.mime,
                    size: item.validation.size,
                    ext: item.validation.ext,
                    mediaKind: item.mediaKind,
                    name: item.name,
                    ...(item.options.origin ? {origin: item.options.origin} : {}),
                });
                writtenUris.push(item.uri);
                added.push({
                    metadata: {type: item.type, uri: item.uri, name: item.name, ext: item.validation.ext},
                    mediaKind: item.mediaKind,
                });
            }
        } catch (error) {
            // A storage failure halfway through the write pass must not leave orphan blobs either.
            await Promise.allSettled(writtenUris.map((uri) => deleteStoredAsset(uri)));
            throw error;
        } finally {
            setBusy(false);
        }

        patchCardData((prev) => {
            const previous = prev.data.assets ?? [];
            let nextAssets = [...previous, ...added.map((item) => item.metadata)];
            let hasMain = hasMainIcon(previous);

            added.forEach((item, index) => {
                const shouldBeMain = optionsList[index]?.main || (item.metadata.type === 'icon' && !hasMain);
                if (shouldBeMain) {
                    nextAssets = applyMain(nextAssets, item.metadata.uri);
                    hasMain = true;
                }
            });

            // If a background/icon has no main after deletion/replacement, promote the first one.
            nextAssets = chooseFallbackMain(nextAssets, 'icon');
            nextAssets = chooseFallbackMain(nextAssets, 'background');

            return { assets: nextAssets };
        });

        bumpVersion();
        return added.map((item) => item.metadata);
    }, [cardData?.data?.assets, patchCardData, bumpVersion]);

    const addFile = useCallback(async (file, options = {}) => {
        const [asset] = await addFiles([file], [options]);
        return asset;
    }, [addFiles]);

    const deleteAsset = useCallback(async (uri) => {
        const asset = (cardData?.data?.assets ?? []).find((item) => item.uri === uri);
        if (!asset) return;

        patchCardData((prev) => {
            let assets = (prev.data.assets ?? []).filter((item) => item.uri !== uri);
            assets = chooseFallbackMain(assets, 'icon');
            assets = chooseFallbackMain(assets, 'background');
            const data = removeAssetReferencesInData(prev.data, uri);
            return {...data, assets};
        });

        try {
            await deleteStoredAsset(uri);
        } finally {
            bumpVersion();
        }
    }, [cardData?.data?.assets, patchCardData, bumpVersion]);

    const replaceAsset = useCallback(async (uri, file) => {
        const oldAsset = (cardData?.data?.assets ?? []).find((item) => item.uri === uri);
        if (!oldAsset) throw new Error('Asset not found.');

        const baseValidation = validateAssetFile(file);
        if (!baseValidation.ok) throw new Error(baseValidation.errors.join(' '));
        const probe = await probeHead(file);
        if (!probe.detected) throw new Error('The replacement is not a recognised image, audio or video.');
        const expectedKind = mediaKindForAssetType(oldAsset.type);
        if (expectedKind && probe.detected.kind !== expectedKind) {
            throw new Error(
                `This "${oldAsset.type}" asset expects ${expectedKind} content, but the replacement is ${probe.detected.kind}.`,
            );
        }
        const limitError = imageLimitError(probe.dimensions, probe.animated);
        if (limitError) throw new Error(limitError);
        const validation = applyProbe(baseValidation, probe);

        const currentAssets = cardData?.data?.assets ?? [];
        const reserved = new Set(currentAssets.filter((item) => item.uri !== uri).map((item) => item.uri));
        const sameShape = validation.ext === oldAsset.ext;
        const newUri = sameShape
            ? uri
            : makeUniqueUri(createAssetUri({type: oldAsset.type, name: oldAsset.name, ext: validation.ext}), reserved);

        setBusy(true);
        try {
            const thumb = await createThumbnail(file, validation.mediaKind);
            await putAsset({
                uri: newUri,
                blob: file,
                thumb: thumb ?? undefined,
                mime: validation.mime,
                size: validation.size,
                ext: validation.ext,
                mediaKind: validation.mediaKind,
                name: oldAsset.name || 'asset',
            });

            if (newUri !== uri) await deleteStoredAsset(uri);

            patchCardData((prev) => {
                // Changing the extension changes the asset URI. Rewrite inline references in the
                // same transaction; otherwise text that pointed at the old URI would break.
                const data = newUri === uri ? prev.data : replaceUriInValue(prev.data, uri, newUri);
                let assets = (data.assets ?? []).map((item) => (
                    item.uri === newUri
                        ? {...item, ext: validation.ext}
                        : item
                ));
                if (oldAsset.name === 'main') assets = applyMain(assets, newUri);
                return {...data, assets};
            });
        } finally {
            setBusy(false);
            bumpVersion();
        }
    }, [cardData?.data?.assets, patchCardData, bumpVersion]);

    const setMain = useCallback((uri) => {
        patchCardData((prev) => ({ assets: applyMain(prev.data.assets ?? [], uri) }));
    }, [patchCardData]);

    const setMainIcon = useCallback(async (file) => {
        const icon = (cardData?.data?.assets ?? []).find((asset) => asset.type === 'icon' && asset.name === 'main');
        if (icon) return replaceAsset(icon.uri, file);
        return addFile(file, {type: 'icon', name: 'main', main: true});
    }, [cardData?.data?.assets, replaceAsset, addFile]);

    const updateAssetMetadata = useCallback((uri, updates) => {
        patchCardData((prev) => ({
            assets: (prev.data.assets ?? []).map((asset) => (
                asset.uri === uri ? {...asset, ...updates} : asset
            )),
        }));
    }, [patchCardData]);

    /**
     * Moves a local embedded asset to another CCv3 type and rewrites every reference to its URI.
     * Remote, data: and ccdefault: assets are deliberately rejected: there is no local file to move.
     */
    const changeAssetType = useCallback(async (uri, nextType) => {
        const assets = cardData?.data?.assets ?? [];
        const asset = assets.find((item) => item.uri === uri);
        if (!asset) throw new Error('Asset not found.');
        if (!uri.startsWith('embeded://')) {
            throw new Error('Only local embedded assets can be moved to another type.');
        }
        if (asset.type === nextType) return uri;

        const kind = mediaKindForAsset(asset);
        if (!typeOptionsForMedia(kind).includes(nextType)) {
            throw new Error(`Type "${nextType}" is not available for ${kind} assets.`);
        }

        const otherIcons = assets.filter((item) => item.uri !== uri && item.type === 'icon');
        if (asset.type === 'icon' && asset.name === 'main' && otherIcons.length === 0) {
            throw new Error('Add another icon before changing the only main icon.');
        }

        const record = await getAsset(uri);
        const ext = asset.ext || record?.ext || 'bin';
        const reserved = new Set(assets.filter((item) => item.uri !== uri).map((item) => item.uri));
        const nextUri = makeUniqueUri(
            createAssetUri({type: nextType, name: asset.name, ext}),
            reserved,
        );

        if (record) {
            await putAsset({...record, uri: nextUri, ext, name: asset.name || record.name});
            await deleteStoredAsset(uri);
        }

        try {
            patchCardData((prev) => {
                const nextData = replaceUriInValue(prev.data, uri, nextUri);
                let nextAssets = (nextData.assets ?? []).map((item) => (
                    item.uri === nextUri ? {...item, type: nextType, ext} : item
                ));
                if (asset.name === 'main' && (nextType === 'icon' || nextType === 'background')) {
                    nextAssets = applyMain(nextAssets, nextUri);
                }
                nextAssets = chooseFallbackMain(nextAssets, 'icon');
                nextAssets = chooseFallbackMain(nextAssets, 'background');
                return {...nextData, assets: nextAssets};
            });
        } catch (error) {
            if (record) {
                await putAsset({...record, uri});
                await deleteStoredAsset(nextUri);
            }
            throw error;
        }

        bumpVersion();
        return nextUri;
    }, [cardData?.data?.assets, patchCardData, bumpVersion]);

    /**
     * Renames a local embedded asset. The CCv3 `name` and the file-name part of the URI both
     * change, so the IndexedDB record moves and every reference to the old URI is rewritten.
     * Renaming and changing the type are separate operations; together they let an emotion become
     * the main icon, or a main icon become an emotion with a meaningful name.
     */
    const renameAsset = useCallback(async (uri, nextName) => {
        const assets = cardData?.data?.assets ?? [];
        const asset = assets.find((item) => item.uri === uri);
        if (!asset) throw new Error('Asset not found.');
        if (!uri.startsWith('embeded://')) {
            throw new Error('Only local embedded assets can be renamed.');
        }

        const name = String(nextName ?? '').trim();
        if (!name) throw new Error('Enter a name for the asset.');
        if (name === asset.name) return uri;

        const isMainType = asset.type === 'icon' || asset.type === 'background';
        const sameType = assets.filter((item) => item.uri !== uri && item.type === asset.type);
        if (isMainType && asset.name === 'main' && sameType.length === 0) {
            throw new Error(`Add another ${asset.type} before renaming the main ${asset.type}.`);
        }
        if (sameType.some((item) => String(item.name ?? '').toLowerCase() === name.toLowerCase())) {
            throw new Error(`Another ${asset.type} asset is already named "${name}".`);
        }

        const record = await getAsset(uri);
        if (!record) {
            throw new Error('The stored file is missing. Replace or delete this asset before renaming it.');
        }
        const ext = asset.ext || record.ext || 'bin';
        const reserved = new Set(assets.filter((item) => item.uri !== uri).map((item) => item.uri));
        const nextUri = createAssetUri({type: asset.type, name, ext});
        if (reserved.has(nextUri)) {
            throw new Error('Another asset already uses that file name.');
        }

        await putAsset({...record, uri: nextUri, name});
        // A case, spacing or extension-only rename keeps the URI. Deleting it here would
        // remove the record that was just written and the preview would show "missing".
        if (nextUri !== uri) await deleteStoredAsset(uri);

        try {
            patchCardData((prev) => {
                const nextData = replaceUriInValue(prev.data, uri, nextUri);
                let nextAssets = (nextData.assets ?? []).map((item) => (
                    item.uri === nextUri ? {...item, name} : item
                ));
                if (name === 'main' && isMainType) {
                    nextAssets = applyMain(nextAssets, nextUri);
                }
                nextAssets = chooseFallbackMain(nextAssets, 'icon', nextUri);
                nextAssets = chooseFallbackMain(nextAssets, 'background', nextUri);
                return {...nextData, assets: nextAssets};
            });
        } catch (error) {
            await putAsset({...record, uri});
            if (nextUri !== uri) await deleteStoredAsset(nextUri);
            throw error;
        }

        bumpVersion();
        return nextUri;
    }, [cardData?.data?.assets, patchCardData, bumpVersion]);

    const clearAllAssets = useCallback(async () => {
        setBusy(true);
        try {
            await clearStoredAssets();
            patchCardData({ assets: undefined });
            bumpVersion();
        } finally {
            setBusy(false);
        }
    }, [patchCardData, bumpVersion]);

    /**
     * Resizes every locally stored image asset to a megapixel budget and refreshes asset URLs so
     * the grid and the portrait pick up the new blobs.
     *
     * @param {number} megapixels
     * @param {{onProgress?: Function}} [options]
     * @returns {Promise<Object>} compression summary
     */
    const compressImageAssets = useCallback(async (megapixels, options) => {
        setBusy(true);
        try {
            const result = await compressStoredImageAssets(
                cardData?.data?.assets ?? [],
                megapixels,
                options,
            );
            if (result.resized.length > 0) bumpVersion();
            return result;
        } finally {
            setBusy(false);
        }
    }, [cardData?.data?.assets, bumpVersion]);

    /** Deletes IndexedDB blobs that are no longer referenced by the current card. */
    const cleanOrphanAssets = useCallback(async () => {
        setBusy(true);
        try {
            const removed = await clearOrphanAssets(cardData);
            if (removed.length > 0) bumpVersion();
            return removed;
        } finally {
            setBusy(false);
        }
    }, [cardData, bumpVersion]);

    /**
     * Adds a local portrait as the card's main icon asset. PNG card imports pass `replace: true`
     * because the PNG image itself is authoritative, even if the embedded JSON used `ccdefault:`.
     *
     * @param {Object} card
     * @param {File|Blob} file
     * @param {{replace?: boolean}} [options]
     * @returns {Promise<Object>} card with the asset metadata and blob stored in IndexedDB
     */
    const ensureMainIcon = useCallback(async (card, file, {replace = false} = {}) => {
        const assets = card?.data?.assets ?? [];
        const existingIndex = assets.findIndex((asset) => asset.type === 'icon' && asset.name === 'main');
        if (existingIndex !== -1 && !replace) return card;

        const iconFile = file instanceof File
            ? file
            : new File([file], 'card-portrait.png', {type: file?.type || 'image/png'});
        const baseValidation = validateAssetFile(iconFile);
        if (!baseValidation.ok) throw new Error(baseValidation.errors.join(' '));
        const probe = await probeHead(iconFile);
        if (!probe.detected) throw new Error('The portrait is not a recognised image.');
        const limitError = imageLimitError(probe.dimensions, probe.animated);
        if (limitError) throw new Error(limitError);
        const validation = applyProbe(baseValidation, probe);

        const existing = existingIndex === -1 ? null : assets[existingIndex];
        const reserved = new Set(
            assets
                .filter((_asset, index) => index !== existingIndex)
                .map((asset) => asset.uri),
        );
        const baseUri = createAssetUri({type: 'icon', name: 'main', ext: validation.ext});
        const uri = makeUniqueUri(baseUri, reserved);
        const thumb = await createThumbnail(iconFile, validation.mediaKind);

        await putAsset({
            uri,
            blob: iconFile,
            thumb: thumb ?? undefined,
            mime: validation.mime,
            size: validation.size,
            ext: validation.ext,
            mediaKind: validation.mediaKind,
            name: 'main',
        });

        const metadata = {
            ...(existing ?? {}),
            type: 'icon',
            name: 'main',
            ext: validation.ext,
            uri,
        };
        const nextAssets = existingIndex === -1
            ? [...assets, metadata]
            : assets.map((asset, index) => (index === existingIndex ? metadata : asset));

        bumpVersion();
        return {
            ...card,
            data: {
                ...card.data,
                assets: nextAssets,
            },
        };
    }, [bumpVersion]);

    /**
     * Converts self-contained data: asset URIs into IndexedDB-backed embeded:// assets.
     * Remote/embedded/ccdefault assets are preserved as-is.
     */
    const ingestCardAssets = useCallback(async (card) => {
        const assets = card?.data?.assets;
        if (!Array.isArray(assets) || assets.length === 0) return card;

        const reserved = new Set(assets.map((asset) => asset.uri));
        const nextAssets = [];
        const perDataUrlLimit = Math.max(...Object.values(MAX_FILE_BYTES));
        let importedBytes = 0;

        for (const asset of assets) {
            if (typeof asset.uri !== 'string' || !asset.uri.startsWith('data:')) {
                nextAssets.push(asset);
                continue;
            }

            try {
                const blob = await dataUrlToBlob(asset.uri, {maxBytes: perDataUrlLimit});
                const declaredMime = String(blob.type || '').toLowerCase();
                const probe = await probeHead(blob);

                // Text/HTML data URLs are not media. Keep the card entry so a round-trip is
                // lossless, but never persist the payload as an asset. A generic MIME such as
                // application/octet-stream is accepted when the bytes are recognisable media.
                if (!probe.detected
                    && (declaredMime.startsWith('text/') || declaredMime.startsWith('application/'))) {
                    nextAssets.push(asset);
                    continue;
                }
                if (importedBytes + blob.size > MAX_TOTAL_ASSET_BYTES) {
                    throw new Error('the card exceeds the total asset budget');
                }

                let ext = asset.ext;
                let mime = blob.type || mimeForExtension(asset.ext);
                let mediaKind = mediaKindForExtension(ext);
                if (probe.detected) {
                    ext = probe.detected.ext;
                    mime = probe.detected.mime;
                    mediaKind = probe.detected.kind;
                }

                let stored = blob;
                if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
                    const raw = new Uint8Array(await blob.arrayBuffer());
                    const trimmed = stripTrailingData(raw, ext);
                    if (trimmed.byteLength !== raw.byteLength) {
                        stored = new Blob([trimmed], {type: mime});
                    }
                }
                if (importedBytes + stored.size > MAX_TOTAL_ASSET_BYTES) {
                    throw new Error('the card exceeds the total asset budget');
                }
                importedBytes += stored.size;

                const uri = makeUniqueUri(
                    createAssetUri({type: asset.type, name: asset.name, ext}),
                    reserved,
                );
                reserved.add(uri);

                await putAsset({
                    uri,
                    blob: stored,
                    thumb: await createThumbnail(stored, mediaKind) ?? undefined,
                    mime,
                    size: stored.size,
                    ext,
                    mediaKind,
                    name: asset.name || 'asset',
                });

                nextAssets.push({...asset, uri, ext});
            } catch {
                nextAssets.push(asset);
            }
        }

        bumpVersion();
        return {
            ...card,
            data: {
                ...card.data,
                assets: nextAssets,
            },
        };
    }, [bumpVersion]);

    const value = useMemo(() => ({
        assetVersion,
        busy,
        addFile,
        addFiles,
        deleteAsset,
        replaceAsset,
        setMain,
        setMainIcon,
        updateAssetMetadata,
        changeAssetType,
        renameAsset,
        clearAllAssets,
        cleanOrphanAssets,
        compressImageAssets,
        ensureMainIcon,
        ingestCardAssets,
    }), [
        assetVersion, busy, addFile, addFiles, deleteAsset, replaceAsset, setMain, setMainIcon,
        updateAssetMetadata, changeAssetType, renameAsset, clearAllAssets, cleanOrphanAssets,
        compressImageAssets, ensureMainIcon, ingestCardAssets,
    ]);

    return <AssetContext.Provider value={value}>{children}</AssetContext.Provider>;
}

export const useAssets = () => useContext(AssetContext);
