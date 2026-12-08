import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

const { reloadEditor } = vi.hoisted(() => ({ reloadEditor: vi.fn() }));

vi.mock('../../utils/chunkRecovery', () => ({
    UPDATE_REQUIRED_EVENT: 'ccs:update-required',
    reloadEditor,
}));

import UpdateBanner from './UpdateBanner';

describe('UpdateBanner', () => {
    test('stays hidden until a chunk failure needs explaining', () => {
        render(<UpdateBanner />);

        expect(screen.queryByText(/newer version of the editor is available/i)).not.toBeInTheDocument();
    });

    test('explains an unrecoverable deployment and reloads on demand', async () => {
        const user = userEvent.setup();
        render(<UpdateBanner />);

        act(() => {
            window.dispatchEvent(new CustomEvent('ccs:update-required', { detail: { reason: 'same-chunk' } }));
        });

        expect(await screen.findByText(/newer version of the editor is available/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /reload/i }));
        expect(reloadEditor).toHaveBeenCalledTimes(1);
    });

    test('can be dismissed without reloading', async () => {
        const user = userEvent.setup();
        render(<UpdateBanner />);

        act(() => {
            window.dispatchEvent(new CustomEvent('ccs:update-required', { detail: { reason: 'cooldown' } }));
        });

        await screen.findByText(/newer version of the editor is available/i);
        await user.click(screen.getByRole('button', { name: /dismiss/i }));

        await waitFor(() => {
            expect(screen.queryByText(/newer version of the editor is available/i)).not.toBeInTheDocument();
        });
        expect(reloadEditor).not.toHaveBeenCalled();
    });
});
