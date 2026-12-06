export async function dataUrlToBlob(dataUrl, {maxBytes = 0} = {}) {
    // Base64 expands by ~4/3; reject an obviously oversized string before the browser decodes it.
    if (maxBytes > 0 && typeof dataUrl === 'string' && dataUrl.length > maxBytes * 1.5) {
        throw new Error('Data URL is larger than the allowed limit.');
    }
    const blob = await fetch(dataUrl).then((response) => response.blob());
    if (maxBytes > 0 && blob.size > maxBytes) {
        throw new Error('Data URL is larger than the allowed limit.');
    }
    return blob;
}

export function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

export function formatByteSizeShort(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    // Revoking immediately can cancel large downloads before the browser has read the blob.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
