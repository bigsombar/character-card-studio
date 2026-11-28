const EMBEDED_PREFIX = 'embeded://';

function stripExtension(filename) {
    return filename.replace(/\.[^.]+$/, '');
}

/**
 * Uses the asset name, except for the convention-only `main` name where the file stem is more
 * descriptive (for example `nora-main` instead of `main`).
 */
function labelFor(asset) {
    const name = typeof asset?.name === 'string' ? asset.name.trim() : '';
    if (name && name !== 'main') return name;

    const uri = typeof asset?.uri === 'string' ? asset.uri.trim() : '';
    if (uri.startsWith(EMBEDED_PREFIX)) {
        const filename = uri.slice(EMBEDED_PREFIX.length).split('/').filter(Boolean).pop() ?? '';
        const stem = stripExtension(filename);
        if (stem) return stem;
    }

    return name || 'asset';
}

function humanize(label) {
    const text = String(label).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) return 'asset';
    return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeAlt(text) {
    return text.replace(/\\/g, '\\\\').replace(/[[\]]/g, '\\$&');
}

/**
 * Builds a markdown image reference for an asset, e.g.
 * `![Break room night](embeded://assets/background/images/break-room-night.png)`.
 *
 * Returns `null` for `data:` URIs: inlining megabytes of base64 into prose is never a useful
 * short link, and the asset's canonical form is an `embeded://` entry inside CHARX.
 *
 * @param {{name?: string, uri?: string}} asset
 * @returns {string|null}
 */
export function assetMarkdownLink(asset) {
    const uri = typeof asset?.uri === 'string' ? asset.uri.trim() : '';
    if (!uri || uri.startsWith('data:')) return null;

    const alt = escapeAlt(humanize(labelFor(asset)));
    const destination = /[\s()<>]/.test(uri)
        ? `<${uri.replace(/</g, '%3C').replace(/>/g, '%3E')}>`
        : uri;
    return `![${alt}](${destination})`;
}

export default assetMarkdownLink;
