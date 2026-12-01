import { describe, expect, test } from 'vitest';

import { centeredSourceCrop, shrinksAt, targetDimensions } from './imageSizing';

describe('image sizing', () => {
    test('snaps both sides of a megapixel target to the 16 px grid', () => {
        expect(targetDimensions(2400, 3200, 1)).toEqual({ height: 1152, width: 864 });
        expect(targetDimensions(3000, 2000, 1)).toEqual({ height: 816, width: 1232 });
    });

    test('only reports targets that actually shrink the image', () => {
        expect(shrinksAt(1200, 1600, 0.5)).toBe(true);
        expect(shrinksAt(1200, 1600, 2)).toBe(false);
    });

    test('keeps the whole source when the snapped ratio already matches', () => {
        expect(centeredSourceCrop(2400, 3200, 864, 1152)).toEqual({ height: 3200, width: 2400, x: 0, y: 0 });
    });

    test('trims the sides symmetrically for a narrower target', () => {
        const crop = centeredSourceCrop(1024, 1536, 816, 1232);

        expect(crop.height).toBe(1536);
        expect(crop.width).toBeLessThan(1024);
        expect(crop.width / crop.height).toBeCloseTo(816 / 1232, 10);
        expect(crop.y).toBe(0);
        expect(crop.x).toBeCloseTo((1024 - crop.width) / 2, 10);
    });

    test('trims the top and bottom symmetrically for a wider target', () => {
        const crop = centeredSourceCrop(3000, 2000, 1232, 816);

        expect(crop.width).toBe(3000);
        expect(crop.height).toBeLessThan(2000);
        expect(crop.width / crop.height).toBeCloseTo(1232 / 816, 10);
        expect(crop.x).toBe(0);
        expect(crop.y).toBeCloseTo((2000 - crop.height) / 2, 10);
    });

    test('never crops outside the source', () => {
        for (const [width, height, targetWidth, targetHeight] of [
            [1000, 1400, 848, 1184],
            [16, 17, 16, 16],
            [4000, 3000, 16, 16],
        ]) {
            const crop = centeredSourceCrop(width, height, targetWidth, targetHeight);

            expect(crop.width).toBeLessThanOrEqual(width);
            expect(crop.height).toBeLessThanOrEqual(height);
            expect(crop.x).toBeGreaterThanOrEqual(0);
            expect(crop.y).toBeGreaterThanOrEqual(0);
        }
    });
});
