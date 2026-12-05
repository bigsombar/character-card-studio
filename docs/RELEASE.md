# Release checklist

## Preflight

```powershell
npm ci
npm run lint
npm run test:run
npm run build
```

Required result:

- ESLint: 0 errors, 0 warnings.
- Vitest: all tests pass, including CHARX security, large-asset, axe and export-validation tests.
  The current suite has 245 tests across 33 files.
- Build: no chunk-size warning; the main JS chunk should stay around 410 kB raw and under 150 kB
  gzip.

## Manual smoke test

Use both a fresh project and an imported card.

1. Import V2 JSON and V2 PNG; confirm the upcast warning and V3 state.
2. Import a V3 CHARX with image, audio and video; preview and play each file.
3. Import a PNG with a `ccv3` chunk; confirm the image becomes the main icon asset and the card
   fields load.
4. Import a PNG that contains both `ccv3` and a differing `chara` copy; confirm the copy chooser
   appears and that V3 is preselected. Confirm an identical pair imports without a chooser.
5. Reload the page; confirm the card and assets are restored.
6. Edit every section; confirm help tooltips open on hover and keyboard focus.
7. Switch sections with `Alt+1 … Alt+9`; on a narrow viewport, use the bottom navigation and the
   **More** sheet.
8. Toggle **Show portrait** on desktop and confirm Lorebook and Assets keep the full editor width.
9. Resize the portrait with the megapixel dialog and confirm the displayed/exported size changes.
10. Add, replace and delete assets; run batch image compression and confirm presets that would not
    shrink anything are hidden.
11. Use Tools → Linked media on a card with HTTPS images; test direct download, retry and the
    opt-in proxy fallback.
12. Add, duplicate, reorder and delete lorebook entries; toggle **Advanced JSON** in the Lorebook
    header. Confirm expansion follows the same entry after a reorder.
13. Run **Sync labels** on entries with a missing name or comment and confirm conflicting non-empty
    labels stay untouched.
14. Run **Remove emphasis markup** and confirm `*…*`, `**…**` and `***…***` are stripped while
    literal asterisks and unclosed markers remain.
15. Import and export a standalone lorebook JSON.
16. Export CHARX; inspect the ZIP for `card.json` and `assets/...` paths.
17. Re-import the exported CHARX; confirm assets and metadata round-trip.
18. Export V3 JSON with inline assets; confirm it parses and validates.
19. Export V3 PNG; confirm the lossy warning and that the PNG contains only `ccv3`.
20. Try an invalid card in Advanced raw JSON; confirm export is blocked and errors are visible.
21. Check Assets → Clean orphans and the storage estimate.
22. Run Lighthouse on Character, Assets, Advanced and the export dialog.
23. Test at 1280, 1024, 899 and 375 px widths.

## Security checks (automated)

These run in CI and in the release flow; there is no manual approval step. A security check that
needs a human click on every release is a check that will be skipped.

- `npm ci --ignore-scripts` → `npm run lint` → `npm run test:run` → `npm run build`.
- `npm audit --omit=dev --audit-level=high` runs as an advisory job. A critical/high **production**
  advisory is a release blocker and gets a follow-up commit; a dev-only or transitive advisory must
  not block development.
- The unit suite already covers the invariants: zip-slip rejection, encrypted archives, zip-bomb
  limits, HTTP asset rejection, `data:text/html` rejection, unknown URI schemes and export
  validation.
- Export paths are validated after normalisation, and `ext` is reduced to `[a-z0-9]{1,16}`, so a
  crafted card cannot write `..` or percent-encoded segments into a CHARX. Tests cover this.
- Remote `https://` assets render a click-to-load placeholder and are never requested when a card
  is opened; only the explicit **Load** action and an explicit export may fetch them.
- After a Cloudflare deploy, check the response headers. Missing CSP or `X-Content-Type-Options` is a
  rollback signal, not something to approve:

  ```powershell
  curl.exe -sI https://character-card-studio.cc/ | Select-String `
    "content-security-policy|x-frame-options|x-content-type-options|referrer-policy|strict-transport-security"
  ```

- One-time repository settings, verifiable with `gh api` instead of a manual pass:
  `sha_pinning_required: true`, Dependabot alerts and security updates enabled, private
  vulnerability reporting enabled.

Manual testing is only needed when a change touches an importer/exporter, `public/_headers` or
`wrangler.jsonc`; the smoke test above already covers those paths.

## Performance checks

- Main JS chunk around 355 kB raw / under 150 kB gzip.
- Sections, zip.js and image compression are lazy-loaded chunks.
- A 50 MB CHARX/asset import completes with progress and without freezing the tab.
- Media grid uses thumbnails; full files load only in the preview dialog.
- Object URLs are revoked when previews unmount.

Last measured on 2026-11-22 (production build, Chromium on Windows):

| Check | Result |
|---|---|
| Main JS bundle | 354.55 kB raw / **112.39 kB gzip** |
| Test suite | **320 passed / 320** |
| Reload trace (4.8 s) | **0 long tasks** (2026-11-16) |
| 20 MB CHARX import | ~150 ms, max timer gap 25 ms (2026-11-16) |
| 50 MB CHARX import | completed successfully with progress (2026-11-16) |
| 20 MB CHARX export blob | 20,972,222 bytes, ZIP signature `50 4b 03 04` (2026-11-16) |
| Lighthouse Accessibility | 100 on Character, Assets, Advanced and export dialog (2026-11-16) |

Re-run the import/export measurements after changing the archive, PNG or asset pipelines.

## Documentation

- `README.md` links to `docs/CHARX.md`, `docs/ASSETS.md`, `docs/DESIGN.md`, `docs/RELEASE.md` and
  the CCv3 specification.
- The public documentation at `https://character-card-studio.cc/docs/` is generated from
  `site/docs/src`; `site/docs/manifest.js` is the page list.
- `site/docs/src` is a snapshot of the GitHub wiki: `npm run docs:pull` refreshes it, and
  `.github/workflows/sync-docs.yml` reruns the sync daily. Production picks changes up on the next
  release.
- Known limitations are listed honestly.
- Example cards are SFW and contain no copyrighted characters.

### Agent-facing files

`llms.txt`, `llms-full.txt`, `/.well-known/ard.json`, `/.well-known/character-card-studio.json`,
`sitemap.xml` and `/docs/**` are generated at build time (`npm run docs:build && npm run agent:build`,
wired into `predev`/`prebuild`) and are gitignored. They must never fall through to the SPA fallback.

After a release, verify:

```bash
curl -sI https://character-card-studio.cc/llms.txt                 # text/plain; charset=utf-8
curl -sI https://character-card-studio.cc/llms-full.txt            # text/plain; charset=utf-8
curl -s  https://character-card-studio.cc/.well-known/ard.json | jq .
curl -sI https://character-card-studio.cc/.well-known/ard.json     # application/json
curl -sI https://character-card-studio.cc/docs/quickstart          # text/html, 200
```

- `scripts/docs.test.js` checks the `llms.txt` shape, the ARD entry schema, the descriptor version
  and the sitemap.
- The ARD manifest can be validated with the upstream conformance suite:
  `python conformance/bin/conformance-test manifest public/.well-known/ard.json`.

## CI and deployment

- Repository Actions are enabled.
- GitHub Actions `CI` is green on `main`; `Deploy to GitHub Pages` succeeds.
- Pages deploys without a long-lived write token: the build job runs with `contents: read`, and the
  publish job uses `pages: write` + `id-token: write` (`actions/deploy-pages`). Until the OIDC
  migration lands, the `gh-pages` branch deploy must at least use `persist-credentials: false`,
  `npm ci --ignore-scripts` and `npm exec --no-install gh-pages`.
- All `uses:` are pinned to commit SHAs and kept up to date by Dependabot; `wranglerVersion` is an
  exact version, not `'4'`.
- Open `https://bigsombar.github.io/character-card-studio/` directly (playground, `noindex`).
- Confirm favicon, manifest, theme color `#272727`, and that all lazy chunks load from the
  `/character-card-studio/` base path.
- `npm run preview` serves the production build at `http://localhost:4173/character-card-studio/`.

### Cloudflare Workers (production)

- `.github/workflows/deploy-cloudflare.yml` deploys on a published GitHub release, or manually
  against a tag; pushes to `main` only update the Pages playground.
- Worker `character-card-studio` is served at
  `https://character-card-studio.cc` and is the canonical indexed site.
- The build uses `DEPLOY_TARGET=cloudflare` so Vite serves from `/`. `index.html` points canonical,
  OG, Twitter and JSON-LD URLs at the Workers host.
- The Pages build keeps `noindex, nofollow`; the Workers build flips it to
  `index, follow, max-image-preview:large`.
- `public/robots.txt` points at the generated `sitemap.xml`; both target the Workers host.
- `index.html` links `llms.txt` (`rel="describedby"`) and the ARD manifest (`rel="ard"`).
- The Pages footer shows a DEV-build notice linking to the release build.
- `CLOUDFLARE_API_TOKEN` is an **environment** secret on `cloudflare-production`
  (worker-scoped: `Individual Workers Editor` on `character-card-studio` plus `Workers Routes
  Write`), not a repository secret; `CLOUDFLARE_ACCOUNT_ID` stays a repository variable. Migration
  note: until the environment is created, the token may still live as a repository secret — do not
  add any workflow that reads it, and complete the migration before the next release.
- The token is created from Workers → Settings → Builds → "API token for external CI/CD". Keep it
  worker-scoped; do not replace it with an account-wide `Workers Scripts: Edit` token.
- Zone hardening: Minimum TLS 1.2, HSTS 12 months (`includeSubDomains` off, `preload` off),
  Cloudflare Web Analytics **disabled** (the app has no telemetry and the beacon violates the CSP).
- After a deploy, `curl -sI https://character-card-studio.cc/` must show the CSP and the other
  headers from `public/_headers`; a missing header is a rollback signal.
- The `cloudflare-production` environment allows **only tags `v*`** and has **no required
  reviewers**: releases deploy automatically, while any workflow running on `main` or another branch
  cannot read the token even if it declares the environment.
- The deploy job verifies that the release tag is an ancestor of `main` before deploying.
- `workflow_dispatch` is allowed only against a tag: `gh workflow run deploy-cloudflare.yml --ref
  vX.Y.Z`. Never dispatch it against a branch.
- Emergency manual deploy, no approval needed: the tag dispatch above, or locally
  `$env:DEPLOY_TARGET='cloudflare'; npm run build; npx wrangler deploy`. Rotate the token if the
  local wrangler OAuth session was used.
- Keep GitHub Pages out of the index; it is a development playground only.

## Icon

The editable master lives in `docs/brand/icon-master.svg`.

- `public/favicon.svg` and `src/assets/brand-icon.svg` — `#FFE400` badge with a `#171717` glyph at
  80% of the tile, 512×512 view box.
- `public/favicon.ico` — PNG entries at 16, 32, 48 and 64 px.
- `public/logo192.png`, `public/logo512.png` — rounded badge for the web manifest and social cards.
- `public/apple-touch-icon.png` — 180×180 full-bleed badge, since iOS applies its own corner mask.

Rasterize the SVG with any SVG renderer at the target size; keep the glyph at 80% of the tile and the
palette from `src/theme/tokens.js`.

### DEV install identity (Pages only)

The Pages playground is installable as a separate app so it can be told apart from production:

- `branding/icon-dev.svg`, `branding/icon-dev-maskable.svg` — editable masters; inverted palette
  (`#272727` field, `#FFE400` art) with the "DEV" wordmark outlined from JetBrains Mono ExtraBold.
- `public/icon-dev-192.png`, `public/icon-dev-512.png` — rounded `any` icons.
- `public/icon-dev-maskable-192.png`, `public/icon-dev-maskable-512.png` — full-bleed `maskable`
  icons; all art stays inside the 0.4 × 512 safe circle.
- `public/favicon-dev.svg`, `public/favicon-dev.ico`, `public/apple-touch-icon-dev.png` — DEV tab and
  iOS icons (inverted artwork, no wordmark).
- `branding/manifest.dev.json` — copied over `dist/manifest.json` by the `dev-branding` Vite plugin
  on Pages builds only. `short_name` is `Card DEV` because launchers truncate labels past ~12 chars.

Chrome only re-mints an installed WebAPK icon when the icon URL changes, so rename the DEV icon files
when the artwork changes again. The Cloudflare build keeps the production icon and manifest.

## Release

The Pages site is rebuilt on every push to `main`, independent of releases. A release is a curated,
versioned snapshot for the Releases tab and for users who follow the changelog.

### Versioning and cadence

- Tags use `vMAJOR.MINOR.PATCH` (Semantic Versioning).
- Patch (`v1.0.1`): bug fixes and small polish without new user-facing features.
- Minor (`v1.1.0`): new features or formats, backwards-compatible.
- Major (`v2.0.0`): breaking changes to stored data, card output or public behaviour.
- Cut a release roughly every 10 commits on `main`, or earlier when a notable feature is ready.
  Routine commits go to `main` without a release.

### Procedure

1. Run the preflight, smoke, security and performance checks above. Confirm `CI` and
   `Deploy to GitHub Pages` are green on `main`.
2. Bump `version` in `package.json` and `package-lock.json`.
3. Move the `Unreleased` entries in `CHANGELOG.md` under the new version heading, with the date.
4. Commit as `chore(release): vX.Y.Z` and push to `main` (this updates the Pages playground).
5. Create and push an annotated tag.
6. Confirm the tag is on `main` and CI is green for that commit (the agent does this; it is not a
   human approval step):

   ```powershell
   git merge-base --is-ancestor vX.Y.Z origin/main
   gh run list --commit (git rev-parse vX.Y.Z) --limit 3
   ```

7. Publish the GitHub release with 3–5 curated highlights, supported formats, breaking changes and
   known limitations. Publishing also deploys the tag to Cloudflare Workers.

```powershell
git tag -a vX.Y.Z -m "Character Card Studio vX.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --title "vX.Y.Z" --notes-file release-notes.md --latest
```

GitHub's **Generate release notes** groups changes by pull-request labels from
`.github/release.yml`, not by commit prefixes. This project pushes directly to `main`, so write the
highlights manually and use `gh release create --generate-notes` only as a full-changelog appendix.
Never move or delete a published tag; ship a follow-up patch instead.

## Rollback

- Revert the release commit and let the deploy workflow rebuild Pages.
- Keep the previous CHARX/JSON exports; they are forward-compatible.
- If a bad archive slips through, the importer warns and preserves metadata rather than silently
  overwriting the current card.
