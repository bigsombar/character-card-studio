import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    getAsset: vi.fn(),
    dataUrlToBlob: vi.fn(),
    downloadBlob: vi.fn(),
}));

vi.mock('../storage/assetStore', () => ({
    getAsset: mocks.getAsset,
}));

vi.mock('../utils/blob', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        dataUrlToBlob: mocks.dataUrlToBlob,
        downloadBlob: mocks.downloadBlob,
    };
});

import {
    assetDownloadFilename,
    downloadAssetOriginal,
    isDownloadableAsset,
} from './originalFile';

describe('downloadAssetOriginal', () => {
    beforeEach(() => {
        mocks.getAsset.mockReset();
        mocks.dataUrlToBlob.mockReset();
        mocks.downloadBlob.mockReset();
    });

    test('recognises only local embedded and data assets as downloadable', () => {
        expect(isDownloadableAsset({ uri: 'embeded://assets/other/other/font.ttf' })).toBe(true);
        expect(isDownloadableAsset({ uri: 'data:application/pdf;base64,AA==' })).toBe(true);
        expect(isDownloadableAsset({ uri: 'https://example.com/font.ttf' })).toBe(false);
        expect(isDownloadableAsset({ uri: 'ccdefault:' })).toBe(false);
        expect(isDownloadableAsset(null)).toBe(false);
    });

    test('builds a safe download filename without duplicating the extension', () => {
        expect(assetDownloadFilename({ name: 'Font File', ext: 'ttf' })).toBe('Font File.ttf');
        expect(assetDownloadFilename({ name: 'font.ttf', ext: 'ttf' })).toBe('font.ttf');
        expect(assetDownloadFilename({ name: 'a/b', ext: '.PDF' })).toBe('a_b.pdf');
    });

    test('downloads the stored blob for an embedded asset', async () => {
        const blob = new Blob(['font-bytes'], { type: 'font/ttf' });
        mocks.getAsset.mockResolvedValue({
            blob,
            ext: 'ttf',
            uri: 'embeded://assets/other/other/font.ttf',
        });

        const filename = await downloadAssetOriginal({
            uri: 'embeded://assets/other/other/font.ttf',
            name: 'Font',
            ext: 'ttf',
        });

        expect(filename).toBe('Font.ttf');
        expect(mocks.downloadBlob).toHaveBeenCalledWith(blob, 'Font.ttf');
    });

    test('rejects a missing stored record', async () => {
        mocks.getAsset.mockResolvedValue(undefined);
        await expect(downloadAssetOriginal({
            uri: 'embeded://assets/other/other/font.ttf',
            name: 'Font',
            ext: 'ttf',
        })).rejects.toThrow('The stored file is missing.');
        expect(mocks.downloadBlob).not.toHaveBeenCalled();
    });

    test('downloads a data URL asset via dataUrlToBlob', async () => {
        const blob = new Blob(['pdf'], { type: 'application/pdf' });
        mocks.dataUrlToBlob.mockResolvedValue(blob);
        const asset = {
            uri: 'data:application/pdf;base64,AA==',
            name: 'Notes',
            ext: 'pdf',
        };

        await downloadAssetOriginal(asset);

        expect(mocks.dataUrlToBlob).toHaveBeenCalledWith(asset.uri);
        expect(mocks.downloadBlob).toHaveBeenCalledWith(blob, 'Notes.pdf');
    });

    test('rejects remote assets', async () => {
        await expect(downloadAssetOriginal({
            uri: 'https://example.com/font.ttf',
            name: 'Font',
            ext: 'ttf',
        })).rejects.toThrow('Only assets stored in this browser can be downloaded.');
        expect(mocks.getAsset).not.toHaveBeenCalled();
    });
});
