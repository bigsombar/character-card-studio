import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';

import useCookiePreference, { readBooleanCookie, writeBooleanCookie } from './useCookiePreference';

const COOKIE = 'ccs_test_preference';

beforeEach(() => {
    document.cookie = `${COOKIE}=; Max-Age=0; Path=/`;
});

describe('useCookiePreference', () => {
    test('uses the fallback when no cookie is stored', () => {
        expect(readBooleanCookie(COOKIE, true)).toBe(true);
        expect(readBooleanCookie(COOKIE, false)).toBe(false);
    });

    test('persists an explicit false and reads it back', () => {
        const { result } = renderHook(() => useCookiePreference(COOKIE, true));
        expect(result.current[0]).toBe(true);

        act(() => result.current[1](false));
        expect(document.cookie).toContain(`${COOKIE}=0`);
        expect(readBooleanCookie(COOKIE, true)).toBe(false);

        const second = renderHook(() => useCookiePreference(COOKIE, true));
        expect(second.result.current[0]).toBe(false);
    });

    test('writes a value that the reader can parse', () => {
        writeBooleanCookie(COOKIE, true);
        const entry = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE}=`));
        expect(entry).toBe(`${COOKIE}=1`);
        expect(readBooleanCookie(COOKIE, false)).toBe(true);
    });
});
