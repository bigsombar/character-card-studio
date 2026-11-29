import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import DeferredTextInput from './DeferredTextInput';

const boxStyle = (vertical, horizontal) => ({
    borderLeftWidth: '0px',
    borderRightWidth: '0px',
    paddingBottom: vertical,
    paddingLeft: horizontal,
    paddingRight: horizontal,
    paddingTop: vertical,
});

function stubLayout({
    textarea,
    root,
    textareaWidth = 279,
    rootStyle = boxStyle('16.5px', '14px'),
    textareaStyle = boxStyle('0px', '0px'),
}) {
    Object.defineProperty(textarea, 'clientWidth', { configurable: true, value: textareaWidth });
    Object.defineProperty(textarea, 'offsetWidth', { configurable: true, value: textareaWidth });
    textarea.getBoundingClientRect = () => ({ width: textareaWidth });

    const realGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
        if (element === textarea) return textareaStyle;
        if (element === root) return rootStyle;
        return realGetComputedStyle(element);
    });
}

// Typing runs the mirror sync through the same layout effect as the real editor.
function type(textarea, value = 'Some text and more') {
    fireEvent.change(textarea, { target: { value } });
}

describe('DeferredTextInput macro mirror', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('mirrors the textarea text column instead of the narrower root content box', () => {
        render(<DeferredTextInput id="entry-content" label="Entry content" multiline value="Some text" />);

        const textarea = screen.getByRole('textbox', { name: 'Entry content' });
        const overlay = document.querySelector('[data-macro-highlight]');
        expect(overlay).not.toBeNull();

        stubLayout({ root: overlay.parentElement, textarea });
        type(textarea);

        // 279px textarea text + 2 × 14px root padding. Using clientWidth alone produced 251px,
        // which wrapped the mirror 28px earlier than the real textarea and shifted the glyphs.
        expect(overlay.style.width).toBe('307px');
        expect(overlay.style.paddingTop).toBe('16.5px');
        expect(overlay.style.paddingLeft).toBe('14px');
        expect(parseFloat(overlay.style.width) - parseFloat(overlay.style.paddingLeft) - parseFloat(overlay.style.paddingRight)).toBe(279);
    });

    it('uses the textarea-owned padding of the stretched entry editor', () => {
        render(<DeferredTextInput id="entry-content" label="Entry content" multiline value="Some text" />);

        const textarea = screen.getByRole('textbox', { name: 'Entry content' });
        const overlay = document.querySelector('[data-macro-highlight]');

        stubLayout({
            root: overlay.parentElement,
            textarea,
            rootStyle: boxStyle('0px', '0px'),
            textareaStyle: boxStyle('16.5px', '14px'),
            textareaWidth: 1040,
        });
        type(textarea);

        expect(overlay.style.width).toBe('1040px');
        expect(overlay.style.paddingLeft).toBe('14px');
        expect(parseFloat(overlay.style.width) - parseFloat(overlay.style.paddingLeft) - parseFloat(overlay.style.paddingRight)).toBe(1012);
    });
});
