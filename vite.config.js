import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

import { applyRobots } from './scripts/seo.js';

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
      return applyRobots(html, isCloudflareBuild);
    },
  };
}

// The JSON-LD block carries the build version so softwareVersion cannot drift from package.json.
function appVersionNode() {
  return {
    name: 'app-version-node',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replaceAll('__APP_VERSION__', appVersion);
    },
  };
}

// Workers serves /docs/quickstart from docs/quickstart.html (HTML handling) and real files
// for /docs/*.md. Vite's dev server would send those paths to the SPA fallback, so mirror the
// production routing locally.
const DOCS_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function docsDevServer() {
  return {
    name: 'docs-dev-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
        if (!pathname.startsWith('/docs/')) return next();

        const docsRoot = resolve(rootDir, 'public', 'docs');
        const relative = pathname.slice('/docs/'.length);
        const candidates = relative.endsWith('/') || relative === ''
          ? [resolve(docsRoot, relative, 'index.html')]
          : [
              resolve(docsRoot, relative),
              resolve(docsRoot, `${relative}.html`),
              resolve(docsRoot, relative, 'index.html'),
            ];

        const file = candidates.find(
          (candidate) =>
            candidate.startsWith(`${docsRoot}${sep}`) &&
            existsSync(candidate) &&
            statSync(candidate).isFile(),
        );
        if (!file) return next();

        res.setHeader('Content-Type', DOCS_TYPES[extname(file)] ?? 'application/octet-stream');
        res.end(readFileSync(file));
      });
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

// The default portrait is the desktop LCP element, but it is referenced from React, so the
// browser only discovers it after the entry chunk runs. The Latin Inter face is the first
// font the shell needs. Preload both hashed assets from the built HTML.
function preloadCriticalAssets(base) {
  return {
    name: 'preload-critical-assets',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') return;

      const portrait = Object.keys(bundle).find(
        (fileName) => /^assets\/example_avatar-[\w-]+\.png$/.test(fileName),
      );
      const font = Object.keys(bundle).find(
        (fileName) => /^assets\/inter-latin-wght-normal-[\w-]+\.woff2$/.test(fileName),
      );

      const links = [];
      if (font) links.push(`<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${font}" />`);
      if (portrait) links.push(`<link rel="preload" as="image" href="${base}${portrait}" fetchpriority="high" />`);
      if (links.length === 0) return;

      html.source = html.source.replace('</head>', `    ${links.join('\n    ')}\n  </head>`);
    },
  };
}

// The entry stylesheet is ~3 kB gzipped and holds the @font-face rules, so the first paint
// waits on a full round trip for it. Inline it into the HTML and drop the separate request.
function inlineEntryCss(base) {
  return {
    name: 'inline-entry-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') return;

      const link = html.source.match(/<link rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/);
      if (!link || !link[1].startsWith(`${base}assets/`)) return;

      const key = link[1].slice(base.length);
      const css = bundle[key];
      if (!css || css.type !== 'asset') return;

      const text = typeof css.source === 'string'
        ? css.source
        : new TextDecoder().decode(css.source);
      html.source = html.source.replace(link[0], `<style>${text}</style>`);
      // Keep the hashed file: Vite's lazy-chunk preload helper still lists it in
      // __vite__mapDeps and injects a <link> when a section chunk loads. Deleting it
      // makes that link 404 and rejects the dynamic import.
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
    plugins: [react(), copySiteConfig(), cloudflareSeo(), appVersionNode(), devBranding(base), securityMeta(), docsDevServer(), preloadCriticalAssets(base), inlineEntryCss(base)],
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
    server: {
      port: 3000,
    },
  };
});
