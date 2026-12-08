import { render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import ErrorBoundary from './ErrorBoundary';

function Boom() {
    throw new Error('boom from test');
}

function StaleChunkBoom() {
    throw new Error('Failed to fetch dynamically imported module: /assets/LorebookSection-abc.js');
}

describe('ErrorBoundary', () => {
    test('renders a recoverable fallback instead of a blank page', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        render(
            <ErrorBoundary>
                <Boom />
            </ErrorBoundary>,
        );

        expect(screen.getByText(/the editor hit an unexpected error/i)).toBeInTheDocument();
        expect(screen.getByText('boom from test')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /reload editor/i })).toBeInTheDocument();
        consoleError.mockRestore();
    });

    test('reports a deployment instead of an editor bug when a chunk is gone', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        render(
            <ErrorBoundary>
                <StaleChunkBoom />
            </ErrorBoundary>,
        );

        expect(screen.getByText(/the editor needs to reload/i)).toBeInTheDocument();
        expect(screen.getByText(/a new version was deployed/i)).toBeInTheDocument();
        expect(screen.queryByText(/the editor hit an unexpected error/i)).not.toBeInTheDocument();
        consoleError.mockRestore();
    });
});
