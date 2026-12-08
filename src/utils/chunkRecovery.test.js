import { describe, expect, test } from 'vitest';

import { isStaleChunkError, planRecovery, recoverFromStaleChunk } from './chunkRecovery';

describe('isStaleChunkError', () => {
    test.each([
        ['Failed to fetch dynamically imported module: https://example.test/assets/Lorebook-abc.js'],
        ['error loading dynamically imported module'],
        ['Importing a module script failed.'],
        ['Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/html".'],
        ['ChunkLoadError: Loading chunk 12 failed.'],
        ['Unable to preload CSS for /assets/index-abc.css'],
    ])('recognises the deployment failure %s', (message) => {
        expect(isStaleChunkError(new Error(message))).toBe(true);
        expect(isStaleChunkError(message)).toBe(true);
    });

    test.each([
        ['boom from test'],
        ['The card is not valid CCv3.'],
        [''],
    ])('leaves a regular error alone: %s', (message) => {
        expect(isStaleChunkError(new Error(message))).toBe(false);
    });

    test('handles missing values', () => {
        expect(isStaleChunkError(null)).toBe(false);
        expect(isStaleChunkError(undefined)).toBe(false);
        expect(isStaleChunkError({})).toBe(false);
    });
});

describe('planRecovery', () => {
    const now = 1_700_000_000_000;

    test('reloads on the first failure', () => {
        expect(planRecovery({ label: 'LorebookSection', record: null, now, online: true }))
            .toEqual({ reload: true, reason: 'first-attempt' });
    });

    test('never reloads while offline', () => {
        expect(planRecovery({ label: 'LorebookSection', record: null, now, online: false }))
            .toEqual({ reload: false, reason: 'offline' });
    });

    test('does not reload the same chunk again after a reload did not help', () => {
        const record = { label: 'LorebookSection', at: now - 5 * 60 * 1000 };
        expect(planRecovery({ label: 'LorebookSection', record, now, online: true }))
            .toEqual({ reload: false, reason: 'same-chunk' });
    });

    test('retries the same chunk once the window has passed', () => {
        const record = { label: 'LorebookSection', at: now - 11 * 60 * 1000 };
        expect(planRecovery({ label: 'LorebookSection', record, now, online: true }))
            .toEqual({ reload: true, reason: 'retry' });
    });

    test('cools down between two different chunks', () => {
        const record = { label: 'LorebookSection', at: now - 10_000 };
        expect(planRecovery({ label: 'AssetsSection', record, now, online: true }))
            .toEqual({ reload: false, reason: 'cooldown' });
    });

    test('allows another chunk after the cooldown', () => {
        const record = { label: 'LorebookSection', at: now - 31_000 };
        expect(planRecovery({ label: 'AssetsSection', record, now, online: true }))
            .toEqual({ reload: true, reason: 'retry' });
    });

    test('treats a clock that moved backwards as a first attempt', () => {
        const record = { label: 'LorebookSection', at: now + 60_000 };
        expect(planRecovery({ label: 'LorebookSection', record, now, online: true }))
            .toEqual({ reload: true, reason: 'first-attempt' });
    });
});

describe('recoverFromStaleChunk', () => {
    test('does nothing outside a production build', async () => {
        // Vitest runs with DEV=true, which is exactly the guard that keeps the dev server from
        // reloading on a genuine module error.
        await expect(recoverFromStaleChunk({ label: 'LorebookSection' }))
            .resolves.toEqual({ reloaded: false, reason: 'dev' });
    });
});
