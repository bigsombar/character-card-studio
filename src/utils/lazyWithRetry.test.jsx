import { Component, Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { recoverFromStaleChunk } = vi.hoisted(() => ({
    recoverFromStaleChunk: vi.fn(async () => ({ reloaded: false, reason: 'cooldown' })),
}));

vi.mock('./chunkRecovery', () => ({
    isStaleChunkError: (error) => /dynamically imported module/.test(String(error?.message ?? '')),
    recoverFromStaleChunk: (...args) => recoverFromStaleChunk(...args),
    cancelScheduledRecovery: vi.fn(),
    reloadEditor: vi.fn(),
}));

import lazyWithRetry from './lazyWithRetry';

const STALE_ERROR = new Error('Failed to fetch dynamically imported module: /assets/Section-abc.js');

function Section() {
    return <p>section content</p>;
}

class CapturingBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    render() {
        return this.state.error
            ? <p>caught: {this.state.error.message}</p>
            : this.props.children;
    }
}

function renderWithSuspense(Loaded) {
    return render(
        <CapturingBoundary>
            <Suspense fallback={<p>loading</p>}>
                <Loaded />
            </Suspense>
        </CapturingBoundary>,
    );
}

describe('lazyWithRetry', () => {
    beforeEach(() => {
        recoverFromStaleChunk.mockClear();
    });

    test('loads the chunk on the first attempt', async () => {
        const factory = vi.fn(async () => ({ default: Section }));
        renderWithSuspense(lazyWithRetry(factory, 'Section'));

        expect(await screen.findByText('section content')).toBeInTheDocument();
        expect(factory).toHaveBeenCalledTimes(1);
        expect(recoverFromStaleChunk).not.toHaveBeenCalled();
    });

    test('retries a transient failure without reloading', async () => {
        const factory = vi.fn()
            .mockRejectedValueOnce(STALE_ERROR)
            .mockResolvedValue({ default: Section });
        renderWithSuspense(lazyWithRetry(factory, 'Section'));

        expect(await screen.findByText('section content')).toBeInTheDocument();
        expect(factory).toHaveBeenCalledTimes(2);
        expect(recoverFromStaleChunk).not.toHaveBeenCalled();
    });

    test('asks for a reload and keeps an inline notice when the chunk is gone', async () => {
        const factory = vi.fn(async () => { throw STALE_ERROR; });
        renderWithSuspense(lazyWithRetry(factory, 'Section'));

        expect(await screen.findByText(/this part needs the latest version/i)).toBeInTheDocument();
        expect(recoverFromStaleChunk).toHaveBeenCalledWith({ announce: false, label: 'Section' });
        expect(factory).toHaveBeenCalledTimes(2);
    });

    test('rethrows a non-chunk error to the error boundary', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const factory = vi.fn(async () => { throw new Error('boom from module'); });
        renderWithSuspense(lazyWithRetry(factory, 'Section'));

        expect(await screen.findByText(/caught: boom from module/)).toBeInTheDocument();
        expect(recoverFromStaleChunk).not.toHaveBeenCalled();
        consoleError.mockRestore();
    });
});
