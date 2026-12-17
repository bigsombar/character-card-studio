/**
 * Format probing and lossless container cleanup for media assets.
 *
 * Magic bytes are authoritative: the file extension is only used to decide which
 * cleanup strategy applies. Every parser is bounds-checked and capped so hostile or
 * truncated input can never throw or loop forever.
 */

export const MEDIA_PROBE_LIMITS = {
    MAX_SIDE: 8192,
    MAX_PIXELS: 32_000_000,
    MAX_PIXELS_PER_FRAME: 8_000_000,
    MAX_HEADER_BYTES: 1024 * 1024,
};

const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG_SIGNATURE = Uint8Array.of(0xff, 0xd8, 0xff);
const AVIF_BRANDS = new Set(['avif', 'avis']);
const HEIC_BRAND_PREFIXES = ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'];
const ISO_AUDIO_BRANDS = new Set(['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ']);
const ISO_MOV_BRANDS = new Set(['qt  ']);
const ISO_M4V_BRANDS = new Set(['M4V ', 'M4VH', 'M4VP']);
const PNG_PROTECTED_TEXT_KEYWORDS = new Set(['ccv3', 'chara', 'chara-ext-asset_']);
const PNG_PROTECTED_TEXT_PREFIX = 'chara-ext-asset_';
const ISO_CONTAINER_BOXES = new Set(['meta', 'iprp', 'ipco', 'moov', 'trak', 'mdia', 'minf', 'stbl']);
const MAX_CHUNK_ITERATIONS = 65536;
const MAX_JPEG_SEGMENTS = 4096;
const MAX_ISO_BOXES = 256;
const MAX_ISO_DEPTH = 8;

const MPEG1_BITRATES = {
    1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
};
const MPEG2_BITRATES = {
    1: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const MPEG1_RATES = [44100, 48000, 32000];
const MPEG2_RATES = [22050, 24000, 16000];
const MPEG25_RATES = [11025, 12000, 8000];

function toBytes(value) {
    return value instanceof Uint8Array ? value : new Uint8Array(value);
}

function ascii(data, offset, length) {
    if (offset < 0 || length < 0 || offset + length > data.length) return '';
    let text = '';
    for (let index = 0; index < length; index += 1) {
        text += String.fromCharCode(data[offset + index]);
    }
    return text;
}

function matches(data, offset, expected) {
    if (offset < 0 || offset + expected.length > data.length) return false;
    for (let index = 0; index < expected.length; index += 1) {
        if (data[offset + index] !== expected[index]) return false;
    }
    return true;
}

function readUint16BE(data, offset) {
    if (offset < 0 || offset + 2 > data.length) return 0;
    return (data[offset] << 8) | data[offset + 1];
}

function readUint16LE(data, offset) {
    if (offset < 0 || offset + 2 > data.length) return 0;
    return data[offset] | (data[offset + 1] << 8);
}

function readUint32BE(data, offset) {
    if (offset < 0 || offset + 4 > data.length) return 0;
    return (data[offset] * 0x1000000) + (data[offset + 1] << 16) + (data[offset + 2] << 8) + data[offset + 3];
}

function readUint32LE(data, offset) {
    if (offset < 0 || offset + 4 > data.length) return 0;
    return (data[offset + 3] * 0x1000000) + (data[offset + 2] << 16) + (data[offset + 1] << 8) + data[offset];
}

function readUint24LE(data, offset) {
    if (offset < 0 || offset + 3 > data.length) return 0;
    return data[offset] + (data[offset + 1] << 8) + (data[offset + 2] << 16);
}

function joinParts(parts) {
    let total = 0;
    for (const part of parts) total += part.length;
    const output = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        output.set(part, offset);
        offset += part.length;
    }
    return output;
}

function addLabel(labels, label) {
    if (!labels.includes(label)) labels.push(label);
}

function mediaError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function isPng(data) {
    return matches(data, 0, PNG_SIGNATURE);
}

function isJpeg(data) {
    return matches(data, 0, JPEG_SIGNATURE);
}

function isGif(data) {
    if (data.length < 6) return false;
    const header = ascii(data, 0, 6);
    return header === 'GIF87a' || header === 'GIF89a';
}

function isWebp(data) {
    return data.length >= 12 && ascii(data, 0, 4) === 'RIFF' && ascii(data, 8, 4) === 'WEBP';
}

function isWav(data) {
    if (data.length < 12) return false;
    const riff = ascii(data, 0, 4);
    return (riff === 'RIFF' || riff === 'RF64') && ascii(data, 8, 4) === 'WAVE';
}

function isFlac(data) {
    return ascii(data, 0, 4) === 'fLaC';
}

function isOggOpus(data) {
    if (ascii(data, 0, 4) !== 'OggS' || data.length < 27) return false;
    const segments = data[26];
    const payload = 27 + segments;
    return payload + 8 <= data.length && ascii(data, payload, 8) === 'OpusHead';
}

function isWebm(data) {
    return data.length >= 4
        && data[0] === 0x1a
        && data[1] === 0x45
        && data[2] === 0xdf
        && data[3] === 0xa3;
}

function readIsoFtyp(data) {
    if (data.length < 16) return null;
    const type = ascii(data, 4, 4);
    if (type !== 'ftyp' && type !== 'styp') return null;
    const size = readUint32BE(data, 0);
    if (size < 16 || size % 4 !== 0 || size > data.length) return null;
    const major = ascii(data, 8, 4);
    const brands = [major];
    for (let offset = 16; offset + 4 <= size; offset += 4) {
        brands.push(ascii(data, offset, 4));
    }
    return {type, major, brands};
}

function isoBrandKind(ftyp) {
    if (ftyp.brands.some((brand) => AVIF_BRANDS.has(brand))) return 'avif';
    if (ftyp.brands.some((brand) => HEIC_BRAND_PREFIXES.some((prefix) => brand.startsWith(prefix)))) {
        return 'heic';
    }
    return 'mp4';
}

/**
 * Frame length in bytes for an MPEG audio frame header, or 0 when the header is not
 * a plausible MPEG-1/2/2.5 Layer I-III frame.
 */
function mpegFrameLength(data, offset) {
    if (offset < 0 || offset + 4 > data.length) return 0;
    if (data[offset] !== 0xff || (data[offset + 1] & 0xe0) !== 0xe0) return 0;

    const versionBits = (data[offset + 1] >> 3) & 0x03;
    const layerBits = (data[offset + 1] >> 1) & 0x03;
    if (versionBits === 1 || layerBits === 0) return 0;

    const bitrateIndex = (data[offset + 2] >> 4) & 0x0f;
    const sampleRateIndex = (data[offset + 2] >> 2) & 0x03;
    if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) return 0;

    const bitrates = versionBits === 3 ? MPEG1_BITRATES : MPEG2_BITRATES;
    const sampleRates = versionBits === 3
        ? MPEG1_RATES
        : versionBits === 2
            ? MPEG2_RATES
            : MPEG25_RATES;

    const bitrate = bitrates[layerBits][bitrateIndex] * 1000;
    const sampleRate = sampleRates[sampleRateIndex];
    const padding = (data[offset + 2] >> 1) & 0x01;

    if (layerBits === 3) return Math.floor(((12 * bitrate) / sampleRate + padding) * 4);
    if (layerBits === 1 && versionBits !== 3) return Math.floor((72 * bitrate) / sampleRate + padding);
    return Math.floor((144 * bitrate) / sampleRate + padding);
}

function hasTwoMpegFrames(data) {
    const first = mpegFrameLength(data, 0);
    if (first <= 0) return false;
    if (first + 4 > data.length) return false;
    return mpegFrameLength(data, first) > 0;
}

/** Length of a raw AAC ADTS frame header, or 0 when the bytes do not look like ADTS. */
function adtsFrameLength(data, offset) {
    if (offset < 0 || offset + 7 > data.length) return 0;
    if (data[offset] !== 0xff || (data[offset + 1] & 0xf6) !== 0xf0) return 0;
    if (((data[offset + 2] >> 2) & 0x0f) > 12) return 0;
    const length = ((data[offset + 3] & 0x03) << 11)
        | (data[offset + 4] << 3)
        | (data[offset + 5] >> 5);
    return length >= 7 ? length : 0;
}

function hasTwoAdtsFrames(data) {
    const first = adtsFrameLength(data, 0);
    if (first <= 0 || first + 7 > data.length) return false;
    return adtsFrameLength(data, first) > 0;
}

/**
 * Identify a media payload from its magic bytes. Returns null for anything outside the
 * allowlist (including SVG/XML/HTML/ZIP and HEIC/HEIF containers).
 *
 * @param {Uint8Array|ArrayBuffer} bytes
 * @returns {{ext: string, kind: 'image'|'audio'|'video', mime: string, format: string}|null}
 */
export function sniffMedia(bytes) {
    const data = toBytes(bytes);

    if (isPng(data)) return {ext: 'png', kind: 'image', mime: 'image/png', format: 'png'};
    if (isJpeg(data)) return {ext: 'jpg', kind: 'image', mime: 'image/jpeg', format: 'jpeg'};
    if (isGif(data)) return {ext: 'gif', kind: 'image', mime: 'image/gif', format: 'gif'};
    if (isWebp(data)) return {ext: 'webp', kind: 'image', mime: 'image/webp', format: 'webp'};
    if (isWav(data)) return {ext: 'wav', kind: 'audio', mime: 'audio/wav', format: 'wav'};
    if (isFlac(data)) return {ext: 'flac', kind: 'audio', mime: 'audio/flac', format: 'flac'};

    const ftyp = readIsoFtyp(data);
    if (ftyp) {
        const kind = isoBrandKind(ftyp);
        if (kind === 'heic') return null;
        if (kind === 'avif') return {ext: 'avif', kind: 'image', mime: 'image/avif', format: 'avif'};
        if (ftyp.brands.some((brand) => ISO_AUDIO_BRANDS.has(brand))) {
            return {ext: 'm4a', kind: 'audio', mime: 'audio/mp4', format: 'm4a'};
        }
        if (ftyp.brands.some((brand) => ISO_MOV_BRANDS.has(brand))) {
            return {ext: 'mov', kind: 'video', mime: 'video/quicktime', format: 'mov'};
        }
        if (ftyp.brands.some((brand) => ISO_M4V_BRANDS.has(brand))) {
            return {ext: 'm4v', kind: 'video', mime: 'video/mp4', format: 'm4v'};
        }
        return {ext: 'mp4', kind: 'video', mime: 'video/mp4', format: 'mp4'};
    }

    if (isWebm(data)) return {ext: 'webm', kind: 'video', mime: 'video/webm', format: 'webm'};
    if (ascii(data, 0, 4) === 'OggS') {
        return isOggOpus(data)
            ? {ext: 'opus', kind: 'audio', mime: 'audio/ogg', format: 'opus'}
            : {ext: 'ogg', kind: 'audio', mime: 'audio/ogg', format: 'ogg'};
    }

    if (ascii(data, 0, 3) === 'ID3') return {ext: 'mp3', kind: 'audio', mime: 'audio/mpeg', format: 'mp3'};
    if (hasTwoMpegFrames(data)) return {ext: 'mp3', kind: 'audio', mime: 'audio/mpeg', format: 'mp3'};
    if (hasTwoAdtsFrames(data)) return {ext: 'aac', kind: 'audio', mime: 'audio/aac', format: 'aac'};

    return null;
}

/**
 * Check a detected payload against the media kind a UI slot expects.
 *
 * `video_or_audio` (and plain `video`, for `<video>` elements) accepts both audio and
 * video payloads. Falsy and `'other'` expectations are always accepted.
 *
 * @param {{kind: string}|null} detected
 * @param {'image'|'audio'|'video'|'video_or_audio'|'other'|null|undefined} expectedKind
 * @throws {Error & {code: string}}
 */
export function assertExpectedKind(detected, expectedKind) {
    if (!expectedKind || expectedKind === 'other') return;

    if (!detected) {
        throw mediaError('Unrecognized media type.', 'UNSUPPORTED_MEDIA');
    }

    const accepted = expectedKind === 'video_or_audio' || expectedKind === 'video'
        ? new Set(['audio', 'video'])
        : new Set([expectedKind]);

    if (!accepted.has(detected.kind)) {
        throw mediaError(`Expected ${expectedKind}, but the file is ${detected.kind}.`, 'MEDIA_KIND_MISMATCH');
    }
}

function readJpegDimensions(data) {
    let offset = 2;
    for (let index = 0; index < 512 && offset + 1 < data.length; index += 1) {
        if (data[offset] !== 0xff) return null;

        let markerStart = offset;
        while (markerStart + 1 < data.length && data[markerStart + 1] === 0xff) {
            markerStart += 1;
        }
        if (markerStart + 1 >= data.length) return null;

        const marker = data[markerStart + 1];
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
            offset = markerStart + 2;
            continue;
        }
        if (marker === 0xda) return null;
        if (markerStart + 4 > data.length) return null;

        const length = readUint16BE(data, markerStart + 2);
        if (length < 2 || markerStart + 2 + length > data.length) return null;

        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            if (length < 7 || markerStart + 9 > data.length) return null;
            return {
                width: readUint16BE(data, markerStart + 7),
                height: readUint16BE(data, markerStart + 5),
            };
        }

        offset = markerStart + 2 + length;
    }
    return null;
}

function readWebpDimensions(data) {
    let offset = 12;
    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 8 <= data.length; index += 1) {
        const type = ascii(data, offset, 4);
        const size = readUint32LE(data, offset + 4);
        const payload = offset + 8;
        if (payload + size > data.length) return null;

        if (type === 'VP8X') {
            if (size < 10) return null;
            return {width: readUint24LE(data, payload + 4) + 1, height: readUint24LE(data, payload + 7) + 1};
        }

        if (type === 'VP8L') {
            if (size < 5) return null;
            const bits = readUint32LE(data, payload + 1);
            return {
                width: (bits & 0x3fff) + 1,
                height: ((bits >> 14) & 0x3fff) + 1,
            };
        }

        if (type === 'VP8 ') {
            const searchEnd = Math.min(payload + 10, payload + size - 3);
            for (let cursor = payload + 3; cursor <= searchEnd; cursor += 1) {
                if (data[cursor] === 0x9d && data[cursor + 1] === 0x01 && data[cursor + 2] === 0x2a) {
                    if (cursor + 7 > payload + size) return null;
                    return {
                        width: readUint16LE(data, cursor + 3) & 0x3fff,
                        height: readUint16LE(data, cursor + 5) & 0x3fff,
                    };
                }
            }
            return null;
        }

        offset = payload + size + (size & 1);
    }
    return null;
}

function findIspeBox(data, start, end, depth, state) {
    if (depth > MAX_ISO_DEPTH) return null;

    let offset = start;
    while (offset + 8 <= end && state.count < MAX_ISO_BOXES) {
        state.count += 1;

        let size = readUint32BE(data, offset);
        const type = ascii(data, offset + 4, 4);
        let header = 8;

        if (size === 1) {
            if (offset + 16 > end) return null;
            if (readUint32BE(data, offset + 8) !== 0) return null;
            size = readUint32BE(data, offset + 12);
            header = 16;
        } else if (size === 0) {
            size = end - offset;
        }

        if (size < header || offset + size > end) return null;
        const payload = offset + header;

        if (type === 'ispe') {
            if (payload + 12 > offset + size) return null;
            return {
                width: readUint32BE(data, payload + 4),
                height: readUint32BE(data, payload + 8),
            };
        }

        if (ISO_CONTAINER_BOXES.has(type)) {
            const childStart = type === 'meta' ? payload + 4 : payload;
            if (childStart <= offset + size) {
                const found = findIspeBox(data, childStart, offset + size, depth + 1, state);
                if (found) return found;
            }
        }

        offset += size;
    }
    return null;
}

/**
 * Read intrinsic dimensions from PNG, JPEG, GIF, WebP (VP8X/VP8L/VP8) or AVIF.
 *
 * @param {Uint8Array|ArrayBuffer} bytes
 * @returns {{width: number, height: number}|null}
 */
export function readImageDimensions(bytes) {
    const data = toBytes(bytes);

    if (isPng(data)) {
        if (data.length < 24) return null;
        if (readUint32BE(data, 8) !== 13 || ascii(data, 12, 4) !== 'IHDR') return null;
        return {width: readUint32BE(data, 16), height: readUint32BE(data, 20)};
    }

    if (isJpeg(data)) return readJpegDimensions(data);

    if (isGif(data)) {
        if (data.length < 10) return null;
        return {width: readUint16LE(data, 6), height: readUint16LE(data, 8)};
    }

    if (isWebp(data)) return readWebpDimensions(data);

    const ftyp = readIsoFtyp(data);
    if (ftyp && ftyp.brands.some((brand) => AVIF_BRANDS.has(brand))) {
        return findIspeBox(data, 0, data.length, 0, {count: 0});
    }

    return null;
}

function pngIsAnimated(data) {
    let offset = 8;
    let animated = false;
    let sawIdat = false;

    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 12 <= data.length; index += 1) {
        const length = readUint32BE(data, offset);
        const type = ascii(data, offset + 4, 4);
        const end = offset + 12 + length;
        if (end > data.length) break;

        if (type === 'acTL' && !sawIdat) animated = true;
        if (type === 'IDAT') sawIdat = true;
        if (type === 'IEND') break;

        offset = end;
    }
    return animated;
}

function webpIsAnimated(data) {
    let offset = 12;
    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 8 <= data.length; index += 1) {
        const type = ascii(data, offset, 4);
        const size = readUint32LE(data, offset + 4);
        const payload = offset + 8;
        if (payload + size > data.length) break;

        if (type === 'ANIM' || type === 'ANMF') return true;
        if (type === 'VP8X' && size >= 1 && (data[payload] & 0x02) !== 0) return true;

        offset = payload + size + (size & 1);
    }
    return false;
}

/**
 * Detect animated containers without decoding pixels.
 *
 * @param {Uint8Array|ArrayBuffer} bytes
 * @returns {{animated: boolean, format: string}|null}
 */
export function detectAnimation(bytes) {
    const data = toBytes(bytes);

    if (isGif(data)) return {animated: true, format: 'gif'};

    if (isPng(data)) {
        return pngIsAnimated(data)
            ? {animated: true, format: 'apng'}
            : {animated: false, format: 'png'};
    }

    if (isWebp(data)) {
        return {animated: webpIsAnimated(data), format: 'webp'};
    }

    const ftyp = readIsoFtyp(data);
    if (ftyp && ftyp.brands.some((brand) => AVIF_BRANDS.has(brand))) {
        return {animated: ftyp.brands.includes('avis'), format: 'avif'};
    }

    return null;
}

function normalizeExtension(ext) {
    return String(ext ?? '')
        .trim()
        .replace(/^\./, '')
        .toLowerCase();
}

function endOfPng(data) {
    if (!isPng(data)) return null;
    let offset = 8;
    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 12 <= data.length; index += 1) {
        const length = readUint32BE(data, offset);
        const type = ascii(data, offset + 4, 4);
        const end = offset + 12 + length;
        if (end > data.length) return null;
        if (type === 'IEND') return end;
        offset = end;
    }
    return null;
}

function lastJpegEoiEnd(data) {
    for (let index = data.length - 2; index >= 0; index -= 1) {
        if (data[index] === 0xff && data[index + 1] === 0xd9) return index + 2;
    }
    return null;
}

/**
 * Remove bytes appended after the logical end of a PNG, JPEG or WebP container.
 * Kept bytes are returned verbatim, so pixel data is untouched.
 *
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {string} ext
 * @returns {Uint8Array}
 */
export function stripTrailingData(bytes, ext) {
    const data = toBytes(bytes);
    const normalized = normalizeExtension(ext);

    if (normalized === 'png') {
        const end = endOfPng(data);
        return end !== null && end < data.length ? new Uint8Array(data.subarray(0, end)) : data;
    }

    if (normalized === 'jpg' || normalized === 'jpeg') {
        if (!isJpeg(data)) return data;
        const end = lastJpegEoiEnd(data);
        return end !== null && end < data.length ? new Uint8Array(data.subarray(0, end)) : data;
    }

    if (normalized === 'webp') {
        if (!isWebp(data)) return data;
        const size = readUint32LE(data, 4);
        if (size > 0 && 8 + size < data.length) {
            return new Uint8Array(data.subarray(0, 8 + size));
        }
        return data;
    }

    return data;
}

function pngKeepsTextChunk(data, start, end) {
    let keywordEnd = -1;
    for (let offset = start; offset < end; offset += 1) {
        if (data[offset] === 0) {
            keywordEnd = offset;
            break;
        }
    }
    if (keywordEnd === -1) return false;

    const keyword = ascii(data, start, keywordEnd - start);
    return PNG_PROTECTED_TEXT_KEYWORDS.has(keyword) || keyword.startsWith(PNG_PROTECTED_TEXT_PREFIX);
}

function stripPngMetadata(data) {
    if (!isPng(data)) return {bytes: data, stripped: []};

    const parts = [data.subarray(0, 8)];
    const stripped = [];
    let offset = 8;
    let complete = false;

    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 12 <= data.length; index += 1) {
        const length = readUint32BE(data, offset);
        const type = ascii(data, offset + 4, 4);
        const payload = offset + 8;
        const end = payload + length + 4;
        if (end > data.length) return {bytes: data, stripped: []};

        if (type === 'eXIf') {
            addLabel(stripped, 'exif');
        } else if (type === 'zTXt') {
            addLabel(stripped, 'ztext');
        } else if (type === 'iTXt') {
            addLabel(stripped, 'itext');
        } else if (type === 'tEXt' && !pngKeepsTextChunk(data, payload, payload + length)) {
            addLabel(stripped, 'text');
        } else {
            parts.push(data.subarray(offset, end));
        }

        offset = end;
        if (type === 'IEND') {
            complete = true;
            break;
        }
    }

    if (!complete) return {bytes: data, stripped: []};
    if (stripped.length === 0) return {bytes: data, stripped: []};
    return {bytes: joinParts(parts), stripped};
}

function payloadStartsWith(data, start, end, text) {
    if (start + text.length > end) return false;
    for (let index = 0; index < text.length; index += 1) {
        if (data[start + index] !== text.charCodeAt(index)) return false;
    }
    return true;
}

/**
 * Read the EXIF Orientation (0x0112) value from an APP1 TIFF payload.
 * Returns null when the segment is not EXIF and 1 when EXIF parsing fails.
 */
function readExifOrientation(data, start, end) {
    if (start + 6 > end || ascii(data, start, 6) !== 'Exif\u0000\u0000') return null;

    const tiff = start + 6;
    if (tiff + 8 > end) return 1;

    const order = ascii(data, tiff, 2);
    const little = order === 'II' ? true : order === 'MM' ? false : null;
    if (little === null) return 1;

    const magic = little ? readUint16LE(data, tiff + 2) : readUint16BE(data, tiff + 2);
    if (magic !== 0x2a) return 1;

    const ifd = tiff + (little ? readUint32LE(data, tiff + 4) : readUint32BE(data, tiff + 4));
    if (ifd + 2 > end) return 1;

    const count = little ? readUint16LE(data, ifd) : readUint16BE(data, ifd);
    if (count > 512) return 1;

    for (let index = 0; index < count; index += 1) {
        const entry = ifd + 2 + (index * 12);
        if (entry + 12 > end) return 1;

        const tag = little ? readUint16LE(data, entry) : readUint16BE(data, entry);
        if (tag !== 0x0112) continue;

        const type = little ? readUint16LE(data, entry + 2) : readUint16BE(data, entry + 2);
        if (type !== 3) return 1;
        return little ? readUint16LE(data, entry + 8) : readUint16BE(data, entry + 8);
    }

    return 1;
}

function stripJpegMetadata(data) {
    if (!isJpeg(data)) return {bytes: data, stripped: []};

    const parts = [data.subarray(0, 2)];
    const stripped = [];
    let offset = 2;
    let complete = false;

    for (let index = 0; index < MAX_JPEG_SEGMENTS && offset + 1 < data.length; index += 1) {
        if (data[offset] !== 0xff) return {bytes: data, stripped: []};

        let markerStart = offset;
        while (markerStart + 1 < data.length && data[markerStart + 1] === 0xff) {
            markerStart += 1;
        }
        if (markerStart + 1 >= data.length) return {bytes: data, stripped: []};

        const marker = data[markerStart + 1];

        if (marker === 0xd9 || marker === 0xda) {
            parts.push(data.subarray(offset));
            complete = true;
            break;
        }

        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
            parts.push(data.subarray(offset, markerStart + 2));
            offset = markerStart + 2;
            continue;
        }

        if (markerStart + 4 > data.length) return {bytes: data, stripped: []};
        const length = readUint16BE(data, markerStart + 2);
        const end = markerStart + 2 + length;
        if (length < 2 || end > data.length) return {bytes: data, stripped: []};

        if (marker === 0xe1) {
            const payload = markerStart + 4;
            const orientation = readExifOrientation(data, payload, end);
            if (orientation !== null && orientation !== 1) {
                return {bytes: data, stripped: []};
            }
            if (orientation !== null) {
                addLabel(stripped, 'exif');
            } else if (payloadStartsWith(data, payload, end, 'http://ns.adobe.com/xap/1.0/\u0000')) {
                addLabel(stripped, 'xmp');
            } else {
                addLabel(stripped, 'app1');
            }
        } else if (marker === 0xed) {
            addLabel(stripped, 'iptc');
        } else if (marker === 0xfe) {
            addLabel(stripped, 'comment');
        } else {
            parts.push(data.subarray(offset, end));
        }

        offset = end;
    }

    if (!complete || stripped.length === 0) return {bytes: data, stripped: []};
    return {bytes: joinParts(parts), stripped};
}

function stripWebpMetadata(data) {
    if (!isWebp(data)) return {bytes: data, stripped: []};

    const declaredSize = readUint32LE(data, 4);
    const declaredEnd = 8 + declaredSize;
    if (declaredSize < 4 || declaredEnd > data.length) return {bytes: data, stripped: []};

    const parts = [];
    const stripped = [];
    let offset = 12;

    for (let index = 0; index < MAX_CHUNK_ITERATIONS && offset + 8 <= declaredEnd; index += 1) {
        const type = ascii(data, offset, 4);
        const size = readUint32LE(data, offset + 4);
        const payload = offset + 8;
        if (payload + size > declaredEnd) return {bytes: data, stripped: []};

        const paddedEnd = Math.min(payload + size + (size & 1), declaredEnd);

        if (type === 'EXIF') {
            addLabel(stripped, 'exif');
        } else if (type === 'XMP ') {
            addLabel(stripped, 'xmp');
        } else {
            parts.push(data.subarray(offset, paddedEnd));
        }

        offset = paddedEnd;
    }

    if (offset !== declaredEnd) return {bytes: data, stripped: []};
    if (stripped.length === 0) return {bytes: data, stripped: []};

    let keptLength = 0;
    for (const part of parts) keptLength += part.length;

    const output = new Uint8Array(12 + keptLength);
    output.set(data.subarray(0, 12), 0);
    new DataView(output.buffer).setUint32(4, 4 + keptLength, true);

    let write = 12;
    for (const part of parts) {
        output.set(part, write);
        write += part.length;
    }

    return {bytes: output, stripped};
}

/**
 * Remove private metadata from PNG, JPEG or WebP without re-encoding pixels.
 * Card payload chunks (`ccv3`, `chara`, `chara-ext-asset_*` text chunks) are preserved,
 * and JPEG files with EXIF Orientation != 1 are returned untouched so the caller can
 * warn before rotating anything.
 *
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {string} ext
 * @returns {{bytes: Uint8Array, stripped: string[]}}
 */
export function stripPrivateMetadata(bytes, ext) {
    const data = toBytes(bytes);
    const normalized = normalizeExtension(ext);

    if (normalized === 'png') return stripPngMetadata(data);
    if (normalized === 'jpg' || normalized === 'jpeg') return stripJpegMetadata(data);
    if (normalized === 'webp') return stripWebpMetadata(data);

    return {bytes: data, stripped: []};
}
