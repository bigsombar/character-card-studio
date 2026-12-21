import { afterEach, describe, expect, test, vi } from 'vitest';

import { copyText } from './clipboard';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const originalExecCommand = document.execCommand;

afterEach(() => {
    if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
        delete navigator.clipboard;
    }
    document.execCommand = originalExecCommand;
    vi.restoreAllMocks();
});

describe('copyText', () => {
    test('falls back to execCommand when the Clipboard API rejects', async () => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
        });
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;

        await copyText('hello');

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(document.querySelector('textarea')).toBeNull();
    });

    test('falls back to execCommand when the Clipboard API is missing', async () => {
        delete navigator.clipboard;
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;

        await copyText('hello');

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(document.querySelector('textarea')).toBeNull();
    });

    test('rejects when neither clipboard path works', async () => {
        delete navigator.clipboard;
        document.execCommand = vi.fn(() => false);

        await expect(copyText('hello')).rejects.toThrow('The clipboard is not available in this browser.');
        expect(document.querySelector('textarea')).toBeNull();
    });
});
