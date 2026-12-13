import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const locksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');

function setLocks(value) {
    Object.defineProperty(navigator, 'locks', {configurable: true, value});
}

describe('SingleTabGuard', () => {
    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        cleanup();
        if (locksDescriptor) Object.defineProperty(navigator, 'locks', locksDescriptor);
        else delete navigator.locks;
    });

    test('runs normally without the Web Locks API', async () => {
        setLocks(undefined);
        const {default: SingleTabGuard} = await import('./SingleTabGuard');

        render(<SingleTabGuard><div>editor</div></SingleTabGuard>);

        expect(await screen.findByText('editor')).toBeTruthy();
    });

    test('locks a second tab until the open tab releases the editor lock', async () => {
        let release;
        const request = vi.fn((_name, callback) => {
            release = callback;
            return new Promise(() => {});
        });
        setLocks({
            query: vi.fn().mockResolvedValue({held: [{name: 'ccs-editor-instance'}]}),
            request,
        });
        const {default: SingleTabGuard} = await import('./SingleTabGuard');

        render(<SingleTabGuard><div>editor</div></SingleTabGuard>);

        expect(await screen.findByText(/already open/i)).toBeTruthy();
        expect(screen.queryByText('editor')).toBeNull();
        expect(request).toHaveBeenCalledWith('ccs-editor-instance', expect.any(Function));

        // The other tab closes and the browser promotes the queued request.
        await act(async () => { release(); });

        expect(await screen.findByText('editor')).toBeTruthy();
        expect(screen.queryByText(/already open/i)).toBeNull();
    });

    test('claims a free lock and renders the editor', async () => {
        const request = vi.fn((_name, callback) => {
            callback();
            return new Promise(() => {});
        });
        setLocks({query: vi.fn().mockResolvedValue({held: []}), request});
        const {default: SingleTabGuard} = await import('./SingleTabGuard');

        render(<SingleTabGuard><div>editor</div></SingleTabGuard>);

        expect(await screen.findByText('editor')).toBeTruthy();
        expect(request).toHaveBeenCalledTimes(1);
    });

    test('blocks when a simultaneous tab wins the lock race', async () => {
        vi.useFakeTimers();
        try {
            const request = vi.fn(() => new Promise(() => {}));
            setLocks({query: vi.fn().mockResolvedValue({held: []}), request});
            const {default: SingleTabGuard} = await import('./SingleTabGuard');

            render(<SingleTabGuard><div>editor</div></SingleTabGuard>);

            await act(async () => { await Promise.resolve(); });
            expect(screen.queryByText(/already open/i)).toBeNull();

            await act(async () => { vi.advanceTimersByTime(300); });
            expect(screen.getByText(/already open/i)).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });
});
