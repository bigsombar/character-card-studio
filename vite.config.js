import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// Build identity: the Pages playground shows DEV, production shows the package version.
const appVersion = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')).version;

// GitHub Pages reads _config.yml from the deployed branch. Vite does not normally copy
// repository-root files, so mirror it into dist after the bundle is written.
function copySiteConfig() {
  return {
    name: 'copy-site-config',
    apply: 'build',
    closeBundle() {
      const source = resolve(rootDir, '_config.yml');
      if (existsSync(source)) {
        copyFileSync(source, resolve(rootDir, 'dist', '_config.yml'));
      }
    },
  };
}

// GitHub Pages serves the app from the repository subpath, while Cloudflare Workers serves it
// from the hostname root. Set DEPLOY_TARGET=cloudflare for the Workers build.
const isCloudflareBuild = process.env.DEPLOY_TARGET === 'cloudflare';

// Search-engine metadata is hostname-specific. index.html targets the canonical Workers build
// and marks the Pages copy as noindex; the Workers build flips robots to index.
const CLOUDFLARE_ROBOTS = 'index, follow, max-image-preview:large';

// Same policy as public/_headers, injected as a meta tag for GitHub Pages, which cannot
// send response headers. `frame-ancestors` is header-only and stays in _headers.
const CSP_META = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "upgrade-insecure-requests",
].join('; ');

function securityMeta() {
  return {
    name: 'security-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `    <meta http-equiv="Content-Security-Policy" content="${CSP_META}" />\n  </head>`,
      );
    },
  };
}

function cloudflareSeo() {
  return {
    name: 'cloudflare-seo',
    apply: 'build',
    transformIndexHtml(html) {
      if (!isCloudflareBuild) return html;
      return html.replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
        `<meta name="robots" content="${CLOUDFLARE_ROBOTS}" />`,
      );
    },
  };
}

// The Pages deployment is the public DEV playground. It gets its own install identity
// (grey/yellow icon and a "Card DEV" label) so the installed app can be told apart from
// the production PWA. The manifest keeps its URL because Chrome tracks that URL for
// WebAPK updates; only its contents and the favicon links change, and only for Pages.
const DEV_ASSET_REWRITES = [
  ['favicon.ico', 'favicon-dev.ico'],
  ['favicon.svg', 'favicon-dev.svg'],
  ['apple-touch-icon.png', 'apple-touch-icon-dev.png'],
];

function devBranding(base) {
  return {
    name: 'dev-branding',
    apply: 'build',
    closeBundle() {
      if (isCloudflareBuild) return;

      const distDir = resolve(rootDir, 'dist');
      const htmlPath = resolve(distDir, 'index.html');
      let html = readFileSync(htmlPath, 'utf8');

      for (const [from, to] of DEV_ASSET_REWRITES) {
        const needle = `${base}${from}`;
        if (!html.includes(needle)) {
          throw new Error(`dev-branding: ${needle} is missing from dist/index.html`);
        }
        html = html.replaceAll(needle, `${base}${to}`);
      }
      writeFileSync(htmlPath, html);

      const manifest = readFileSync(resolve(rootDir, 'branding/manifest.dev.json'), 'utf8');
      JSON.parse(manifest);
      writeFileSync(resolve(distDir, 'manifest.json'), manifest);
    },
  };
}

export default defineConfig(({ command }) => {
  const base = command === 'build' && !isCloudflareBuild ? '/character-card-studio/' : '/';

  return {
    base,
    define: {
      'import.meta.env.VITE_APP_TARGET': JSON.stringify(isCloudflareBuild ? 'cloudflare' : 'pages'),
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    },
    plugins: [react(), copySiteConfig(), cloudflareSeo(), devBranding(base), securityMeta()],
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
    server: {
      port: 3000,
    },
  };
});
