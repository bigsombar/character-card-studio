import { extensionFromFilename, mediaKindForExtension } from '../assets/media';
import { visitTextFields } from '../assets/remoteMedia';
import { embededUriToPath } from './charxPaths';
import {
    isSillyTavernImportableImage,
    sillyTavernBaseName,
    sillyTavernImageExtension,
    sillyTavernStorageCategory,
    stripImageExtension,
    ST_IMAGE_EXTENSIONS,
} from './sillyTavernCompat';

const MARKDOWN_PATH = /(!\[[^\]]*]\(\s*<?)(\/(?!\/)[^\s)>]+?)(>?(?:\s+["'][^"']*["'])?\s*\))/gi;
const BBCODE_PATH = /(\[img]\s*)(\/(?!\/)[^\s[\]]+)(\s*\[\/img])/gi;
const HTML_IMG_PATH = /(<img\b[^>]*?\bsrc\s*=\s*(["']))\s*(\/(?!\/)[^"'\s]+)\s*(\2[^>]*>)/gi;

function cloneCard(card) {
    if (typeof structuredClone === 'function') return structuredClone(card);
    return JSON.parse(JSON.stringify(card));
}

function looksLikeStPath(path) {
    return path.startsWith('/characters/') || path.startsWith('/user/images/');
}

/**
 * Decodes and classifies a SillyTavern asset URL.
 *
 * The folder is intentionally ignored: the asset category and file name are enough to find the
 * original asset, and ignoring the folder keeps the reverse pass working when a user renamed the
 * card after the compatibility export.
 *
 * @param {string} rawPath
 * @returns {?{key: string, category: string, file: string}}
 */
export function parseSillyTavernPath(rawPath) {
    if (typeof rawPath !== 'string' || !rawPath.startsWith('/') || rawPath.startsWith('//')) return null;

    let decoded;
    try {
        decoded = decodeURIComponent(rawPath);
    } catch {
        return null;
    }

    const parts = decoded.slice(1).split('/');
    if (parts.some((part) => part === '' || part === '.' || part === '..')) return null;

    let category;
    let file;
    if (parts[0] === 'characters' && parts.length === 3) {
        category = 'sprite';
        file = parts[2];
    } else if (parts[0] === 'characters' && parts.length === 4 && parts[2] === 'backgrounds') {
        category = 'background';
        file = parts[3];
    } else if (parts[0] === 'user' && parts[1] === 'images' && parts.length === 4) {
        category = 'misc';
        file = parts[3];
    } else {
        return null;
    }

    const ext = extensionFromFilename(file);
    if (!ext || !ST_IMAGE_EXTENSIONS.has(ext) || mediaKindForExtension(ext) !== 'image') return null;

    return {key: `${category}\u0000${file}`, category, file};
}

/**
 * Builds every path an asset could have had in a SillyTavern export.
 *
 * `sillyTavernBaseName` uses `-` for sprites and `_` for everything else, so a collision rename
 * such as `scene-2` does not round-trip through the re-sanitized name. The second candidate strips
 * a trailing `-N` before sanitizing, which reconstructs the name the exporter started from.
 *
 * @param {Array} assets
 * @returns {Map<string, Array<{uri: string, asset: Object}>>}
 */
export function buildSillyTavernCandidates(assets) {
    const candidates = new Map();

    const add = (category, base, ext, asset) => {
        if (!base) return;
        const key = `${category}\u0000${base}.${ext}`;
        const list = candidates.get(key) ?? [];
        if (!list.some((entry) => entry.uri === asset.uri)) list.push({uri: asset.uri, asset});
        candidates.set(key, list);
    };

    assets.forEach((asset, index) => {
        if (!asset || typeof asset.uri !== 'string') return;
        if (asset.type === 'x-risu-asset') return;

        const category = sillyTavernStorageCategory(asset.type);
        if (category === 'icon') return;
        if (!isSillyTavernImportableImage(asset)) return;

        const ext = sillyTavernImageExtension(asset);
        if (!ext) return;

        const useHyphens = category === 'sprite';
        const fallback = `${category}-${index}`;
        const currentName = typeof asset.name === 'string' ? asset.name : '';
        const stripped = stripImageExtension(currentName, ext);
        const base = sillyTavernBaseName(stripped, {useHyphens, fallback});
        add(category, base, ext, asset);

        const renamed = /^(.*)-(\d+)$/.exec(stripped.trim());
        if (renamed) {
            const stemBase = sillyTavernBaseName(renamed[1], {useHyphens, fallback});
            const candidate = `${stemBase}-${renamed[2]}`;
            if (candidate !== base) add(category, candidate, ext, asset);
        }
    });

    return candidates;
}

/**
 * Recognizes and reverses an older SillyTavern compatibility export without provenance.
 *
 * New exports carry an exact reference manifest; this path is the best-effort fallback for
 * archives created before that metadata existed. It only rewrites the three media syntaxes the
 * forward pass touches and leaves every unresolved path byte-for-byte intact.
 *
 * @param {Object} card
 * @returns {{card: Object, restored: boolean, converted: number, unresolved: number, warnings: Array}}
 */
export function restoreSillyTavernHeuristic(card) {
    const data = card?.data;
    const assets = Array.isArray(data?.assets) ? data.assets : [];
    if (!data || assets.length === 0) {
        return {card, restored: false, converted: 0, unresolved: 0, warnings: []};
    }

    const candidates = buildSillyTavernCandidates(assets);
    const mapping = new Map();
    for (const [key, list] of candidates) {
        const uris = new Set(list.map((entry) => entry.uri).filter((uri) => embededUriToPath(uri)));
        if (uris.size === 1) mapping.set(key, [...uris][0]);
    }
    if (mapping.size === 0) {
        return {card, restored: false, converted: 0, unresolved: 0, warnings: []};
    }

    const next = cloneCard(card);
    const nextData = next.data;
    const warnings = [];
    const warningKeys = new Set();
    const unresolvedPaths = new Set();
    let converted = 0;
    let unresolved = 0;

    const warn = (code, message) => {
        const key = `${code}\u0000${message}`;
        if (warningKeys.has(key)) return;
        warningKeys.add(key);
        if (warnings.length < 20) warnings.push({code, message});
    };

    const resolve = (rawPath) => {
        const parsed = parseSillyTavernPath(rawPath);
        if (parsed) return {parsed, uri: mapping.get(parsed.key) ?? null};
        if (looksLikeStPath(rawPath)) return {parsed: null, uri: null};
        return null;
    };

    const countUnresolved = (rawPath, path) => {
        if (unresolvedPaths.has(rawPath)) return;
        unresolvedPaths.add(rawPath);
        unresolved += 1;
        warn(
            'ST_REVERSE_UNRESOLVED',
            `Text references "${rawPath}" in ${path}, but no matching asset was found. The reference was left unchanged.`,
        );
    };

    visitTextFields(nextData, (value, path) => {
        if (typeof value !== 'string' || !value.includes('/')) return value;

        let text = value.replace(MARKDOWN_PATH, (full, before, rawPath, after) => {
            const found = resolve(rawPath);
            if (!found) return full;
            if (!found.uri) {
                countUnresolved(rawPath, path);
                return full;
            }
            converted += 1;
            return `${before}${found.uri}${after}`;
        });

        text = text.replace(BBCODE_PATH, (full, before, rawPath, after) => {
            const found = resolve(rawPath);
            if (!found) return full;
            if (!found.uri) {
                countUnresolved(rawPath, path);
                return full;
            }
            converted += 1;
            return `${before}${found.uri}${after}`;
        });

        text = text.replace(HTML_IMG_PATH, (full, before, _quote, rawPath, after) => {
            const found = resolve(rawPath);
            if (!found) return full;
            if (!found.uri) {
                countUnresolved(rawPath, path);
                return full;
            }
            converted += 1;
            return `${before}${found.uri}${after}`;
        });

        return text;
    });

    if (converted === 0) {
        return {card, restored: false, converted: 0, unresolved, warnings: []};
    }

    return {card: next, restored: true, converted, unresolved, warnings};
}

export default restoreSillyTavernHeuristic;
