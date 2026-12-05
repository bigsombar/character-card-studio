import { visitTextFields } from '../assets/remoteMedia';

/**
 * Provenance for CHARX compatibility exports.
 *
 * A compatibility export rewrites inline media references for SillyTavern or RisuAI. The
 * rewritten text alone does not always carry enough information to restore the original card:
 * RisuAI macros drop alt text and the markdown/BBCode/HTML wrapper, and SillyTavern paths need a
 * reverse lookup that changes when assets are renamed. This module stores the original reference
 * next to its rewritten form under `data.extensions.character_card_studio.compat`, so a future
 * import can restore the card verbatim. Unknown extensions are preserved by CCv3, SillyTavern
 * and RisuAI, so the block is invisible to other frontends.
 */

export const COMPAT_EXTENSION_KEY = 'character_card_studio';
export const COMPAT_PROVENANCE_VERSION = 1;

const PLACEHOLDER_TERMINATOR = '\u0000\u0001';

function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Creates an empty provenance block for one compatibility mode.
 *
 * @param {'risu'|'sillytavern'} mode
 * @returns {{version: number, mode: string, references: Object, addedAssets: Array, renamedAssets: Array}}
 */
export function createProvenance(mode) {
    return {
        version: COMPAT_PROVENANCE_VERSION,
        mode,
        references: {},
        addedAssets: [],
        renamedAssets: [],
    };
}

/**
 * Collects replaced references in the order they end up in the text.
 *
 * The export replaces media references with placeholders, runs every regex pass, then calls
 * `finalize`. This preserves the final text order even when markdown, BBCode and HTML references
 * are interleaved, which a simple per-pass append would not do.
 *
 * @param {string} originalText Text before the compatibility rewrite
 * @returns {{
 *   placeholder: (original: string, converted: string) => string,
 *   finalize: (text: string, path: string, provenance: Object) => string,
 * }}
 */
export function createReferenceRecorder(originalText) {
    let prefix = '\u0000CCS_REF_';
    const text = typeof originalText === 'string' ? originalText : '';
    while (text.includes(prefix)) prefix += '_';

    const entries = new Map();
    let nextIndex = 0;

    return {
        placeholder(original, converted) {
            const index = nextIndex;
            nextIndex += 1;
            entries.set(index, {original, converted});
            return `${prefix}${index}${PLACEHOLDER_TERMINATOR}`;
        },

        finalize(value, path, provenance) {
            if (typeof value !== 'string') return value;

            let result = '';
            let cursor = 0;
            while (cursor < value.length) {
                const start = value.indexOf(prefix, cursor);
                if (start === -1) {
                    result += value.slice(cursor);
                    break;
                }

                result += value.slice(cursor, start);
                const end = value.indexOf(PLACEHOLDER_TERMINATOR, start + prefix.length);
                if (end === -1) {
                    result += value.slice(start);
                    break;
                }

                const index = Number(value.slice(start + prefix.length, end));
                const entry = entries.get(index);
                if (!entry) {
                    result += value.slice(start, end + PLACEHOLDER_TERMINATOR.length);
                } else {
                    recordReference(provenance, path, entry.original, entry.converted);
                    result += entry.converted;
                }
                cursor = end + PLACEHOLDER_TERMINATOR.length;
            }

            return result;
        },
    };
}

/**
 * Records one original → rewritten reference pair for a text field.
 *
 * @param {Object} provenance
 * @param {string} path Field path used by `visitTextFields`
 * @param {string} original Original markdown/BBCode/HTML reference
 * @param {string} converted Reference written to the compatibility export
 */
export function recordReference(provenance, path, original, converted) {
    if (!isObject(provenance) || typeof path !== 'string') return;
    if (typeof original !== 'string' || typeof converted !== 'string') return;
    if (original === '' || converted === '' || original === converted) return;

    const references = isObject(provenance.references) ? provenance.references : {};
    const list = Array.isArray(references[path]) ? references[path] : [];
    list.push({original, converted});
    references[path] = list;
    provenance.references = references;
}

/**
 * Records an asset the compatibility export appended. Reverse import removes exactly these
 * entries, leaving any aliases that already existed on the card untouched.
 *
 * @param {Object} provenance
 * @param {{type?: string, name?: string, ext?: string, uri?: string}} asset
 */
export function recordAddedAsset(provenance, asset) {
    if (!isObject(provenance) || !isObject(asset) || typeof asset.uri !== 'string') return;
    provenance.addedAssets.push({
        type: typeof asset.type === 'string' ? asset.type : '',
        name: typeof asset.name === 'string' ? asset.name : '',
        ext: typeof asset.ext === 'string' ? asset.ext : '',
        uri: asset.uri,
    });
}

/**
 * Records an asset whose name the SillyTavern export changed to avoid a collision. Reverse import
 * restores the original name so a later export produces the same paths.
 *
 * @param {Object} provenance
 * @param {{uri: string, from: string, to: string}} rename
 */
export function recordRenamedAsset(provenance, rename) {
    if (!isObject(provenance) || !isObject(rename)) return;
    if (typeof rename.uri !== 'string' || typeof rename.from !== 'string' || typeof rename.to !== 'string') return;
    if (rename.from === rename.to) return;
    provenance.renamedAssets.push({uri: rename.uri, from: rename.from, to: rename.to});
}

/** Returns true when the provenance block carries anything worth storing. */
export function hasProvenanceData(provenance) {
    if (!isObject(provenance)) return false;
    const references = isObject(provenance.references) ? provenance.references : {};
    const hasReferences = Object.values(references).some((list) => Array.isArray(list) && list.length > 0);
    return hasReferences
        || (Array.isArray(provenance.addedAssets) && provenance.addedAssets.length > 0)
        || (Array.isArray(provenance.renamedAssets) && provenance.renamedAssets.length > 0);
}

/**
 * Merges the provenance block into `data.extensions` without dropping other custom extensions.
 *
 * @param {Object} card
 * @param {Object} provenance
 * @returns {Object} The same card
 */
export function attachProvenance(card, provenance) {
    if (!isObject(card?.data) || !hasProvenanceData(provenance)) return card;

    const extensions = isObject(card.data.extensions) ? card.data.extensions : {};
    const existing = isObject(extensions[COMPAT_EXTENSION_KEY]) ? extensions[COMPAT_EXTENSION_KEY] : {};
    card.data.extensions = {
        ...extensions,
        [COMPAT_EXTENSION_KEY]: {
            ...existing,
            compat: provenance,
        },
    };
    return card;
}

/**
 * Reads and validates a provenance block. Invalid or newer blocks are ignored so an import never
 * trusts arbitrary extension data.
 *
 * @param {Object} card
 * @returns {?{version: number, mode: string, references: Object, addedAssets: Array, renamedAssets: Array}}
 */
export function readProvenance(card) {
    const block = card?.data?.extensions?.[COMPAT_EXTENSION_KEY]?.compat;
    if (!isObject(block) || block.version !== COMPAT_PROVENANCE_VERSION) return null;
    if (block.mode !== 'risu' && block.mode !== 'sillytavern') return null;

    const references = {};
    let referenceCount = 0;
    if (isObject(block.references)) {
        for (const [path, list] of Object.entries(block.references)) {
            if (typeof path !== 'string' || path.length > 300 || !Array.isArray(list)) continue;
            const entries = [];
            for (const entry of list) {
                if (!isObject(entry)) continue;
                if (typeof entry.original !== 'string' || typeof entry.converted !== 'string') continue;
                if (entry.original === '' || entry.converted === '') continue;
                entries.push({original: entry.original, converted: entry.converted});
                referenceCount += 1;
                if (referenceCount > 20000) return null;
            }
            if (entries.length > 0) references[path] = entries;
        }
    }

    const addedAssets = [];
    if (Array.isArray(block.addedAssets)) {
        for (const asset of block.addedAssets) {
            if (!isObject(asset) || typeof asset.uri !== 'string') continue;
            addedAssets.push({
                type: typeof asset.type === 'string' ? asset.type : '',
                name: typeof asset.name === 'string' ? asset.name : '',
                ext: typeof asset.ext === 'string' ? asset.ext : '',
                uri: asset.uri,
            });
            if (addedAssets.length > 10000) return null;
        }
    }

    const renamedAssets = [];
    if (Array.isArray(block.renamedAssets)) {
        for (const rename of block.renamedAssets) {
            if (!isObject(rename)) continue;
            if (typeof rename.uri !== 'string' || typeof rename.from !== 'string' || typeof rename.to !== 'string') continue;
            renamedAssets.push({uri: rename.uri, from: rename.from, to: rename.to});
            if (renamedAssets.length > 10000) return null;
        }
    }

    return {
        version: COMPAT_PROVENANCE_VERSION,
        mode: block.mode,
        references,
        addedAssets,
        renamedAssets,
    };
}

/** Removes our compat block while preserving every other extension. */
export function removeProvenance(card) {
    const extensions = card?.data?.extensions;
    if (!isObject(extensions)) return;

    const block = extensions[COMPAT_EXTENSION_KEY];
    if (!isObject(block) || !isObject(block.compat)) return;

    const rest = {...block};
    delete rest.compat;
    if (Object.keys(rest).length === 0) delete extensions[COMPAT_EXTENSION_KEY];
    else extensions[COMPAT_EXTENSION_KEY] = rest;
}

/**
 * Replaces the rewritten references back with their stored originals.
 *
 * Entries are stored in final text order, so a per-field cursor restores repeated references
 * correctly even when they share the same rewritten form.
 *
 * @param {Object} card
 * @param {Object} provenance
 * @returns {{converted: number, unresolved: number}}
 */
export function applyProvenanceReferences(card, provenance) {
    const data = card?.data;
    if (!isObject(data) || !isObject(provenance?.references)) {
        return {converted: 0, unresolved: 0};
    }

    let converted = 0;
    let unresolved = 0;

    visitTextFields(data, (value, path) => {
        const entries = provenance.references[path];
        if (!Array.isArray(entries) || entries.length === 0) return value;

        let text = value;
        let cursor = 0;
        for (let index = 0; index < entries.length; index++) {
            const entry = entries[index];
            const found = text.indexOf(entry.converted, cursor);
            if (found === -1) {
                // Entries are stored in final text order. Once one is missing the rest cannot be
                // aligned safely, so leave them for the fallback heuristic instead of rescanning
                // the whole field for every entry.
                unresolved += entries.length - index;
                break;
            }
            text = `${text.slice(0, found)}${entry.original}${text.slice(found + entry.converted.length)}`;
            cursor = found + entry.original.length;
            converted += 1;
        }
        return text;
    });

    return {converted, unresolved};
}

function assetKey(asset) {
    if (!isObject(asset) || typeof asset.uri !== 'string') return '';
    return [
        typeof asset.type === 'string' ? asset.type : '',
        typeof asset.name === 'string' ? asset.name : '',
        typeof asset.ext === 'string' ? asset.ext : '',
        asset.uri,
    ].join('\u0000');
}

/**
 * Scans card data outside `data.assets` for a URI. Used before dropping a portrait mirror that a
 * user may have referenced manually after the compatibility export.
 */
export function dataReferencesUri(data, uri) {
    if (!isObject(data) || typeof uri !== 'string' || uri === '') return false;

    const seen = new Set();
    const walk = (value, skipAssets) => {
        if (typeof value === 'string') return value.includes(uri);
        if (!value || typeof value !== 'object') return false;
        if (seen.has(value)) return false;
        seen.add(value);

        if (Array.isArray(value)) return value.some((item) => walk(item, false));

        for (const [key, child] of Object.entries(value)) {
            if (skipAssets && key === 'assets') continue;
            if (walk(child, false)) return true;
        }
        return false;
    };

    return walk(data, true);
}

/**
 * Restores asset names the SillyTavern export changed to avoid a file-name collision.
 *
 * Duplicate names are intentional: the exporter renamed a later asset only because an earlier
 * asset already used the same base name in the same folder. Restoring the recorded name is
 * therefore safe and keeps a second export byte-identical.
 *
 * @param {Object} card
 * @param {Array<{uri: string, from: string, to: string}>} renamedAssets
 * @returns {{restored: number, warnings: Array}}
 */
export function restoreRenamedAssets(card, renamedAssets) {
    const data = card?.data;
    const assets = Array.isArray(data?.assets) ? data.assets : [];
    let restored = 0;

    if (assets.length === 0 || !Array.isArray(renamedAssets)) {
        return {restored, warnings: []};
    }

    for (const rename of renamedAssets) {
        if (!isObject(rename) || typeof rename.uri !== 'string') continue;
        if (typeof rename.from !== 'string' || typeof rename.to !== 'string') continue;
        if (rename.from === rename.to) continue;

        const asset = assets.find((candidate) => (
            candidate
            && candidate.uri === rename.uri
            && candidate.name === rename.to
        ));
        if (!asset) continue;

        asset.name = rename.from;
        restored += 1;
    }

    return {restored, warnings: []};
}

/**
 * Removes exactly the assets a compatibility export appended. Searching from the end avoids
 * touching an identical asset that existed before the export.
 *
 * @param {Array} assets
 * @param {Array} addedAssets
 * @param {{checkUriUsage?: boolean, data?: Object}} [options]
 * @returns {{assets: Array, removed: number, kept: number}}
 */
export function removeAddedAssets(assets, addedAssets, options = {}) {
    const {checkUriUsage = false, data = null} = options;
    if (!Array.isArray(assets) || !Array.isArray(addedAssets) || addedAssets.length === 0) {
        return {assets: Array.isArray(assets) ? assets : [], removed: 0, kept: 0};
    }

    const counts = new Map();
    for (const asset of addedAssets) {
        const key = assetKey(asset);
        if (!key) continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const remove = new Set();
    let kept = 0;

    for (let index = assets.length - 1; index >= 0; index--) {
        const asset = assets[index];
        const key = assetKey(asset);
        const count = key ? counts.get(key) ?? 0 : 0;
        if (count === 0) continue;

        if (checkUriUsage && data && dataReferencesUri(data, asset.uri)) {
            kept += 1;
            continue;
        }

        counts.set(key, count - 1);
        remove.add(index);
    }

    if (remove.size === 0) return {assets, removed: 0, kept};
    return {
        assets: assets.filter((_, index) => !remove.has(index)),
        removed: remove.size,
        kept,
    };
}
