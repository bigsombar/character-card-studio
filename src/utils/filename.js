/**
 * Turns a card name into a cross-platform-safe download filename.
 *
 * @param {string} name
 * @param {string} extension Extension without a leading dot
 * @returns {string}
 */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function safeFilename(name, extension) {
    let base = String(name ?? '')
        // eslint-disable-next-line no-control-regex -- control characters must be stripped
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/[\\/:*?"<>|]+/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[.\s]+|[.\s]+$/g, '')
        .slice(0, 120);
    if (!base) base = 'character-card-v3';
    if (WINDOWS_RESERVED.test(base)) base = `_${base}`;
    return `${base}.${extension}`;
}

export default safeFilename;
