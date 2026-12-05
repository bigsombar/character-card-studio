import { extensionFromFilename, mediaKindForExtension, normalizeExtension } from '../assets/media';
import { createAssetUri, makeUniqueUri } from '../assets/paths';
import { visitTextFields } from '../assets/remoteMedia';
import { embededUriToPath } from './charxPaths';
import {
    attachProvenance,
    createProvenance,
    createReferenceRecorder,
    recordAddedAsset,
    recordRenamedAsset,
} from './compatProvenance';

/**
 * SillyTavern compatibility layer for CHARX exports.
 *
 * SillyTavern 1.19+ imports `.charx` archives natively (`src/charx.js`): it reads
 * `card.json`, uses the first `icon` asset as the avatar and copies the remaining
 * image assets into its own folders. The card text itself is not rewritten, and
 * SillyTavern has no `embeded://` resolver, so inline images end up with a dead
 * source.
 *
 * This module rewrites only the exported copy of the card so those inline images
 * point at the files SillyTavern writes during import:
 *
 * - `emotion` / `expression` images → `characters/<name>/<label>.<ext>` (sprites)
 * - `background` images → `characters/<name>/backgrounds/<label>.<ext>`
 * - every other image → `user/images/<name>/<label>.<ext>`
 * - referenced `icon` / `user_icon` images gain an `other` mirror so SillyTavern stores them
 *   in the image gallery, because the avatar itself has no stable URL.
 *
 * The naming rules below intentionally mirror SillyTavern's `getCharXAssetBaseName`
 * and `sanitize-filename`, including lowercase, hyphen/underscore separators and the
 * `sanitize()` character filter, so the generated URLs match the files on disk.
 * The archive entries and the `data.assets` URIs stay canonical; only the inline
 * references (and, on a name collision, the asset `name`) change.
 */

/** Extensions SillyTavern persists from a CHARX import. Mirrors `CHARX_IMAGE_EXTENSIONS`. */
export const ST_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'apng', 'avif', 'bmp', 'jfif']);
const SPRITE_TYPES = new Set(['emotion', 'expression']);
const BACKGROUND_TYPES = new Set(['background']);
const ICON_TYPES = new Set(['icon', 'user_icon']);

/** Markdown image with an `embeded://` destination, optional title and angle brackets. */
const MARKDOWN_MEDIA = /(!\[[^\]]*]\(\s*<?)(embeded:\/\/[^\s)>]+?)(>?(?:\s+["'][^"']*["'])?\s*\))/gi;
const BBCODE_MEDIA = /(\[img]\s*)(embeded:\/\/[^\s[\]]+)(\s*\[\/img])/gi;
const HTML_IMG = /(<img\b[^>]*?\bsrc\s*=\s*(["']))\s*(embeded:\/\/[^"'\s]+)\s*(\2[^>]*>)/gi;
// SillyTavern never imports audio or video from CHARX, so these are only reported.
const HTML_MEDIA = /(<(?:audio|video)\b[^>]*?\bsrc\s*=\s*(["']))\s*(embeded:\/\/[^"'\s]+)\s*(\2[^>]*>)/gi;

// Mirrors sanitize-filename (the package SillyTavern uses for card and folder names).
const ILLEGAL_FILENAME = /[/?<>\\:*|"]/g;
// eslint-disable-next-line no-control-regex -- sanitize-filename strips C0/C1 control characters.
const CONTROL_FILENAME = /[\u0000-\u001f\u0080-\u009f]/g;
const TRAILING_FILENAME = /[. ]+$/;

function cloneCard(card) {
    if (typeof structuredClone === 'function') return structuredClone(card);
    return JSON.parse(JSON.stringify(card));
}

/**
 * Approximates `sanitize-filename` with its default empty replacement, the way
 * SillyTavern normalizes `data.name` before using it as the asset folder.
 *
 * @param {string} value
 * @returns {string}
 */
export function sillyTavernFilename(value) {
    return String(value ?? '')
        .replace(ILLEGAL_FILENAME, '')
        .replace(CONTROL_FILENAME, '')
        .replace(TRAILING_FILENAME, '')
        .slice(0, 255);
}

/**
 * Asset folder SillyTavern uses for a character: `characters/<this>/...` and
 * `user/images/<this>/...`. Import skips auxiliary assets when the name is empty
 * or changes when sanitized, so this returns `''` in that case.
 *
 * @param {string} name
 * @returns {string}
 */
export function sillyTavernFolderName(name) {
    const raw = String(name ?? '').trim();
    if (!raw) return '';
    const sanitized = sillyTavernFilename(raw);
    return sanitized === raw ? sanitized : '';
}

/** Storage category SillyTavern assigns to an asset type. */
export function sillyTavernStorageCategory(type) {
    const normalized = String(type ?? '').toLowerCase();
    if (SPRITE_TYPES.has(normalized)) return 'sprite';
    if (BACKGROUND_TYPES.has(normalized)) return 'background';
    if (ICON_TYPES.has(normalized)) return 'icon';
    return 'misc';
}

/**
 * Strips a trailing image extension from an asset name, matching SillyTavern's
 * `stripTrailingImageExtension` so `happy.png` does not become `happy.png.png`.
 */
export function stripImageExtension(name, ext) {
    if (!name) return name;
    const lower = name.toLowerCase();
    if (ext && lower.endsWith(`.${ext}`)) return name.slice(0, -(ext.length + 1));
    for (const known of ST_IMAGE_EXTENSIONS) {
        if (lower.endsWith(`.${known}`)) return name.slice(0, -(known.length + 1));
    }
    return name;
}

/** Image extension SillyTavern uses for an asset, from `ext` or the URI filename. */
export function sillyTavernImageExtension(asset) {
    return normalizeExtension(asset?.ext) || extensionFromFilename(asset?.uri ?? '') || '';
}

/** True when SillyTavern persists the asset as an image from a CHARX archive. */
export function isSillyTavernImportableImage(asset) {
    const ext = sillyTavernImageExtension(asset);
    return ST_IMAGE_EXTENSIONS.has(ext) && mediaKindForExtension(ext) === 'image';
}

/**
 * File stem SillyTavern derives from an asset name (lowercase alphanumerics,
 * `-` for sprites and `_` for everything else).
 *
 * @param {string} name
 * @param {{useHyphens?: boolean, fallback: string}} options
 * @returns {string}
 */
export function sillyTavernBaseName(name, { useHyphens = false, fallback }) {
    const cleaned = String(name ?? '').trim();
    if (!cleaned) return fallback.toLowerCase();

    const separator = useHyphens ? '-' : '_';
    const base = cleaned
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, separator)
        .replace(new RegExp(`^${separator}+|${separator}+$`, 'g'), '');

    if (!base) return fallback.toLowerCase();
    const sanitized = sillyTavernFilename(base).toLowerCase();
    return sanitized || fallback.toLowerCase();
}

function encodeSegments(segments) {
    return `/${segments.map((segment) => encodeURIComponent(segment)).join('/')}`;
}

function folderSegments(category, folder) {
    if (category === 'sprite') return ['characters', folder];
    if (category === 'background') return ['characters', folder, 'backgrounds'];
    return ['user', 'images', folder];
}

/**
 * Builds a card whose inline `embeded://` images reference the files SillyTavern
 * extracts on import. Assets keep their archive paths and URIs so SillyTavern can
 * still copy them; only inline references (and collision-forced asset names) change.
 *
 * @param {Object} card Card as written to `card.json` (assets already materialized)
 * @param {{aliases?: Map<string,string>, characterName?: string}} [options] Aliases map
 *   original → final asset URI, and an explicit character name override.
 * @returns {{
 *   card: Object,
 *   converted: number,
 *   renamed: number,
 *   mirrors: number,
 *   copies: Array<{from: string, uri: string}>,
 *   folder: string,
 *   warnings: Array<{code: string, message: string}>,
 * }}
 */
export function convertCardForSillyTavern(card, options = {}) {
    const { aliases = null, characterName } = options;
    const next = cloneCard(card);
    const data = next?.data;
    const warnings = [];
    const assets = Array.isArray(data?.assets) ? data.assets : [];

    if (!data || assets.length === 0) {
        return { card: next, converted: 0, renamed: 0, mirrors: 0, copies: [], folder: '', warnings };
    }

    const folder = sillyTavernFolderName(characterName ?? data.name);
    if (!folder) {
        warnings.push({
            code: 'ST_CHARACTER_FOLDER_INVALID',
            message: 'SillyTavern skips CHARX assets when the character name cannot be used as a folder name. Inline media was left as embeded://.',
        });
        return { card: next, converted: 0, renamed: 0, mirrors: 0, copies: [], folder, warnings };
    }

    const indexByUri = new Map();
    const targets = new Map();
    const usedPaths = new Map();
    const usedUris = new Set(assets.map((item) => item?.uri).filter((uri) => typeof uri === 'string'));
    const mirrors = [];
    const copies = [];
    const provenance = createProvenance('sillytavern');
    let renamed = 0;

    const imageExtension = sillyTavernImageExtension;
    const isImportableImage = isSillyTavernImportableImage;

    // Reserves a file name in a SillyTavern folder, adding -2, -3, … on collisions the way
    // SillyTavern's own imports would otherwise overwrite each other.
    const reservePath = (category, base, ext) => {
        const directory = folderSegments(category, folder);
        let candidate = base;
        let counter = 2;
        while (true) {
            const pathKey = [...directory, `${candidate}.${ext}`].join('/');
            const taken = usedPaths.get(pathKey);
            if (!taken) {
                usedPaths.set(pathKey, true);
                return { candidate, url: encodeSegments([...directory, `${candidate}.${ext}`]) };
            }
            candidate = `${base}-${counter}`;
            counter += 1;
        }
    };

    assets.forEach((asset, order) => {
        if (!asset || typeof asset.uri !== 'string') return;
        if (asset.type === 'x-risu-asset') return;

        if (!indexByUri.has(asset.uri)) indexByUri.set(asset.uri, asset);
        if (!isImportableImage(asset)) return;

        const category = sillyTavernStorageCategory(asset.type);
        const ext = imageExtension(asset);
        // Icons become the avatar, which has no stable URL. They are mirrored only when the
        // text references them (see mirrorIcon below).
        if (category === 'icon') return;

        const useHyphens = category === 'sprite';
        const base = sillyTavernBaseName(
            stripImageExtension(typeof asset.name === 'string' ? asset.name : '', ext),
            { useHyphens, fallback: `${category}-${order}` },
        );
        const reserved = reservePath(category, base, ext);
        if (reserved.candidate !== base) {
            const previousName = typeof asset.name === 'string' ? asset.name : '';
            asset.name = reserved.candidate;
            renamed += 1;
            recordRenamedAsset(provenance, {
                uri: asset.uri,
                from: previousName,
                to: reserved.candidate,
            });
        }
        targets.set(asset.uri, reserved.url);
    });

    /**
     * SillyTavern never copies `icon` and `user_icon` assets, so a referenced portrait gets an
     * `other` mirror in the archive (a second ZIP entry, because the editor keys assets by URI)
     * that SillyTavern stores in the image gallery. The gallery file is what the text points at.
     */
    const mirrorIcon = (asset) => {
        if (!isImportableImage(asset)) return null;
        const ext = imageExtension(asset);
        const base = sillyTavernBaseName(
            stripImageExtension(typeof asset.name === 'string' ? asset.name : '', ext),
            { useHyphens: false, fallback: `misc-${assets.length + mirrors.length}` },
        );
        const reserved = reservePath('misc', base, ext);
        const uri = makeUniqueUri(createAssetUri({ type: 'other', name: reserved.candidate, ext }), usedUris);
        usedUris.add(uri);
        const mirror = { type: 'other', name: reserved.candidate, ext, uri };
        mirrors.push(mirror);
        recordAddedAsset(provenance, mirror);
        copies.push({ from: asset.uri, uri });
        targets.set(asset.uri, reserved.url);
        return reserved.url;
    };

    const missing = new Set();
    const unsupported = new Set();
    let converted = 0;

    const resolve = (uri) => {
        const targetUri = aliases?.get(uri) ?? uri;
        if (!embededUriToPath(targetUri)) {
            missing.add(uri);
            return null;
        }

        const asset = indexByUri.get(targetUri);
        if (!asset) {
            missing.add(uri);
            return null;
        }

        const target = targets.get(targetUri);
        if (target) return target;

        const mirrored = mirrorIcon(asset);
        if (!mirrored) {
            unsupported.add(uri);
            return null;
        }
        return mirrored;
    };

    const convertText = (value, path) => {
        if (typeof value !== 'string' || !value.includes('embeded://')) return value;

        const recorder = createReferenceRecorder(value);

        let text = value.replace(MARKDOWN_MEDIA, (full, before, uri, after) => {
            const url = resolve(uri);
            if (!url) return full;
            converted += 1;
            return recorder.placeholder(full, `${before}${url}${after}`);
        });

        text = text.replace(BBCODE_MEDIA, (full, before, uri, after) => {
            const url = resolve(uri);
            if (!url) return full;
            converted += 1;
            return recorder.placeholder(full, `${before}${url}${after}`);
        });

        text = text.replace(HTML_IMG, (full, before, _quote, uri, after) => {
            const url = resolve(uri);
            if (!url) return full;
            converted += 1;
            return recorder.placeholder(full, `${before}${url}${after}`);
        });

        // Resolving registers the warning; the markup itself stays untouched.
        text.replace(HTML_MEDIA, (full, _before, _quote, uri) => {
            resolve(uri);
            return full;
        });

        return recorder.finalize(text, path, provenance);
    };

    visitTextFields(data, convertText);

    for (const uri of missing) {
        warnings.push({
            code: 'ST_REFERENCE_MISSING',
            message: `Text references "${uri}", but the archive has no matching asset. The reference was left unchanged.`,
        });
    }
    for (const uri of unsupported) {
        warnings.push({
            code: 'ST_REFERENCE_UNSUPPORTED',
            message: `Text references "${uri}", but SillyTavern only imports image assets from CHARX. The reference was left as embeded://.`,
        });
    }

    if (mirrors.length > 0) {
        data.assets = [...assets, ...mirrors];
    }

    attachProvenance(next, provenance);

    return { card: next, converted, renamed, mirrors: mirrors.length, copies, folder, warnings };
}

export default convertCardForSillyTavern;
