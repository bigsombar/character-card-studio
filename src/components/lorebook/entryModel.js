/**
 * Pure helpers for the lorebook writing desk. Keeping trigger semantics here makes the UI
 * predictable and lets the tests cover the parts that are easy to get wrong: mode presets,
 * key parsing and token estimates.
 */

export const ENTRY_MODES = ['keys', 'always', 'regex'];

export function entryTitle(entry, index = 0) {
    const name = (entry?.name ?? '').trim();
    if (name) return name;

    const comment = (entry?.comment ?? '').trim();
    if (comment) return comment;

    const keys = Array.isArray(entry?.keys) ? entry.keys.filter(Boolean) : [];
    if (keys.length > 0) return keys.slice(0, 2).join(' · ');

    const content = (entry?.content ?? '').trim();
    if (content) return `${content.slice(0, 42)}${content.length > 42 ? '…' : ''}`;

    return `Entry ${index + 1}`;
}

/** `custom` is a real state: constant + regex is valid input from other frontends. */
export function detectEntryMode(entry) {
    const constant = Boolean(entry?.constant);
    const regex = Boolean(entry?.use_regex);
    if (constant && regex) return 'custom';
    if (regex) return 'regex';
    if (constant) return 'always';
    return 'keys';
}

/**
 * Presets are shortcuts, not the source of truth. They intentionally set the raw CCv3 flags so
 * an explicit mode click is reflected in the exported JSON.
 */
export function modePatch(mode) {
    if (mode === 'always') return { constant: true, use_regex: false };
    if (mode === 'regex') return { constant: false, use_regex: true };
    if (mode === 'keys') return { constant: false, use_regex: false };
    return null;
}

export function estimateTokens(text) {
    const value = String(text ?? '');
    if (!value.trim()) return 0;
    return Math.max(1, Math.ceil(value.length / 4));
}

export function estimateEntryTokens(entry) {
    return estimateTokens(entry?.content);
}

export function estimateBookTokens(entries) {
    return (Array.isArray(entries) ? entries : []).reduce((sum, entry) => sum + estimateEntryTokens(entry), 0);
}

/**
 * Keywords can be pasted as comma, semicolon or newline separated values. Regex patterns keep
 * everything except newlines, because commas are valid regex syntax.
 */
export function splitKeyInput(text, { regex = false } = {}) {
    const pattern = regex ? /\r?\n/ : /[\r\n,;]+/;
    return String(text ?? '')
        .split(pattern)
        .map((value) => value.trim())
        .filter(Boolean);
}

/** Merge without mutating the source array; dedupe case-insensitively for plain keywords. */
export function mergeKeys(existing, incoming, { regex = false } = {}) {
    const seen = new Set();
    const merged = [];

    for (const raw of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
        const value = String(raw ?? '').trim();
        if (!value) continue;
        const identity = regex ? value : value.toLowerCase();
        if (seen.has(identity)) continue;
        seen.add(identity);
        merged.push(value);
    }

    return merged;
}

export function invalidRegexKeys(keys) {
    return (Array.isArray(keys) ? keys : []).filter((key) => {
        try {
            // Compiling is enough: the host frontend decides how to execute the pattern.
            new RegExp(key);
            return false;
        } catch {
            return true;
        }
    });
}

/**
 * Count other entries that share at least one primary key. This is only a warning: overlapping
 * triggers are valid and sometimes intentional.
 */
export function countKeyCollisions(entries, entry) {
    const keys = new Set((entry?.keys ?? []).map((key) => String(key).toLowerCase()));
    if (keys.size === 0) return 0;

    return (Array.isArray(entries) ? entries : []).filter((other) => {
        if (other === entry) return false;
        return (other?.keys ?? []).some((key) => keys.has(String(key).toLowerCase()));
    }).length;
}

/**
 * True when at least one entry carries an explicit id that is not its position.
 *
 * Imported books often use these ids as stable references, so the editor keeps them when an entry
 * is deleted and asks before a reorder renumbers the whole book.
 */
export function hasCustomEntryIds(entries) {
    return (Array.isArray(entries) ? entries : []).some((entry, index) => {
        const id = entry?.id;
        if (id === undefined || id === null || id === '') return false;
        return id !== index + 1;
    });
}

/** Up to `limit` explicit ids, used in the renumber confirmation text. */
export function customEntryIdExamples(entries, limit = 3) {
    return (Array.isArray(entries) ? entries : [])
        .filter((entry) => entry?.id !== undefined && entry?.id !== null && entry?.id !== '')
        .slice(0, limit)
        .map((entry) => String(entry.id));
}

function numericId(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric : null;
    }
    return null;
}

/**
 * New entries continue after the highest numeric id in the book, not after the last entry.
 * Imported books can store ids out of order (for example [5, 4]); using the last one would hand the
 * new entry id 5 and duplicate an existing reference.
 */
export function nextEntryId(entries) {
    const ids = (Array.isArray(entries) ? entries : [])
        .map((entry) => numericId(entry?.id))
        .filter((id) => id !== null);
    return ids.length > 0 ? Math.max(...ids) + 1 : 1;
}
