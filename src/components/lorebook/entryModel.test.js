import { describe, expect, it } from 'vitest';

import {
    countKeyCollisions,
    detectEntryMode,
    entryTitle,
    estimateTokens,
    invalidRegexKeys,
    mergeKeys,
    modePatch,
    splitKeyInput,
} from './entryModel';

describe('entryModel', () => {
    it('derives a title without requiring the name field', () => {
        expect(entryTitle({ name: 'Court' })).toBe('Court');
        expect(entryTitle({ name: '', comment: 'Comment' })).toBe('Comment');
        expect(entryTitle({ keys: ['ashfall', 'the mines', 'third'] })).toBe('ashfall · the mines');
        expect(entryTitle({ content: 'Long content that should be trimmed for the outline' }))
            .toBe('Long content that should be trimmed for th…');
        expect(entryTitle({}, 2)).toBe('Entry 3');
    });

    it('detects presets and preserves custom flag combinations', () => {
        expect(detectEntryMode({})).toBe('keys');
        expect(detectEntryMode({ constant: false, use_regex: false })).toBe('keys');
        expect(detectEntryMode({ constant: true })).toBe('always');
        expect(detectEntryMode({ use_regex: true })).toBe('regex');
        expect(detectEntryMode({ constant: true, use_regex: true })).toBe('custom');
    });

    it('maps mode presets to raw CCv3 flags', () => {
        expect(modePatch('keys')).toEqual({ constant: false, use_regex: false });
        expect(modePatch('always')).toEqual({ constant: true, use_regex: false });
        expect(modePatch('regex')).toEqual({ constant: false, use_regex: true });
        expect(modePatch('custom')).toBeNull();
    });

    it('splits keyword input on commas and newlines but keeps regex commas', () => {
        expect(splitKeyInput('one, two\nthree; four')).toEqual(['one', 'two', 'three', 'four']);
        expect(splitKeyInput('^a{1,3}$\n^b$', { regex: true })).toEqual(['^a{1,3}$', '^b$']);
    });

    it('merges keys without duplicates and without mutating the existing array', () => {
        const existing = ['Court', 'court'];
        const merged = mergeKeys(existing, ['law', ' Law ', 'verdict']);
        expect(merged).toEqual(['Court', 'law', 'verdict']);
        expect(existing).toEqual(['Court', 'court']);
        expect(mergeKeys(['^A$'], ['^a$'], { regex: true })).toEqual(['^A$', '^a$']);
    });

    it('flags invalid regex keys without throwing', () => {
        expect(invalidRegexKeys(['^a$', '([', 'b'])).toEqual(['([']);
    });

    it('estimates tokens conservatively', () => {
        expect(estimateTokens('')).toBe(0);
        expect(estimateTokens('four')).toBe(1);
        expect(estimateTokens('a'.repeat(9))).toBe(3);
    });

    it('counts shared primary keys across other entries', () => {
        const first = { keys: ['court', 'law'] };
        const second = { keys: ['Court'] };
        const third = { keys: ['mine'] };
        expect(countKeyCollisions([first, second, third], first)).toBe(1);
        expect(countKeyCollisions([first, second], { keys: [] })).toBe(0);
    });
});
