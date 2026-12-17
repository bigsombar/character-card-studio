import {
    MEDIA_PROBE_LIMITS,
    assertExpectedKind,
    detectAnimation,
    readImageDimensions,
    sniffMedia,
    stripPrivateMetadata,
    stripTrailingData,
} from './mediaProbe';

const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

function ascii(text) {
    return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

function concat(...parts) {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const output = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        output.set(part, offset);
        offset += part.length;
    }
    return output;
}

function u16be(value) {
    return Uint8Array.of((value >> 8) & 0xff, value & 0xff);
}

function u16le(value) {
    return Uint8Array.of(value & 0xff, (value >> 8) & 0xff);
}

function u24le(value) {
    return Uint8Array.of(value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff);
}

function u32be(value) {
    return Uint8Array.of((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

function u32le(value) {
    return Uint8Array.of(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
}

function pngChunk(type, payload = new Uint8Array(0)) {
    return concat(u32be(payload.length), ascii(type), payload, new Uint8Array(4));
}

function pngBytes({width = 2, height = 2, chunks = null} = {}) {
    const ihdr = concat(u32be(width), u32be(height), Uint8Array.of(8, 6, 0, 0, 0));
    const body = chunks ?? [pngChunk('IDAT', Uint8Array.of(1, 2, 3)), pngChunk('IEND')];
    return concat(PNG_SIGNATURE, pngChunk('IHDR', ihdr), ...body);
}

function gifBytes(width = 320, height = 200) {
    return concat(ascii('GIF89a'), u16le(width), u16le(height), Uint8Array.of(0, 0, 0), Uint8Array.of(0x3b));
}

function jpegSegment(marker, payload) {
    return concat(Uint8Array.of(0xff, marker), u16be(payload.length + 2), payload);
}

function jpegBytes(segments = []) {
    return concat(Uint8Array.of(0xff, 0xd8), ...segments, Uint8Array.of(0xff, 0xd9));
}

function jpegSof0(width = 640, height = 480) {
    const components = Uint8Array.of(3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1);
    return jpegSegment(0xc0, concat(Uint8Array.of(8), u16be(height), u16be(width), components));
}

function exifApp1(orientation, byteOrder = 'II') {
    const little = byteOrder === 'II';
    const tiff = concat(
        ascii(byteOrder),
        little ? u16le(0x2a) : u16be(0x2a),
        little ? u32le(8) : u32be(8),
        little ? u16le(1) : u16be(1),
        little ? u16le(0x0112) : u16be(0x0112),
        little ? u16le(3) : u16be(3),
        little ? u32le(1) : u32be(1),
        little ? u16le(orientation) : u16be(orientation),
        u16le(0),
        little ? u32le(0) : u32be(0),
    );
    return jpegSegment(0xe1, concat(ascii('Exif'), Uint8Array.of(0, 0), tiff));
}

function xmpApp1() {
    return jpegSegment(0xe1, concat(ascii('http://ns.adobe.com/xap/1.0/'), Uint8Array.of(0), ascii('<xmp/>')));
}

function riffChunk(type, payload) {
    const padding = payload.length % 2 ? Uint8Array.of(0) : new Uint8Array(0);
    return concat(ascii(type), u32le(payload.length), payload, padding);
}

function webpBytes(chunks = []) {
    const body = concat(ascii('WEBP'), ...chunks);
    return concat(ascii('RIFF'), u32le(body.length), body);
}

function vp8xPayload(width, height, flags = 0) {
    return concat(Uint8Array.of(flags, 0, 0, 0), u24le(width - 1), u24le(height - 1));
}

function isoBox(type, payload) {
    return concat(u32be(8 + payload.length), ascii(type), payload);
}

function ftypBox(major, compatible = ['mif1', 'miaf'], type = 'ftyp') {
    return isoBox(type, concat(ascii(major), u32be(0), ...compatible.map((brand) => ascii(brand))));
}

function avifWithSize(width, height, major = 'avif') {
    const ispe = isoBox('ispe', concat(u32be(0), u32be(width), u32be(height)));
    const meta = isoBox('meta', concat(u32be(0), isoBox('iprp', isoBox('ipco', ispe))));
    return concat(ftypBox(major), meta);
}

function mp3Frames() {
    const frameLength = Math.floor((144 * 32000) / 44100);
    const frame = new Uint8Array(frameLength);
    frame.set([0xff, 0xfb, 0x10, 0x00]);
    return concat(frame, frame);
}

function adtsFrames() {
    // AAC-LC, 44.1 kHz stereo, frame length 20 bytes (header is 7 bytes).
    const header = Uint8Array.of(0xff, 0xf1, 0x50, 0x80, 0x02, 0x80, 0x00);
    const frame = new Uint8Array(20);
    frame.set(header);
    return concat(frame, header);
}

function oggOpusHead() {
    // 27-byte Ogg header, one-segment table entry, then the OpusHead packet.
    return concat(ascii('OggS'), new Uint8Array(22), Uint8Array.of(1, 0), ascii('OpusHead'));
}

function readPngChunks(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const chunks = [];
    let offset = 8;
    while (offset + 12 <= data.length) {
        const length = view.getUint32(offset);
        const type = String.fromCharCode(...data.subarray(offset + 4, offset + 8));
        chunks.push({type, data: data.subarray(offset + 8, offset + 8 + length)});
        offset += 12 + length;
    }
    return chunks;
}

function readRiffChunks(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const chunks = [];
    let offset = 12;
    while (offset + 8 <= data.length) {
        const type = String.fromCharCode(...data.subarray(offset, offset + 4));
        const size = view.getUint32(offset + 4, true);
        chunks.push({type, data: data.subarray(offset + 8, offset + 8 + size)});
        offset += 8 + size + (size & 1);
    }
    return chunks;
}

function textKeyword(data) {
    const end = data.indexOf(0);
    return String.fromCharCode(...data.subarray(0, end === -1 ? data.length : end));
}

function captureError(callback) {
    try {
        callback();
    } catch (error) {
        return error;
    }
    return null;
}

describe('MEDIA_PROBE_LIMITS', () => {
    test('exposes the documented caps', () => {
        expect(MEDIA_PROBE_LIMITS).toEqual({
            MAX_SIDE: 8192,
            MAX_PIXELS: 32_000_000,
            MAX_PIXELS_PER_FRAME: 8_000_000,
            MAX_HEADER_BYTES: 1024 * 1024,
        });
    });
});

describe('sniffMedia', () => {
    test('detects PNG, JPEG, GIF and WebP', () => {
        expect(sniffMedia(pngBytes())).toEqual({ext: 'png', kind: 'image', mime: 'image/png', format: 'png'});
        expect(sniffMedia(jpegBytes())).toEqual({ext: 'jpg', kind: 'image', mime: 'image/jpeg', format: 'jpeg'});
        expect(sniffMedia(gifBytes())).toEqual({ext: 'gif', kind: 'image', mime: 'image/gif', format: 'gif'});
        expect(sniffMedia(webpBytes())).toEqual({ext: 'webp', kind: 'image', mime: 'image/webp', format: 'webp'});
    });

    test('detects audio formats', () => {
        expect(sniffMedia(concat(ascii('RIFF'), u32le(4), ascii('WAVE')))).toEqual({
            ext: 'wav', kind: 'audio', mime: 'audio/wav', format: 'wav',
        });
        expect(sniffMedia(concat(ascii('RF64'), u32le(0), ascii('WAVE')))).toEqual({
            ext: 'wav', kind: 'audio', mime: 'audio/wav', format: 'wav',
        });
        expect(sniffMedia(concat(ascii('ID3'), Uint8Array.of(4, 0, 0, 0, 0, 0)))).toEqual({
            ext: 'mp3', kind: 'audio', mime: 'audio/mpeg', format: 'mp3',
        });
        expect(sniffMedia(ascii('OggS'))).toEqual({
            ext: 'ogg', kind: 'audio', mime: 'audio/ogg', format: 'ogg',
        });
        expect(sniffMedia(ascii('fLaC'))).toEqual({
            ext: 'flac', kind: 'audio', mime: 'audio/flac', format: 'flac',
        });
        expect(sniffMedia(oggOpusHead())).toEqual({
            ext: 'opus', kind: 'audio', mime: 'audio/ogg', format: 'opus',
        });
        expect(sniffMedia(ftypBox('M4A ', ['M4A ', 'mp42', 'isom']))).toEqual({
            ext: 'm4a', kind: 'audio', mime: 'audio/mp4', format: 'm4a',
        });
        expect(sniffMedia(adtsFrames())).toEqual({
            ext: 'aac', kind: 'audio', mime: 'audio/aac', format: 'aac',
        });
        expect(sniffMedia(adtsFrames().subarray(0, 7))).toBeNull();
    });

    test('requires two consecutive MPEG frames without an ID3 tag', () => {
        expect(sniffMedia(mp3Frames())).toEqual({
            ext: 'mp3', kind: 'audio', mime: 'audio/mpeg', format: 'mp3',
        });
        expect(sniffMedia(Uint8Array.of(0xff, 0xfb, 0x10, 0x00))).toBeNull();
        expect(sniffMedia(concat(Uint8Array.of(0xff, 0xfb, 0x10, 0x00), new Uint8Array(200)))).toBeNull();
    });

    test('detects video formats and distinguishes MP4, AVIF and HEIC brands', () => {
        expect(sniffMedia(Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3, 0x01))).toEqual({
            ext: 'webm', kind: 'video', mime: 'video/webm', format: 'webm',
        });
        expect(sniffMedia(ftypBox('isom', ['isom', 'iso2', 'avc1']))).toEqual({
            ext: 'mp4', kind: 'video', mime: 'video/mp4', format: 'mp4',
        });
        expect(sniffMedia(ftypBox('qt  ', ['qt  ']))).toEqual({
            ext: 'mov', kind: 'video', mime: 'video/quicktime', format: 'mov',
        });
        expect(sniffMedia(ftypBox('M4V ', ['M4V ', 'mp42', 'isom']))).toEqual({
            ext: 'm4v', kind: 'video', mime: 'video/mp4', format: 'm4v',
        });
        expect(sniffMedia(ftypBox('msdh', ['msdh', 'msix'], 'styp'))).toEqual({
            ext: 'mp4', kind: 'video', mime: 'video/mp4', format: 'mp4',
        });
        expect(sniffMedia(concat(ftypBox('avif'), isoBox('meta', u32be(0))))).toEqual({
            ext: 'avif', kind: 'image', mime: 'image/avif', format: 'avif',
        });
        expect(sniffMedia(ftypBox('heic', ['mif1', 'heic']))).toBeNull();
        expect(sniffMedia(ftypBox('mif1', ['mif1']))).toBeNull();
        expect(sniffMedia(ftypBox('mif1', ['mif1', 'avif']))).toEqual({
            ext: 'avif', kind: 'image', mime: 'image/avif', format: 'avif',
        });
    });

    test('rejects unknown, active and unsupported content', () => {
        expect(sniffMedia(ascii('<html><body>nope</body></html>'))).toBeNull();
        expect(sniffMedia(ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
        expect(sniffMedia(Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00))).toBeNull();
        expect(sniffMedia(ascii('plain text'))).toBeNull();
    });

    test('never throws on short or malformed input', () => {
        const inputs = [
            new Uint8Array(0),
            Uint8Array.of(0xff),
            Uint8Array.of(0x89, 0x50),
            pngBytes().subarray(0, 12),
            ftypBox('avif').subarray(0, 12),
            concat(ascii('RIFF'), u32le(999999), ascii('WEB')),
        ];
        for (const input of inputs) {
            expect(() => sniffMedia(input)).not.toThrow();
        }
    });
});

describe('assertExpectedKind', () => {
    test('ignores falsy and other expectations', () => {
        expect(() => assertExpectedKind(null, null)).not.toThrow();
        expect(() => assertExpectedKind(null, undefined)).not.toThrow();
        expect(() => assertExpectedKind(null, 'other')).not.toThrow();
    });

    test('throws UNSUPPORTED_MEDIA for unrecognized payloads', () => {
        const error = captureError(() => assertExpectedKind(null, 'image'));
        expect(error).toBeInstanceOf(Error);
        expect(error.code).toBe('UNSUPPORTED_MEDIA');
        expect(error.message).toBe('Unrecognized media type.');
    });

    test('throws MEDIA_KIND_MISMATCH with a descriptive message', () => {
        const error = captureError(() => assertExpectedKind({kind: 'audio'}, 'image'));
        expect(error).toBeInstanceOf(Error);
        expect(error.code).toBe('MEDIA_KIND_MISMATCH');
        expect(error.message).toBe('Expected image, but the file is audio.');
    });

    test('accepts matching kinds and video slots that play audio', () => {
        expect(() => assertExpectedKind({kind: 'image'}, 'image')).not.toThrow();
        expect(() => assertExpectedKind({kind: 'audio'}, 'video_or_audio')).not.toThrow();
        expect(() => assertExpectedKind({kind: 'video'}, 'video_or_audio')).not.toThrow();
        expect(() => assertExpectedKind({kind: 'audio'}, 'video')).not.toThrow();
        expect(() => assertExpectedKind({kind: 'video'}, 'video')).not.toThrow();
    });
});

describe('readImageDimensions', () => {
    test('reads PNG and GIF dimensions', () => {
        expect(readImageDimensions(pngBytes({width: 640, height: 480}))).toEqual({width: 640, height: 480});
        expect(readImageDimensions(gifBytes(320, 200))).toEqual({width: 320, height: 200});
    });

    test('reads JPEG SOF0 dimensions', () => {
        const jpeg = jpegBytes([jpegSegment(0xe0, ascii('JFIF')), jpegSof0(640, 480)]);
        expect(readImageDimensions(jpeg)).toEqual({width: 640, height: 480});
    });

    test('reads WebP VP8X, VP8L and VP8 dimensions', () => {
        const vp8x = webpBytes([riffChunk('VP8X', vp8xPayload(800, 600))]);
        expect(readImageDimensions(vp8x)).toEqual({width: 800, height: 600});

        const bits = 100 | (50 << 14);
        const vp8l = webpBytes([riffChunk('VP8L', concat(Uint8Array.of(0x2f), u32le(bits)))]);
        expect(readImageDimensions(vp8l)).toEqual({width: 101, height: 51});

        const lossyFrame = concat(new Uint8Array(3), Uint8Array.of(0x9d, 0x01, 0x2a), u16le(320), u16le(240));
        const vp8 = webpBytes([riffChunk('VP8 ', lossyFrame)]);
        expect(readImageDimensions(vp8)).toEqual({width: 320, height: 240});
    });

    test('reads AVIF ispe dimensions', () => {
        expect(readImageDimensions(avifWithSize(1024, 768))).toEqual({width: 1024, height: 768});
    });

    test('returns null for malformed or unsupported input', () => {
        expect(readImageDimensions(PNG_SIGNATURE)).toBeNull();
        expect(readImageDimensions(ascii('<svg></svg>'))).toBeNull();
        expect(readImageDimensions(ftypBox('isom', ['isom']))).toBeNull();
        expect(readImageDimensions(webpBytes([riffChunk('EXIF', ascii('nope'))]))).toBeNull();
    });
});

describe('detectAnimation', () => {
    test('treats GIF as animated', () => {
        expect(detectAnimation(gifBytes())).toEqual({animated: true, format: 'gif'});
    });

    test('detects APNG only when acTL precedes IDAT', () => {
        const apng = pngBytes({
            chunks: [
                pngChunk('acTL', concat(u32be(2), u32be(0))),
                pngChunk('fcTL', new Uint8Array(26)),
                pngChunk('IDAT', Uint8Array.of(1, 2, 3)),
                pngChunk('IEND'),
            ],
        });
        expect(detectAnimation(apng)).toEqual({animated: true, format: 'apng'});
        expect(detectAnimation(pngBytes())).toEqual({animated: false, format: 'png'});

        const lateActl = pngBytes({
            chunks: [
                pngChunk('IDAT', Uint8Array.of(1, 2, 3)),
                pngChunk('acTL', concat(u32be(2), u32be(0))),
                pngChunk('IEND'),
            ],
        });
        expect(detectAnimation(lateActl)).toEqual({animated: false, format: 'png'});
    });

    test('detects WebP ANIM, ANMF and VP8X animation flags', () => {
        expect(detectAnimation(webpBytes([riffChunk('VP8X', vp8xPayload(4, 4)), riffChunk('ANIM', new Uint8Array(6))])))
            .toEqual({animated: true, format: 'webp'});
        expect(detectAnimation(webpBytes([riffChunk('VP8X', vp8xPayload(4, 4)), riffChunk('ANMF', new Uint8Array(16))])))
            .toEqual({animated: true, format: 'webp'});
        expect(detectAnimation(webpBytes([riffChunk('VP8X', vp8xPayload(4, 4, 0x02))])))
            .toEqual({animated: true, format: 'webp'});
        expect(detectAnimation(webpBytes([riffChunk('VP8X', vp8xPayload(4, 4))])))
            .toEqual({animated: false, format: 'webp'});
    });

    test('detects animated AVIF sequences and unknown input', () => {
        expect(detectAnimation(ftypBox('avis', ['avis', 'mif1']))).toEqual({animated: true, format: 'avif'});
        expect(detectAnimation(ftypBox('avif'))).toEqual({animated: false, format: 'avif'});
        expect(detectAnimation(ascii('not media'))).toBeNull();
        expect(detectAnimation(ftypBox('isom', ['isom']))).toBeNull();
    });
});

describe('stripTrailingData', () => {
    test('truncates PNG after IEND', () => {
        const base = pngBytes();
        const padded = concat(base, ascii('JUNK AFTER IEND'));
        const stripped = stripTrailingData(padded, 'png');
        expect(stripped).toBeInstanceOf(Uint8Array);
        expect(Array.from(stripped)).toEqual(Array.from(base));
        expect(Array.from(readPngChunks(stripped).find((chunk) => chunk.type === 'IDAT').data)).toEqual([1, 2, 3]);
    });

    test('truncates JPEG after the last EOI', () => {
        const base = jpegBytes([jpegSegment(0xfe, ascii('keep me'))]);
        const padded = concat(base, ascii('JUNK'));
        expect(Array.from(stripTrailingData(padded, 'jpg'))).toEqual(Array.from(base));
    });

    test('truncates WebP to the declared RIFF size', () => {
        const base = webpBytes([riffChunk('VP8 ', Uint8Array.of(1, 2, 3, 4))]);
        const padded = concat(base, ascii('JUNK'));
        const stripped = stripTrailingData(padded, 'webp');
        expect(stripped.length).toBe(base.length);
        expect(Array.from(readRiffChunks(stripped)[0].data)).toEqual([1, 2, 3, 4]);
    });

    test('returns the input untouched for other extensions or malformed data', () => {
        const data = ascii('hello');
        expect(stripTrailingData(data, 'gif')).toBe(data);
        expect(stripTrailingData(pngBytes(), 'png')).toEqual(pngBytes());
        expect(stripTrailingData(Uint8Array.of(0xff, 0xd8), 'jpeg')).toEqual(Uint8Array.of(0xff, 0xd8));
    });

    test('coerces ArrayBuffer input and always returns a Uint8Array', () => {
        const png = pngBytes();
        const result = stripTrailingData(png.buffer.slice(0), 'png');
        expect(result).toBeInstanceOf(Uint8Array);
        expect(Array.from(result)).toEqual(Array.from(png));
    });
});

describe('stripPrivateMetadata', () => {
    test('removes PNG private text and EXIF while keeping ccv3 and card asset text', () => {
        const input = pngBytes({
            width: 4,
            height: 5,
            chunks: [
                pngChunk('eXIf', ascii('MM fake exif')),
                pngChunk('tEXt', concat(ascii('Comment'), Uint8Array.of(0), ascii('secret'))),
                pngChunk('zTXt', concat(ascii('Comment'), Uint8Array.of(0, 0), ascii('compressed'))),
                pngChunk('iTXt', concat(ascii('Comment'), Uint8Array.of(0, 0, 0, 0, 0), ascii('international'))),
                pngChunk('iCCP', ascii('icc profile')),
                pngChunk('tEXt', concat(ascii('chara'), Uint8Array.of(0), ascii('V1'))),
                pngChunk('tEXt', concat(ascii('ccv3'), Uint8Array.of(0), ascii('AAAA'))),
                pngChunk('tEXt', concat(ascii('chara-ext-asset_icon'), Uint8Array.of(0), ascii('icon'))),
                pngChunk('IDAT', Uint8Array.of(9, 8, 7)),
                pngChunk('IEND'),
            ],
        });

        const result = stripPrivateMetadata(input, 'png');

        expect(result.stripped).toEqual(expect.arrayContaining(['exif', 'text', 'ztext', 'itext']));
        expect(result.bytes).toBeInstanceOf(Uint8Array);

        const chunks = readPngChunks(result.bytes);
        expect(chunks.map((chunk) => chunk.type)).toEqual(['IHDR', 'iCCP', 'tEXt', 'tEXt', 'tEXt', 'IDAT', 'IEND']);
        expect(chunks.filter((chunk) => chunk.type === 'tEXt').map((chunk) => textKeyword(chunk.data)))
            .toEqual(['chara', 'ccv3', 'chara-ext-asset_icon']);
        expect(Array.from(chunks.find((chunk) => chunk.type === 'IDAT').data)).toEqual([9, 8, 7]);
    });

    test('strips JPEG EXIF orientation 1, XMP, IPTC and comments', () => {
        const input = jpegBytes([
            exifApp1(1),
            xmpApp1(),
            jpegSegment(0xed, ascii('iptc data')),
            jpegSegment(0xfe, ascii('comment')),
        ]);
        const result = stripPrivateMetadata(input, 'jpg');
        expect(result.stripped).toEqual(expect.arrayContaining(['exif', 'xmp', 'iptc', 'comment']));
        expect(Array.from(result.bytes)).toEqual(Array.from(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)));
    });

    test('keeps JPEG untouched when EXIF orientation is not 1', () => {
        const input = jpegBytes([exifApp1(6), jpegSegment(0xfe, ascii('comment'))]);
        const result = stripPrivateMetadata(input, 'jpg');
        expect(result.stripped).toEqual([]);
        expect(Array.from(result.bytes)).toEqual(Array.from(input));
    });

    test('handles big-endian EXIF and keeps SOF/SOS pixel data', () => {
        const input = jpegBytes([exifApp1(1, 'MM'), jpegSof0(640, 480)]);
        const result = stripPrivateMetadata(input, 'jpeg');
        expect(result.stripped).toEqual(['exif']);
        expect(Array.from(result.bytes)).toEqual(Array.from(jpegBytes([jpegSof0(640, 480)])));
    });

    test('removes WebP EXIF/XMP and corrects the RIFF size', () => {
        const vp8x = riffChunk('VP8X', vp8xPayload(3, 2));
        const exif = riffChunk('EXIF', ascii('MM exif payload'));
        const xmp = riffChunk('XMP ', ascii('xmp'));
        const vp8 = riffChunk('VP8 ', Uint8Array.of(1, 2, 3, 4));
        const input = webpBytes([vp8x, exif, xmp, vp8]);

        const result = stripPrivateMetadata(input, 'webp');

        expect(result.stripped).toEqual(['exif', 'xmp']);
        expect(result.bytes.length).toBe(input.length - exif.length - xmp.length);
        expect(new DataView(result.bytes.buffer).getUint32(4, true)).toBe(result.bytes.length - 8);
        expect(readRiffChunks(result.bytes).map((chunk) => chunk.type)).toEqual(['VP8X', 'VP8 ']);
        expect(Array.from(readRiffChunks(result.bytes)[1].data)).toEqual([1, 2, 3, 4]);
    });

    test('returns other extensions unchanged', () => {
        const data = gifBytes();
        const result = stripPrivateMetadata(data, 'gif');
        expect(result.bytes).toBe(data);
        expect(result.stripped).toEqual([]);
    });

    test('returns malformed PNG/WebP unchanged', () => {
        const brokenPng = concat(PNG_SIGNATURE, pngChunk('IHDR', new Uint8Array(13)));
        expect(stripPrivateMetadata(brokenPng, 'png')).toEqual({bytes: brokenPng, stripped: []});

        const brokenWebp = concat(ascii('RIFF'), u32le(9999), ascii('WEBP'));
        expect(stripPrivateMetadata(brokenWebp, 'webp')).toEqual({bytes: brokenWebp, stripped: []});
    });
});
