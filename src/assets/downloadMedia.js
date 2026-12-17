import {
    MAX_ANIMATED_IMAGE_PIXELS,
    MAX_FILE_BYTES,
    MAX_HEADER_PROBE_BYTES,
    MAX_IMAGE_PIXELS,
    MAX_IMAGE_SIDE,
} from './media';
import {
    assertExpectedKind,
    detectAnimation,
    readImageDimensions,
    sniffMedia,
    stripTrailingData,
} from './mediaProbe';

const MIME_EXTENSION = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/gif': 'gif',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/wave': 'wav',
    'audio/x-wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/opus': 'opus',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/flac': 'flac',
    'audio/x-flac': 'flac',
    'video/mp4': 'mp4',
    'video/x-m4v': 'm4v',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
};

const DEFAULT_DOWNLOAD_LIMIT = 250 * 1024 * 1024;

export function extensionFromMime(mime) {
    const normalized = String(mime ?? '').split(';')[0].trim().toLowerCase();
    return MIME_EXTENSION[normalized] ?? '';
}

/** Extension detected from magic bytes. Kept as a thin wrapper for callers and tests. */
export function sniffExtension(bytes) {
    return sniffMedia(bytes)?.ext ?? '';
}

/** Checks a decoded image header before the browser allocates a pixel buffer. */
function assertImageFitsHeader(dimensions, animated) {
    if (!dimensions) return;
    const {width, height} = dimensions;
    const maxPixels = animated ? MAX_ANIMATED_IMAGE_PIXELS : MAX_IMAGE_PIXELS;
    if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE || width * height > maxPixels) {
        throw fail(
            `Image dimensions are too large (${width}×${height}). The limit is ${MAX_IMAGE_SIDE} px per side.`,
            'IMAGE_TOO_LARGE',
            {width, height},
        );
    }
}

function limitForKind(kind) {
    return MAX_FILE_BYTES[kind] ?? DEFAULT_DOWNLOAD_LIMIT;
}

function fail(message, code, extra = {}) {
    const error = new Error(message);
    error.code = code;
    Object.assign(error, extra);
    return error;
}

function normalizeNetworkError(error, signal) {
    if (signal?.aborted) return error;
    if (error?.name === 'AbortError') {
        return fail('The download timed out. Try again or skip this link.', 'TIMEOUT');
    }
    if (error instanceof TypeError) {
        return fail(
            'Network or CORS error: the host did not allow a browser download. Retry or skip this link.',
            'NETWORK',
        );
    }
    return error;
}

/**
 * Downloads a remote media file with progress reporting, size limits and a timeout.
 *
 * @param {string} url Original media URL (must be HTTPS)
 * @param {{
 *   signal?: AbortSignal,
 *   expectedKind?: string,
 *   onProgress?: (state:{loaded:number,total:number|null}) => void,
 *   timeoutMs?: number,
 *   bodyStallTimeoutMs?: number,
 *   deadlineMs?: number,
 *   proxy?: {name:string, build:(url:string)=>string, maxBytes?:number}|null
 * }} [options]
 * @returns {Promise<{blob: Blob, ext: string, kind: string, mime: string, size: number}>}
 */
export async function downloadRemoteMedia(url, options = {}) {
    const {
        signal,
        expectedKind = 'other',
        onProgress = () => {},
        timeoutMs = 60_000,
        bodyStallTimeoutMs = 30_000,
        deadlineMs = 0,
        proxy = null,
    } = options;

    let parsed;
    try {
        parsed = new URL(url);
    } catch {
        throw fail('This is not a valid URL.', 'INVALID_URL');
    }

    if (parsed.protocol !== 'https:') {
        throw fail('Only HTTPS media links can be downloaded. Insecure HTTP links were skipped.', 'INSECURE_URL');
    }
    if (parsed.username || parsed.password) {
        throw fail('Links with embedded credentials are not supported.', 'INVALID_URL');
    }

    const maxBytes = Math.min(limitForKind(expectedKind), proxy?.maxBytes ?? Number.POSITIVE_INFINITY);
    let requestUrl;
    try {
        requestUrl = proxy ? proxy.build(parsed.href) : parsed.href;
        const check = new URL(requestUrl);
        // A custom proxy must not turn an HTTPS request into plain HTTP or smuggle credentials.
        if (check.protocol !== 'https:' || check.username || check.password) {
            throw new Error('proxy URL is not a plain HTTPS URL');
        }
    } catch {
        throw fail('The download route is not a valid HTTPS URL.', 'INVALID_URL');
    }
    const controller = new AbortController();
    const abortFromCaller = () => controller.abort(signal?.reason);
    if (signal?.aborted) abortFromCaller();
    else signal?.addEventListener('abort', abortFromCaller, {once: true});
    let headerTimer = setTimeout(() => {
        controller.abort(fail('The download timed out waiting for a response.', 'TIMEOUT'));
    }, timeoutMs);
    let bodyTimer = null;
    const startBodyTimer = () => {
        if (bodyTimer) clearTimeout(bodyTimer);
        bodyTimer = setTimeout(() => {
            controller.abort(fail('The download stalled while receiving the file.', 'TIMEOUT'));
        }, bodyStallTimeoutMs);
    };
    const stopBodyTimer = () => {
        if (bodyTimer) {
            clearTimeout(bodyTimer);
            bodyTimer = null;
        }
    };
    const deadlineTimer = deadlineMs > 0
        ? setTimeout(() => {
            controller.abort(fail('The download did not finish in time.', 'TIMEOUT'));
        }, deadlineMs)
        : null;

    try {
        let response;
        try {
            response = await fetch(requestUrl, {
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                redirect: 'follow',
                signal: controller.signal,
            });
        } catch (error) {
            throw normalizeNetworkError(error, signal);
        } finally {
            // `timeoutMs` bounds the wait for response headers. Large media files get their own
            // stall timeout while the body is streamed.
            clearTimeout(headerTimer);
            headerTimer = null;
        }

        if (!response.ok) {
            throw fail(
                `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.`,
                'HTTP',
                {status: response.status},
            );
        }

        const contentType = String(response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
        if (contentType.startsWith('text/') || contentType === 'application/json') {
            throw fail(
                'The link returned a web page instead of media (hotlink protection or a login page).',
                'HTML',
            );
        }

        const declaredSize = Number(response.headers.get('content-length')) || 0;
        if (declaredSize > maxBytes) {
            throw fail(
                `File is too large (${(declaredSize / 1024 / 1024).toFixed(1)} MB). The limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.`,
                'TOO_LARGE',
            );
        }

        const chunks = [];
        let received = 0;

        if (response.body?.getReader) {
            const reader = response.body.getReader();
            startBodyTimer();
            try {
                for (;;) {
                    const {done, value} = await reader.read();
                    if (done) break;
                    startBodyTimer();
                    received += value.byteLength;
                    if (received > maxBytes) {
                        await reader.cancel().catch(() => {});
                        throw fail(
                            `File exceeds the ${(maxBytes / 1024 / 1024).toFixed(0)} MB limit.`,
                            'TOO_LARGE',
                        );
                    }
                    chunks.push(value);
                    onProgress({loaded: received, total: declaredSize || null});
                }
            } finally {
                reader.releaseLock?.();
                stopBodyTimer();
            }
        } else {
            startBodyTimer();
            const buffer = new Uint8Array(await response.arrayBuffer());
            stopBodyTimer();
            received = buffer.byteLength;
            if (received > maxBytes) {
                throw fail(
                    `File exceeds the ${(maxBytes / 1024 / 1024).toFixed(0)} MB limit.`,
                    'TOO_LARGE',
                );
            }
            chunks.push(buffer);
            onProgress({loaded: received, total: received});
        }

        if (received === 0) throw fail('The downloaded file is empty.', 'EMPTY');

        // Magic bytes are authoritative: the response MIME type and the URL extension are
        // attacker-controlled and were previously allowed to fill in an unrecognised body.
        const header = new Uint8Array(
            await new Blob(chunks).slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer(),
        );
        const detected = sniffMedia(header);
        if (!detected) {
            throw fail(
                'The downloaded file type is not supported or could not be recognised.',
                'UNSUPPORTED',
            );
        }
        assertExpectedKind(detected, expectedKind);

        const kind = detected.kind;
        const limit = limitForKind(kind);
        if (received > limit) {
            throw fail(
                `File is too large (${(received / 1024 / 1024).toFixed(1)} MB). The limit is ${(limit / 1024 / 1024).toFixed(0)} MB.`,
                'TOO_LARGE',
            );
        }

        if (kind === 'image') {
            const animated = detectAnimation(header)?.animated ?? false;
            const dimensions = readImageDimensions(header);
            if (dimensions) {
                assertImageFitsHeader(dimensions, animated);
            } else if (['png', 'jpg', 'gif', 'webp'].includes(detected.ext)) {
                throw fail('The downloaded image header is malformed.', 'MALFORMED_MEDIA');
            }
        }

        let blob = new Blob(chunks, {type: detected.mime});
        if (['png', 'jpg', 'jpeg', 'webp'].includes(detected.ext)) {
            const raw = new Uint8Array(await blob.arrayBuffer());
            const trimmed = stripTrailingData(raw, detected.ext);
            if (trimmed.byteLength !== raw.byteLength) {
                blob = new Blob([trimmed], {type: detected.mime});
            }
        }

        return {
            blob,
            ext: detected.ext,
            kind,
            mime: detected.mime,
            size: blob.size,
        };
    } catch (error) {
        throw normalizeNetworkError(error, signal);
    } finally {
        if (headerTimer) clearTimeout(headerTimer);
        if (deadlineTimer) clearTimeout(deadlineTimer);
        stopBodyTimer();
        signal?.removeEventListener('abort', abortFromCaller);
    }
}
