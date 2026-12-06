import { useCallback, useState } from 'react';

const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

function readCookie(name) {
    if (typeof document === 'undefined') return null;
    const prefix = `${name}=`;
    const entry = document.cookie
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix));
    return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

/**
 * Reads a boolean preference. Cookie values are written as `1` and `0` so an explicitly disabled
 * setting is distinguishable from a preference that was never stored.
 */
export function readBooleanCookie(name, fallback) {
    const value = readCookie(name);
    if (value === '1') return true;
    if (value === '0') return false;
    return fallback;
}

export function writeBooleanCookie(name, value) {
    if (typeof document === 'undefined') return;
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${value ? '1' : '0'}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
}

/**
 * Boolean setting persisted for a year. Used by export options so a user who dislikes the default
 * does not have to change it on every visit. The cookie is a preference, never card data.
 *
 * @param {string} name Cookie name
 * @param {boolean} fallback Value used when the cookie is missing or unreadable
 * @returns {[boolean, (value: boolean) => void]}
 */
export default function useCookiePreference(name, fallback) {
    const [value, setValue] = useState(() => readBooleanCookie(name, fallback));

    const update = useCallback((next) => {
        setValue(Boolean(next));
        writeBooleanCookie(name, Boolean(next));
    }, [name]);

    return [value, update];
}
