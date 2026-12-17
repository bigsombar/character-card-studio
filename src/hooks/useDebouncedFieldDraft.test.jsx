import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import useDebouncedFieldDraft from './useDebouncedFieldDraft';

afterEach(() => {
    vi.useRealTimers();
});

describe('useDebouncedFieldDraft', () => {
    test('commits a pending draft after the delay', () => {
        vi.useFakeTimers();
        const onCommit = vi.fn();
        const { result } = renderHook(() => useDebouncedFieldDraft({
            value: 'old',
            delayMs: 300,
            fieldKey: 'description',
            onCommit,
        }));

        act(() => {
            result.current.handleChange({ target: { value: 'typed' } });
        });
        act(() => {
            vi.advanceTimersByTime(300);
        });

        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit).toHaveBeenCalledWith('typed', { fieldKey: 'description', source: 'timer' });
    });

    test('cancels a pending draft when the card value is replaced externally', () => {
        vi.useFakeTimers();
        const onCommit = vi.fn();
        const { result, rerender } = renderHook(
            ({ value }) => useDebouncedFieldDraft({
                value,
                delayMs: 300,
                fieldKey: 'description',
                onCommit,
            }),
            { initialProps: { value: 'old card' } },
        );

        act(() => {
            result.current.handleChange({ target: { value: 'typed into old card' } });
        });
        rerender({ value: 'new card text' });
        act(() => {
            vi.advanceTimersByTime(1000);
        });

        expect(onCommit).not.toHaveBeenCalled();
        expect(result.current.draft).toBe('new card text');
    });
});
