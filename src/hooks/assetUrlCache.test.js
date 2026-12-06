import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
    cachedUrl,
    ensureUrl,
    fetchAsset,
    peekAsset,
    pruneAssetCache,
    releaseEntry,
    resetAssetCache,
    retainEntry,
    storeUrl,
} from './assetUrlCache';

let revoked;

beforeEach(() => {
    vi.useFakeTimers();
    revoked = 0;
    let id = 0;
    vi.stubGlobal('URL', {
        ...URL,
        createObjectURL: () => `blob:test/${++id}`,
        revokeObjectURL: () => { revoked += 1; },
    });
    resetAssetCache();
});

afterEach(() => {
    resetAssetCache();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('asset URL cache', () => {
    test('reuses a stored URL for the same asset and variant', () => {
        storeUrl(1, 'embeded://icon/main.png', 'f', 'blob:one', 1000);

        const entry = peekAsset(1, 'embeded://icon/main.png');
        expect(cachedUrl(entry, 'f')).toBe('blob:one');
        expect(cachedUrl(entry, 't')).toBeNull();
    });

    test('keeps variants apart', () => {
        storeUrl(1, 'embeded://icon/main.png', 'f', 'blob:full', 1000);
        storeUrl(1, 'embeded://icon/main.png', 't', 'blob:thumb', 20);

        const entry = peekAsset(1, 'embeded://icon/main.png');
        expect(cachedUrl(entry, 'f')).toBe('blob:full');
        expect(cachedUrl(entry, 't')).toBe('blob:thumb');
    });

    test('prunes only entries from older versions that nothing retains', () => {
        storeUrl(1, 'embeded://icon/a.png', 'f', 'blob:old-a', 10);
        storeUrl(1, 'embeded://icon/b.png', 'f', 'blob:old-b', 10);
        const retained = peekAsset(1, 'embeded://icon/b.png');
        retainEntry(retained);

        pruneAssetCache(2);
        vi.advanceTimersByTime(30_000);

        expect(peekAsset(1, 'embeded://icon/a.png')).toBeNull();
        expect(peekAsset(1, 'embeded://icon/b.png')).not.toBeNull();
        expect(revoked).toBe(1);

        releaseEntry(retained);
        pruneAssetCache(2);
        vi.advanceTimersByTime(30_000);
        expect(peekAsset(1, 'embeded://icon/b.png')).toBeNull();
        expect(revoked).toBe(2);
    });

    test('creates one URL when two mounts race for the same variant', () => {
        const create = vi.fn(() => 'blob:shared');
        const blob = { size: 32 };

        const first = ensureUrl(1, 'embeded://icon/main.png', 'f', blob, create);
        const second = ensureUrl(1, 'embeded://icon/main.png', 'f', blob, create);

        expect(create).toHaveBeenCalledTimes(1);
        expect(first.created).toBe(true);
        expect(second.created).toBe(false);
        expect(second.url).toBe('blob:shared');
    });

    test('evicts the least recently used unreferenced URL past the cap', () => {
        for (let index = 0; index < 97; index += 1) {
            storeUrl(1, `embeded://icon/${index}.png`, 'f', `blob:${index}`, 1);
        }

        expect(peekAsset(1, 'embeded://icon/0.png')).toBeNull();
        vi.advanceTimersByTime(30_000);
        expect(revoked).toBe(1);
        expect(peekAsset(1, 'embeded://icon/96.png')).not.toBeNull();
    });

    test('does not evict an entry that is still retained', () => {
        storeUrl(1, 'embeded://icon/pinned.png', 'f', 'blob:pinned', 1);
        retainEntry(peekAsset(1, 'embeded://icon/pinned.png'));

        for (let index = 0; index < 96; index += 1) {
            storeUrl(1, `embeded://icon/${index}.png`, 'f', `blob:${index}`, 1);
        }

        expect(peekAsset(1, 'embeded://icon/pinned.png')).not.toBeNull();
    });

    test('reads an asset once when several components mount together', async () => {
        const fetcher = vi.fn(async () => ({
            size: 12,
            mime: 'image/png',
            ext: 'png',
            mediaKind: 'image',
            name: 'main',
            blob: {},
            thumb: {},
        }));

        const [first, second] = await Promise.all([
            fetchAsset(3, 'embeded://icon/main.png', fetcher),
            fetchAsset(3, 'embeded://icon/main.png', fetcher),
        ]);

        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(first).toBe(second);
        expect(peekAsset(3, 'embeded://icon/main.png').meta.size).toBe(12);
    });
});
