import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../hooks/useIsMobile', () => ({
    default: () => true,
}));

vi.mock('../../assets/assetCompression', () => ({
    measureImageAssets: vi.fn(async () => ({
        images: [{ height: 2000, name: 'big', uri: 'embeded://big.png', width: 2000 }],
    })),
    presetsForImages: vi.fn(() => [1]),
}));

import CompressAssetsDialog from './CompressAssetsDialog';

describe('CompressAssetsDialog system back', () => {
    beforeEach(() => {
        vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
        vi.spyOn(window.history, 'back').mockImplementation(() => {});
    });

    afterEach(async () => {
        cleanup();
        await new Promise((resolve) => { setTimeout(resolve, 60); });
        vi.restoreAllMocks();
    });

    it('blocks hardware back while compression is running and allows it after failure', async () => {
        let rejectCompression;
        const onCompress = vi.fn(() => new Promise((_resolve, reject) => {
            rejectCompression = reject;
        }));
        const onClose = vi.fn();
        render(
            <CompressAssetsDialog
                assets={[]}
                onClose={onClose}
                onCompress={onCompress}
                open
            />,
        );

        const compressButton = await screen.findByRole('button', { name: 'Compress images' });
        await waitFor(() => expect(compressButton).toBeEnabled());
        fireEvent.click(compressButton);
        await waitFor(() => expect(onCompress).toHaveBeenCalledTimes(1));

        act(() => window.dispatchEvent(new PopStateEvent('popstate')));
        expect(onClose).not.toHaveBeenCalled();

        await act(async () => {
            rejectCompression(new Error('boom'));
        });
        await screen.findByText('Image compression failed: boom');

        act(() => window.dispatchEvent(new PopStateEvent('popstate')));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
});
