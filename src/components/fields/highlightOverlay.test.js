import { describe, expect, it } from 'vitest';

import { measureHighlightOverlay } from './highlightOverlay';

const paddingStyle = (vertical, horizontal) => ({
    borderLeftWidth: '0px',
    borderRightWidth: '0px',
    paddingBottom: vertical,
    paddingLeft: horizontal,
    paddingRight: horizontal,
    paddingTop: vertical,
});

const measure = (overrides = {}) => measureHighlightOverlay({
    rootStyle: paddingStyle('16.5px', '14px'),
    textareaStyle: paddingStyle('0px', '0px'),
    textareaWidth: 279,
    textareaOffsetWidth: 279,
    textareaClientWidth: 279,
    ...overrides,
});

describe('measureHighlightOverlay', () => {
    it('adds the input root padding around a standard multiline field', () => {
        const result = measure();

        expect(result).toEqual({
            width: 307,
            paddingTop: 16.5,
            paddingRight: 14,
            paddingBottom: 16.5,
            paddingLeft: 14,
        });
        // The mirror text column must equal the textarea text column (279px here).
        expect(result.width - result.paddingLeft - result.paddingRight).toBe(279);
    });

    it('keeps the textarea-owned padding used by the stretched entry field', () => {
        const result = measure({
            rootStyle: paddingStyle('0px', '0px'),
            textareaStyle: paddingStyle('16.5px', '14px'),
            textareaWidth: 1040,
            textareaOffsetWidth: 1040,
            textareaClientWidth: 1040,
        });

        expect(result.width).toBe(1040);
        expect(result.paddingLeft).toBe(14);
        expect(result.width - result.paddingLeft - result.paddingRight).toBe(1012);
    });

    it('leaves room for a textarea scrollbar instead of wrapping wider', () => {
        const result = measure({
            textareaOffsetWidth: 279,
            textareaClientWidth: 269,
        });

        expect(result.width).toBe(297);
        expect(result.width - result.paddingLeft - result.paddingRight).toBe(269);
    });

    it('follows compact root padding and textarea borders', () => {
        const result = measure({
            rootStyle: paddingStyle('8px', '8px'),
            textareaStyle: {
                ...paddingStyle('4px', '6px'),
                borderLeftWidth: '1px',
                borderRightWidth: '1px',
            },
            textareaWidth: 230,
            textareaOffsetWidth: 230,
            textareaClientWidth: 220,
        });

        expect(result.width).toBe(236);
        expect(result.paddingLeft).toBe(14);
        expect(result.width - result.paddingLeft - result.paddingRight).toBe(208);
    });

    it('does not throw when styles are unavailable', () => {
        const result = measure({ rootStyle: null, textareaStyle: null, textareaWidth: 0, textareaOffsetWidth: 0, textareaClientWidth: 0 });

        expect(result).toEqual({
            width: 0,
            paddingTop: 0,
            paddingRight: 0,
            paddingBottom: 0,
            paddingLeft: 0,
        });
    });
});
