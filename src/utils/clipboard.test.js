import { afterEach, describe, expect, test, vi } from 'vitest';

import { copyText } from './clipboard';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const originalExecCommand = document.execCommand;

function setClipboard(value) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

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
    test('uses the async Clipboard API when it is available', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        setClipboard({ writeText });

        await copyText('![A](embeded://a.png)');

        expect(writeText).toHaveBeenCalledWith('![A](embeded://a.png)');
    });

    test('falls back to execCommand when the Clipboard API rejects', async () => {
        setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;

        await copyText('hello');

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(document.querySelector('textarea')).toBeNull();
    });

    test('throws when neither clipboard path is available', async () => {
        setClipboard(undefined);
        document.execCommand = vi.fn(() => false);

        await expect(copyText('hello')).rejects.toThrow(/clipboard/i);
    });
});
