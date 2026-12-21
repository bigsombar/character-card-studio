import { describe, expect, it } from 'vitest';

import {
    applyLanguageNote,
    compactLanguageNotes,
    nextSuggestedLanguageCode,
    removeLanguageNote,
    validateLanguageCode,
} from './useMultilingualNotes';

describe('multilingual notes helpers', () => {
    it('accepts two-letter ISO 639-1 codes and normalizes case and whitespace', () => {
        expect(validateLanguageCode(' RU ')).toEqual({ code: 'ru', error: null });
        expect(validateLanguageCode('ja')).toEqual({ code: 'ja', error: null });
    });

    it('rejects empty, short, long and regional codes', () => {
        for (const value of ['', 'r', 'ru-RU', 'en-US', 'ruu', '12']) {
            const result = validateLanguageCode(value);
            expect(result.error).toBe('Use a two-letter ISO 639-1 code, for example "ru".');
        }
    });

    it('rejects duplicate codes differently for new and renamed languages', () => {
        expect(validateLanguageCode('en', { existingCodes: ['en'], originalCode: null }).error)
            .toBe('That language is already in the list.');
        expect(validateLanguageCode('ru', { existingCodes: ['en', 'ru'], originalCode: 'en' }).error)
            .toBe('Another language already uses that code.');
        expect(validateLanguageCode('en', { existingCodes: ['en'], originalCode: 'en' }).error).toBeNull();
    });

    it('suggests the first unused code and returns empty when all suggestions are used', () => {
        expect(nextSuggestedLanguageCode(undefined)).toBe('en');
        expect(nextSuggestedLanguageCode({ en: '', ru: '' })).toBe('ja');
        expect(nextSuggestedLanguageCode({
            en: '', ru: '', ja: '', zh: '', de: '', fr: '', es: '', pt: '', ko: '',
        })).toBe('');
    });

    it('renames without losing text, removes entries, and compacts an empty map to undefined', () => {
        const original = { en: 'English', ru: 'Russian' };
        expect(applyLanguageNote(original, { originalCode: 'en', code: 'de', text: 'English' }))
            .toEqual({ de: 'English', ru: 'Russian' });
        expect(original).toEqual({ en: 'English', ru: 'Russian' });
        expect(applyLanguageNote(original, { code: 'fr', text: 'French' }))
            .toEqual({ en: 'English', ru: 'Russian', fr: 'French' });
        expect(removeLanguageNote(original, 'en')).toEqual({ ru: 'Russian' });
        expect(compactLanguageNotes({})).toBeUndefined();
        expect(compactLanguageNotes(original)).toBe(original);
    });
});
