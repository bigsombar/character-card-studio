import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mockUseAssetUrl = vi.hoisted(() => vi.fn());

vi.mock('../../hooks/useAssetUrl', () => ({
    default: mockUseAssetUrl,
}));

import MediaPreview from './MediaPreview';

describe('MediaPreview', () => {
    beforeEach(() => {
        mockUseAssetUrl.mockReset();
        mockUseAssetUrl.mockReturnValue({
            url: 'blob:preview',
            loading: false,
            error: null,
            remote: false,
        });
    });

    test('shows an explanatory placeholder for non-previewable other files', () => {
        const asset = { type: 'other', name: 'font', ext: 'ttf', uri: 'embeded://assets/other/other/font.ttf' };
        const { container, rerender } = render(
            <MediaPreview asset={asset} variant="detail" />,
        );

        expect(screen.getByText('Preview is not available for this file type.')).toBeInTheDocument();
        expect(screen.getByTestId('InsertDriveFileOutlinedIcon')).toBeInTheDocument();
        expect(container.querySelector('img')).toBeNull();

        rerender(<MediaPreview asset={asset} variant="card" />);
        expect(screen.getByText('No preview for .ttf')).toBeInTheDocument();
    });

    test('turns an image decode error into a readable placeholder', () => {
        const { container } = render(
            <MediaPreview
                asset={{ type: 'icon', name: 'broken', ext: 'png', uri: 'embeded://assets/icon/images/broken.png' }}
                variant="detail"
            />,
        );

        const image = container.querySelector('img');
        expect(image).toBeTruthy();
        fireEvent.error(image);

        expect(screen.getByText(/This image cannot be displayed/)).toBeInTheDocument();
        expect(container.querySelector('img')).toBeNull();
    });

    test('turns a video playback error in the detail dialog into a readable placeholder', () => {
        const { container } = render(
            <MediaPreview
                asset={{ type: 'x_video', name: 'clip', ext: 'mp4', uri: 'embeded://assets/x_video/video/clip.mp4' }}
                variant="detail"
            />,
        );

        const video = container.querySelector('video');
        expect(video).toBeTruthy();
        fireEvent.error(video);

        expect(screen.getByText('This video cannot be played in this browser.')).toBeInTheDocument();
        expect(container.querySelector('video')).toBeNull();
    });

    test('uses a film placeholder for a video card without a poster instead of a generic error', () => {
        mockUseAssetUrl.mockReturnValue({
            url: null,
            loading: false,
            error: 'Asset preview is not available.',
            remote: false,
        });

        render(
            <MediaPreview
                asset={{ type: 'x_video', name: 'clip', ext: 'mp4', uri: 'embeded://assets/x_video/video/clip.mp4' }}
                variant="card"
            />,
        );

        expect(screen.getByText('Open to play video.')).toBeInTheDocument();
        expect(screen.queryByText('Asset preview is not available.')).toBeNull();
        expect(screen.getByTestId('VideocamOutlinedIcon')).toBeInTheDocument();
    });

    test('replaces a broken video poster image with the film placeholder', () => {
        const { container } = render(
            <MediaPreview
                asset={{ type: 'x_video', name: 'clip', ext: 'mp4', uri: 'embeded://assets/x_video/video/clip.mp4' }}
                variant="card"
            />,
        );

        const poster = container.querySelector('img');
        expect(poster).toBeTruthy();
        fireEvent.error(poster);

        expect(screen.getByText('Open to play video.')).toBeInTheDocument();
        expect(container.querySelector('img')).toBeNull();
    });
});
