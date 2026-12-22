import { describe, expect, test } from 'vitest';

import { videoThumbnailTime } from './thumbnails';

describe('videoThumbnailTime', () => {
    test('samples 5% into typical videos', () => {
        expect(videoThumbnailTime(60)).toBeCloseTo(3);
        expect(videoThumbnailTime(10)).toBeCloseTo(0.5);
    });

    test('clamps long videos to a short seek and short videos inside their duration', () => {
        expect(videoThumbnailTime(200)).toBeCloseTo(5);
        expect(videoThumbnailTime(1)).toBeCloseTo(0.05);
        expect(videoThumbnailTime(0.1)).toBeCloseTo(0.05);
        expect(videoThumbnailTime(0.01)).toBeCloseTo(0.0095);
    });

    test('falls back to a one-second duration for missing metadata', () => {
        expect(videoThumbnailTime(0)).toBeCloseTo(0.05);
        expect(videoThumbnailTime(Number.NaN)).toBeCloseTo(0.05);
        expect(videoThumbnailTime(undefined)).toBeCloseTo(0.05);
    });
});
