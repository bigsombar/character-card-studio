import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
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
// browser only discovers it after the entry chunk runs. Preload the hashed asset from the
// built HTML to cut ~1 s of resource-load delay.
function preloadPortrait(base) {
  return {
    name: 'preload-portrait',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const portrait = Object.keys(bundle).find(
        (fileName) => /^assets\/example_avatar-[\w-]+\.png$/.test(fileName),
      );
      const html = bundle['index.html'];
      if (!portrait || !html || html.type !== 'asset') return;
      if (typeof html.source !== 'string' || html.source.includes('rel="preload" as="image"')) return;

      html.source = html.source.replace(
        '</head>',
        `    <link rel="preload" as="image" href="${base}${portrait}" fetchpriority="high" />\n  </head>`,
      );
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
    plugins: [react(), copySiteConfig(), cloudflareSeo(), appVersionNode(), devBranding(base), securityMeta(), docsDevServer(), preloadPortrait(base)],
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
    server: {
      port: 3000,
    },
  };
});
