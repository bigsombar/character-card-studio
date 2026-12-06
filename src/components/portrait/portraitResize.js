import { MAX_FILE_BYTES } from '../../assets/media';
import { centeredSourceCrop, targetDimensions } from '../../utils/imageSizing';

export { formatMegapixels, targetDimensions } from '../../utils/imageSizing';

/**
 * Portrait compression helpers.
 *
 * The selected portrait can resolve to a `data:` URL, a `blob:` object URL (local IndexedDB
 * assets) or an `https:` URL, so every source is read through `fetch` first. The bytes are then
 * decoded here: browser-image-compression 2.x has no image decoder of its own, and decoding the
 * fetched blob also keeps the canvas untainted for portraits that came from a remote URL.
 */

export async function portraitSourceToFile(source, name = 'card-portrait.png') {
    const response = await fetch(source);
    if (!response.ok) {
        throw new Error('The portrait image could not be loaded.');
    }
    const blob = await response.blob();
    if (blob.size > MAX_FILE_BYTES.image) {
        throw new Error('The portrait image is too large.');
    }
    return new File([blob], name, {type: blob.type || 'image/png'});
}

/**
 * Decodes a portrait into a drawable image and its pixel size.
 *
 * `createImageBitmap` is preferred because it decodes off the main thread; engines that reject the
 * format (or do not implement it) fall back to a detached `<img>` backed by an object URL.
 *
 * @param {string} source data:, blob: or https: URL
 * @returns {Promise<{image: CanvasImageSource, width: number, height: number, size: number, release: Function}>}
 */
async function decodePortrait(source) {
    const file = await portraitSourceToFile(source);

    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file);
            return {
                height: bitmap.height,
                image: bitmap,
                release: () => bitmap.close?.(),
                size: file.size,
                width: bitmap.width,
            };
        } catch {
            // Some formats are rejected by createImageBitmap; the <img> fallback below handles them.
        }
    }

    const url = URL.createObjectURL(file);
    try {
        const image = await new Promise((resolve, reject) => {
            const element = document.createElement('img');
            element.onload = () => resolve(element);
            element.onerror = () => reject(new Error('The portrait image could not be decoded.'));
            element.src = url;
        });
        if (!image.naturalWidth || !image.naturalHeight) {
            throw new Error('The portrait image could not be decoded.');
        }
        return {
            height: image.naturalHeight,
            image,
            release: () => URL.revokeObjectURL(url),
            size: file.size,
            width: image.naturalWidth,
        };
    } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
    }
}

/**
 * Resizes the portrait to the requested megapixels and returns a PNG file whose dimensions are
 * both multiples of 16. The snapped box rarely matches the source ratio exactly, so the source is
 * centre-cropped to it instead of being stretched: nothing is squashed or widened.
 *
 * @param {string} source data:, blob: or https: URL
 * @param {number} megapixels
 * @returns {Promise<File>}
 */
export async function resizePortraitToTarget(source, megapixels) {
    const decoded = await decodePortrait(source);

    try {
        const { width, height } = targetDimensions(decoded.width, decoded.height, megapixels);
        const crop = centeredSourceCrop(decoded.width, decoded.height, width, height);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext('2d');
        if (!context) throw new Error('The portrait could not be prepared for resizing.');

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(decoded.image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);

        const blob = await new Promise((resolve, reject) => {
            if (typeof canvas.toBlob !== 'function') {
                reject(new Error('This browser cannot resize the portrait.'));
                return;
            }
            canvas.toBlob((value) => {
                if (value) resolve(value);
                else reject(new Error('The portrait could not be encoded as PNG.'));
            }, 'image/png');
        });

        return new File([blob], `portrait-${width}x${height}.png`, {type: 'image/png'});
    } finally {
        decoded.release();
    }
}

/**
 * Reads the pixels and byte size behind a portrait source so the dialog can show "before" and
 * "after" numbers without keeping the decoded image around.
 *
 * @param {string} source data:, blob: or https: URL
 * @returns {Promise<{dataUrl: string, width: number, height: number, bytes: number}>}
 */
export async function inspectPortrait(source) {
    const decoded = await decodePortrait(source);
    try {
        return {
            bytes: decoded.size,
            dataUrl: source,
            height: decoded.height,
            width: decoded.width,
        };
    } finally {
        decoded.release();
    }
}
