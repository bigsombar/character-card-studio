import { useCallback, useMemo } from 'react';

import { useCardStore } from '../../context/cardStoreContext';

export const SUGGESTED_LANGUAGE_CODES = Object.freeze([
    'en', 'ru', 'ja', 'zh', 'de', 'fr', 'es', 'pt', 'ko',
]);

const LANGUAGE_CODE_PATTERN = /^[a-z]{2}$/;

/**
 * Normalizes and validates an ISO 639-1 language code for `creator_notes_multilingual`.
 * Returns the normalized code and a user-facing error string when the value cannot be saved.
 */
export function validateLanguageCode(rawCode, { existingCodes = [], originalCode = null } = {}) {
    const code = String(rawCode ?? '').trim().toLowerCase();
    if (!LANGUAGE_CODE_PATTERN.test(code)) {
        return { code, error: 'Use a two-letter ISO 639-1 code, for example "ru".' };
    }
    if (code !== originalCode && existingCodes.includes(code)) {
        return {
            code,
            error: originalCode === null
                ? 'That language is already in the list.'
                : 'Another language already uses that code.',
        };
    }
    return { code, error: null };
}

export function nextSuggestedLanguageCode(notes) {
    const current = notes && typeof notes === 'object' ? notes : {};
    return SUGGESTED_LANGUAGE_CODES.find((code) => !Object.hasOwn(current, code)) ?? '';
}

export function applyLanguageNote(notes, { originalCode = null, code, text }) {
    const next = { ...(notes && typeof notes === 'object' ? notes : {}) };
    if (originalCode !== null && originalCode !== code) delete next[originalCode];
    next[code] = text;
    return next;
}

export function removeLanguageNote(notes, code) {
    const next = { ...(notes && typeof notes === 'object' ? notes : {}) };
    delete next[code];
    return next;
}

export function compactLanguageNotes(notes) {
    return Object.keys(notes ?? {}).length > 0 ? notes : undefined;
}

/**
 * Shared `creator_notes_multilingual` state and rules for both editor shells.
 * Language code changes must be validated before committing; text edits can commit immediately.
 */
export default function useMultilingualNotes() {
    const { cardData, patchCardData } = useCardStore();
    const rawNotes = cardData?.data?.creator_notes_multilingual;
    const notes = useMemo(() => (
        rawNotes && typeof rawNotes === 'object' ? rawNotes : {}
    ), [rawNotes]);
    const rows = useMemo(() => Object.entries(notes), [notes]);

    const commit = useCallback((nextNotes) => {
        patchCardData({ creator_notes_multilingual: compactLanguageNotes(nextNotes) });
    }, [patchCardData]);

    const saveLanguage = useCallback(({ originalCode = null, code, text }) => {
        const result = validateLanguageCode(code, {
            existingCodes: Object.keys(notes),
            originalCode,
        });
        if (result.error) return result.error;
        if (originalCode === result.code && notes[result.code] === text) return null;
        commit(applyLanguageNote(notes, { originalCode, code: result.code, text }));
        return null;
    }, [commit, notes]);

    const updateText = useCallback((code, text) => {
        if (notes[code] === text) return;
        commit(applyLanguageNote(notes, { originalCode: code, code, text }));
    }, [commit, notes]);

    const removeLanguage = useCallback((code) => {
        commit(removeLanguageNote(notes, code));
    }, [commit, notes]);

    const addSuggestedLanguage = useCallback(() => {
        const code = nextSuggestedLanguageCode(notes);
        if (!code) return null;
        commit(applyLanguageNote(notes, { code, text: '' }));
        return code;
    }, [commit, notes]);

    const nextSuggestedCode = useCallback(() => nextSuggestedLanguageCode(notes), [notes]);

    return {
        addSuggestedLanguage,
        nextSuggestedCode,
        notes,
        removeLanguage,
        rows,
        saveLanguage,
        updateText,
    };
}
