/**
 * Finds and removes references to an embedded asset URI inside card data.
 *
 * Card text fields use the asset URI directly (`![Alt](embeded://...)`, `<audio src="...">`),
 * so deleting an asset must also clean those references instead of leaving dangling links.
 */

const FIELD_LABELS = {
    name: 'Character name',
    description: 'Description',
    personality: 'Personality',
    scenario: 'Scenario',
    first_mes: 'First message',
    mes_example: 'Example messages',
    system_prompt: 'System prompt',
    post_history_instructions: 'Post-history instructions',
    creator_notes: 'Creator notes',
    nickname: 'Nickname',
    creator: 'Creator',
    character_version: 'Character version',
    tags: 'Tags',
};

const GREETING_FIELDS = {
    alternate_greetings: 'Alternate greeting',
    group_only_greetings: 'Group greeting',
};

const ENTRY_LABELS = {
    content: 'Content',
    name: 'Name',
    comment: 'Comment',
    keys: 'Primary keys',
    secondary_keys: 'Secondary keys',
};

function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function countOccurrences(text, uri) {
    let count = 0;
    let offset = 0;
    while (true) {
        const index = text.indexOf(uri, offset);
        if (index === -1) return count;
        count += 1;
        offset = index + uri.length;
    }
}

function addStringReference(value, path, label, uri, references) {
    if (typeof value !== 'string' || !value.includes(uri)) return;
    references.push({path, label, occurrences: countOccurrences(value, uri)});
}

function scanGeneric(value, path, label, uri, references) {
    if (typeof value === 'string') {
        addStringReference(value, path, label, uri, references);
        return;
    }
    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            scanGeneric(item, `${path}[${index}]`, `${label} ${index + 1}`, uri, references);
        });
        return;
    }
    if (!isObject(value)) return;
    for (const [key, item] of Object.entries(value)) {
        scanGeneric(item, `${path}.${key}`, `${label}.${key}`, uri, references);
    }
}

function scanBook(book, uri, references) {
    if (!isObject(book)) return;
    addStringReference(book.name, 'character_book.name', 'Lorebook name', uri, references);
    addStringReference(book.description, 'character_book.description', 'Lorebook description', uri, references);

    if (!Array.isArray(book.entries)) return;
    book.entries.forEach((entry, index) => {
        const base = `character_book.entries[${index}]`;
        if (!isObject(entry)) {
            scanGeneric(entry, base, `Lorebook entry ${index + 1}`, uri, references);
            return;
        }
        const title = String(entry.name || entry.comment || `Entry ${index + 1}`).trim();
        const prefix = `Lorebook entry "${title}"`;
        for (const [key, value] of Object.entries(entry)) {
            if (key === 'keys' || key === 'secondary_keys') {
                if (Array.isArray(value)) {
                    value.forEach((item, keyIndex) => {
                        addStringReference(
                            item,
                            `${base}.${key}[${keyIndex}]`,
                            `${prefix} · ${ENTRY_LABELS[key]} ${keyIndex + 1}`,
                            uri,
                            references,
                        );
                    });
                } else {
                    addStringReference(value, `${base}.${key}`, `${prefix} · ${ENTRY_LABELS[key]}`, uri, references);
                }
                continue;
            }
            const fieldLabel = ENTRY_LABELS[key];
            if (fieldLabel) {
                addStringReference(value, `${base}.${key}`, `${prefix} · ${fieldLabel}`, uri, references);
            } else {
                scanGeneric(value, `${base}.${key}`, `${prefix} · ${key}`, uri, references);
            }
        }
    });
}

/**
 * Lists every card location whose text contains the asset URI, with human-readable labels.
 * The `assets` array itself is skipped because the asset is being removed from it.
 *
 * @param {Object} cardData CCv3 `card.data`
 * @param {string} uri
 * @returns {Array<{path: string, label: string, occurrences: number}>}
 */
export function findAssetReferences(cardData, uri) {
    if (!isObject(cardData) || typeof uri !== 'string' || uri.length === 0) return [];
    const references = [];

    for (const [key, value] of Object.entries(cardData)) {
        if (key === 'assets') continue;
        if (key === 'character_book') {
            scanBook(value, uri, references);
            continue;
        }
        if (GREETING_FIELDS[key] && Array.isArray(value)) {
            value.forEach((item, index) => {
                addStringReference(item, `${key}[${index}]`, `${GREETING_FIELDS[key]} ${index + 1}`, uri, references);
            });
            continue;
        }
        if (key === 'creator_notes_multilingual' && isObject(value)) {
            for (const [code, text] of Object.entries(value)) {
                addStringReference(
                    text,
                    `creator_notes_multilingual.${code}`,
                    `Creator notes (${code})`,
                    uri,
                    references,
                );
            }
            continue;
        }
        const label = FIELD_LABELS[key];
        if (label) {
            if (Array.isArray(value)) {
                value.forEach((item, index) => {
                    addStringReference(item, `${key}[${index}]`, `${label} ${index + 1}`, uri, references);
                });
            } else {
                addStringReference(value, key, label, uri, references);
            }
            continue;
        }
        scanGeneric(value, key, key, uri, references);
    }

    return references;
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Removes inline matches together with the spaces that surrounded them, so "word ![x](uri) word"
 * becomes "word word" rather than leaving a double space, and trailing spaces disappear.
 */
function removeInline(text, pattern, flags = '') {
    const regex = new RegExp(`([ \\t]*)${pattern}([ \\t]*)`, `g${flags}`);
    return text.replace(regex, (match, leading, trailing, offset, source) => {
        const before = offset > 0 ? source[offset - 1] : '';
        const afterIndex = offset + match.length;
        const after = afterIndex < source.length ? source[afterIndex] : '';
        const atLineStart = before === '' || before === '\n' || before === '\r';
        const atLineEnd = after === '' || after === '\n' || after === '\r';
        if (atLineStart || atLineEnd) return '';
        if (/[\s.,!?;:)\]]/.test(after) || before === '(' || before === '[') return '';
        return ' ';
    });
}

/**
 * Removes markdown/HTML media markup that points at the URI, then any bare URI leftovers.
 * Other text and other asset URIs are left untouched.
 *
 * @param {string} text
 * @param {string} uri
 * @returns {string}
 */
export function removeAssetReferences(text, uri) {
    if (typeof text !== 'string' || typeof uri !== 'string' || uri.length === 0 || !text.includes(uri)) {
        return text;
    }

    const escaped = escapeRegExp(uri);
    const markdown = `!?\\[[^\\]\\n]*\\]\\(\\s*<?${escaped}>?(?:\\s+(?:"[^"]*"|'[^']*'))?\\s*\\)`;
    const tag = `<(?:img|audio|video|source|track)\\b[^>]*${escaped}[^>]*>`;
    const paired = `<(audio|video)\\b[^>]*${escaped}[^>]*>[\\s\\S]*?<\\/\\1>`;

    let result = text;
    // A line that only held a single reference disappears completely, including its newline.
    result = result.replace(new RegExp(`^[ \\t]*(?:${markdown}|${tag})[ \\t]*(?:\\r?\\n|$)`, 'gim'), '');
    result = result.replace(new RegExp(paired, 'gi'), '');
    result = removeInline(result, markdown);
    result = removeInline(result, tag, 'i');
    result = removeInline(result, `<${escaped}>`);
    result = removeInline(result, escaped);
    return result;
}

/**
 * Returns a copy of card data with references to `uri` cleaned from every string field.
 * `data.assets` is copied as-is; the caller removes the deleted entry explicitly.
 *
 * @param {Object} cardData
 * @param {string} uri
 * @returns {Object}
 */
export function removeAssetReferencesInData(cardData, uri) {
    if (!isObject(cardData) || typeof uri !== 'string' || uri.length === 0) return cardData;

    const clean = (value) => {
        if (typeof value === 'string') {
            return value.includes(uri) ? removeAssetReferences(value, uri) : value;
        }
        if (Array.isArray(value)) return value.map(clean);
        if (!isObject(value)) return value;
        const next = {};
        for (const [key, item] of Object.entries(value)) {
            // defineProperty keeps a literal "__proto__" key as data instead of mutating the prototype.
            Object.defineProperty(next, key, {
                configurable: true,
                enumerable: true,
                writable: true,
                value: clean(item),
            });
        }
        return next;
    };

    const nextData = {};
    for (const [key, value] of Object.entries(cardData)) {
        Object.defineProperty(nextData, key, {
            configurable: true,
            enumerable: true,
            writable: true,
            value: key === 'assets' ? value : clean(value),
        });
    }
    return nextData;
}
