import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableElements(dialog) {
    return [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)].filter((element) => {
        if (element.closest('[hidden], [aria-hidden="true"]')) return false;
        return element.tabIndex >= 0;
    });
}

/**
 * Focus management for the plain-div mobile sheets.
 *
 * Moves focus to the dialog container itself (never to a text field, so the software keyboard
 * stays closed on open), traps Tab/Shift+Tab inside, and returns focus to the trigger on close.
 *
 * @param {React.RefObject<HTMLElement>} dialogRef
 * @param {{active?: boolean}} [options]
 */
export default function useModalFocus(dialogRef, { active = true } = {}) {
    useEffect(() => {
        if (!active) return undefined;
        const dialog = dialogRef.current;
        if (!dialog) return undefined;

        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.focus({ preventScroll: true });

        const handleKeyDown = (event) => {
            if (event.key !== 'Tab') return;
            const focusable = focusableElements(dialog);
            if (focusable.length === 0) {
                event.preventDefault();
                dialog.focus({ preventScroll: true });
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const current = document.activeElement;

            if (!dialog.contains(current) || current === dialog) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus({ preventScroll: true });
                return;
            }
            if (event.shiftKey && current === first) {
                event.preventDefault();
                last.focus({ preventScroll: true });
            } else if (!event.shiftKey && current === last) {
                event.preventDefault();
                first.focus({ preventScroll: true });
            }
        };

        dialog.addEventListener('keydown', handleKeyDown);
        return () => {
            dialog.removeEventListener('keydown', handleKeyDown);
            if (previous && previous.isConnected !== false && typeof previous.focus === 'function') {
                previous.focus({ preventScroll: true });
            }
        };
    }, [active, dialogRef]);
}
