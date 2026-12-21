import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AdvancedSection from './AdvancedSection';

const mocks = vi.hoisted(() => ({
    card: {
        data: {
            alternate_greetings: [],
            character_version: '',
            creator: '',
            creator_notes: '',
            description: '',
            extensions: {},
            first_mes: '',
            group_only_greetings: [],
            mes_example: '',
            name: 'Test card',
            personality: '',
            post_history_instructions: '',
            scenario: '',
            system_prompt: '',
            tags: [],
        },
        spec: 'chara_card_v3',
        spec_version: '3.0',
    },
    notify: vi.fn(),
}));

vi.mock('../context/cardStoreContext', () => ({
    useCardStore: () => ({
        cardData: mocks.card,
        patchCardData: vi.fn(),
        setCardData: vi.fn(),
    }),
}));

vi.mock('../context/NotificationContext', () => ({
    useNotifications: () => ({ notify: mocks.notify }),
}));

vi.mock('../app/NavigationGuardContext', () => ({
    useNavigationGuard: () => ({ registerGuard: vi.fn(() => () => {}) }),
}));

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const originalExecCommand = document.execCommand;

afterEach(() => {
    if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
        delete navigator.clipboard;
    }
    document.execCommand = originalExecCommand;
    mocks.notify.mockReset();
});

describe('AdvancedSection copy JSON', () => {
    it('copies through the legacy fallback when the Clipboard API is missing', async () => {
        delete navigator.clipboard;
        const execCommand = vi.fn(() => true);
        document.execCommand = execCommand;
        render(<AdvancedSection />);
        const textareaCount = document.querySelectorAll('textarea').length;

        fireEvent.click(screen.getByRole('button', { name: /Copy JSON/ }));

        await waitFor(() => expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({
            title: 'JSON copied',
            severity: 'success',
        })));
        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(document.querySelectorAll('textarea')).toHaveLength(textareaCount);
    });

    it('reports failure instead of success when no clipboard path works', async () => {
        delete navigator.clipboard;
        document.execCommand = vi.fn(() => false);
        render(<AdvancedSection />);

        fireEvent.click(screen.getByRole('button', { name: /Copy JSON/ }));

        await waitFor(() => expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({
            title: 'Copy failed',
            severity: 'error',
            message: 'The clipboard is not available in this browser.',
        })));
        expect(mocks.notify).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'JSON copied' }));
    });
});
