import { useEffect, useRef } from 'react';

// A delayed back is what removes the marker entry after an overlay closes with a button. Opening
// another overlay immediately (card menu → portrait) must cancel it, otherwise the new overlay
// would receive the popstate and close itself. StrictMode also re-runs effects synchronously in
// development; the second mount cancels the pending back from the first cleanup.
let pendingBackTimer = null;
let skipNextBack = false;

export function skipNextHistoryBack() {
    skipNextBack = true;
}

function cancelPendingBack() {
    if (pendingBackTimer !== null) {
        window.clearTimeout(pendingBackTimer);
        pendingBackTimer = null;
    }
}

function scheduleHistoryBack() {
    cancelPendingBack();
    pendingBackTimer = window.setTimeout(() => {
        pendingBackTimer = null;
        window.history.back();
    }, 40);
}

/**
 * Makes the Android back gesture / Escape close a full-screen mobile overlay.
 *
 * A marker history entry is pushed while the overlay is open. Back fires `popstate` and closes the
 * overlay without leaving the editor; closing from a button removes the marker afterwards.
 */
export default function useBackClose(open, onClose) {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    useEffect(() => {
        if (!open) return undefined;

        cancelPendingBack();
        // A stale skip from a dock tap must not affect this overlay.
        skipNextBack = false;
        let popped = false;
        const handlePop = () => {
            const result = closeRef.current?.();
            if (result === false) {
                // The overlay wants to stay open (for example to ask about unapplied edits).
                // Push the marker back so the next hardware back still reaches this overlay.
                window.history.pushState({ ...(window.history.state ?? {}), mobileOverlay: true }, '');
                return;
            }
            popped = true;
        };
        const handleKey = (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.preventDefault();
            closeRef.current?.();
        };

        window.history.pushState({ ...(window.history.state ?? {}), mobileOverlay: true }, '');
        window.addEventListener('popstate', handlePop);
        window.addEventListener('keydown', handleKey);

        return () => {
            window.removeEventListener('popstate', handlePop);
            window.removeEventListener('keydown', handleKey);
            if (!popped) {
                if (skipNextBack) {
                    skipNextBack = false;
                } else {
                    scheduleHistoryBack();
                }
            }
        };
    }, [open]);
}
