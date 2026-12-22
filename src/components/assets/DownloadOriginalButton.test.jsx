import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    downloadAssetOriginal: vi.fn(),
    isDownloadableAsset: vi.fn(),
}));

vi.mock('../../assets/originalFile', () => ({
    downloadAssetOriginal: mocks.downloadAssetOriginal,
    isDownloadableAsset: mocks.isDownloadableAsset,
}));

import DownloadOriginalButton from './DownloadOriginalButton';

const asset = {
    uri: 'embeded://assets/other/other/font.ttf',
    name: 'Font',
    ext: 'ttf',
};

describe('DownloadOriginalButton', () => {
    beforeEach(() => {
        mocks.downloadAssetOriginal.mockReset();
        mocks.isDownloadableAsset.mockReset();
    });

    test('renders only for downloadable assets and shows errors without throwing', async () => {
        mocks.isDownloadableAsset.mockReturnValue(false);
        const { rerender } = render(<DownloadOriginalButton asset={asset} />);
        expect(screen.queryByRole('button', { name: /Download original/ })).not.toBeInTheDocument();

        mocks.isDownloadableAsset.mockReturnValue(true);
        mocks.downloadAssetOriginal.mockRejectedValueOnce(new Error('The stored file is missing.'));
        rerender(<DownloadOriginalButton asset={asset} />);

        fireEvent.click(screen.getByRole('button', { name: /Download original/ }));
        expect(await screen.findByRole('alert')).toHaveTextContent('The stored file is missing.');
        expect(screen.getByRole('button', { name: /Download original/ })).toBeEnabled();

        mocks.downloadAssetOriginal.mockResolvedValueOnce('Font.ttf');
        fireEvent.click(screen.getByRole('button', { name: /Download original/ }));
        await waitFor(() => expect(mocks.downloadAssetOriginal).toHaveBeenCalledTimes(2));
    });
});
