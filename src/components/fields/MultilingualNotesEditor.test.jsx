import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
    notes: {},
    patchCardData: vi.fn(),
}));

vi.mock('../../context/cardStoreContext', () => ({
    useCardStore: () => ({
        cardData: { data: { creator_notes_multilingual: store.notes } },
        patchCardData: store.patchCardData,
    }),
}));

import MultilingualNotesEditor from './MultilingualNotesEditor';

describe('MultilingualNotesEditor', () => {
    beforeEach(() => {
        store.notes = {};
        store.patchCardData.mockReset();
    });

    afterEach(() => {
        store.notes = {};
    });

    it('adds the first unused suggested language with a valid code', () => {
        render(<MultilingualNotesEditor />);

        fireEvent.click(screen.getByRole('button', { name: /Add language/ }));

        expect(store.patchCardData).toHaveBeenCalledWith({
            creator_notes_multilingual: { en: '' },
        });
    });

    it('does not save one-letter or empty code drafts on change or blur', () => {
        store.notes = { en: 'English notes' };
        render(<MultilingualNotesEditor />);
        const input = screen.getByLabelText('Language code for en');

        fireEvent.change(input, { target: { value: 'r' } });
        expect(store.patchCardData).not.toHaveBeenCalled();

        fireEvent.blur(input);
        expect(store.patchCardData).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent('Use a two-letter ISO 639-1 code, for example "ru".');
    });

    it('renames a language only after a valid blur or Enter', () => {
        store.notes = { en: 'English notes' };
        render(<MultilingualNotesEditor />);
        const input = screen.getByLabelText('Language code for en');

        fireEvent.change(input, { target: { value: 'ru' } });
        expect(store.patchCardData).not.toHaveBeenCalled();
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(store.patchCardData).toHaveBeenCalledWith({
            creator_notes_multilingual: { ru: 'English notes' },
        });

        store.patchCardData.mockReset();
        fireEvent.change(input, { target: { value: 'de' } });
        fireEvent.blur(input);
        expect(store.patchCardData).toHaveBeenCalledWith({
            creator_notes_multilingual: { de: 'English notes' },
        });
    });

    it('rejects a duplicate renamed code and keeps the draft visible with an error', () => {
        store.notes = { en: 'English notes', ru: 'Russian notes' };
        render(<MultilingualNotesEditor />);
        const input = screen.getByLabelText('Language code for en');

        fireEvent.change(input, { target: { value: 'ru' } });
        fireEvent.blur(input);

        expect(store.patchCardData).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent('Another language already uses that code.');
        expect(input).toHaveValue('ru');
    });

    it('resets an invalid draft on Escape without touching the card', () => {
        store.notes = { en: 'English notes' };
        render(<MultilingualNotesEditor />);
        const input = screen.getByLabelText('Language code for en');

        fireEvent.change(input, { target: { value: 'r' } });
        fireEvent.keyDown(input, { key: 'Escape' });

        expect(input).toHaveValue('en');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(store.patchCardData).not.toHaveBeenCalled();
    });

    it('still commits text edits immediately', () => {
        store.notes = { en: 'English notes' };
        render(<MultilingualNotesEditor />);

        fireEvent.change(screen.getByLabelText('Creator notes in en'), {
            target: { value: 'Updated notes' },
        });

        expect(store.patchCardData).toHaveBeenCalledWith({
            creator_notes_multilingual: { en: 'Updated notes' },
        });
    });

    it('opens a local draft instead of saving an empty key when every suggested code is used', () => {
        store.notes = {
            en: '', ru: '', ja: '', zh: '', de: '', fr: '', es: '', pt: '', ko: '',
        };
        render(<MultilingualNotesEditor />);

        fireEvent.click(screen.getByRole('button', { name: /Add language/ }));
        expect(store.patchCardData).not.toHaveBeenCalled();

        const codeInput = screen.getByLabelText('Language code for new translation');
        fireEvent.change(codeInput, { target: { value: 'it' } });
        fireEvent.change(screen.getByLabelText('Creator notes in new language'), {
            target: { value: 'Note italiane' },
        });
        fireEvent.blur(codeInput);

        expect(store.patchCardData).toHaveBeenCalledWith({
            creator_notes_multilingual: {
                ...store.notes,
                it: 'Note italiane',
            },
        });
    });
});
