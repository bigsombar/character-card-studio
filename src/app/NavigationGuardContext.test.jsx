import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { NavigationGuardProvider, useNavigationGuard } from './NavigationGuardContext';

function GuardedView({ proceed }) {
    const { confirmNavigation, registerGuard } = useNavigationGuard();
    const [dirty, setDirty] = useState(true);

    useEffect(() => {
        if (!dirty) return undefined;
        return registerGuard(() => ({
            title: 'Discard unapplied JSON changes?',
            message: 'Unapplied test changes.',
            confirmLabel: 'Discard changes',
            discard: () => setDirty(false),
        }));
    }, [dirty, registerGuard]);

    return (
        <div>
            <span data-testid="dirty">{String(dirty)}</span>
            <button onClick={() => confirmNavigation(proceed)} type="button">Go</button>
        </div>
    );
}

afterEach(cleanup);

describe('NavigationGuardProvider', () => {
    test('blocks navigation, allows cancel, and discards before proceeding on confirm', async () => {
        const proceed = vi.fn();
        render(
            <NavigationGuardProvider>
                <GuardedView proceed={proceed} />
            </NavigationGuardProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Go' }));
        expect(proceed).not.toHaveBeenCalled();
        expect(screen.getByText('Discard unapplied JSON changes?')).toBeInTheDocument();
        expect(screen.getByText('Unapplied test changes.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(proceed).not.toHaveBeenCalled();
        expect(screen.getByTestId('dirty').textContent).toBe('true');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

        fireEvent.click(screen.getByRole('button', { name: 'Go' }));
        fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
        expect(screen.getByTestId('dirty').textContent).toBe('false');
        expect(proceed).toHaveBeenCalledTimes(1);
    });
});
