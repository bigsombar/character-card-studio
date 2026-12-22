import {
    MAX_HEADER_PROBE_BYTES,
    MAX_IMAGE_PIXELS,
    MAX_VIDEO_HEIGHT,
    MAX_VIDEO_WIDTH,
    MEDIA_KIND,
} from './media';
import { readImageDimensions } from './mediaProbe';

const THUMBNAIL_SIDE = 360;
const VIDEO_THUMBNAIL_RATIO = 0.05;
const VIDEO_THUMBNAIL_MIN_SECONDS = 0.05;
const VIDEO_THUMBNAIL_MAX_SECONDS = 5;

/**
 * Seek target for a representative video poster: 5% into the clip, clamped to a minimum and a
 * small maximum so long videos do not decode/seek minutes ahead just to paint a grid card.
 */
export function videoThumbnailTime(duration) {
    const total = Number.isFinite(duration) && duration > 0 ? duration : 1;
    const target = Math.min(total * VIDEO_THUMBNAIL_RATIO, VIDEO_THUMBNAIL_MAX_SECONDS);
    return Math.min(total * 0.95, Math.max(VIDEO_THUMBNAIL_MIN_SECONDS, target));
}

async function readHeaderDimensions(blob) {
    try {
        const head = new Uint8Array(await blob.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        return readImageDimensions(head);
    } catch {
        return null;
    }
}

function canvasToBlob(canvas) {
    return new Promise((resolve) => {
        if (typeof canvas.toBlob !== 'function') {
            resolve(null);
            return;
        }
        canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.82);
    });
}

async function imageThumbnail(file) {
    if (typeof document === 'undefined') return null;

    // Read the header first: a fitted image is decoded straight into the thumbnail size, so a
    // large source never allocates a full-size pixel buffer just to preview it.
    const dimensions = await readHeaderDimensions(file);
    if (dimensions && dimensions.width * dimensions.height > MAX_IMAGE_PIXELS) return null;

    let source;
    let revoke = null;
    const scale = dimensions
        ? Math.min(1, THUMBNAIL_SIDE / Math.max(dimensions.width, dimensions.height))
        : 1;
    const targetWidth = dimensions ? Math.max(1, Math.round(dimensions.width * scale)) : null;
    const targetHeight = dimensions ? Math.max(1, Math.round(dimensions.height * scale)) : null;

    const resizedDuringDecode = Boolean(targetWidth) && typeof createImageBitmap === 'function';
    if (resizedDuringDecode) {
        source = await createImageBitmap(file, {
            resizeWidth: targetWidth,
            resizeHeight: targetHeight,
            resizeQuality: 'high',
        });
    } else {
        const url = URL.createObjectURL(file);
        revoke = url;
        source = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = url;
        });
    }

    try {
        const width = source.width || source.naturalWidth;
        const height = source.height || source.naturalHeight;
        const canvasScale = resizedDuringDecode ? 1 : scale;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * canvasScale));
        canvas.height = Math.max(1, Math.round(height * canvasScale));
        const context = canvas.getContext('2d');
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        return await canvasToBlob(canvas);
    } finally {
        if (typeof source.close === 'function') source.close();
        if (revoke) URL.revokeObjectURL(revoke);
    }
}

async function videoThumbnail(file) {
    if (typeof document === 'undefined') return null;

    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;

    try {
        await new Promise((resolve, reject) => {
            video.onloadedmetadata = resolve;
            video.onerror = reject;
        });

        const width = video.videoWidth || THUMBNAIL_SIDE;
        const height = video.videoHeight || Math.round(THUMBNAIL_SIDE * 0.5625);
        if (width > MAX_VIDEO_WIDTH || height > MAX_VIDEO_HEIGHT) return null;

        const target = videoThumbnailTime(video.duration);
        await new Promise((resolve, reject) => {
            const cleanup = () => {
                video.removeEventListener('seeked', onSeeked);
                video.removeEventListener('error', onError);
            };
            const onSeeked = () => {
                cleanup();
                resolve();
            };
            const onError = () => {
                cleanup();
                reject(new Error('The video frame could not be read.'));
            };
            video.addEventListener('seeked', onSeeked);
            video.addEventListener('error', onError);
            try {
                video.currentTime = target;
            } catch (seekError) {
                cleanup();
                reject(seekError);
            }
        });

        const scale = Math.min(1, THUMBNAIL_SIDE / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        return await canvasToBlob(canvas);
    } finally {
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(url);
    }
}

/**
 * Best-effort thumbnail generation. Failures are non-fatal: the asset still works,
 * the grid just uses a placeholder or the full blob.
 */
export async function createThumbnail(file, mediaKind) {
    try {
        if (mediaKind === MEDIA_KIND.image) return await imageThumbnail(file);
        if (mediaKind === MEDIA_KIND.video) return await videoThumbnail(file);
        return null;
    } catch {
        return null;
    }
}
