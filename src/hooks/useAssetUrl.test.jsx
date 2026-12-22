import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    getAsset: vi.fn(),
    putAsset: vi.fn(),
    createThumbnail: vi.fn(),
    blobImageLimitError: vi.fn(),
}));

vi.mock('../context/AssetContext', () => ({
    useAssets: () => ({ assetVersion: 1 }),
}));

vi.mock('../storage/assetStore', () => ({
    getAsset: mocks.getAsset,
    putAsset: mocks.putAsset,
}));

vi.mock('../assets/thumbnails', () => ({
    createThumbnail: mocks.createThumbnail,
}));

vi.mock('../assets/media', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        blobImageLimitError: mocks.blobImageLimitError,
    };
});

import useAssetUrl from './useAssetUrl';
import { resetAssetCache } from './assetUrlCache';

const URI = 'embeded://assets/x_video/video/clip.mp4';

function videoRecord(overrides = {}) {
    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'video/mp4' });
    return {
        uri: URI,
        blob,
        thumb: undefined,
        mime: 'video/mp4',
        size: blob.size,
        ext: 'mp4',
        mediaKind: 'video',
        name: 'clip',
        ...overrides,
    };
}

describe('useAssetUrl video thumbnails', () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    beforeEach(() => {
        resetAssetCache();
        mocks.getAsset.mockReset();
        mocks.putAsset.mockReset();
        mocks.createThumbnail.mockReset();
        mocks.blobImageLimitError.mockReset();
        mocks.putAsset.mockResolvedValue(undefined);
        mocks.blobImageLimitError.mockResolvedValue(null);
        URL.createObjectURL = vi.fn(() => 'blob:video-thumb');
        URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        resetAssetCache();
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
    });

    test('lazily generates and stores a missing thumbnail for an existing video', async () => {
        const record = videoRecord();
        const generated = new Blob(['thumb'], { type: 'image/webp' });
        mocks.getAsset.mockResolvedValue(record);
        mocks.createThumbnail.mockResolvedValue(generated);

        const { result } = renderHook(() => useAssetUrl(URI, { thumb: true }));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.url).toBe('blob:video-thumb');
        expect(result.current.error).toBeNull();
        expect(mocks.createThumbnail).toHaveBeenCalledWith(record.blob, 'video');
        expect(mocks.putAsset).toHaveBeenCalledWith(expect.objectContaining({
            uri: URI,
            thumb: generated,
        }));
    });

    test('uses an existing thumbnail without regenerating it', async () => {
        const thumb = new Blob(['existing'], { type: 'image/webp' });
        mocks.getAsset.mockResolvedValue(videoRecord({ thumb }));

        const { result } = renderHook(() => useAssetUrl(URI, { thumb: true }));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.url).toBe('blob:video-thumb');
        expect(mocks.createThumbnail).not.toHaveBeenCalled();
        expect(mocks.putAsset).not.toHaveBeenCalled();
    });

    test('reports an error when a broken video thumbnail cannot be generated', async () => {
        mocks.getAsset.mockResolvedValue(videoRecord());
        mocks.createThumbnail.mockResolvedValue(null);

        const { result } = renderHook(() => useAssetUrl(URI, { thumb: true }));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.url).toBeNull();
        expect(result.current.error).toBe('Asset preview is not available.');
        expect(mocks.putAsset).not.toHaveBeenCalled();
    });
});
