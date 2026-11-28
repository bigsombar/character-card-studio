import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import AssetCard from './AssetCard';
import AssetDetailsDialog from './AssetDetailsDialog';

vi.mock('./MediaPreview', () => ({ default: () => null }));
vi.mock('../../hooks/useAssetRecord', () => ({
    default: () => ({ loading: false, record: null }),
}));

const ASSET = {
    name: 'break-room-night',
    type: 'background',
    ext: 'png',
    uri: 'embeded://assets/background/images/break-room-night.png',
};

function renderCard(overrides = {}) {
    const props = {
        asset: ASSET,
        onCopyLink: vi.fn(),
        onDelete: vi.fn(),
        onOpen: vi.fn(),
        onSetMain: vi.fn(),
        ...overrides,
    };
    render(<AssetCard {...props} />);
    return props;
}

function renderDialog(overrides = {}) {
    const props = {
        asset: ASSET,
        assets: [ASSET],
        onClose: vi.fn(),
        onCopyLink: vi.fn(),
        onDelete: vi.fn(),
        open: true,
        ...overrides,
    };
    render(<AssetDetailsDialog {...props} />);
    return props;
}

describe('asset link copy controls', () => {
    test('the grid card copies the markdown link', () => {
        const props = renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'Copy asset link' }));

        expect(props.onCopyLink).toHaveBeenCalledWith(ASSET);
    });

    test('the grid card reports the copied state', () => {
        renderCard({ copied: true });

        expect(screen.getByRole('button', { name: 'Asset link copied' })).toBeInTheDocument();
    });

    test('the grid card disables copying for data URLs', () => {
        renderCard({ asset: {...ASSET, uri: 'data:image/png;base64,AA=='} });

        expect(screen.getByRole('button', { name: 'Copy asset link' })).toBeDisabled();
    });

    test('the details dialog places Copy Link before Delete and copies the link', () => {
        const props = renderDialog();

        const copy = screen.getByRole('button', { name: /copy link/i });
        const remove = screen.getByRole('button', { name: /^delete$/i });
        expect(copy.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        fireEvent.click(copy);
        expect(props.onCopyLink).toHaveBeenCalledWith(ASSET);
    });

    test('the details dialog reports the copied state', () => {
        renderDialog({ copied: true });

        expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument();
    });
});
