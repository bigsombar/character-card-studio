import { safeFilename } from './filename';

describe('safeFilename', () => {
    test('replaces separators and control characters', () => {
        expect(safeFilename('a/b:c*d?e"f<g>h|i', 'json')).toBe('a_b_c_d_e_f_g_h_i.json');
        expect(safeFilename('line\nbreak', 'json')).toBe('linebreak.json');
    });

    test('removes leading and trailing dots and spaces', () => {
        expect(safeFilename('  ..name..  ', 'png')).toBe('name.png');
    });

    test('prefixes Windows reserved device names', () => {
        expect(safeFilename('CON', 'json')).toBe('_CON.json');
        expect(safeFilename('lpt1', 'json')).toBe('_lpt1.json');
    });

    test('falls back for an empty name', () => {
        expect(safeFilename('...', 'charx')).toBe('character-card-v3.charx');
        expect(safeFilename('', 'json')).toBe('character-card-v3.json');
    });
});
