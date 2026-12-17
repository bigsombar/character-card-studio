import { detectAnimation, readImageDimensions, sniffMedia } from './mediaProbe';

export const MEDIA_KIND = {
    image: 'image',
    audio: 'audio',
    video: 'video',
    other: 'other',
};

export const MEDIA_LABELS = {
    image: 'Images',
    audio: 'Audio',
    video: 'Video',
    other: 'Other',
};

export const EXTENSIONS_BY_MEDIA = {
    image: ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'avif', 'gif'],
    audio: ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac'],
    video: ['mp4', 'm4v', 'webm', 'mov'],
};

const SUPPORTED_EXTENSIONS = new Set(Object.values(EXTENSIONS_BY_MEDIA).flat());

const MIME_BY_EXTENSION = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    jfif: 'image/jpeg',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    flac: 'audio/flac',
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
};

export const MAX_FILE_BYTES = {
    image: 20 * 1024 * 1024,
    audio: 50 * 1024 * 1024,
    video: 250 * 1024 * 1024,
    other: 20 * 1024 * 1024,
};

export const MAX_TOTAL_ASSET_BYTES = 500 * 1024 * 1024;

/**
 * Validation limits. They are deliberately below browser ceilings (and below the 16.78 MP
 * iOS canvas ceiling) so a crafted file cannot exhaust memory before a size check runs.
 */
export const MAX_IMAGE_SIDE = 8192;
export const MAX_IMAGE_PIXELS = 32_000_000;
export const MAX_ANIMATED_IMAGE_PIXELS = 8_000_000;
export const MAX_VIDEO_WIDTH = 3840;
export const MAX_VIDEO_HEIGHT = 2160;
export const MAX_VIDEO_SECONDS = 300;
export const MAX_AUDIO_SECONDS = 600;
export const MAX_HEADER_PROBE_BYTES = 1024 * 1024;
export const MAX_JSON_IMPORT_BYTES = 25 * 1024 * 1024;

export const ACCEPTED_FILE_EXTENSIONS = Object.values(EXTENSIONS_BY_MEDIA).flat();

export function normalizeExtension(value) {
    return String(value ?? '')
        .trim()
        .replace(/^\./, '')
        .toLowerCase();
}

const SAFE_EXTENSION = /^[a-z0-9]{1,16}$/;

/**
 * Extension safe to use in an archive entry name. Anything with separators, dots or
 * percent-encoding is rejected instead of being normalised, so a crafted `ext` field cannot
 * inject path segments into `embeded://` URIs or CHARX exports.
 */
export function safeExtension(value) {
    const normalized = normalizeExtension(value);
    return SAFE_EXTENSION.test(normalized) ? normalized : '';
}

export function extensionFromFilename(filename) {
    const base = String(filename ?? '').split(/[\\/]/).pop() ?? '';
    const dot = base.lastIndexOf('.');
    return dot === -1 ? '' : normalizeExtension(base.slice(dot + 1));
}

export function mediaKindForExtension(ext) {
    const normalized = normalizeExtension(ext);
    if (EXTENSIONS_BY_MEDIA.image.includes(normalized)) return MEDIA_KIND.image;
    if (EXTENSIONS_BY_MEDIA.audio.includes(normalized)) return MEDIA_KIND.audio;
    if (EXTENSIONS_BY_MEDIA.video.includes(normalized)) return MEDIA_KIND.video;
    return MEDIA_KIND.other;
}

export function mediaKindForAsset(asset) {
    if (!asset) return MEDIA_KIND.other;
    if (asset.uri === 'ccdefault:') {
        return asset.type === 'x_audio' ? MEDIA_KIND.audio
            : asset.type === 'x_video' ? MEDIA_KIND.video
                : MEDIA_KIND.image;
    }
    return mediaKindForExtension(asset.ext);
}

export function mimeForExtension(ext) {
    return MIME_BY_EXTENSION[normalizeExtension(ext)] ?? 'application/octet-stream';
}

export function isSupportedExtension(ext) {
    return SUPPORTED_EXTENSIONS.has(normalizeExtension(ext));
}

/**
 * Checks decoded image header dimensions against the editor's decode limits.
 * Returns a user-facing error message, or null when the image is within limits.
 *
 * @param {{width: number, height: number}|null} dimensions
 * @param {boolean} [animated]
 * @returns {string|null}
 */
export function imageLimitError(dimensions, animated = false) {
    if (!dimensions) return null;
    const width = Math.max(0, Number(dimensions.width) || 0);
    const height = Math.max(0, Number(dimensions.height) || 0);
    const maxPixels = animated ? MAX_ANIMATED_IMAGE_PIXELS : MAX_IMAGE_PIXELS;
    if (width <= MAX_IMAGE_SIDE && height <= MAX_IMAGE_SIDE && width * height <= maxPixels) return null;
    const limit = `${MAX_IMAGE_SIDE} px per side and ${maxPixels / 1_000_000} MP${animated ? ' per frame' : ''}`;
    return `Image is too large (${width}×${height}). The limit is ${limit}.`;
}

/**
 * Reads only the blob header (never decodes pixels) and returns an error when the image exceeds
 * the decode limits. Used to guard stored/imported assets before creating a preview URL.
 *
 * @param {Blob} blob
 * @returns {Promise<string|null>}
 */
export async function blobImageLimitError(blob) {
    if (!blob || !blob.size) return null;
    try {
        const bytes = new Uint8Array(await blob.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        const detected = sniffMedia(bytes);
        if (!detected || detected.kind !== 'image') return null;
        const animated = Boolean(detectAnimation(bytes)?.animated);
        return imageLimitError(readImageDimensions(bytes), animated);
    } catch {
        return null;
    }
}

export function defaultTypeForMedia(mediaKind, hasIcon = false) {
    if (mediaKind === MEDIA_KIND.image) return hasIcon ? 'other' : 'icon';
    if (mediaKind === MEDIA_KIND.audio) return 'x_audio';
    if (mediaKind === MEDIA_KIND.video) return 'x_video';
    return 'other';
}

/**
 * Media kind a CCv3 asset type is expected to hold, or null when the type is generic
 * (`other` or an unknown custom x_ type) and may contain any supported media.
 *
 * @param {string} type
 * @returns {'image'|'audio'|'video'|null}
 */
export function mediaKindForAssetType(type) {
    if (['icon', 'background', 'emotion', 'user_icon'].includes(type)) return MEDIA_KIND.image;
    if (['x_audio', 'x_voice', 'x_sfx', 'x_bgm'].includes(type)) return MEDIA_KIND.audio;
    if (['x_video', 'x_background'].includes(type)) return MEDIA_KIND.video;
    return null;
}

/** File extensions the replace-file picker should offer for an asset of this type. */
export function extensionsForAssetType(type) {
    const kind = mediaKindForAssetType(type);
    return kind ? EXTENSIONS_BY_MEDIA[kind] : ACCEPTED_FILE_EXTENSIONS;
}

export function typeOptionsForMedia(mediaKind) {
    if (mediaKind === MEDIA_KIND.image) {
        return ['icon', 'background', 'emotion', 'user_icon', 'other'];
    }
    if (mediaKind === MEDIA_KIND.audio) {
        return ['x_audio', 'x_voice', 'x_sfx', 'x_bgm', 'other'];
    }
    if (mediaKind === MEDIA_KIND.video) {
        return ['x_video', 'x_background', 'other'];
    }
    return ['other'];
}

export function validateAssetFile(file) {
    const errors = [];
    const warnings = [];
    const ext = extensionFromFilename(file?.name);
    const mediaKind = mediaKindForExtension(ext);
    const mime = file?.type || mimeForExtension(ext);

    if (!file) {
        return {ok: false, errors: ['No asset file was provided.'], warnings, ext, mediaKind, mime, size: 0};
    }
    if (!ext || !isSupportedExtension(ext)) {
        errors.push(`Unsupported file type${ext ? ` ".${ext}"` : ''}. Allowed: ${ACCEPTED_FILE_EXTENSIONS.map((item) => `.${item}`).join(', ')}.`);
    }
    if (!file.size) errors.push('The file is empty.');

    const limit = MAX_FILE_BYTES[mediaKind] ?? MAX_FILE_BYTES.other;
    if (file.size > limit) {
        errors.push(`File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Limit: ${(limit / 1024 / 1024).toFixed(0)} MB.`);
    }

    if (file.type && !file.type.startsWith(`${mediaKind}/`) && mediaKind !== MEDIA_KIND.other) {
        warnings.push(`File type "${file.type}" does not look like ${mediaKind}; the extension will be used.`);
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
        ext,
        mediaKind,
        mime,
        size: file.size,
    };
}
