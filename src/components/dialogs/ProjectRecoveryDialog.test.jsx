import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import ProjectRecoveryDialog from './ProjectRecoveryDialog';
import { CardStoreContext } from '../../context/cardStoreContext';
import { buildRecoveryCharx } from '../../export/recoveryArchive';
import { downloadBlob } from '../../utils/blob';

vi.mock('../../utils/blob', () => ({
    downloadBlob: vi.fn(),
}));

vi.mock('../../export/recoveryArchive', () => ({
    buildRecoveryCharx: vi.fn(),
}));

function renderDialog(overrides = {}) {
    const value = {
        recovery: {
            rawJson: '{"data":{"name":42}}',
            error: 'data.name must be text.',
        },
        resolveRecovery: vi.fn(),
        ...overrides,
    };
    render(
        <CardStoreContext.Provider value={value}>
            <ProjectRecoveryDialog />
        </CardStoreContext.Provider>,
    );
    return value;
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('ProjectRecoveryDialog', () => {
    test('downloads the raw JSON backup and then resolves recovery', async () => {
        const value = renderDialog();

        expect(screen.getByText('Stored project could not be loaded')).toBeInTheDocument();
        expect(screen.getByText('data.name must be text.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Download JSON' }));

        expect(downloadBlob).toHaveBeenCalledTimes(1);
        const [blob, filename] = downloadBlob.mock.calls[0];
        expect(await blob.text()).toBe('{"data":{"name":42}}');
        expect(filename).toMatch(/^card-recovery-.+\.json$/);
        expect(value.resolveRecovery).toHaveBeenCalledTimes(1);
    });

    test('downloads the emergency CHARX archive and resolves recovery', async () => {
        const archive = new Blob(['zip-bytes']);
        buildRecoveryCharx.mockResolvedValue(archive);
        const value = renderDialog();

        fireEvent.click(screen.getByRole('button', { name: 'Download CHARX' }));

        await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(archive, expect.stringMatching(/\.charx$/)));
        expect(buildRecoveryCharx).toHaveBeenCalledWith('{"data":{"name":42}}');
        expect(value.resolveRecovery).toHaveBeenCalledTimes(1);
    });

    test('keeps recovery open and shows an error if CHARX preparation fails', async () => {
        buildRecoveryCharx.mockRejectedValue(new Error('archive failed'));
        const value = renderDialog();

        fireEvent.click(screen.getByRole('button', { name: 'Download CHARX' }));

        expect(await screen.findByText('archive failed')).toBeInTheDocument();
        expect(downloadBlob).not.toHaveBeenCalled();
        expect(value.resolveRecovery).not.toHaveBeenCalled();
    });

    test('discard requires a confirmation click before resolving', () => {
        const value = renderDialog();

        fireEvent.click(screen.getByRole('button', { name: 'Discard and start fresh' }));
        expect(value.resolveRecovery).not.toHaveBeenCalled();
        expect(screen.getByText(/Discard the damaged project without a backup\?/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
        expect(value.resolveRecovery).toHaveBeenCalledTimes(1);
    });
});
