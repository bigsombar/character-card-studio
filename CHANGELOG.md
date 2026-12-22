# Changelog

All notable changes to Character Card Studio are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.5.4] - 2026-12-22

### Fixed

- IndexedDB connections now recover without a page reload: the editor closes its connection when
  another tab or script upgrades or deletes the database, drops a connection closed by the browser,
  and never caches a failed open (such as a `VersionError`). The next save or read reconnects, and
  pending upgrades/deletes are no longer blocked by the open editor.

- Asset previews now handle unsupported or broken media explicitly: `other` files (fonts,
  documents, models) and failed image/video decodes show explanatory placeholders instead of a
  broken element, video cards without a poster show a film icon, and existing videos lazily
  generate and store a missing poster. Video posters sample 5% into the clip (capped for long
  videos). Local/data assets offer **Download original** in Asset details for opaque or damaged
  files.

- "Set as main" now demotes the previous main icon/background to a unique name against the
  other assets of that type (`icon-alt`, `icon-alt-2`, …), compared case-insensitively. An
  existing `icon-alt` is no longer duplicated, and the demoted asset stays renamable.

- Multilingual creator notes now share one validation/state layer on desktop and mobile: language
  code edits stay local and are committed only on blur/Enter/Save after strict ISO 639-1
  two-letter validation and a duplicate check. Empty or one-letter intermediate keys are no longer
  saved; invalid input shows an inline error and leaves the card unchanged.

- Mobile hardware Back / Escape now closes every dialog through one shared `AppDialog` wrapper and a
  single overlay history stack: Back closes only the topmost open dialog (nested confirmations no
  longer close the dialog underneath) and keeps the current editor section. Dialogs that must stay
  open while work runs (`CompressAssetsDialog`, `AddAssetsDialog`, `ExportDialog`) block close
  centrally via `canClose`.

- Copying card JSON from Advanced and the mobile Tools/raw JSON screens now uses the shared
  clipboard helper with a legacy fallback, and only reports success after the copy actually
  succeeds; when no clipboard method is available it reports an error instead of a false
  "JSON copied" notice.

- Lorebook key and pattern chips now expose a real keyboard-focusable remove button with an
  accessible name (`Remove key …` / `Remove pattern …`), while the chip itself is no longer a
  duplicate tab stop. After keyboard removal focus moves to the next remove button or back to the
  input; the desktop yellow focus ring stays and compact mobile shows no yellow outline or border.

## [1.5.3] - 2026-12-18

### Added

- More browser-playable media formats are recognised by magic bytes and offered in the asset
  picker: `.jfif` images; `.oga`, `.opus`, `.m4a`, `.aac` and `.flac` audio; `.m4v` and `.mov`
  video.

### Fixed

- Mobile sheets and full-screen editors now manage keyboard focus: opening moves focus to the
  dialog container (never to a text field, so the software keyboard stays closed), Tab/Shift+Tab
  cycle inside the dialog, and closing returns focus to the trigger.

- Leaving the Advanced section or closing the mobile raw JSON editor with unapplied changes now
  asks **Discard unapplied JSON changes?** (Cancel stays, Discard drops the draft). Section switches
  on desktop/mobile and browser hash/back navigation go through the same guard; the card is never
  changed until Apply.

- Choosing a card file (JSON, PNG or CHARX) now asks **Replace the entire card?** before doing
  anything when the editor holds a non-blank card, so a wrong file selection no longer overwrites
  the current card. Importing over the untouched empty preset still applies immediately. Lorebook-
  only imports stay confirmation-free.

- Mobile action buttons in the project recovery and asset details dialogs are wrapped in a single
  stack so the full-width buttons align evenly instead of inheriting the dialog-actions sibling
  offset.

- When the saved project in IndexedDB cannot be normalized, the editor no longer silently
  replaces it with an empty card. Autosave stays paused and a recovery dialog offers downloading
  the raw project JSON, downloading an emergency CHARX with `card.json` plus all locally stored
  asset files, or explicitly discarding the damaged project and starting fresh.

- Replacing the card externally (import or embedded-copy choice) while a debounced field commit
  is pending now cancels the stale draft, so old text is no longer committed into the new card.

- Pending text-field drafts are now committed together with the card save on `pagehide` and when
  the page becomes hidden (`visibilitychange`), so typing a character and immediately closing or
  backgrounding the tab/app no longer drops the last edits.

- When adding a batch fails, the Add assets dialog scrolls the error into view automatically, so a
  long file list does not hide why nothing was added.

- Adding several asset files now validates and prepares the whole batch before writing any blob,
  and rolls back written blobs if IndexedDB fails halfway. One invalid file no longer leaves
  orphan blobs behind while the dialog reports that nothing was added.

- Local image uploads (Add media, Replace file and portrait import) now enforce the same header
  limits as remote downloads: at most 8192 px per side, 32 MP per image and 8 MP per frame for
  animated images. Oversized images are rejected with a clear message instead of being accepted and
  failing during preview. Stored or imported images that exceed the limits show a placeholder in
  previews instead of decoding the full blob.

- Deleting a local asset now clears its `embeded://` references from card text (markdown images and
  links, HTML media tags and bare URIs). The delete dialog lists every field, greeting and lorebook
  entry that references the asset, and points to **Replace file** in asset details when the goal is
  to swap the file while keeping those references.

- Replacing an asset file now checks that the new file's media kind matches the asset type: an
  `icon`, `background`, `emotion` or `user_icon` must stay an image, audio types must stay audio,
  and video types must stay video. Generic `other` assets still accept any supported media. The
  replace-file picker only offers the valid extensions, and image decoding failures during PNG
  export now report an error message instead of an empty one.

- CHARX export now keeps the `data.assets` entry of an `embeded://` asset whose blob is missing
  from IndexedDB, with the existing `CHARX_ASSET_MISSING` warning, instead of silently deleting
  its type, name, URI, extension and custom fields. No file is written to the archive for it.

- Importing a lorebook entry whose `position` is a legacy numeric value now converts `0` and `1` to
  `before_char` and `after_char` (with a `POSITION_NUMERIC_MAPPED` warning) instead of dropping the
  position. Numeric slots without a CCv3 equivalent (`2`–`6`) are still cleared with a
  `POSITION_INVALID` warning; custom `extensions.position` values are left untouched.

## [1.5.2] - 2026-12-13

### Added

- Opening the editor in a second tab now shows a blocking notice instead of letting both tabs edit
  the same local card. The notice clears by itself when the other tab is closed, and the blocked tab
  never reads or writes IndexedDB.

### Fixed

- Adding or duplicating a lorebook entry now continues after the highest numeric id, so a book with
  out-of-order ids (for example 5, 4) no longer hands the new entry an id that is already taken.

- PNG export no longer embeds a portrait that was cached for another card when the card's main icon
  cannot be read. The export keeps the default avatar and reports a `PNG_PORTRAIT_FALLBACK` warning;
  importing a card without its own portrait file now clears the cached portrait as well.

- The lorebook entry title now uses the same 2px rounded focus ring as every other field on
  desktop and a standard bordered input in the compact mobile editor, instead of a square outline
  around the bare text line.

- CHARX export keeps inline `embeded://` references in sync when it normalises an asset path (a
  space, a non-ASCII name, or a path outside `assets/`). Previously the archive file was renamed but
  the description, greetings and lorebook entries still pointed at the old path.

- Importing only the lorebook from a CHARX archive reads its `card.json` and no longer writes the
  archive's media. Asset URIs are shared between cards, so the referenced files used to replace the
  portrait, emotions and audio of the card that was open.

### Changed

- Deleting a lorebook entry keeps the remaining custom entry IDs untouched, and the first reorder
  of a book with non-positional IDs asks before renumbering the whole book; the choice is remembered
  in the `ccs_ack_renumber_ids` cookie. Books with positional IDs keep renumbering silently.

- The update banner also mentions a browser extension as a possible cause, matching the section
  notice, instead of claiming that a newer version is definitely available.

## [1.5.1] - 2026-12-08

### Changed

- The notice for a section whose code cannot load no longer blames only a deployment: it also
  mentions that a browser extension may be blocking it, and asks the reader to reload to try.

## [1.5.0] - 2026-12-08

### Added

- Asset details can rename a local embedded file. The name field moves the blob and URI to the new
  slug, updates the CCv3 name and rewrites embedded URI references, while type and extension stay the
  same. A rename that keeps the same slug (case, spacing or a trailing extension) updates only the
  name and never deletes the stored file. Duplicate names are rejected, names cannot be changed while
  the stored file is missing, and the only main icon or background needs another asset of that type
  before it can be renamed.

### Fixed

- A deployment that lands while a tab is open no longer replaces the editor with a full-screen
  error. A code-split chunk removed by the new build retries once, then the tab reloads itself once
  to load the new build, after writing the pending autosave. The reload is rate-limited per chunk
  and per session, so a blocked request or a stale HTML copy cannot start a reload loop. When a
  reload cannot fix it, only the affected section shows a warning with **Reload editor** and the
  rest of the editor keeps working.
- A removed entry chunk reloads the page once instead of leaving the pre-JS fallback on screen.
- Imports and exports that hit a removed chunk no longer report a broken card or a failed export.
- The Cloudflare build answers a request for a removed asset with `404` instead of the SPA shell
  and an HTML content type.

## [1.4.0] - 2026-12-07

### Added

- Imports that run longer than two seconds show a staged progress overlay: the pipeline dialog on
  desktop and the phase and tick screen on phones. CHARX imports report stages, the asset queue and
  per-entry progress, and a second import is refused while the first one runs.
- Remote media downloads are validated by magic bytes, not by `Content-Type` or the URL extension.
  An HTML page, SVG, archive or other non-media body served as an image is rejected.
- Image dimensions are read from the container header before decoding, with 8192 px / 32 MP limits
  (8 MP per frame for animated images). Oversized images are rejected on download; imported assets
  keep their bytes and skip the thumbnail instead.
- Export has a **Remove private metadata** option, on by default, saved in the
  `ccs_export_strip_metadata` cookie. It removes EXIF/GPS, XMP, IPTC, PNG text chunks that are not
  card data, WebP metadata and trailing container bytes from the exported copy. Pixels, ICC
  profiles, animation frames and `ccv3`/`chara` chunks are preserved.
- Asset details show where a downloaded file came from (Direct or proxy name) and whether a proxy
  may have changed its format.

### Changed

- Every outlined field uses the shared surface border again, with a stronger hover and expanded
  state, instead of the input-only contrast border added in v1.3.8. Asset-card hover, inline
  selects and export radio outlines use the same strong border token.
- CHARX import enforces the per-entry byte budget while inflating, instead of trusting the declared
  `uncompressedSize` in the ZIP central directory.
- The proxy acknowledgement is versioned to the current proxy list and can be withdrawn. The
  warning now says that proxies may substitute or re-encode a response; the "5 seconds" copy
  describes request headers only.
- WebP, AVIF and GIF links avoid re-encoding image proxies because those formats can be animated.

### Fixed

- Mobile text fields no longer draw a yellow focus outline, and the full-screen field editor opens
  without raising the keyboard until the text area is tapped. Desktop focus rings are unchanged.
- HTML entities in card text (`&amp;`, `&#39;`) no longer produce broken download URLs.
- Replacing an asset with a different real format now rewrites inline references when the asset URI
  changes.
- "Compress images" skips APNG and animated WebP instead of silently flattening them, matching the
  existing GIF/AVIF behaviour.

## [1.3.10] - 2026-12-06

### Fixed

- Importing a card no longer revokes an object URL that a portrait or thumbnail is still painting.
  When two components resolve the same asset at once (the portrait panel and the export context),
  they now share the first URL instead of replacing and revoking it.

## [1.3.9] - 2026-12-06

### Fixed

- Switching editor tabs no longer reloads images. Asset object URLs and metadata are cached for
  the session, so returning to Character keeps the portrait and reopening Assets paints the
  thumbnails immediately instead of showing skeletons and re-reading every file from IndexedDB.
  The first Assets visit now reads each asset once (24 reads instead of 48 for the example card)
  and later visits read nothing.
- The mobile Character header no longer flashes the default "?" avatar before the stored portrait
  appears, and the portrait keeps its measured size across section switches.

## [1.3.8] - 2026-12-06

### Performance

- The first mobile screen no longer downloads the lorebook, drag-and-drop, assets and linked-media
  panels before they are opened; each surface loads with its own tab or overlay.
- The export dialog is split out of the entry bundle, and the card is validated only while the
  dialog is open. Editing a large card no longer recompiles every lorebook regex on each keystroke.
- The pre-JavaScript fallback uses system fonts and the portrait reserves its 3:4 box. Desktop
  cumulative layout shift drops from 0.085 to about 0.001.
- The default portrait and the Latin Inter face are preloaded, and the entry stylesheet is inlined,
  removing a render-blocking request.
- Content-hashed `/assets/*` responses are cached for a year with `immutable` on Cloudflare Workers;
  documentation screenshots are cached for a day.
- Documentation screenshots below the first image load lazily, and the sitemap reports the app's own
  date for `/`.

### Changed

- Input borders and placeholders in the dark theme now meet WCAG 1.4.11 and 1.4.3 contrast.
- Mobile text fields show a visible focus ring again, the mobile export format picker is a proper
  radiogroup, and the desktop asset search field has an accessible name.
- Social previews use a 1200x630 image (`og-1200x630.png`) with alt text on the app and the docs.

### Fixed

- The static SEO fallback scrolls while the app bundle loads instead of being clipped.
- A missing robots meta tag now fails the Cloudflare build instead of silently shipping `noindex`.
- Removed a dead `#root` style rule from the global stylesheet.

### Developer

- Production builds emit source maps, so Lighthouse best practices reports 100.

## [1.3.7] - 2026-12-05

### Added

- Re-importing a CHARX exported with **SillyTavern compatibility** or **RisuAI compatibility** now
  restores a standard CCv3 card: canonical `embeded://` references, original asset names and no
  compatibility aliases or portrait mirrors. New compatibility exports store the exact original
  references in `data.extensions.character_card_studio.compat`, so media-rich cards round-trip
  without losing alt text, markdown/BBCode/HTML wrappers or titles. Older compatibility exports are
  detected and restored on a best-effort basis, with warnings for unresolved references.

### Changed

- The compatibility, import, export, limitations and troubleshooting documentation pages now explain
  compatibility re-import and the provenance block.

### Security

- Documentation HTML is sanitized with an explicit tag and attribute allowlist instead of regular
  expressions, closing an incomplete multi-character sanitization issue reported by CodeQL.

## [1.3.6] - 2026-12-05

### Fixed

- The documentation header uses the app icon instead of a "V3" placeholder box.
- Scrollbars in docs tables, code blocks and the mobile navigation follow the dark theme on Windows
  and Chromium.
- The docs brand link keeps an accessible name at mobile widths, restoring a 1.0 agentic-browsing
  score.

## [1.3.5] - 2026-12-05

### Added

- Public documentation at `/docs/`: 22 user guides plus an overview, generated from the GitHub wiki
  snapshot in `site/docs`. Every page has a Markdown twin, canonical URL, breadcrumbs, article
  structured data and a no-JavaScript layout. A scheduled workflow syncs wiki edits and validates
  the generated site before committing.
- `llms.txt` generated from a hand-written introduction plus the documentation manifest, with
  absolute links to every Markdown page.
- `llms-full.txt`, a single Markdown file with the complete user documentation for agents that prefer
  one request.
- `/.well-known/ard.json` (Agentic Resource Discovery v0.91) and
  `/.well-known/character-card-studio.json`, a machine-readable app passport. The manifest points at
  a real JSON resource instead of the SPA HTML.
- `WebApplication` JSON-LD now carries `featureList`, `softwareVersion`, `publisher` and
  `isAccessibleForFree`; `Organization` and `WebSite` nodes were added.
- `sitemap.xml` is generated from the documentation manifest instead of being maintained by hand.

### Changed

- The top-bar badge is now a build identity: the Pages playground shows **DEV**, while the
  Cloudflare production build shows the release version (for example **v1.3.4**). The CCv3 spec
  version remains visible in Advanced.
- `index.html` advertises `llms.txt` with `rel="describedby"` and the ARD manifest with `rel="ard"`.
- The no-JavaScript landing page links to the documentation.
- The in-app Help entry now opens `https://character-card-studio.cc/docs/` instead of the GitHub
  wiki, in both the desktop rail and the mobile sheet.

## [1.3.4] - 2026-12-04

### Security

- Cloudflare production deploys now run through the `cloudflare-production` environment, which only
  accepts tags `v*` and needs no manual approval. The deploy job verifies that the release tag is an
  ancestor of `main` and runs with an exact Wrangler version.
- The Cloudflare API token is a worker-scoped environment secret instead of an account-wide
  repository secret, so a leak can only touch this Worker.
- Every GitHub Action is pinned to a commit SHA, and `sha_pinning_required` is enabled.
- GitHub Pages deploys with OIDC (`actions/deploy-pages`). The build job runs with `contents: read`
  and `npm ci --ignore-scripts`, so dependency install scripts never see a write token.
- Added `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy` and COOP for Cloudflare, plus a meta CSP for the Pages build.
- Remote `https://` assets now require an explicit **Load** click; opening a card no longer triggers
  outbound requests. The CHARX "download remote assets" option is off by default.
- Asset extensions are reduced to `[a-z0-9]{1,16}`, export paths are validated after normalisation,
  CHARX imports enforce per-asset and 500 MB total budgets, and PNG/JSON imports and image decoding
  have size limits.
- Download filenames strip control characters and Windows reserved names; JSON merges no longer
  touch object prototypes; SVG data URIs are not rendered.
- Enabled Dependabot alerts and security updates, CodeQL default setup, and private vulnerability
  reporting; added `SECURITY.md`, `CODEOWNERS` and `.github/dependabot.yml`.

### Changed

- CI and the release build use Node 26, with `.nvmrc` and an `engines` floor.
- Updated MUI, Vite, Vitest, zip.js, ESLint and related packages; `npm audit` reports no known
  vulnerabilities.
- The CSP made `style-src 'unsafe-inline'` necessary for MUI/Emotion runtime styles.

### Fixed

- An imported card without a usable main icon no longer inherits the previous card's cached portrait
  in the editor or in PNG export.
- Asset thumbnails and PNG export reject images above 40 megapixels instead of exhausting memory.

## [1.3.3] - 2026-12-03

### Added

- The GitHub Pages playground now installs as a separate app identity: an inverted grey/yellow icon
  with an outlined JetBrains Mono "DEV" wordmark, a DEV favicon and a **Card DEV** launcher label, so
  it is easy to tell apart from the production install.
- The Pages install ships `any` and `maskable` PNG icons, so Android masks the DEV icon edge to edge
  instead of letterboxing it on a white background.

### Changed

- The DEV manifest is written only into the Pages build; the Cloudflare build keeps the production
  manifest and icon links unchanged.

### Removed

- The Product Hunt launch badge from the desktop top bar and the mobile home screen.
- The search-console verification meta tags and the unused replacement logic behind them.

### Fixed

- Promoting a greeting to the first message on mobile no longer drops the previous first message; it
  returns to the greetings list.

## [1.3.2] - 2026-12-02

### Changed

- The canonical production site moved to **https://character-card-studio.cc**. Canonical, Open
  Graph, Twitter and JSON-LD URLs, `robots.txt`, `sitemap.xml`, the package homepage, the release
  footer and the README app button now use the new domain. The legacy
  `character-card-studio.bigsombar.workers.dev` hostname stayed online during the migration window
  and has now been retired.
- Browser storage is origin-scoped: projects saved on the legacy host do not appear on the new
  domain. Export a CHARX or JSON from the old address and import it on
  `https://character-card-studio.cc` before the legacy host is retired. The legacy host has since
  been retired.
- The README was rewritten around the current product: a shorter hero, a six-point feature
  summary, refreshed screenshots, compatibility and local-first sections, and links to the wiki.
- The project license metadata now matches the repository license (`AGPL-3.0`) in both
  `package.json` and the README.

### Added

- A wiki link in the desktop section rail, labelled **Wiki**, and a **Help → Wiki** row in the
  mobile **All sections** sheet. Both open the user wiki in a new tab.
- A user wiki at https://github.com/bigsombar/character-card-studio/wiki with a quickstart,
  interface tour, field references, compatibility notes, privacy details and an FAQ.

## [1.3.1] - 2026-12-01

### Added

- A Product Hunt launch badge in the desktop top bar and at the top of the mobile
  **Character** screen; it opens the launch page in a new tab.
- The lorebook duplicate action now lives next to the selected entry's remove button and copies the
  selected entry instead of the last one. The copy keeps the activation rules and starts with an
  empty name, keys and text, inserted directly below the source entry.
- The lorebook name is shown under the Lorebook header in a small outlined label, so a book with
  zero entries is still visible. Editing the name stays in **Book settings**.

### Fixed

- The portrait **Resize portrait** dialog no longer fails with "The portrait could not be opened":
  portraits are decoded by the browser instead of a helper the image library does not export.
  **Use this size** is also disabled while the untouched **Original** target is selected, which
  previously wrote a dead `blob:` URL into the cached portrait.
- Portrait and asset resizing now centre-crop the source to the 16 px target grid instead of
  stretching it, so the aspect ratio is never changed (up to ~0.7% distortion before).
- The mobile **All sections** sheet keeps its search field height on short screens and pins the
  closing hint to the bottom on tall screens.

## [1.3.0] - 2026-11-30

### Added

- A dedicated mobile Studio Deck: four pinnable dock sections, a searchable sheet with all nine
  editor sections, purpose-built screens for every section, full-screen field and entry editors,
  mobile export and asset dialogs, plus safe-area, keyboard-inset and Android back handling.
- An opt-in **SillyTavern compatibility** option for CHARX exports. Inline `embeded://` images are
  rewritten to the paths SillyTavern 1.19+ writes on import (`/characters/<name>/…` and
  `/user/images/<name>/…`), colliding asset names are disambiguated, and referenced portraits get
  their own archive entry. The default export is unchanged.
- A dedicated **Compatibility** section in the export dialog with always-visible RisuAI and
  SillyTavern switches, so a card can be prepared for either app without hunting through advanced
  options.

### Changed

- CHARX is now the visually primary export format, with a larger highlighted card and a
  **Recommended** badge; JSON and PNG are presented as alternatives.
- The mobile **Character** tab uses one larger portrait (68×90) and no longer repeats the portrait in
  the app bar or shows the redundant section hint.
- The mobile **All sections** sheet now shows full section hints and metadata; long values wrap onto
  their own line instead of overlapping.
- The mobile field editor fills the space between the app bar and keyboard bar, scrolls long text
  inside the editor, and highlights `{{char}}`, `{{user}}`, quoted spans and italic text.
- The README now offers a full-width **Open DEV Build** button below the primary app button instead
  of a small text link.

### Fixed

- Mobile macro highlighting no longer renders `**bold**` as italic.
- Section metadata in **All sections** no longer overlaps hints on narrow screens.

## [1.2.0] - 2026-11-29

### Added

- Rebuilt the lorebook editor as a three-pane writing desk: a searchable entry outline, an entry
  document with **Entry text** / **Advanced JSON** tabs, and an activation rail that reads rules as
  plain sentences with inline controls and chip keys.
- Added the lorebook book-settings drawer, standalone lorebook import/export, drag reordering and
  **Add similar**.
- Added copy-link actions to asset details.

### Changed

- Activation help now lives in tooltips, with secondary keys directly under primary keys and the
  require-secondary switch in **Behaviour**. The mode control uses a neutral framed style, the rail
  is 380 px wide, and scan-depth / insertion-point selects are compact dark boxes.
- The entry text now fills the middle column on wide screens instead of leaving an empty gap.

### Fixed

- The macro highlight mirror now matches the textarea text layer, so the caret, selection and
  visible glyphs no longer drift apart while typing or copying.
- Key chips keep their yellow and jade outlines instead of rendering white.
- The entry delete action is a visible red button.

## [1.1.0] - 2026-11-27

### Added

- Change the type of a local asset from its details dialog. The editor moves the blob and URI to
  the matching `assets/<type>/...` path, rewrites embedded references in card text, and preserves
  the `main` rules. The only main icon cannot change type until another icon exists.
- Automated Cloudflare Workers deployment on published GitHub releases. GitHub Pages is now the
  `noindex` development playground.

### Changed

- Canonical, Open Graph, Twitter and JSON-LD URLs moved to the Cloudflare Workers host (now
  `https://character-card-studio.cc/`).
- Search verification codes are hostname-specific; page titles are brand-only.
- GitHub Pages shows a DEV-build footer linking to the release build.

### Fixed

- `main` badges no longer appear on non-icon/background assets named `main`.

## [1.0.0] - 2026-11-27

First stable release and baseline for future changes.

### Added

- Complete Character Card V3 editing: character details, greetings, group greetings, system prompt,
  post-history instructions, tags, multilingual creator notes, source links and raw JSON.
- Full lorebook workspace with keys, secondary keys, regex triggers, ordering, priorities,
  per-entry extensions, drag reordering and **Add similar**.
- Media library for images, audio and video, including main icon selection, linked-media download,
  batch compression and orphan cleanup.
- Export to CHARX, V3 JSON (with inline media) and V3 PNG, with validation before export.
- Import of V3 CHARX/JSON/PNG and automatic V2 PNG/JSON upcast to V3.
- Local-first IndexedDB storage with no account, backend or telemetry.
- Responsive desktop and mobile layouts, keyboard shortcuts and field-level help.

### Security

- ZIP-slip, zip-bomb and encrypted-archive protections for CHARX.
- PNG signature, length and CRC-32 validation for embedded card chunks.
- External assets are never fetched automatically; only HTTPS URIs on explicit user action.
- Unknown card and per-entry `extensions` fields are preserved on round-trip.

### Known limitations

- V3 PNG export embeds only the card and main icon; other media requires CHARX or JSON.
- V2 export is intentionally not supported.
- Browser storage is per-browser and is removed when site data is cleared.

[Unreleased]: https://github.com/bigsombar/character-card-studio/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.4.0
[1.3.10]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.10
[1.3.9]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.9
[1.3.8]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.8
[1.3.7]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.7
[1.3.6]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.6
[1.3.5]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.5
[1.3.4]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.4
[1.3.3]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.3
[1.3.2]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.2
[1.3.1]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.1
[1.3.0]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.3.0
[1.2.0]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.2.0
[1.1.0]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.1.0
[1.0.0]: https://github.com/bigsombar/character-card-studio/releases/tag/v1.0.0
