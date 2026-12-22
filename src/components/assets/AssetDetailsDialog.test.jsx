import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import AssetDetailsDialog from './AssetDetailsDialog';

const localEmotion = {
    type: 'emotion',
    uri: 'embeded://assets/emotion/images/scene.png',
    name: 'scene',
    ext: 'png',
};

function renderDialog(asset, props = {}) {
    return render(
        <AssetDetailsDialog
            asset={asset}
            assets={[asset]}
            onClose={() => {}}
            onDelete={() => {}}
            onRename={vi.fn().mockResolvedValue(undefined)}
            open
            {...props}
        />,
    );
}

afterEach(cleanup);

describe('AssetDetailsDialog', () => {
    test('renames a local asset on blur and shows the resulting file name', async () => {
        const onRename = vi.fn().mockResolvedValue(undefined);
        renderDialog(localEmotion, {onRename});

        const field = screen.getByRole('textbox', {name: 'Name'});
        expect(field).toHaveValue('scene');
        expect(screen.getByText('File: scene.png')).toBeInTheDocument();
        expect(screen.getByRole('button', {name: /Download original/})).toBeInTheDocument();

        fireEvent.change(field, {target: {value: 'Friendly'}});
        expect(screen.getByText('File: friendly.png')).toBeInTheDocument();
        fireEvent.blur(field);

        await waitFor(() => expect(onRename).toHaveBeenCalledWith(localEmotion.uri, 'Friendly'));
    });

    test('does not submit an empty or duplicate name', async () => {
        const onRename = vi.fn();
        const sibling = {
            type: 'emotion',
            uri: 'embeded://assets/emotion/images/sad.png',
            name: 'sad',
            ext: 'png',
        };
        renderDialog(localEmotion, {assets: [localEmotion, sibling], onRename});

        const field = screen.getByRole('textbox', {name: 'Name'});

        fireEvent.change(field, {target: {value: '   '}});
        expect(screen.getByText('Enter a name.')).toBeInTheDocument();
        fireEvent.blur(field);
        expect(onRename).not.toHaveBeenCalled();

        fireEvent.change(field, {target: {value: 'sad'}});
        expect(screen.getByText('Another emotion asset is already named "sad".')).toBeInTheDocument();
        fireEvent.blur(field);
        expect(onRename).not.toHaveBeenCalled();
    });

    test('locks the name of the only main icon', () => {
        renderDialog({
            type: 'icon',
            uri: 'embeded://assets/icon/images/main.png',
            name: 'main',
            ext: 'png',
        });

        expect(screen.getByRole('textbox', {name: 'Name'})).toBeDisabled();
        expect(screen.getByText('Add another icon before renaming the main icon.')).toBeInTheDocument();
    });

    test('locks the name when the stored file is missing', async () => {
        renderDialog({
            type: 'emotion',
            uri: 'embeded://assets/emotion/images/lost.png',
            name: 'lost',
            ext: 'png',
        });

        await waitFor(() => {
            expect(screen.getByText('The stored file is missing. Replace it before renaming.')).toBeInTheDocument();
        });
        expect(screen.getByRole('textbox', {name: 'Name'})).toBeDisabled();
    });

    test('keeps remote asset names read-only', () => {
        renderDialog({
            type: 'other',
            uri: 'https://example.com/scene.png',
            name: 'scene',
            ext: 'png',
        });

        expect(screen.getByText('scene')).toBeInTheDocument();
        expect(screen.queryByRole('textbox', {name: 'Name'})).not.toBeInTheDocument();
        expect(screen.queryByRole('button', {name: /Download original/})).not.toBeInTheDocument();
    });
});
