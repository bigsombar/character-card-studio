/**
 * Megapixel sizing shared by the portrait dialog and the image-asset compressor.
 *
 * Sizes are expressed in megapixels because that is what determines the exported file weight and
 * is easier to reason about than a long-edge limit. Both sides snap to a 16 px grid so the result
 * stays friendly to texture decoding on the runtime side.
 */

const GRID = 16;
const MIN_SIDE = 16;

/** Megapixel targets offered by both compression dialogs. */
export const MP_PRESETS = [2, 1.5, 1, 0.5];

function snapToGrid(value) {
    return Math.max(MIN_SIDE, Math.round(value / GRID) * GRID);
}

/**
 * Converts a megapixel target into concrete pixel dimensions while rounding both sides to a
 * multiple of 16. Rounding the sides independently means the snapped ratio can differ from the
 * source ratio by up to half a grid step, so callers must draw a {@link centeredSourceCrop} of the
 * source into this box instead of the whole image.
 *
 * @param {number} width Source width in pixels
 * @param {number} height Source height in pixels
 * @param {number} megapixels Requested megapixels
 * @returns {{width: number, height: number}}
 */
export function targetDimensions(width, height, megapixels) {
    const sourceArea = Math.max(1, width * height);
    const requestedArea = Math.max(1, megapixels * 1_000_000);
    const scale = Math.sqrt(requestedArea / sourceArea);

    return {
        height: snapToGrid(height * scale),
        width: snapToGrid(width * scale),
    };
}

/**
 * Largest centred source rectangle whose aspect ratio matches the snapped target exactly.
 *
 * Drawing the whole source into a 16 px snapped canvas would stretch it (up to ~0.7% on a 1000 px
 * side). Drawing this rectangle instead keeps every feature in proportion and trims only a few
 * pixels from the longer side.
 *
 * @param {number} width Source width in pixels
 * @param {number} height Source height in pixels
 * @param {number} targetWidth Snapped target width
 * @param {number} targetHeight Snapped target height
 * @returns {{x: number, y: number, width: number, height: number}} Sub-rectangle to draw
 */
export function centeredSourceCrop(width, height, targetWidth, targetHeight) {
    const targetRatio = targetWidth / targetHeight;
    const sourceRatio = width / height;

    if (Math.abs(sourceRatio - targetRatio) < 1e-9) {
        return { height, width, x: 0, y: 0 };
    }

    if (sourceRatio > targetRatio) {
        const cropWidth = Math.min(width, height * targetRatio);
        return { height, width: cropWidth, x: (width - cropWidth) / 2, y: 0 };
    }

    const cropHeight = Math.min(height, width / targetRatio);
    return { height: cropHeight, width, x: 0, y: (height - cropHeight) / 2 };
}

/**
 * Whether a target actually reduces an image once both sides are snapped. Grid rounding can map a
 * target back to the source dimensions, and upscaling would only add bytes.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} megapixels
 * @returns {boolean}
 */
export function shrinksAt(width, height, megapixels) {
    const target = targetDimensions(width, height, megapixels);
    return target.width <= width
        && target.height <= height
        && (target.width < width || target.height < height);
}

/**
 * Human-readable megapixel count for before/after lines.
 *
 * @param {number} width
 * @param {number} height
 * @returns {string}
 */
export function formatMegapixels(width, height) {
    return `${Number(((width * height) / 1_000_000).toFixed(2))} MP`;
}
