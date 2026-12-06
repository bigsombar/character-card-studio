// Shared by the build and its tests. The canonical Workers copy must be indexable while the
// GitHub Pages playground stays noindex, so the transform is a pure function of the HTML.
export const CLOUDFLARE_ROBOTS = 'index, follow, max-image-preview:large';

const ROBOTS_META = /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/;

export function applyRobots(html, indexable) {
    if (!ROBOTS_META.test(html)) {
        throw new Error('applyRobots: index.html no longer contains a robots meta tag');
    }
    if (!indexable) return html;
    return html.replace(ROBOTS_META, `<meta name="robots" content="${CLOUDFLARE_ROBOTS}" />`);
}
