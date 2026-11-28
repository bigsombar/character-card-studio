/**
 * Copies text to the clipboard with a legacy fallback for browsers where the async Clipboard API
 * is unavailable or denied (for example an insecure origin).
 *
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function copyText(text) {
    const value = String(text ?? '');

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(value);
            return;
        } catch {
            // Fall through to the selection-based path below.
        }
    }

    if (typeof document === 'undefined') {
        throw new Error('The clipboard is not available in this environment.');
    }

    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);

    try {
        area.select();
        const copied = document.execCommand?.('copy');
        if (!copied) throw new Error('The clipboard is not available in this browser.');
    } finally {
        document.body.removeChild(area);
    }
}

export default copyText;
