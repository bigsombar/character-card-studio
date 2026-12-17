import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

import { extensionFromFilename, safeExtension } from '../assets/media';
import {
    CHARX_CARD_PATH,
    MAX_CHARX_ENTRIES,
    embededUriToPath,
    isSafeZipPath,
} from '../charx/charxPaths';
import { listAssets } from '../storage/assetStore';

function uniquePath(path, reserved) {
    let candidate = path;
    let counter = 2;
    const slash = path.lastIndexOf('/');
    const dot = path.lastIndexOf('.');
    const hasExtension = dot > slash;
    const base = hasExtension ? path.slice(0, dot) : path;
    const extension = hasExtension ? path.slice(dot) : '';
    while (reserved.has(candidate)) {
        candidate = `${base}-${counter}${extension}`;
        counter += 1;
    }
    reserved.add(candidate);
    return candidate;
}

/**
 * Builds an emergency CHARX archive from an unreadable stored project. Unlike the normal export
 * it does not normalize or validate the card; it preserves the raw `card.json` string and copies
 * every locally stored asset blob back into the archive so the user can repair the JSON by hand
 * without losing media.
 *
 * @param {string} rawJson
 * @param {Array<{uri?: string, blob?: Blob, ext?: string}>} [assets]
 * @returns {Promise<Blob>}
 */
export async function buildRecoveryCharx(rawJson, assets = null) {
    if (typeof rawJson !== 'string' || rawJson.length === 0) {
        throw new Error('The stored project could not be serialized to JSON.');
    }
    const storedAssets = Array.isArray(assets) ? assets : await listAssets();
    const reserved = new Set([CHARX_CARD_PATH]);
    const entries = [];

    for (let index = 0; index < storedAssets.length && entries.length < MAX_CHARX_ENTRIES - 1; index += 1) {
        const record = storedAssets[index];
        if (!record?.blob) continue;

        let path = embededUriToPath(record.uri);
        if (!path) {
            const ext = safeExtension(record.ext) || safeExtension(extensionFromFilename(record.uri)) || 'bin';
            path = `assets/recovery/asset-${index + 1}.${ext}`;
        }
        if (!isSafeZipPath(path)) continue;
        entries.push({ path: uniquePath(path, reserved), blob: record.blob });
    }

    const blobWriter = new BlobWriter('application/zip');
    const writer = new ZipWriter(blobWriter, { useWebWorkers: false, useCompressionStream: false });
    try {
        await writer.add(CHARX_CARD_PATH, new TextReader(rawJson), { level: 6 });
        for (const entry of entries) {
            // Media is already compressed; store it without spending CPU.
            await writer.add(entry.path, new BlobReader(entry.blob), { level: 0 });
        }
        await writer.close();
    } catch (error) {
        try { await writer.close(); } catch { /* already closed */ }
        throw error;
    }

    return blobWriter.getData();
}

export default buildRecoveryCharx;
