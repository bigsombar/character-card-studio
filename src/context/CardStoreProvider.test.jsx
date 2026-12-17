import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { CardStoreProvider } from './CardStoreProvider';
import { useCardStore } from './cardStoreContext';
import useDebouncedFieldDraft from '../hooks/useDebouncedFieldDraft';
import { resetEditorDb } from '../storage/db';
import { loadProject } from '../storage/projectStore';

function DraftField() {
    const { cardData, patchCardData, isHydrating } = useCardStore();
    const { draft, handleChange } = useDebouncedFieldDraft({
        value: cardData.data.description,
        delayMs: 300,
        fieldKey: 'description',
        onCommit: (value) => patchCardData({ description: value }),
    });
    if (isHydrating) return null;
    return <textarea aria-label="draft" onChange={handleChange} value={draft} />;
}

async function waitForSavedDescription(expected, timeoutMs = 500) {
    const deadline = Date.now() + timeoutMs;
    let saved;
    while (Date.now() < deadline) {
        saved = await loadProject();
        if (saved?.card?.data?.description === expected) return saved;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return saved;
}

describe('CardStoreProvider unload flushing', () => {
    beforeEach(async () => {
        localStorage.clear();
        await resetEditorDb();
    });

    afterEach(() => {
        delete document.visibilityState;
        cleanup();
    });

    test('commits pending field drafts and saves when the page becomes hidden', async () => {
        render(<CardStoreProvider><DraftField /></CardStoreProvider>);
        const field = await screen.findByLabelText('draft');

        fireEvent.change(field, { target: { value: 'typed just before hiding' } });
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        await act(async () => {
            document.dispatchEvent(new Event('visibilitychange'));
        });

        const saved = await waitForSavedDescription('typed just before hiding');
        expect(saved?.card?.data?.description).toBe('typed just before hiding');
    });

    test('commits pending field drafts and saves on pagehide', async () => {
        render(<CardStoreProvider><DraftField /></CardStoreProvider>);
        const field = await screen.findByLabelText('draft');

        fireEvent.change(field, { target: { value: 'typed just before leaving' } });
        await act(async () => {
            window.dispatchEvent(new Event('pagehide'));
        });

        const saved = await waitForSavedDescription('typed just before leaving');
        expect(saved?.card?.data?.description).toBe('typed just before leaving');
    });
});
