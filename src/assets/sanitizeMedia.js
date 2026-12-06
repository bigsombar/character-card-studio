import { stripPrivateMetadata, stripTrailingData } from './mediaProbe';

/** Formats whose container can be rewritten without touching pixel data. */
const LOSSLESS_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

function normalizeExtension(ext) {
    return String(ext ?? '').trim().replace(/^\./, '').toLowerCase();
}

/**
 * Removes private metadata and trailing bytes from an exported media blob.
 *
 * The pixels, colour profile, animation chunks and card payloads are preserved; only EXIF/XMP,
 * PNG text chunks that are not card data, and bytes after the container end are dropped. The
 * stored asset is never modified: callers pass the bytes that are about to be written to an
 * archive or a data URL.
 *
 * @param {Blob} blob
 * @param {string} ext
 * @param {{stripMetadata?: boolean}} [options]
 * @returns {Promise<{blob: Blob, stripped: string[]}>}
 */
export async function sanitizeBlobForExport(blob, ext, {stripMetadata = true} = {}) {
    if (!stripMetadata || !blob || typeof blob.arrayBuffer !== 'function') {
        return {blob, stripped: []};
    }

    const normalized = normalizeExtension(ext);
    if (!LOSSLESS_EXTENSIONS.has(normalized)) {
        return {blob, stripped: []};
    }

    let bytes;
    try {
        bytes = new Uint8Array(await blob.arrayBuffer());
    } catch {
        return {blob, stripped: []};
    }

    const trimmed = stripTrailingData(bytes, normalized);
    const result = stripPrivateMetadata(trimmed, normalized);
    if (result.bytes.byteLength === bytes.byteLength) {
        return {blob, stripped: result.stripped};
    }

    return {
        blob: new Blob([result.bytes], {type: blob.type}),
        stripped: result.stripped,
    };
}

/**
 * Synchronous variant for callers that already hold the bytes (PNG export).
 *
 * @param {Uint8Array|ArrayBuffer} source
 * @param {string} ext
 * @param {{stripMetadata?: boolean}} [options]
 * @returns {{bytes: Uint8Array, stripped: string[]}}
 */
export function sanitizeBytesForExport(source, ext, {stripMetadata = true} = {}) {
    const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
    if (!stripMetadata) return {bytes, stripped: []};

    const normalized = normalizeExtension(ext);
    if (!LOSSLESS_EXTENSIONS.has(normalized)) return {bytes, stripped: []};

    const trimmed = stripTrailingData(bytes, normalized);
    return stripPrivateMetadata(trimmed, normalized);
}
