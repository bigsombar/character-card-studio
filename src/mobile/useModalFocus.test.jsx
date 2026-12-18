import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';

import useModalFocus from './useModalFocus';

function Harness() {
    const [open, setOpen] = useState(false);
    const dialogRef = useRef(null);
    useModalFocus(dialogRef, { active: open });
    return (
        <div>
            <button onClick={() => setOpen(true)} type="button">Open</button>
            {open && (
                <div aria-label="Test dialog" ref={dialogRef} role="dialog" tabIndex={-1}>
                    <button onClick={() => setOpen(false)} type="button">First</button>
                    <input aria-label="Text field" />
                    <button onClick={() => setOpen(false)} type="button">Last</button>
                </div>
            )}
        </div>
    );
}

afterEach(cleanup);

describe('useModalFocus', () => {
    test('focuses the dialog container, traps Tab, and restores focus on close', async () => {
        render(<Harness />);
        const trigger = screen.getByRole('button', { name: 'Open' });
        trigger.focus();
        fireEvent.click(trigger);

        const dialog = screen.getByRole('dialog', { name: 'Test dialog' });
        expect(document.activeElement).toBe(dialog);
        expect(document.activeElement).not.toBe(screen.getByLabelText('Text field'));

        fireEvent.keyDown(dialog, { key: 'Tab' });
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First' }));

        const last = screen.getByRole('button', { name: 'Last' });
        last.focus();
        fireEvent.keyDown(last, { key: 'Tab' });
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First' }));

        fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(last);

        fireEvent.click(last);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(document.activeElement).toBe(trigger);
    });
});
