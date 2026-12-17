import { downloadRemoteMedia } from '../assets/downloadMedia';
import { MAX_HEADER_PROBE_BYTES, MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE } from '../assets/media';
import { readImageDimensions } from '../assets/mediaProbe';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * Convert an image URL/blob into a PNG ArrayBuffer. The PNG exporter needs actual PNG image
 * data because it strips and embeds tEXt chunks; icon assets may be JPEG, WebP, AVIF or GIF.
 */
export async function imageSourceToPngArrayBuffer(source) {
    let blob;
    if (typeof source === 'string' && /^https:\/\//i.test(source)) {
        // Reuse the capped downloader so a remote icon cannot buffer an unbounded body.
        ({ blob } = await downloadRemoteMedia(source, { expectedKind: 'image' }));
    } else {
        const response = await fetch(source);
        if (!response.ok) throw new Error('Could not read the image source.');
        blob = await response.blob();
    }
    if (blob.size > MAX_IMAGE_BYTES) throw new Error('Image is too large for PNG export.');

    if (blob.type === 'image/png') return blob.arrayBuffer();

    if (typeof document === 'undefined') {
        throw new Error('Image conversion is not available in this environment.');
    }

    // Read the header before the browser allocates a pixel buffer for the decode below.
    try {
        const head = new Uint8Array(await blob.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        const dimensions = readImageDimensions(head);
        if (dimensions && (
            dimensions.width > MAX_IMAGE_SIDE
            || dimensions.height > MAX_IMAGE_SIDE
            || dimensions.width * dimensions.height > MAX_IMAGE_PIXELS
        )) {
            throw new Error('Image is too large for PNG export.');
        }
    } catch (error) {
        if (error.message === 'Image is too large for PNG export.') throw error;
    }

    const url = URL.createObjectURL(blob);
    let image;
    try {
        image = await new Promise((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = () => reject(new Error('The image could not be decoded.'));
            element.src = url;
        });

        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || image.width;
        canvas.height = image.naturalHeight || image.height;
        if (canvas.width * canvas.height > MAX_IMAGE_PIXELS) {
            throw new Error('Image is too large for PNG export.');
        }
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const pngArtifact = await new Promise((resolve) => {
            canvas.toBlob((result) => resolve(result), 'image/png');
        });
        if (!pngArtifact) throw new Error('Could not convert the image to PNG.');
        return pngArtifact.arrayBuffer();
    } finally {
        URL.revokeObjectURL(url);
    }
}

export default imageSourceToPngArrayBuffer;
