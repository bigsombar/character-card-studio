import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { inspectPortrait, resizePortraitToTarget } from './portraitResize';

const originalFetch = global.fetch;
const originalCreateImageBitmap = global.createImageBitmap;
const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;

function stubPortraitFetch(bytes = 2048) {
    global.fetch = vi.fn(async () => ({
        blob: async () => new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
        ok: true,
        status: 200,
    }));
}

describe('portrait resizing', () => {
    beforeEach(() => {
        stubPortraitFetch();
        global.createImageBitmap = vi.fn(async () => ({ close: vi.fn(), height: 3200, width: 2400 }));
        HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn(), imageSmoothingEnabled: true }));
        HTMLCanvasElement.prototype.toBlob = vi.fn(function toBlob(callback, mime) {
            callback(new Blob([new Uint8Array(128)], { type: mime }));
        });
    });

    afterEach(() => {
        global.fetch = originalFetch;
        global.createImageBitmap = originalCreateImageBitmap;
        HTMLCanvasElement.prototype.getContext = originalGetContext;
        HTMLCanvasElement.prototype.toBlob = originalToBlob;
    });

    test('measures pixel size and byte size from the decoded portrait', async () => {
        // Regression: the dialog used to call a decoder that browser-image-compression does not
        // export, so opening it failed with "The portrait could not be opened".
        expect(await inspectPortrait('blob:portrait')).toEqual({
            bytes: 2048,
            dataUrl: 'blob:portrait',
            height: 3200,
            width: 2400,
        });
    });

    test('resizes the decoded portrait to the snapped megapixel target', async () => {
        const file = await resizePortraitToTarget('data:image/png;base64,AAAA', 1);

        expect(file.name).toBe('portrait-864x1152.png');
        expect(file.type).toBe('image/png');
    });

    test('reports a readable error when the portrait cannot be read', async () => {
        global.fetch = vi.fn(async () => ({ ok: false, status: 404 }));

        await expect(inspectPortrait('https://example.com/portrait.png')).rejects.toThrow('could not be loaded');
    });
});
