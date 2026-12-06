import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { AssetProvider, useAssets } from './AssetContext';
import { CardStoreProvider } from './CardStoreProvider';
import { useCardStore } from './cardStoreContext';
import { resetEditorDb } from '../storage/db';
import { getAsset } from '../storage/assetStore';
import { makePngFixture, pngFixtureDataUrl } from '../test/pngTestKit';

vi.mock('../assets/thumbnails', () => ({
    createThumbnail: vi.fn().mockResolvedValue(null),
}));

vi.mock('../assets/assetCompression', () => ({
    compressImageAssets: vi.fn(),
}));

const BLANK_PNG_DATA_URL = pngFixtureDataUrl(makePngFixture());
const GIF_BYTES = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    1, 0, 1, 0,
    0, 0, 0,
    0x3b,
]);

function wrapper({children}) {
    return (
        <CardStoreProvider>
            <AssetProvider>{children}</AssetProvider>
        </CardStoreProvider>
    );
}

function renderAssets() {
    return renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
}

describe('asset ingress hardening', () => {
    beforeEach(async () => {
        localStorage.clear();
        await resetEditorDb();
    });

    test('keeps a text/html data URL as a card entry but never stores it as an asset', async () => {
        const {result} = renderAssets();
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const card = {
            spec: 'chara_card_v3',
            spec_version: '3.0',
            data: {
                name: 'HTML data',
                assets: [{
                    type: 'other',
                    name: 'page',
                    ext: 'html',
                    uri: 'data:text/html;base64,PGI+aGk8L2I+',
                }],
            },
        };

        const ingested = await result.current.assets.ingestCardAssets(card);
        expect(ingested.data.assets[0].uri).toBe('data:text/html;base64,PGI+aGk8L2I+');
        expect(await getAsset(ingested.data.assets[0].uri)).toBeUndefined();
    });

    test('derives a data URL asset extension from magic bytes', async () => {
        const {result} = renderAssets();
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const card = {
            spec: 'chara_card_v3',
            spec_version: '3.0',
            data: {
                name: 'Mislabelled data',
                assets: [{
                    type: 'icon',
                    name: 'main',
                    ext: 'bin',
                    uri: BLANK_PNG_DATA_URL,
                }],
            },
        };

        const ingested = await result.current.assets.ingestCardAssets(card);
        expect(ingested.data.assets[0].ext).toBe('png');
        expect(ingested.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/icon\/images\/main\.png$/);
        expect(await getAsset(ingested.data.assets[0].uri)).toBeTruthy();
    });

    test('rewrites inline references when replace changes the asset URI', async () => {
        const {result} = renderAssets();
        await waitFor(() => expect(result.current.assets).toBeDefined());

        await act(async () => {
            await result.current.assets.addFile(
                new File([makePngFixture()], 'avatar.png', {type: 'image/png'}),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        const uri = result.current.card.cardData.data.assets[0].uri;
        act(() => {
            result.current.card.patchCardData({description: `Portrait: ![a](${uri})`});
        });
        await waitFor(() => expect(result.current.card.cardData.data.description).toContain(uri));

        await act(async () => {
            await result.current.assets.replaceAsset(
                uri,
                new File([GIF_BYTES], 'avatar.png', {type: 'image/png'}),
            );
        });

        await waitFor(() => {
            const asset = result.current.card.cardData.data.assets[0];
            expect(asset.ext).toBe('gif');
            expect(asset.uri).not.toBe(uri);
            expect(result.current.card.cardData.data.description).toContain(asset.uri);
            expect(result.current.card.cardData.data.description).not.toContain(uri);
        });
    });
});
