import { assetMarkdownLink } from '../assets/markdownLink';
import { visitTextFields } from '../assets/remoteMedia';
import { embededUriToPath } from './charxPaths';
import { assetStem } from './risuCompat';

/** RisuAI CBS media macro, e.g. `{{image::desk}}` or `{{emotion::happy}}`. */
const MEDIA_MACRO = /\{\{(image|audio|video|emotion)::([^{}\r\n]+)\}\}/gi;

function cloneCard(card) {
    if (typeof structuredClone === 'function') return structuredClone(card);
    return JSON.parse(JSON.stringify(card));
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderReference(kind, asset, macroName, uri) {
    if (kind === 'audio') return `<audio controls src="${escapeHtml(uri)}"></audio>`;
    if (kind === 'video') return `<video controls src="${escapeHtml(uri)}"></video>`;

    const link = assetMarkdownLink({
        name: typeof asset?.name === 'string' && asset.name !== '' ? asset.name : macroName,
        uri,
    });
    if (link) return link;

    const alt = String(macroName || asset?.name || 'asset').replace(/\\/g, '\\\\').replace(/[[\]]/g, '\\$&');
    return `![${alt}](${uri})`;
}

function addToIndex(index, key, entry) {
    if (!key) return;
    const normalized = key.trim().toLowerCase();
    if (!normalized) return;
    const list = index.get(normalized) ?? [];
    list.push(entry);
    index.set(normalized, list);
}

function uniqueEntry(list) {
    if (!Array.isArray(list) || list.length === 0) return {status: 'missing'};
    const uris = new Set(list.map((entry) => entry.uri));
    if (uris.size > 1) return {status: 'ambiguous'};
    return {status: 'ok', entry: list[0]};
}

/**
 * Recognizes a RisuAI compatibility export and restores its macro references.
 *
 * The strong signal is an `x-risu-asset` whose URI also belongs to a regular asset: the exporter
 * mirrors canonical entries instead of replacing them, which native RisuAI cards do not do. When
 * that signal is absent the function is a no-op, so cards authored directly in RisuAI are left
 * alone.
 *
 * @param {Object} card
 * @param {{cleanup?: boolean}} [options] Remove aliases used by the restore (default true). Set to
 *   false when provenance will remove exactly the aliases the exporter appended.
 * @returns {{card: Object, restored: boolean, converted: number, unresolved: number, warnings: Array}}
 */
export function restoreRisuHeuristic(card, options = {}) {
    const {cleanup = true} = options;
    const data = card?.data;
    const assets = Array.isArray(data?.assets) ? data.assets : [];

    if (!data || assets.length === 0) {
        return {card, restored: false, converted: 0, unresolved: 0, warnings: []};
    }

    const canonicalByUri = new Map();
    const aliasIndex = new Map();
    const emotionIndex = new Map();

    for (const asset of assets) {
        if (!asset || typeof asset.uri !== 'string' || asset.type === 'x-risu-asset') continue;
        canonicalByUri.set(asset.uri, asset);
        if (asset.type === 'emotion') {
            const name = typeof asset.name === 'string' && asset.name !== ''
                ? asset.name
                : assetStem(asset);
            addToIndex(emotionIndex, name, asset);
        }
    }

    let strongSignal = false;
    for (const asset of assets) {
        if (!asset || typeof asset.uri !== 'string' || asset.type !== 'x-risu-asset') continue;
        const name = typeof asset.name === 'string' ? asset.name : '';
        addToIndex(aliasIndex, name, asset);
        if (canonicalByUri.has(asset.uri)) strongSignal = true;
    }

    if (!strongSignal) {
        return {card, restored: false, converted: 0, unresolved: 0, warnings: []};
    }

    const next = cloneCard(card);
    const nextData = next.data;
    const nextAssets = Array.isArray(nextData.assets) ? nextData.assets : [];
    const usedUris = new Set();
    const warnings = [];
    const warningKeys = new Set();
    let converted = 0;
    let unresolved = 0;

    const warn = (code, message) => {
        const key = `${code}\u0000${message}`;
        if (warningKeys.has(key)) return;
        warningKeys.add(key);
        if (warnings.length < 20) warnings.push({code, message});
    };

    visitTextFields(nextData, (value, path) => {
        if (typeof value !== 'string' || !value.includes('{{')) return value;

        return value.replace(MEDIA_MACRO, (full, kindRaw, nameRaw) => {
            const kind = kindRaw.toLowerCase();
            const name = nameRaw.trim();
            const index = kind === 'emotion' ? emotionIndex : aliasIndex;
            const found = uniqueEntry(index.get(name.toLowerCase()));

            if (found.status === 'ambiguous') {
                unresolved += 1;
                warn(
                    'RISU_REVERSE_AMBIGUOUS',
                    `Text references "${full}" in ${path}, but more than one asset uses that macro name. The reference was left unchanged.`,
                );
                return full;
            }
            if (found.status === 'missing') {
                unresolved += 1;
                warn(
                    'RISU_REVERSE_UNRESOLVED',
                    `Text references "${full}" in ${path}, but no matching ${kind === 'emotion' ? 'emotion asset' : 'RisuAI alias'} was found. The reference was left unchanged.`,
                );
                return full;
            }

            const asset = found.entry;
            if (!embededUriToPath(asset.uri)) {
                unresolved += 1;
                warn(
                    'RISU_REVERSE_UNRESOLVED',
                    `Text references "${full}" in ${path}, but its asset URI cannot be embedded. The reference was left unchanged.`,
                );
                return full;
            }

            converted += 1;
            usedUris.add(asset.uri);
            return renderReference(kind, asset, name, asset.uri);
        });
    });

    if (converted === 0) {
        return {card, restored: false, converted: 0, unresolved, warnings: []};
    }

    if (cleanup) {
        nextData.assets = nextAssets.filter((asset) => (
            !(asset?.type === 'x-risu-asset'
                && usedUris.has(asset.uri)
                && canonicalByUri.has(asset.uri))
        ));
        if (nextData.assets.length === 0) delete nextData.assets;
    }

    return {card: next, restored: true, converted, unresolved, warnings};
}

export default restoreRisuHeuristic;
