import { afterEach, describe, expect, test, vi } from 'vitest';

import { downloadRemoteMedia } from './downloadMedia';
import { detectAnimation, stripPrivateMetadata, stripTrailingData } from './mediaProbe';
import { sanitizeBlobForExport } from './sanitizeMedia';
import {
    collectChunkTypes,
    collectTextKeywords,
    encodeFixtureChunk,
    insertFixtureChunkBeforeIend,
    makePngFixture,
} from '../test/pngTestKit';

const originalFetch = global.fetch;

afterEach(() => {
    global.fetch = originalFetch;
});

function join(parts) {
    const size = parts.reduce((total, part) => total + part.length, 0);
    const output = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) output.set(part, offset), offset += part.length;
    return output;
}

function responseWith(body, {contentType = 'image/png', contentLength = null} = {}) {
    return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {
            get(name) {
                if (name === 'content-type') return contentType;
                if (name === 'content-length') return contentLength === null ? null : String(contentLength);
                return null;
            },
        },
        body: {
            getReader() {
                let sent = false;
                return {
                    async read() {
                        if (sent) return {done: true};
                        sent = true;
                        return {done: false, value: body};
                    },
                    async cancel() {},
                    releaseLock() {},
                };
            },
        },
        async arrayBuffer() {
            return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
        },
    };
}

function textChunk(keyword, text) {
    const payload = new TextEncoder().encode(`${keyword}\0${text}`);
    return encodeFixtureChunk('tEXt', payload);
}

function pngWithMetadata() {
    let png = new Uint8Array(makePngFixture());
    png = new Uint8Array(insertFixtureChunkBeforeIend(png, encodeFixtureChunk('eXIf', new Uint8Array([1, 2, 3]))));
    png = new Uint8Array(insertFixtureChunkBeforeIend(png, textChunk('parameters', 'prompt data')));
    png = new Uint8Array(insertFixtureChunkBeforeIend(png, textChunk('ccv3', 'card payload')));
    return png;
}

function apngFixture() {
    return join([
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        encodeFixtureChunk('IHDR', (() => {
            const payload = new Uint8Array(13);
            const view = new DataView(payload.buffer);
            view.setUint32(0, 2);
            view.setUint32(4, 2);
            payload[8] = 8;
            payload[9] = 6;
            return payload;
        })()),
        encodeFixtureChunk('acTL', new Uint8Array([0, 0, 0, 2, 0, 0, 0, 0])),
        encodeFixtureChunk('IDAT', new Uint8Array([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01])),
        encodeFixtureChunk('IEND'),
    ]);
}

function jpegWithApp1() {
    return new Uint8Array([
        0xff, 0xd8,
        0xff, 0xe1, 0x00, 0x08, 0x41, 0x42, 0x43, 0x44, 0x00, 0x00,
        0xff, 0xda, 0x00, 0x02,
        0xff, 0xd9,
    ]);
}

function webpWithExif() {
    const exifChunk = join([
        new TextEncoder().encode('EXIF'),
        new Uint8Array([4, 0, 0, 0]),
        new Uint8Array([1, 2, 3, 4]),
    ]);
    const imageChunk = join([
        new TextEncoder().encode('VP8X'),
        new Uint8Array([10, 0, 0, 0]),
        new Uint8Array([0x02, 0, 0, 0, 1, 0, 0, 1, 0, 0]),
    ]);
    const payload = join([new TextEncoder().encode('WEBP'), exifChunk, imageChunk]);
    const header = new Uint8Array(8);
    header.set(new TextEncoder().encode('RIFF'), 0);
    new DataView(header.buffer).setUint32(4, payload.length, true);
    return join([header, payload]);
}

describe('downloadRemoteMedia strict validation', () => {
    test('rejects an HTML body even when served as image/png from a .png URL', async () => {
        global.fetch = vi.fn(async () => responseWith(
            new TextEncoder().encode('<html>not an image</html>'),
            {contentType: 'image/png'},
        ));
        await expect(downloadRemoteMedia('https://cdn.example.com/pic.png', {expectedKind: 'image'}))
            .rejects.toMatchObject({code: 'UNSUPPORTED'});
    });

    test('rejects a media kind that does not match the referencing tag', async () => {
        const mp3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);
        global.fetch = vi.fn(async () => responseWith(mp3, {contentType: 'audio/mpeg'}));
        await expect(downloadRemoteMedia('https://cdn.example.com/sound.mp3', {expectedKind: 'image'}))
            .rejects.toMatchObject({code: 'MEDIA_KIND_MISMATCH'});
    });

    test('rejects URLs with embedded credentials before fetching', async () => {
        global.fetch = vi.fn();
        await expect(downloadRemoteMedia('https://user:secret@cdn.example.com/pic.png'))
            .rejects.toMatchObject({code: 'INVALID_URL'});
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('rejects a proxy route that is not plain HTTPS', async () => {
        global.fetch = vi.fn();
        const proxy = {name: 'bad', build: () => 'http://proxy.example/fetch'};
        await expect(downloadRemoteMedia('https://cdn.example.com/pic.png', {proxy}))
            .rejects.toMatchObject({code: 'INVALID_URL'});
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test('removes bytes appended after the container end', async () => {
        const png = new Uint8Array(makePngFixture());
        const withTrailing = join([png, new TextEncoder().encode('PK\u0003\u0004 hidden zip')]);
        global.fetch = vi.fn(async () => responseWith(withTrailing));
        const result = await downloadRemoteMedia('https://cdn.example.com/pic.png', {expectedKind: 'image'});
        expect(result.size).toBe(png.length);
        expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(png);
    });

    test('rejects an image whose header declares excessive dimensions', async () => {
        const payload = new Uint8Array(13);
        const view = new DataView(payload.buffer);
        view.setUint32(0, 9000);
        view.setUint32(4, 9000);
        payload[8] = 8;
        payload[9] = 6;
        const header = join([
            new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            encodeFixtureChunk('IHDR', payload),
        ]);
        global.fetch = vi.fn(async () => responseWith(header));
        await expect(downloadRemoteMedia('https://cdn.example.com/pic.png', {expectedKind: 'image'}))
            .rejects.toMatchObject({code: 'IMAGE_TOO_LARGE'});
    });
});

describe('lossless export sanitization', () => {
    test('strips PNG metadata but keeps card chunks, pixels and animation', () => {
        const png = pngWithMetadata();
        const result = stripPrivateMetadata(png, 'png');
        const types = collectChunkTypes(result.bytes);
        expect(types).not.toContain('eXIf');
        expect(collectTextKeywords(result.bytes)).toEqual(['ccv3']);
        expect(types).toContain('IDAT');
        expect(result.stripped.length).toBeGreaterThan(0);

        const apng = apngFixture();
        expect(detectAnimation(apng)?.animated).toBe(true);
        const cleaned = stripPrivateMetadata(apng, 'png').bytes;
        expect(detectAnimation(cleaned)?.animated).toBe(true);
        expect(collectChunkTypes(cleaned)).toContain('acTL');
    });

    test('strips JPEG APP1 without touching the scan after SOS', () => {
        const jpeg = jpegWithApp1();
        const result = stripPrivateMetadata(jpeg, 'jpeg');
        expect(result.stripped).toContain('app1');
        expect([...result.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
        expect([...result.bytes.slice(-2)]).toEqual([0xff, 0xd9]);
        expect(result.bytes.length).toBeLessThan(jpeg.length);
        expect([...result.bytes]).not.toContain(0xe1);
    });

    test('strips WebP EXIF and rewrites the RIFF size', () => {
        const webp = webpWithExif();
        const result = stripPrivateMetadata(webp, 'webp');
        expect(result.stripped).toContain('exif');
        expect(new TextDecoder().decode(result.bytes.subarray(0, 4))).toBe('RIFF');
        const declared = new DataView(result.bytes.buffer, result.bytes.byteOffset).getUint32(4, true);
        expect(declared + 8).toBe(result.bytes.length);
        expect(new TextDecoder().decode(result.bytes)).not.toContain('EXIF');
        expect(new TextDecoder().decode(result.bytes)).toContain('VP8X');
    });

    test('trims trailing data without changing the container prefix', () => {
        const png = new Uint8Array(makePngFixture());
        const trailing = join([png, new Uint8Array([1, 2, 3, 4])]);
        expect(stripTrailingData(trailing, 'png')).toEqual(png);
    });

    test('sanitizeBlobForExport returns a smaller blob and keeps its MIME', async () => {
        const png = pngWithMetadata();
        const blob = new Blob([png], {type: 'image/png'});
        const result = await sanitizeBlobForExport(blob, 'png', {stripMetadata: true});
        expect(result.stripped.length).toBeGreaterThan(0);
        expect(result.blob.size).toBeLessThan(blob.size);
        expect(result.blob.type).toBe('image/png');
        const cleaned = new Uint8Array(await result.blob.arrayBuffer());
        expect(collectTextKeywords(cleaned)).toEqual(['ccv3']);
    });

    test('leaves the blob untouched when the option is disabled', async () => {
        const png = pngWithMetadata();
        const blob = new Blob([png], {type: 'image/png'});
        const result = await sanitizeBlobForExport(blob, 'png', {stripMetadata: false});
        expect(result.stripped).toEqual([]);
        expect(result.blob).toBe(blob);
    });
});
