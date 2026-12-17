import {
    MEDIA_KIND,
    blobImageLimitError,
    extensionFromFilename,
    extensionsForAssetType,
    imageLimitError,
    mediaKindForAssetType,
    mediaKindForExtension,
    safeExtension,
    typeOptionsForMedia,
    validateAssetFile,
} from './media';
import { makePngFixture } from '../test/pngTestKit';

function makeFile(name, type, size = 10) {
    return new File([new Uint8Array(size)], name, {type});
}

describe('media helpers', () => {
    test('detects extensions and media kinds', () => {
        expect(extensionFromFilename('portrait.PNG')).toBe('png');
        expect(extensionFromFilename('no-extension')).toBe('');
        expect(mediaKindForExtension('jpg')).toBe(MEDIA_KIND.image);
        expect(mediaKindForExtension('webm')).toBe(MEDIA_KIND.video);
        expect(mediaKindForExtension('mov')).toBe(MEDIA_KIND.video);
        expect(mediaKindForExtension('ogg')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForExtension('opus')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForExtension('m4a')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForExtension('aac')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForExtension('flac')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForExtension('jfif')).toBe(MEDIA_KIND.image);
        expect(mediaKindForExtension('exe')).toBe(MEDIA_KIND.other);
    });

    test('maps asset types to expected media kinds and picker extensions', () => {
        expect(mediaKindForAssetType('icon')).toBe(MEDIA_KIND.image);
        expect(mediaKindForAssetType('emotion')).toBe(MEDIA_KIND.image);
        expect(mediaKindForAssetType('x_voice')).toBe(MEDIA_KIND.audio);
        expect(mediaKindForAssetType('x_video')).toBe(MEDIA_KIND.video);
        expect(mediaKindForAssetType('other')).toBeNull();
        expect(mediaKindForAssetType('x_custom')).toBeNull();

        expect(extensionsForAssetType('icon')).toContain('png');
        expect(extensionsForAssetType('icon')).not.toContain('mp3');
        expect(extensionsForAssetType('x_audio')).toEqual(expect.arrayContaining(['mp3', 'wav', 'ogg', 'm4a', 'flac']));
        expect(extensionsForAssetType('x_audio')).not.toContain('png');
        expect(extensionsForAssetType('other')).toEqual(expect.arrayContaining(['png', 'mp3', 'mp4']));
    });

    test('only accepts plain lowercase extensions', () => {
        expect(safeExtension('PNG')).toBe('png');
        expect(safeExtension('.jpeg')).toBe('jpeg');
        expect(safeExtension('png/../../card.json')).toBe('');
        expect(safeExtension('png/%2e%2e/evil')).toBe('');
        expect(safeExtension('a.b')).toBe('');
        expect(safeExtension('x'.repeat(17))).toBe('');
        expect(safeExtension('')).toBe('');
    });

    test('offers media-appropriate type options', () => {
        expect(typeOptionsForMedia(MEDIA_KIND.image)).toContain('icon');
        expect(typeOptionsForMedia(MEDIA_KIND.audio)).toContain('x_audio');
        expect(typeOptionsForMedia(MEDIA_KIND.video)).toContain('x_video');
    });

    test('checks image header dimensions against decode limits', () => {
        expect(imageLimitError(null)).toBeNull();
        expect(imageLimitError({width: 8192, height: 2048})).toBeNull();
        expect(imageLimitError({width: 8193, height: 10})).toMatch(/too large/i);
        expect(imageLimitError({width: 9000, height: 10})).toMatch(/too large/i);
        expect(imageLimitError({width: 6000, height: 6000})).toMatch(/too large/i);
        expect(imageLimitError({width: 3000, height: 3000})).toBeNull();
        expect(imageLimitError({width: 3000, height: 3000}, true)).toMatch(/per frame/i);
        expect(imageLimitError({width: 2000, height: 2000}, true)).toBeNull();
    });

    test('reads image limits from a blob header without decoding pixels', async () => {
        const small = new Blob([makePngFixture({width: 10, height: 10})], {type: 'image/png'});
        const huge = new Blob([makePngFixture({width: 9000, height: 9000})], {type: 'image/png'});

        expect(await blobImageLimitError(small)).toBeNull();
        expect(await blobImageLimitError(huge)).toMatch(/Image is too large/);
        expect(await blobImageLimitError(new Blob(['not an image']))).toBeNull();
    });

    test('accepts supported files', () => {
        const result = validateAssetFile(makeFile('card-portrait.png', 'image/png'));
        expect(result.ok).toBe(true);
        expect(result.ext).toBe('png');
        expect(result.mediaKind).toBe(MEDIA_KIND.image);
        expect(result.errors).toEqual([]);
    });

    test('rejects unsupported and empty files', () => {
        const result = validateAssetFile(makeFile('malware.exe', 'application/octet-stream'));
        expect(result.ok).toBe(false);
        expect(result.errors.join(' ')).toMatch(/unsupported/i);

        const empty = validateAssetFile(makeFile('empty.png', 'image/png', 0));
        expect(empty.ok).toBe(false);
        expect(empty.errors.join(' ')).toMatch(/empty/i);
    });

    test('warns about MIME/extension mismatch', () => {
        const result = validateAssetFile(makeFile('clip.mp4', 'image/png'));
        expect(result.ok).toBe(true);
        expect(result.warnings.length).toBeGreaterThan(0);
    });
});
