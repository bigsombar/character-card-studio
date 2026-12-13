import { describe, expect, it } from 'vitest';

import {
    countKeyCollisions,
    customEntryIdExamples,
    detectEntryMode,
    entryTitle,
    estimateTokens,
    hasCustomEntryIds,
    invalidRegexKeys,
    mergeKeys,
    modePatch,
    nextEntryId,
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

    it('detects custom entry ids that are not positional', () => {
        expect(hasCustomEntryIds([{ id: 1 }, { id: 2 }])).toBe(false);
        expect(hasCustomEntryIds([{}, {}])).toBe(false);
        expect(hasCustomEntryIds([{ id: 34 }, { id: 467 }, { id: 5 }])).toBe(true);
        expect(hasCustomEntryIds([{ id: 'court' }, { id: 2 }])).toBe(true);
        expect(hasCustomEntryIds([{ id: 1 }, { id: 1 }])).toBe(true);
        expect(hasCustomEntryIds([])).toBe(false);
    });

    it('lists a few custom ids for the renumber confirmation', () => {
        const entries = [{ id: 34 }, { id: undefined }, { id: 467 }, { id: 5 }, { id: 9 }];
        expect(customEntryIdExamples(entries)).toEqual(['34', '467', '5']);
        expect(customEntryIdExamples(entries, 2)).toEqual(['34', '467']);
        expect(customEntryIdExamples([{ id: undefined }])).toEqual([]);
    });

    it('continues after the highest id, not the last one', () => {
        expect(nextEntryId([{ id: 5 }, { id: 4 }])).toBe(6);
        expect(nextEntryId([{ id: 4 }, { id: 5 }, { id: 4 }])).toBe(6);
        expect(nextEntryId([])).toBe(1);
        expect(nextEntryId([{}, {}])).toBe(1);
        expect(nextEntryId([{ id: 'court' }, { id: 42 }])).toBe(43);
        expect(nextEntryId([{ id: 'a' }])).toBe(1);
        expect(nextEntryId([{ id: '7' }])).toBe(8);
    });
});
