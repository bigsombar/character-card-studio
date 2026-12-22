import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { AssetProvider, useAssets } from './AssetContext';
import { CardStoreProvider } from './CardStoreProvider';
import { useCardStore } from './cardStoreContext';
import { resetEditorDb } from '../storage/db';
import { getAsset, listAssetUris, putAsset } from '../storage/assetStore';
import { compressImageAssets as compressStoredImageAssets } from '../assets/assetCompression';
import { makePngFixture, pngFixtureDataUrl } from '../test/pngTestKit';

const BLANK_PNG_DATA_URL = pngFixtureDataUrl(makePngFixture());

vi.mock('../assets/thumbnails', () => ({
    createThumbnail: vi.fn().mockResolvedValue(null),
}));

vi.mock('../assets/assetCompression', () => ({
    compressImageAssets: vi.fn(),
}));

function wrapper({children}) {
    return (
        <CardStoreProvider>
            <AssetProvider>{children}</AssetProvider>
        </CardStoreProvider>
    );
}

function pngFixtureFile(name = 'avatar.png') {
    return new File([makePngFixture()], name, {type: 'image/png'});
}

describe('AssetProvider', () => {
    beforeEach(async () => {
        localStorage.clear();
        await resetEditorDb();
    });

    test('adds an asset to the card and IndexedDB, then deletes it', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});

        await waitFor(() => expect(result.current.assets).toBeDefined());

        await act(async () => {
            await result.current.assets.addFile(pngFixtureFile(), {type: 'icon', name: 'main', main: true});
        });

        await waitFor(() => {
            expect(result.current.card.cardData.data.assets).toHaveLength(1);
        });

        const asset = result.current.card.cardData.data.assets[0];
        expect(asset).toMatchObject({type: 'icon', name: 'main', ext: 'png'});
        expect(asset.uri).toMatch(/^embeded:\/\/assets\/icon\/images\/main/);
        expect(await getAsset(asset.uri)).toBeTruthy();

        await act(async () => {
            await result.current.assets.deleteAsset(asset.uri);
        });

        await waitFor(() => {
            expect(result.current.card.cardData.data.assets ?? []).toHaveLength(0);
        });
        expect(await getAsset(asset.uri)).toBeUndefined();
    });

    test('ingests data URL assets into IndexedDB', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const card = {
            spec: 'chara_card_v3',
            spec_version: '3.0',
            data: {
                name: 'Data URL',
                assets: [{
                    type: 'icon',
                    name: 'main',
                    ext: 'png',
                    uri: BLANK_PNG_DATA_URL,
                }],
            },
        };

        const ingested = await result.current.assets.ingestCardAssets(card);
        expect(ingested.data.assets[0].uri).toMatch(/^embeded:\/\//);
        expect(await getAsset(ingested.data.assets[0].uri)).toBeTruthy();
    });

    test('compresses image assets and refreshes asset URLs only when something changed', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        await act(async () => {
            await result.current.assets.addFile(pngFixtureFile(), {type: 'icon', name: 'main', main: true});
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        const assets = result.current.card.cardData.data.assets;
        const versionBefore = result.current.assets.assetVersion;

        compressStoredImageAssets.mockResolvedValue({
            failed: [],
            resized: [{ name: 'avatar', uri: assets[0].uri }],
            savedBytes: 128,
            skipped: [],
            total: 1,
        });

        let summary;
        await act(async () => {
            summary = await result.current.assets.compressImageAssets(1, {onProgress: vi.fn()});
        });

        expect(compressStoredImageAssets).toHaveBeenCalledWith(assets, 1, expect.any(Object));
        expect(summary.resized).toHaveLength(1);
        await waitFor(() => expect(result.current.assets.assetVersion).toBe(versionBefore + 1));

        compressStoredImageAssets.mockResolvedValue({
            failed: [],
            resized: [],
            savedBytes: 0,
            skipped: [{name: 'avatar', reason: 'small', uri: assets[0].uri}],
            total: 1,
        });

        await act(async () => {
            summary = await result.current.assets.compressImageAssets(0.5);
        });

        expect(summary.resized).toHaveLength(0);
        expect(result.current.assets.assetVersion).toBe(versionBefore + 1);
    });

    test('removes orphaned blobs without touching referenced assets', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        await act(async () => {
            await result.current.assets.addFile(pngFixtureFile('kept.png'), {type: 'icon', name: 'main', main: true});
        });

        const kept = result.current.card.cardData.data.assets[0];
        const orphanUri = 'embeded://assets/x_audio/audio/orphan.mp3';
        await putAsset({
            uri: orphanUri,
            blob: new Blob([new Uint8Array([1, 2, 3])], {type: 'audio/mpeg'}),
            mime: 'audio/mpeg',
            size: 3,
            ext: 'mp3',
            mediaKind: 'audio',
            name: 'orphan',
        });

        let removed;
        await act(async () => {
            removed = await result.current.assets.cleanOrphanAssets();
        });

        expect(removed).toContain(orphanUri);
        expect(await getAsset(orphanUri)).toBeUndefined();
        expect(await getAsset(kept.uri)).toBeTruthy();
    });

    test('stores a PNG portrait as a main icon when the card has no assets', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const card = {spec: 'chara_card_v3', spec_version: '3.0', data: {name: 'PNG Portrait'}};
        let next;
        await act(async () => {
            next = await result.current.assets.ensureMainIcon(card, pngFixtureFile('card-portrait.png'));
        });

        expect(next.data.assets).toHaveLength(1);
        expect(next.data.assets[0]).toMatchObject({type: 'icon', name: 'main', ext: 'png'});
        expect(next.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/icon\/images\/main/);
        expect(await getAsset(next.data.assets[0].uri)).toBeTruthy();

        let unchanged;
        await act(async () => {
            unchanged = await result.current.assets.ensureMainIcon(next, pngFixtureFile('second.png'));
        });
        expect(unchanged.data.assets).toHaveLength(1);
    });

    test('validates the whole batch before writing any blob', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const good = pngFixtureFile('good.png');
        const broken = new File(['not an image'], 'broken.png', {type: 'image/png'});
        let error;
        await act(async () => {
            try {
                await result.current.assets.addFiles(
                    [good, broken],
                    [{type: 'icon', name: 'good'}, {type: 'other', name: 'broken'}],
                );
            } catch (caught) {
                error = caught;
            }
        });

        expect(error?.message).toMatch(/broken\.png/);
        expect(await listAssetUris()).toEqual([]);
        expect(result.current.card.cardData.data.assets ?? []).toHaveLength(0);
    });

    test('rejects local images above the decode limits', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const huge = new File(
            [makePngFixture({width: 9000, height: 9000})],
            'huge.png',
            {type: 'image/png'},
        );
        let error;
        await act(async () => {
            try {
                await result.current.assets.addFile(huge, {type: 'icon', name: 'main', main: true});
            } catch (caught) {
                error = caught;
            }
        });

        expect(error?.message).toMatch(/Image is too large/);
        expect(result.current.card.cardData.data.assets ?? []).toHaveLength(0);
    });

    test('rejects replacing an asset with an oversized image', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let icon;
        await act(async () => {
            icon = await result.current.assets.addFile(
                pngFixtureFile('main.png'),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        const huge = new File(
            [makePngFixture({width: 9000, height: 9000})],
            'huge.png',
            {type: 'image/png'},
        );
        await expect(
            result.current.assets.replaceAsset(icon.uri, huge),
        ).rejects.toThrow('Image is too large');
    });

    test('clears text references when deleting an asset', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let asset;
        await act(async () => {
            asset = await result.current.assets.addFile(
                pngFixtureFile('scene.png'),
                {type: 'emotion', name: 'scene'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        await act(async () => {
            result.current.card.patchCardData({
                description: `Scene: ![Scene](${asset.uri})`,
                character_book: {
                    entries: [{name: 'Lore', content: `<audio src="${asset.uri}"></audio>Text ${asset.uri}`}],
                },
            });
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.description).toContain(asset.uri);
        });

        await act(async () => {
            await result.current.assets.deleteAsset(asset.uri);
        });

        await waitFor(() => {
            expect(result.current.card.cardData.data.assets ?? []).toHaveLength(0);
        });
        expect(result.current.card.cardData.data.description).toBe('Scene:');
        expect(result.current.card.cardData.data.character_book.entries[0].content).toBe('Text');
    });

    test('rejects replacing an image asset with audio content', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let icon;
        await act(async () => {
            icon = await result.current.assets.addFile(
                pngFixtureFile('main.png'),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        const wav = new File(
            [new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45])],
            'voice.wav',
            {type: 'audio/wav'},
        );

        await expect(
            result.current.assets.replaceAsset(icon.uri, wav),
        ).rejects.toThrow('expects image content');

        expect(result.current.card.cardData.data.assets[0]).toMatchObject({
            type: 'icon',
            ext: 'png',
            uri: icon.uri,
        });
        expect((await getAsset(icon.uri)).ext).toBe('png');
    });

    test('changes a local asset type, moves the blob and rewrites card references', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let asset;
        await act(async () => {
            asset = await result.current.assets.addFile(
                pngFixtureFile('scene.png'),
                {type: 'other', name: 'scene'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        await act(async () => {
            result.current.card.patchCardData({description: `Scene: ![bg](${asset.uri})`});
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.description).toContain(asset.uri);
        });

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.changeAssetType(asset.uri, 'emotion');
        });

        expect(nextUri).toBe('embeded://assets/emotion/images/scene.png');
        expect(result.current.card.cardData.data.assets[0]).toMatchObject({
            type: 'emotion',
            name: 'scene',
            ext: 'png',
            uri: nextUri,
        });
        expect(result.current.card.cardData.data.description).toBe(`Scene: ![bg](${nextUri})`);
        expect(await getAsset(asset.uri)).toBeUndefined();
        expect(await getAsset(nextUri)).toBeTruthy();
    });

    test('blocks changing the only main icon and promotes another icon when allowed', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let mainIcon;
        await act(async () => {
            mainIcon = await result.current.assets.addFile(
                pngFixtureFile('main.png'),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        await expect(
            result.current.assets.changeAssetType(mainIcon.uri, 'background'),
        ).rejects.toThrow('Add another icon');

        await act(async () => {
            await result.current.assets.addFile(
                pngFixtureFile('alternate.png'),
                {type: 'icon', name: 'alternate'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(2));

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.changeAssetType(mainIcon.uri, 'background');
        });

        const assets = result.current.card.cardData.data.assets;
        expect(assets.find((item) => item.uri === nextUri)).toMatchObject({
            type: 'background',
            name: 'main',
        });
        expect(assets.some((item) => item.type === 'icon' && item.name === 'main')).toBe(true);
    });

    test('demotes the old main icon to a unique name when icon-alt is already taken', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let mainIcon;
        let altIcon;
        let thirdIcon;
        await act(async () => {
            mainIcon = await result.current.assets.addFile(
                pngFixtureFile('main.png'),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));
        await act(async () => {
            altIcon = await result.current.assets.addFile(
                pngFixtureFile('alt.png'),
                {type: 'icon', name: 'icon-alt'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(2));
        await act(async () => {
            thirdIcon = await result.current.assets.addFile(
                pngFixtureFile('third.png'),
                {type: 'icon', name: 'third'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(3));

        await act(async () => {
            result.current.assets.setMain(thirdIcon.uri);
        });
        await waitFor(() => {
            const assets = result.current.card.cardData.data.assets;
            expect(assets.find((item) => item.uri === thirdIcon.uri)).toMatchObject({name: 'main'});
        });

        const assets = result.current.card.cardData.data.assets;
        expect(assets.find((item) => item.uri === mainIcon.uri)).toMatchObject({name: 'icon-alt-2'});
        expect(assets.find((item) => item.uri === altIcon.uri)).toMatchObject({name: 'icon-alt'});
        expect(assets.find((item) => item.uri === thirdIcon.uri)).toMatchObject({name: 'main'});
        expect(new Set(assets.map((item) => item.name.toLowerCase())).size).toBe(assets.length);

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.renameAsset(mainIcon.uri, 'portrait-old');
        });
        expect(nextUri).toBe('embeded://assets/icon/images/portrait-old.png');
        expect(await getAsset(mainIcon.uri)).toBeUndefined();
        expect(await getAsset(nextUri)).toBeTruthy();
    });

    test('rejects type changes for non-embedded assets', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const uri = 'https://example.com/scene.png';
        await act(async () => {
            result.current.card.setCardData({
                spec: 'chara_card_v3',
                spec_version: '3.0',
                data: {
                    name: 'Remote',
                    assets: [{type: 'other', name: 'scene', ext: 'png', uri}],
                },
            });
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.assets[0].uri).toBe(uri);
        });

        await expect(
            result.current.assets.changeAssetType(uri, 'background'),
        ).rejects.toThrow('Only local embedded assets');
    });

    test('renames a local asset, moves the blob and rewrites card references', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let asset;
        await act(async () => {
            asset = await result.current.assets.addFile(
                pngFixtureFile('scene.png'),
                {type: 'emotion', name: 'scene'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        await act(async () => {
            result.current.card.patchCardData({description: `Scene: ![bg](${asset.uri})`});
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.description).toContain(asset.uri);
        });

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.renameAsset(asset.uri, 'friendly');
        });

        expect(nextUri).toBe('embeded://assets/emotion/images/friendly.png');
        expect(result.current.card.cardData.data.assets[0]).toMatchObject({
            type: 'emotion',
            name: 'friendly',
            ext: 'png',
            uri: nextUri,
        });
        expect(result.current.card.cardData.data.description).toBe(`Scene: ![bg](${nextUri})`);
        expect(await getAsset(asset.uri)).toBeUndefined();
        expect(await getAsset(nextUri)).toBeTruthy();
    });

    test('blocks renaming the only main icon and promotes another icon when allowed', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let mainIcon;
        await act(async () => {
            mainIcon = await result.current.assets.addFile(
                pngFixtureFile('main.png'),
                {type: 'icon', name: 'main', main: true},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        await expect(
            result.current.assets.renameAsset(mainIcon.uri, 'portrait'),
        ).rejects.toThrow('Add another icon');

        await act(async () => {
            await result.current.assets.addFile(
                pngFixtureFile('alternate.png'),
                {type: 'icon', name: 'alternate'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(2));

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.renameAsset(mainIcon.uri, 'portrait');
        });
        expect(nextUri).toBe('embeded://assets/icon/images/portrait.png');

        const assets = result.current.card.cardData.data.assets;
        expect(assets.find((item) => item.name === 'portrait')).toMatchObject({
            type: 'icon',
            ext: 'png',
        });
        expect(assets.find((item) => item.name === 'main')).toMatchObject({name: 'main'});
        expect(assets.find((item) => item.name === 'main').uri).not.toBe(mainIcon.uri);
    });

    test('rejects renaming non-embedded assets, empty names and duplicates', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const remoteUri = 'https://example.com/scene.png';
        await act(async () => {
            result.current.card.setCardData({
                spec: 'chara_card_v3',
                spec_version: '3.0',
                data: {
                    name: 'Remote',
                    assets: [{type: 'other', name: 'scene', ext: 'png', uri: remoteUri}],
                },
            });
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.assets[0].uri).toBe(remoteUri);
        });

        await expect(
            result.current.assets.renameAsset(remoteUri, 'friendly'),
        ).rejects.toThrow('Only local embedded assets');

        let happy;
        await act(async () => {
            happy = await result.current.assets.addFile(
                pngFixtureFile('happy.png'),
                {type: 'emotion', name: 'happy'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(2));

        await act(async () => {
            await result.current.assets.addFile(
                pngFixtureFile('sad.png'),
                {type: 'emotion', name: 'sad'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(3));

        await expect(
            result.current.assets.renameAsset(happy.uri, '   '),
        ).rejects.toThrow('Enter a name');
        await expect(
            result.current.assets.renameAsset(happy.uri, 'sad'),
        ).rejects.toThrow('already named');
    });

    test('keeps the stored record when a rename does not change the file slug', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        let asset;
        await act(async () => {
            asset = await result.current.assets.addFile(
                pngFixtureFile('scene.png'),
                {type: 'emotion', name: 'scene'},
            );
        });
        await waitFor(() => expect(result.current.card.cardData.data.assets).toHaveLength(1));

        let nextUri;
        await act(async () => {
            nextUri = await result.current.assets.renameAsset(asset.uri, 'Scene');
        });

        expect(nextUri).toBe(asset.uri);
        expect(result.current.card.cardData.data.assets[0]).toMatchObject({
            name: 'Scene',
            uri: asset.uri,
        });
        expect(await getAsset(asset.uri)).toBeTruthy();

        await act(async () => {
            nextUri = await result.current.assets.renameAsset(asset.uri, 'scene.webp');
        });

        expect(nextUri).toBe(asset.uri);
        expect(result.current.card.cardData.data.assets[0]).toMatchObject({
            name: 'scene.webp',
            uri: asset.uri,
        });
        expect(await getAsset(asset.uri)).toBeTruthy();
    });

    test('rejects renaming when the stored file is missing', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const uri = 'embeded://assets/emotion/images/lost.png';
        await act(async () => {
            result.current.card.setCardData({
                spec: 'chara_card_v3',
                spec_version: '3.0',
                data: {
                    name: 'Missing blob',
                    assets: [{type: 'emotion', name: 'lost', ext: 'png', uri}],
                },
            });
        });
        await waitFor(() => {
            expect(result.current.card.cardData.data.assets[0].uri).toBe(uri);
        });

        await expect(
            result.current.assets.renameAsset(uri, 'found'),
        ).rejects.toThrow('stored file is missing');
    });

    test('replaces a ccdefault main icon with the PNG image on import', async () => {
        const {result} = renderHook(() => ({card: useCardStore(), assets: useAssets()}), {wrapper});
        await waitFor(() => expect(result.current.assets).toBeDefined());

        const card = {
            spec: 'chara_card_v3',
            spec_version: '3.0',
            data: {
                name: 'PNG Default',
                assets: [{type: 'icon', name: 'main', ext: 'png', uri: 'ccdefault:', custom: 'kept'}],
            },
        };
        let next;
        await act(async () => {
            next = await result.current.assets.ensureMainIcon(card, pngFixtureFile('card-portrait.png'), {replace: true});
        });

        expect(next.data.assets).toHaveLength(1);
        expect(next.data.assets[0]).toMatchObject({
            type: 'icon',
            name: 'main',
            ext: 'png',
            custom: 'kept',
        });
        expect(next.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/icon\/images\/main/);
        expect(await getAsset(next.data.assets[0].uri)).toBeTruthy();
    });
});
