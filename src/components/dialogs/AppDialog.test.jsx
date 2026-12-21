import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../hooks/useIsMobile', () => ({
    default: () => true,
}));

import AppDialog from './AppDialog';

describe('AppDialog', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('blocks close requests while canClose is false and supports a function gate', () => {
        const onClose = vi.fn();
        const canClose = vi.fn(() => false);
        const { rerender } = render(
            <AppDialog canClose={canClose} onClose={onClose} open>
                <p>Dialog body</p>
            </AppDialog>,
        );

        fireEvent.click(document.querySelector('.MuiBackdrop-root'));
        expect(canClose).toHaveBeenCalledWith(expect.anything(), 'backdropClick');
        expect(onClose).not.toHaveBeenCalled();

        rerender(
            <AppDialog canClose onClose={onClose} open>
                <p>Dialog body</p>
            </AppDialog>,
        );
        fireEvent.click(document.querySelector('.MuiBackdrop-root'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('treats onClose returning false as a stay-open request on back', () => {
        const onClose = vi.fn(() => false);
        render(
            <AppDialog onClose={onClose} open>
                <p>Dialog body</p>
            </AppDialog>,
        );

        act(() => window.dispatchEvent(new PopStateEvent('popstate')));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Dialog body')).toBeInTheDocument();
    });

    it('does not register the system back handler when useSystemBack is false', () => {
        const pushSpy = vi.spyOn(window.history, 'pushState');
        const onClose = vi.fn();
        render(
            <AppDialog onClose={onClose} open useSystemBack={false}>
                <p>Dialog body</p>
            </AppDialog>,
        );

        expect(pushSpy).not.toHaveBeenCalled();
        act(() => window.dispatchEvent(new PopStateEvent('popstate')));
        expect(onClose).not.toHaveBeenCalled();
    });
});
