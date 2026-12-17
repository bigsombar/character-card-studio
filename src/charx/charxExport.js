import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

import { createExportSnapshot } from '../png/cardPng';
import { dataUrlToBlob } from '../utils/blob';
import { extensionFromFilename, mediaKindForExtension, mimeForExtension, safeExtension } from '../assets/media';
import { downloadRemoteMedia } from '../assets/downloadMedia';
import { replaceTextReferences } from '../assets/remoteMedia';
import { sanitizeBlobForExport } from '../assets/sanitizeMedia';
import { getAsset } from '../storage/assetStore';
import {
    CHARX_CARD_PATH,
    embededUriToPath,
    isSafeZipPath,
    pathToEmbededUri,
    sanitizeExportPath,
} from './charxPaths';
import { convertCardForRisuAI } from './risuCompat';
import { convertCardForSillyTavern } from './sillyTavernCompat';

const MIME_EXTENSION = {
    'image/png': 'png',
    'image/jpeg': 'jpeg',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/gif': 'gif',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/ogg': 'ogg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
};

function extensionFromMime(mime) {
    return MIME_EXTENSION[String(mime ?? '').toLowerCase()] ?? '';
}

function assetExtension(asset, path, blob) {
    return safeExtension(asset?.ext)
        || extensionFromFilename(path)
        || extensionFromMime(blob?.type)
        || 'bin';
}

async function exportEntryBlob(blob, ext, stripMetadata, warnings, asset) {
    if (!stripMetadata) return blob;
    const sanitized = await sanitizeBlobForExport(blob, ext, {stripMetadata: true});
    if (sanitized.stripped.length > 0) {
        warnings.push({
            code: 'CHARX_METADATA_STRIPPED',
            message: `Private metadata (${sanitized.stripped.join(', ')}) was removed from "${asset.name ?? asset.uri}" in the exported copy.`,
        });
    }
    return sanitized.blob;
}

async function materializeAsset(asset, {embedRemote, reserved, stripMetadata, warnings}) {
    if (!asset || typeof asset.uri !== 'string') {
        return {asset: null, entry: null};
    }

    if (asset.uri === 'ccdefault:') {
        return {asset, entry: null};
    }

    if (asset.uri.startsWith('data:')) {
        try {
            const blob = await dataUrlToBlob(asset.uri);
            if (!blob.size) throw new Error('decoded file is empty');
            const ext = assetExtension(asset, '', blob);
            const path = sanitizeExportPath({...asset, ext}, reserved);
            reserved.add(path);
            return {
                asset: {...asset, uri: pathToEmbededUri(path), ext},
                entry: {path, blob: await exportEntryBlob(blob, ext, stripMetadata, warnings, asset)},
            };
        } catch (error) {
            warnings.push({
                code: 'CHARX_ASSET_DATA_INVALID',
                message: `Asset "${asset.name ?? asset.uri}" could not be decoded and was omitted: ${error.message}`,
            });
            return {asset: null, entry: null};
        }
    }

    if (asset.uri.startsWith('embeded://')) {
        const record = await getAsset(asset.uri);
        if (!record) {
            warnings.push({
                code: 'CHARX_ASSET_MISSING',
                message: `Asset "${asset.name ?? asset.uri}" is referenced by the card but missing from IndexedDB; it was kept in the card metadata without a file.`,
            });
            return {asset, entry: null};
        }

        const existingPath = embededUriToPath(asset.uri);
        const path = sanitizeExportPath(asset, reserved);
        reserved.add(path);
        const ext = assetExtension(asset, path || existingPath, record.blob);
        return {
            asset: {...asset, uri: pathToEmbededUri(path), ext},
            entry: {
                path,
                blob: await exportEntryBlob(record.blob, ext, stripMetadata, warnings, asset),
            },
        };
    }

    if (/^https:\/\//i.test(asset.uri)) {
        if (!embedRemote) return {asset, entry: null};

        try {
            const kind = mediaKindForExtension(asset.ext);
            const { blob } = await downloadRemoteMedia(asset.uri, { expectedKind: kind });
            if (!blob.size) throw new Error('downloaded file is empty');
            const ext = assetExtension(asset, '', blob);
            const path = sanitizeExportPath({...asset, ext}, reserved);
            reserved.add(path);
            return {
                asset: {...asset, uri: pathToEmbededUri(path), ext},
                entry: {path, blob: await exportEntryBlob(blob, ext, stripMetadata, warnings, asset)},
            };
        } catch (error) {
            warnings.push({
                code: 'CHARX_REMOTE_ASSET_SKIPPED',
                message: `Remote asset "${asset.name ?? asset.uri}" could not be downloaded; the CHARX will keep its HTTPS URL instead. ${error.message}`,
            });
            return {asset, entry: null};
        }
    }

    if (/^http:\/\//i.test(asset.uri)) {
        warnings.push({
            code: 'CHARX_HTTP_ASSET',
            message: `Asset "${asset.name ?? asset.uri}" uses insecure HTTP and was left as a URL.`,
        });
        return {asset, entry: null};
    }

    warnings.push({
        code: 'CHARX_ASSET_URI_UNSUPPORTED',
        message: `Asset "${asset.name ?? asset.uri}" uses an unsupported URI scheme and was left as-is.`,
    });
    return {asset, entry: null};
}

/**
 * Builds a CCv3 .charx archive with card.json at the root and assets under
 * assets/{type}/{images|audio|video|other}/...
 *
 * With `risuCompat` or `sillyTavernCompat` enabled the exported card is additionally adapted for
 * that frontend. RisuAI mode turns inline `embeded://` media into CBS macros and mirrors the
 * referenced assets as `x-risu-asset`; SillyTavern mode points inline images at the paths
 * SillyTavern extracts CHARX assets to, and duplicates referenced portrait files so their URIs
 * stay unique. The card passed in is not modified. The two modes are mutually exclusive.
 *
 * @param {Object} card
 * @param {{onProgress?: Function, embedRemote?: boolean, stripMetadata?: boolean, useWebWorkers?: boolean, risuCompat?: boolean, sillyTavernCompat?: boolean}} [options]
 * @returns {Promise<{blob: Blob, card: Object, warnings: Array, entries: Array, risuCompat: ?{converted: number, mirrors: number}, sillyTavernCompat: ?{converted: number, renamed: number, mirrors: number}}>}
 */
export default async function exportCharx(card, options = {}) {
    const {
        onProgress = () => {},
        embedRemote = false,
        stripMetadata = true,
        useWebWorkers = true,
        risuCompat = false,
        sillyTavernCompat = false,
    } = options;

    const outgoing = createExportSnapshot(card);
    const inputAssets = Array.isArray(outgoing.data.assets) ? outgoing.data.assets : [];
    const warnings = [];
    const reserved = new Set([CHARX_CARD_PATH]);
    const entries = [];
    const outputAssets = [];
    const aliases = new Map();

    for (let index = 0; index < inputAssets.length; index++) {
        const asset = inputAssets[index];
        onProgress({
            phase: 'assets',
            current: index,
            total: inputAssets.length,
            message: `Preparing ${asset.name ?? `asset ${index + 1}`}…`,
        });

        const result = await materializeAsset(asset, {embedRemote, reserved, stripMetadata, warnings});
        if (result.asset) outputAssets.push(result.asset);
        if (result.asset && asset?.uri !== result.asset.uri) aliases.set(asset.uri, result.asset.uri);
        if (result.entry) entries.push(result.entry);
    }

    let cardForArchive = {
        ...outgoing,
        data: {
            ...outgoing.data,
            assets: outputAssets.length > 0 ? outputAssets : undefined,
        },
    };

    // Materializing an asset can normalise its path (non-ASCII name, path outside assets/, a
    // collision). The editable text still points at the old URI, so the archive would ship with
    // references to files that are not there. Rewrite the text before the compat converters, which
    // resolve the same aliases themselves.
    if (aliases.size > 0) {
        cardForArchive = replaceTextReferences(cardForArchive, aliases).card;
    }

    let risuSummary = null;
    let sillyTavernSummary = null;
    if (risuCompat) {
        const converted = convertCardForRisuAI(cardForArchive, {aliases});
        cardForArchive.data = converted.card.data;
        warnings.push(...converted.warnings);
        risuSummary = {converted: converted.converted, mirrors: converted.mirrors.length};
    } else if (sillyTavernCompat) {
        const converted = convertCardForSillyTavern(cardForArchive, {aliases});
        cardForArchive.data = converted.card.data;
        warnings.push(...converted.warnings);
        // Referenced portraits get a second archive entry so their URI stays unique.
        for (const copy of converted.copies) {
            const sourcePath = embededUriToPath(copy.from);
            const targetPath = embededUriToPath(copy.uri);
            const source = entries.find((entry) => entry.path === sourcePath);
            if (!source || !targetPath) continue;
            entries.push({path: targetPath, blob: source.blob});
        }
        sillyTavernSummary = {converted: converted.converted, renamed: converted.renamed, mirrors: converted.mirrors};
    }

    const cardJson = JSON.stringify(cardForArchive, null, 2);

    onProgress({phase: 'writing', current: entries.length, total: entries.length + 1, message: 'Writing CHARX…'});

    const blobWriter = new BlobWriter('application/zip');
    const writer = new ZipWriter(blobWriter, {useWebWorkers, useCompressionStream: false});
    try {
        await writer.add(CHARX_CARD_PATH, new TextReader(cardJson), {level: 6});
        for (const entry of entries) {
            if (!isSafeZipPath(entry.path)) {
                throw new Error(`Refusing to write an unsafe CHARX entry path: ${entry.path}`);
            }
            // Media is already compressed; storing it avoids wasting CPU and memory.
            await writer.add(entry.path, new BlobReader(entry.blob), {level: 0});
        }
        await writer.close();
    } catch (error) {
        try { await writer.close(); } catch { /* already closed */ }
        throw error;
    }

    const blob = await blobWriter.getData();
    onProgress({phase: 'done', current: entries.length + 1, total: entries.length + 1, message: 'CHARX ready.'});

    return {
        blob,
        card: cardForArchive,
        warnings,
        risuCompat: risuSummary,
        sillyTavernCompat: sillyTavernSummary,
        entries: entries.map((entry) => ({
            path: entry.path,
            size: entry.blob.size,
            mediaKind: mediaKindForExtension(extensionFromFilename(entry.path)),
            mime: entry.blob.type || mimeForExtension(extensionFromFilename(entry.path)),
        })),
    };
}
