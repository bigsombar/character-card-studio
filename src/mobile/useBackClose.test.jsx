import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import useBackClose, { skipNextHistoryBack } from './useBackClose';

function dispatchPop() {
    window.dispatchEvent(new PopStateEvent('popstate'));
}

function dispatchEscape() {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' });
    window.dispatchEvent(event);
    return event;
}

describe('useBackClose stack', () => {
    let pushSpy;
    let backSpy;

    beforeEach(() => {
        vi.useFakeTimers();
        pushSpy = vi.spyOn(window.history, 'pushState');
        backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    });

    afterEach(() => {
        cleanup();
        act(() => {
            vi.runOnlyPendingTimers();
        });
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('shares one marker across nested overlays and back closes only the top one', () => {
        const firstClose = vi.fn();
        const secondClose = vi.fn();
        const first = renderHook(() => useBackClose(true, firstClose));
        const second = renderHook(() => useBackClose(true, secondClose));

        expect(pushSpy).toHaveBeenCalledTimes(1);

        act(() => dispatchPop());
        expect(secondClose).toHaveBeenCalledTimes(1);
        expect(firstClose).not.toHaveBeenCalled();
        expect(pushSpy).toHaveBeenCalledTimes(2);

        second.rerender();
        act(() => dispatchPop());
        expect(firstClose).toHaveBeenCalledTimes(1);
        expect(secondClose).toHaveBeenCalledTimes(1);

        first.unmount();
    });

    it('closing the top overlay with a button keeps the marker for the lower overlay', () => {
        const firstClose = vi.fn();
        const secondClose = vi.fn();
        const first = renderHook(() => useBackClose(true, firstClose));
        const second = renderHook(() => useBackClose(true, secondClose));
        backSpy.mockClear();

        second.unmount();
        expect(backSpy).not.toHaveBeenCalled();

        act(() => dispatchPop());
        expect(firstClose).toHaveBeenCalledTimes(1);
        expect(secondClose).not.toHaveBeenCalled();
        first.unmount();
    });

    it('reuses the marker and cancels the delayed back when reopening immediately', () => {
        const onClose = vi.fn();
        const hook = renderHook(({ open }) => useBackClose(open, onClose), {
            initialProps: { open: true },
        });
        expect(pushSpy).toHaveBeenCalledTimes(1);

        hook.rerender({ open: false });
        expect(backSpy).not.toHaveBeenCalled();

        hook.rerender({ open: true });
        expect(pushSpy).toHaveBeenCalledTimes(1);

        act(() => vi.advanceTimersByTime(100));
        expect(backSpy).not.toHaveBeenCalled();

        hook.unmount();
        act(() => vi.advanceTimersByTime(100));
        expect(backSpy).toHaveBeenCalledTimes(1);
    });

    it('keeps the overlay registered when onClose returns false on back', () => {
        const onClose = vi.fn(() => false);
        renderHook(() => useBackClose(true, onClose));
        pushSpy.mockClear();

        act(() => dispatchPop());
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(pushSpy).toHaveBeenCalledTimes(1);

        act(() => dispatchPop());
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('Escape closes only the top overlay and can be opted out for MUI dialogs', () => {
        const firstClose = vi.fn();
        const secondClose = vi.fn();
        const first = renderHook(() => useBackClose(true, firstClose));
        const second = renderHook(() => useBackClose(true, secondClose));

        act(() => {
            const event = dispatchEscape();
            expect(event.defaultPrevented).toBe(true);
        });
        expect(secondClose).toHaveBeenCalledTimes(1);
        expect(firstClose).not.toHaveBeenCalled();

        second.unmount();
        const thirdClose = vi.fn();
        renderHook(() => useBackClose(true, thirdClose, { handleEscape: false }));
        act(() => {
            const event = dispatchEscape();
            expect(event.defaultPrevented).toBe(false);
        });
        expect(thirdClose).not.toHaveBeenCalled();
        expect(firstClose).not.toHaveBeenCalled();

        first.unmount();
    });

    it('skipNextHistoryBack leaves the external replaceState navigation alone and resets tracking', () => {
        const onClose = vi.fn();
        const hook = renderHook(({ open }) => useBackClose(open, onClose), {
            initialProps: { open: true },
        });

        skipNextHistoryBack();
        hook.rerender({ open: false });
        act(() => vi.advanceTimersByTime(100));
        expect(backSpy).not.toHaveBeenCalled();

        renderHook(() => useBackClose(true, onClose));
        expect(pushSpy).toHaveBeenCalledTimes(2);
    });
});
