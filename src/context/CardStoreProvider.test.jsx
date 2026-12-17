import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { CardStoreProvider } from './CardStoreProvider';
import { useCardStore } from './cardStoreContext';
import useDebouncedFieldDraft from '../hooks/useDebouncedFieldDraft';
import { resetEditorDb } from '../storage/db';
import { loadProject, saveProject } from '../storage/projectStore';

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

    test('pauses autosave on an unreadable stored project until recovery is resolved', async () => {
        const brokenCard = {
            spec: 'chara_card_v3',
            spec_version: '3.0',
            data: { name: 42 },
        };
        await saveProject(brokenCard);

        function RecoveryProbe() {
            const { isHydrating, recovery, resolveRecovery } = useCardStore();
            if (isHydrating) return null;
            if (!recovery) return <span data-testid="recovered">resolved</span>;
            return (
                <div>
                    <span data-testid="recovery-error">{recovery.error}</span>
                    <span data-testid="recovery-json">{recovery.rawJson}</span>
                    <button onClick={resolveRecovery} type="button">Resolve</button>
                </div>
            );
        }

        render(<CardStoreProvider><RecoveryProbe /></CardStoreProvider>);
        const button = await screen.findByRole('button', { name: 'Resolve' });
        expect(screen.getByTestId('recovery-error').textContent).toMatch(/name/i);
        expect(screen.getByTestId('recovery-json').textContent).toContain('"name": 42');

        // Unload hooks must not overwrite the damaged record while recovery is pending.
        await act(async () => {
            window.dispatchEvent(new Event('pagehide'));
        });
        await new Promise((resolve) => setTimeout(resolve, 30));
        expect((await loadProject())?.card?.data?.name).toBe(42);

        fireEvent.click(button);
        expect(await screen.findByTestId('recovered')).toBeInTheDocument();

        let saved;
        const deadline = Date.now() + 1800;
        while (Date.now() < deadline) {
            saved = await loadProject();
            if (saved?.card?.data?.name !== 42) break;
            await new Promise((resolve) => setTimeout(resolve, 30));
        }
        expect(saved?.card?.data?.name).not.toBe(42);
    });
});
