import { describe, expect, test } from 'vitest';

import { assetMarkdownLink } from './markdownLink';

describe('assetMarkdownLink', () => {
    test('builds a markdown image with a humanized asset name', () => {
        expect(assetMarkdownLink({
            name: 'break-room-night',
            type: 'background',
            ext: 'png',
            uri: 'embeded://assets/background/images/break-room-night.png',
        })).toBe('![Break room night](embeded://assets/background/images/break-room-night.png)');
    });

    test('uses the file stem for the conventional main name', () => {
        expect(assetMarkdownLink({
            name: 'main',
            type: 'background',
            ext: 'png',
            uri: 'embeded://assets/background/images/desk-after-hours.png',
        })).toBe('![Desk after hours](embeded://assets/background/images/desk-after-hours.png)');
    });

    test('keeps short emotion names readable', () => {
        expect(assetMarkdownLink({
            name: 'happy',
            type: 'emotion',
            ext: 'png',
            uri: 'embeded://assets/emotion/images/happy.png',
        })).toBe('![Happy](embeded://assets/emotion/images/happy.png)');
    });

    test('escapes brackets in the alt text', () => {
        expect(assetMarkdownLink({
            name: 'notes[1]',
            type: 'other',
            ext: 'png',
            uri: 'embeded://assets/other/images/notes.png',
        })).toBe('![Notes\\[1\\]](embeded://assets/other/images/notes.png)');
    });

    test('wraps destinations that contain parentheses', () => {
        expect(assetMarkdownLink({
            name: 'cover',
            type: 'other',
            ext: 'png',
            uri: 'https://cdn.test/a(1).png',
        })).toBe('![Cover](<https://cdn.test/a(1).png>)');
    });

    test('returns null for data URLs and missing URIs', () => {
        expect(assetMarkdownLink({ name: 'x', uri: 'data:image/png;base64,AA==' })).toBeNull();
        expect(assetMarkdownLink({ name: 'x', uri: '' })).toBeNull();
        expect(assetMarkdownLink(null)).toBeNull();
    });
});
