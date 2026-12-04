import { downloadRemoteMedia } from '../assets/downloadMedia';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;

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

    const url = URL.createObjectURL(blob);
    let image;
    try {
        image = await new Promise((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = reject;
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
