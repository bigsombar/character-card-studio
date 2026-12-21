import { useEffect, useRef } from 'react';

// Overlay history management is global: one marker entry covers the whole open stack, and a
// hardware back / popstate closes only the topmost overlay. This keeps nested overlays (for
// example a notice over a sheet or a confirmation over a dialog) from closing together.
const overlayStack = [];
let nextOverlayId = 0;
let pendingBackTimer = null;
let skipNextBack = false;
let markerPushed = false;
let listenersAttached = false;

export function skipNextHistoryBack() {
    skipNextBack = true;
}

function cancelPendingBack() {
    if (pendingBackTimer !== null) {
        window.clearTimeout(pendingBackTimer);
        pendingBackTimer = null;
    }
}

function pushMarker() {
    window.history.pushState({ ...(window.history.state ?? {}), mobileOverlay: true }, '');
    markerPushed = true;
}

function removeOverlay(entry) {
    const index = overlayStack.indexOf(entry);
    if (index !== -1) overlayStack.splice(index, 1);
}

function handlePopState() {
    markerPushed = false;
    if (overlayStack.length === 0) return;

    const top = overlayStack[overlayStack.length - 1];
    const result = top.closeRef.current?.();
    if (result === false) {
        // The overlay wants to stay open (for example a confirmation guard). Restore the marker
        // so the next hardware back reaches the same top overlay again.
        pushMarker();
        return;
    }

    removeOverlay(top);
    top.closedByPop = true;
    if (overlayStack.length > 0) {
        // With one shared marker, the back navigation consumed it. Re-push it for the overlays
        // still open underneath.
        pushMarker();
        return;
    }
    detachListeners();
}

function handleKeyDown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const top = overlayStack[overlayStack.length - 1];
    if (!top || top.handleEscape === false) return;
    event.preventDefault();
    top.closeRef.current?.();
}

function attachListeners() {
    if (listenersAttached) return;
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    listenersAttached = true;
}

function detachListeners() {
    if (!listenersAttached) return;
    window.removeEventListener('popstate', handlePopState);
    window.removeEventListener('keydown', handleKeyDown);
    listenersAttached = false;
}

function scheduleHistoryBack() {
    cancelPendingBack();
    pendingBackTimer = window.setTimeout(() => {
        pendingBackTimer = null;
        if (overlayStack.length !== 0) return;
        markerPushed = false;
        window.history.back();
    }, 40);
}

function registerOverlay(closeRef, handleEscape) {
    const entry = {
        closeRef,
        closedByPop: false,
        handleEscape,
        id: ++nextOverlayId,
    };
    const wasEmpty = overlayStack.length === 0;
    overlayStack.push(entry);

    if (wasEmpty) {
        // A delayed back removes the marker after the last overlay closes. Reopening another
        // overlay immediately must cancel that back and reuse the marker still in history.
        cancelPendingBack();
        // A stale skip from a dock tap must not affect this overlay.
        skipNextBack = false;
        if (!markerPushed) pushMarker();
    } else if (!markerPushed) {
        pushMarker();
    }
    attachListeners();
    return entry;
}

function unregisterOverlay(entry) {
    if (!entry || entry.closedByPop) return;
    const index = overlayStack.indexOf(entry);
    if (index === -1) return;
    overlayStack.splice(index, 1);

    if (overlayStack.length > 0) {
        // The shared marker stays in history for the overlay(s) still open underneath.
        if (!markerPushed) pushMarker();
        return;
    }

    detachListeners();
    if (skipNextBack) {
        // The caller is changing the section/hash via replaceState, which already consumes the
        // marker; calling history.back() here would undo that navigation.
        skipNextBack = false;
        markerPushed = false;
        return;
    }
    if (markerPushed) scheduleHistoryBack();
}

/**
 * Makes the Android back gesture / Escape close a full-screen mobile overlay.
 *
 * A single marker history entry is shared by all open overlays. Back fires `popstate` and closes
 * only the topmost overlay; closing from a button removes the marker only after the last overlay.
 */
export default function useBackClose(open, onClose, { handleEscape = true } = {}) {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    useEffect(() => {
        if (!open) return undefined;
        const entry = registerOverlay(closeRef, handleEscape);
        return () => unregisterOverlay(entry);
    }, [handleEscape, open]);
}
