import { getAsset } from '../storage/assetStore';
import { dataUrlToBlob, downloadBlob } from '../utils/blob';
import { safeFilename } from '../utils/filename';

export function isDownloadableAsset(asset) {
    const uri = asset?.uri;
    return typeof uri === 'string' && (uri.startsWith('embeded://') || uri.startsWith('data:'));
}

export function assetDownloadFilename(asset, extOverride) {
    const ext = String(extOverride || asset?.ext || 'bin').replace(/^\.+/, '').toLowerCase() || 'bin';
    const suffix = `.${ext}`;
    const rawName = String(asset?.name ?? '').trim() || 'asset';
    const baseName = rawName.toLowerCase().endsWith(suffix)
        ? rawName.slice(0, -suffix.length)
        : rawName;
    return safeFilename(baseName.trim() || 'asset', ext);
}

/**
 * Downloads the original stored bytes for a local/data asset, bypassing preview decoding.
 * Opaque `other/` files (fonts, models, documents) and damaged previews remain accessible.
 */
export async function downloadAssetOriginal(asset) {
    if (!isDownloadableAsset(asset)) {
        throw new Error('Only assets stored in this browser can be downloaded.');
    }

    let blob;
    let ext = asset.ext;
    if (asset.uri.startsWith('embeded://')) {
        const record = await getAsset(asset.uri);
        if (!record?.blob) throw new Error('The stored file is missing.');
        blob = record.blob;
        ext = record.ext || ext;
    } else {
        blob = await dataUrlToBlob(asset.uri);
    }

    const filename = assetDownloadFilename(asset, ext);
    downloadBlob(blob, filename);
    return filename;
}
