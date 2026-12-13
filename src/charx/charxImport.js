import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';

import {
    extensionFromFilename,
    MAX_FILE_BYTES,
    MAX_HEADER_PROBE_BYTES,
    MAX_TOTAL_ASSET_BYTES,
    mediaKindForExtension,
    mimeForExtension,
    safeExtension,
} from '../assets/media';
import { readImageDimensions, sniffMedia, stripTrailingData } from '../assets/mediaProbe';
import { createThumbnail } from '../assets/thumbnails';
import normalizeImportedCard from '../spec/normalizeImportedCard';
import { putAsset } from '../storage/assetStore';
import restoreCompatCard from './compatReverse';
import {
    CHARX_CARD_PATH,
    MAX_CARD_JSON_BYTES,
    MAX_CHARX_BYTES,
    MAX_CHARX_ENTRIES,
    MAX_UNCOMPRESSED_BYTES,
    embededUriToPath,
    isSafeZipPath,
} from './charxPaths';

function totalUncompressedSize(entries) {
    return entries.reduce((total, entry) => total + (entry.directory ? 0 : (entry.uncompressedSize || 0)), 0);
}

/**
 * Writes an inflated ZIP entry into memory while counting the bytes that actually arrive.
 * `uncompressedSize` in the central directory is attacker-controlled, so the declared value is
 * only a cheap pre-filter; this writer aborts as soon as the real output exceeds the limit.
 */
class LimitedChunkWriter {
    constructor(limit, type = 'application/octet-stream') {
        this.chunks = [];
        this.limit = limit;
        this.type = type;
        this.size = 0;
        this.writable = new WritableStream({
            write: (chunk) => {
                this.size += chunk.byteLength;
                if (this.size > this.limit) {
                    throw new Error(`asset exceeds the ${Math.round(this.limit / 1024 / 1024)} MB limit`);
                }
                this.chunks.push(chunk);
            },
        });
    }

    toBlob() {
        return new Blob(this.chunks, {type: this.type});
    }
}

async function probeBlob(blob) {
    try {
        const head = new Uint8Array(await blob.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        const detected = sniffMedia(head);
        return {
            detected,
            dimensions: detected?.kind === 'image' ? readImageDimensions(head) : null,
        };
    } catch {
        return {detected: null, dimensions: null};
    }
}

/**
 * Reads a CHARX archive, validates it, stores embedded assets in IndexedDB and returns a
 * normalized V3 card. `card.json` must be at the root.
 *
 * Progress hooks are optional. `onProgress` keeps the compact toolbar message; the per-file
 * callbacks drive the import overlay (`src/import/`). `onFileProgress` receives a 0–1 fraction of
 * the *current file*, split across the real sub-steps (read, sniff/strip, thumbnail, store), so the
 * bar moves even when a stored ZIP entry arrives in one chunk.
 *
 * Set `importAssets` to `false` when only the card payload is needed (lorebook-only import). The
 * archive is then read for `card.json` alone: embedded URIs are global, so writing the referenced
 * files would overwrite the media of the card that is currently open.
 *
 * @param {File|Blob} file
 * @param {{
 *   onProgress?: Function,
 *   useWebWorkers?: boolean,
 *   onStage?: Function,
 *   onEntryCount?: Function,
 *   onFiles?: Function,
 *   onFileStart?: Function,
 *   onFileProgress?: Function,
 *   onFileDetail?: Function,
 *   onFileDone?: Function,
 *   importAssets?: boolean,
 * }} [options]
 * @returns {Promise<{card: Object, warnings: Array, entries: Array}>}
 */
export default async function importCharx(file, options = {}) {
    const {
        onProgress = () => {},
        useWebWorkers = true,
        onStage = () => {},
        onEntryCount = () => {},
        onFiles = () => {},
        onFileStart = () => {},
        onFileProgress = () => {},
        onFileDetail = () => {},
        onFileDone = () => {},
        importAssets = true,
    } = options;
    const warnings = [];

    if (!file || typeof file.size !== 'number') throw new Error('No CHARX file selected.');
    if (file.size > MAX_CHARX_BYTES) throw new Error('CHARX archive is too large.');

    const reader = new ZipReader(new BlobReader(file), {useWebWorkers, useCompressionStream: false});
    try {
        onStage('read');
        onProgress({phase: 'reading', message: 'Reading CHARX archive…'});
        let entries;
        try {
            entries = await reader.getEntries();
        } catch (error) {
            throw new Error(`CHARX archive could not be read: ${error.message}`, {cause: error});
        }

        onStage('card');
        if (entries.length > MAX_CHARX_ENTRIES) {
            throw new Error(`CHARX contains too many entries (${entries.length}).`);
        }
        if (totalUncompressedSize(entries) > MAX_UNCOMPRESSED_BYTES) {
            throw new Error('CHARX uncompressed size exceeds the safety limit.');
        }

        for (const entry of entries) {
            if (!isSafeZipPath(entry.filename)) {
                throw new Error(`CHARX contains an unsafe entry path: ${entry.filename}`);
            }
            if (entry.encrypted) {
                throw new Error(`CHARX entry "${entry.filename}" is encrypted; encrypted archives are not supported.`);
            }
        }

        const cardEntry = entries.find((entry) => !entry.directory && entry.filename === CHARX_CARD_PATH)
            ?? entries.find((entry) => !entry.directory && entry.filename === `./${CHARX_CARD_PATH}`);

        if (!cardEntry) {
            throw new Error('CHARX is missing card.json at its root.');
        }
        if (cardEntry.uncompressedSize > MAX_CARD_JSON_BYTES) {
            throw new Error('card.json is too large.');
        }
        if (cardEntry.filename === `./${CHARX_CARD_PATH}`) {
            warnings.push({
                code: 'CHARX_CARD_PATH_DOT',
                message: 'card.json was found as "./card.json" instead of "card.json". The archive was imported anyway.',
            });
        }

        const cardText = await cardEntry.getData(new TextWriter());
        let parsed;
        try {
            parsed = JSON.parse(cardText);
        } catch (error) {
            throw new Error(`card.json is not valid JSON: ${error.message}`, {cause: error});
        }

        const normalized = normalizeImportedCard(parsed);
        if (!normalized.ok) throw new Error(normalized.error);
        warnings.push(...(normalized.warnings ?? []));

        // Compatibility exports rewrite media references for another frontend. Restore them before
        // assets are persisted so aliases and portrait mirrors never reach IndexedDB.
        const compat = restoreCompatCard(normalized.cardData);
        const cardData = compat.card;
        warnings.push(...compat.warnings);

        onStage('validate');
        onEntryCount(entries.length);

        const entriesByPath = new Map(entries.map((entry) => [entry.filename, entry]));
        const cardAssets = cardData.data.assets ?? [];
        // Asset URIs are global, so a lorebook-only import must never write the referenced files:
        // they would replace the media of the card that is currently open.
        const assets = importAssets ? cardAssets : [];
        const nextAssets = [];
        let importedBytes = 0;

        // The overlay lists the files the card actually references, with the real archive sizes.
        const planned = [{
            id: 'card',
            path: cardEntry.filename === `./${CHARX_CARD_PATH}` ? CHARX_CARD_PATH : cardEntry.filename,
            bytes: cardEntry.uncompressedSize || 0,
            kind: 'card',
            state: 'done',
        }];
        for (let index = 0; index < assets.length; index++) {
            const path = embededUriToPath(assets[index].uri);
            if (!path) continue;
            const entry = entriesByPath.get(path);
            planned.push({
                id: `asset-${index}`,
                path,
                bytes: entry && !entry.directory ? (entry.uncompressedSize || 0) : 0,
                kind: 'asset',
                state: 'queued',
            });
        }
        onFiles(planned);
        if (importAssets) onStage('assets');

        for (let index = 0; index < assets.length; index++) {
            const asset = assets[index];
            const fileId = `asset-${index}`;
            onProgress({
                phase: 'assets',
                current: index,
                total: assets.length,
                message: `Importing ${asset.name ?? `asset ${index + 1}`}…`,
            });

            const path = embededUriToPath(asset.uri);
            if (!path) {
                nextAssets.push(asset);
                continue;
            }

            onFileStart(fileId, {detail: 'Reading entry'});
            const entry = entriesByPath.get(path);
            if (!entry || entry.directory) {
                warnings.push({
                    code: 'CHARX_ASSET_MISSING',
                    message: `Asset "${asset.name ?? asset.uri}" references "${path}", but that file is missing from the archive.`,
                });
                nextAssets.push(asset);
                onFileDone(fileId, {failed: true});
                continue;
            }

            try {
                const ext = safeExtension(asset.ext)
                    || safeExtension(extensionFromFilename(path))
                    || 'bin';
                const mediaKind = mediaKindForExtension(ext);
                const perAssetLimit = MAX_FILE_BYTES[mediaKind] ?? MAX_FILE_BYTES.other;
                if (!entry.directory && entry.uncompressedSize > perAssetLimit) {
                    throw new Error(`asset exceeds the ${Math.round(perAssetLimit / 1024 / 1024)} MB limit`);
                }
                const mime = mimeForExtension(ext);
                const writer = new LimitedChunkWriter(perAssetLimit, mime);
                await entry.getData(writer.writable, {
                    onprogress: (loaded, total) => {
                        onFileProgress(fileId, total > 0 ? Math.min(0.45, (loaded / total) * 0.45) : 0.2);
                    },
                });
                onFileProgress(fileId, 0.45);
                onFileDetail(fileId, 'Sniff · strip · thumbnail');

                let blob = writer.toBlob();
                if (blob.size > perAssetLimit) {
                    throw new Error(`asset exceeds the ${Math.round(perAssetLimit / 1024 / 1024)} MB limit`);
                }

                // Normalise the stored MIME from the bytes, but never rewrite `asset.ext` or
                // `asset.uri`: an existing CHARX must keep its archive path and card metadata.
                const probe = await probeBlob(blob);
                const storedMime = probe.detected?.mime || blob.type || mime;
                if (probe.detected && ['png', 'jpg', 'jpeg', 'webp'].includes(probe.detected.ext)) {
                    const raw = new Uint8Array(await blob.arrayBuffer());
                    const trimmed = stripTrailingData(raw, probe.detected.ext);
                    if (trimmed.byteLength !== raw.byteLength) {
                        blob = new Blob([trimmed], {type: storedMime});
                    }
                }

                if (importedBytes + blob.size > MAX_TOTAL_ASSET_BYTES) {
                    throw new Error('asset exceeds the total CHARX asset budget');
                }
                importedBytes += blob.size;
                onFileProgress(fileId, 0.7);
                onFileDetail(fileId, 'Thumbnail · IndexedDB');
                const thumb = await createThumbnail(blob, mediaKind).catch(() => null);
                onFileProgress(fileId, 0.9);

                await putAsset({
                    uri: asset.uri,
                    blob,
                    thumb: thumb ?? undefined,
                    mime: storedMime,
                    size: blob.size,
                    ext,
                    mediaKind,
                    name: asset.name || 'asset',
                });

                onFileProgress(fileId, 1);
                onFileDone(fileId);
                nextAssets.push({...asset, ext});
            } catch (error) {
                warnings.push({
                    code: 'CHARX_ASSET_IMPORT_FAILED',
                    message: `Asset "${asset.name ?? asset.uri}" could not be imported: ${error.message}`,
                });
                nextAssets.push(asset);
                onFileDone(fileId, {failed: true});
            }
        }

        onProgress({phase: 'done', message: 'CHARX imported.'});

        // A lorebook-only read keeps the archive's asset metadata exactly as card.json declared it.
        const outputAssets = importAssets
            ? (nextAssets.length > 0 ? nextAssets : undefined)
            : (cardAssets.length > 0 ? cardAssets : undefined);

        return {
            card: {
                ...cardData,
                data: {
                    ...cardData.data,
                    assets: outputAssets,
                },
            },
            warnings,
            entries: entries
                .filter((entry) => !entry.directory)
                .map((entry) => ({path: entry.filename, size: entry.uncompressedSize || 0})),
        };
    } finally {
        await reader.close();
    }
}
