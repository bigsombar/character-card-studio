<p align="center">
  <a href="https://character-card-studio.bigsombar.workers.dev/">
    <img src="screenshots/open-app-button.svg" width="100%" alt="Open Character Card Studio">
  </a>
</p>
<p align="center">
  <a href="https://bigsombar.github.io/character-card-studio/">
    <img src="screenshots/open-dev-build-button.svg" width="100%" alt="Open the Character Card Studio DEV build">
  </a>
</p>

<h1 align="center">Character Card Studio</h1>

<p align="center">
  <strong>A free, local-first browser editor for Character Card V3 (CCv3) cards and lorebooks.</strong><br>
  Import V2 or V3 cards from PNG, JSON or CHARX, manage embedded images, audio and video,
  and export CHARX, V3 JSON or V3 PNG with the assets bundled inside the archive.
</p>

<p align="center">
  No account, installation or server uploads — everything stays on your device.<br>
  The mobile-friendly editor works anywhere, with dedicated compatibility modes for
  SillyTavern, RisuAI and other CCv3-compatible frontends.
</p>

<p align="center">
  <a href="https://github.com/bigsombar/character-card-studio/wiki">
    <img src="https://img.shields.io/badge/Read_the_Wiki-1F1F1F?style=for-the-badge&logo=github&logoColor=FFE400" alt="Read the documentation wiki">
  </a>
  <a href="https://github.com/bigsombar/character-card-studio/wiki/Quickstart">
    <img src="https://img.shields.io/badge/Quickstart-14A76C?style=for-the-badge" alt="Open the quickstart">
  </a>
</p>

<p align="center">
  <a href="https://github.com/bigsombar/character-card-studio/actions/workflows/ci.yml"><img src="https://github.com/bigsombar/character-card-studio/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <img src="https://img.shields.io/badge/local--first-14A76C?style=flat-square" alt="Local-first: data stays in your browser">
  <img src="https://img.shields.io/badge/CCv3-3.0-FF652F?style=flat-square" alt="Character Card V3, spec 3.0">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-555555?style=flat-square" alt="AGPL-3.0-or-later"></a>
</p>

<p align="center">
  <a href="https://github.com/bigsombar/character-card-studio">GitHub</a> ·
  <a href="https://github.com/bigsombar/character-card-studio/wiki">Wiki</a> ·
  <a href="https://github.com/bigsombar/character-card-studio/releases">Releases</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">License</a>
</p>

<p align="center">
  <a href="screenshots/character-editor.png">
    <img src="screenshots/character-editor.png" width="100%" alt="Character Card Studio editing the Nora Bennett example card">
  </a>
  <br>
  <sub><i>The editor with the CC0 Nora Bennett example card. Every CCv3 field in one place, with help, live counts and macro highlighting.</i></sub>
</p>

Character Card Studio is built for card creators, writers and developers building characters and lorebooks for AI storytelling and roleplay. It covers the whole card — character details, greetings, prompts, tags, creator notes, a full lorebook editor and the media that belongs with them — and validates the structure before every export.

New here? The **[Wiki](https://github.com/bigsombar/character-card-studio/wiki)** has a 60-second quickstart, an interface tour, field references, compatibility notes and an FAQ. This README covers the essentials only.

## Why it is different

- **CCv3 in, CCv3 out, without dropping fields.** Edit the full V3 set, including group greetings, multilingual creator notes, `nickname`, `source` and `character_version`. Lorebook entries keep `use_regex`, priorities, insertion order and V3 decorators. Unknown `extensions` on the card, the book and each entry survive a round-trip. V2 PNG and JSON are upcast on import and are never written back as V2.
- **A real lorebook workspace, not a JSON textarea.** Searchable outline, entry document and an activation rail that reads rules back as sentences. Edit keys and secondary keys, regex patterns, scan depth, token budget, insertion order and priority without hand-writing JSON. Drag to reorder; **Duplicate entry** copies the selected entry and its activation rules directly below it.
- **Media is part of the card.** Asset metadata lives in the card, bytes live in IndexedDB. Add, preview, replace, retype, copy-link and delete images, audio and video. Compress PNG/JPEG/WebP to 2, 1.5, 1 or 0.5 MP on a 16 px grid without stretching the image. CHARX export writes the original files into `assets/{type}/...`; JSON inlines them as data URLs.
- **Exports for every workflow.** CHARX is the recommended, lossless format. V3 JSON is one portable file with media inlined by default. V3 PNG embeds the card and portrait in the image itself, and warns clearly about what it leaves out. Structural errors block export; everything else is reported as a warning.
- **Compatibility modes that rewrite only the exported copy.** SillyTavern mode points inline images at the files SillyTavern 1.19+ extracts on import and disambiguates colliding names. RisuAI mode turns inline media into CBS macros with `x-risu-asset` aliases. Your project and the standard export stay untouched.
- **Mobile is a separate shell, not a squeezed desktop.** The Studio Deck has four pinnable dock sections, a searchable **All sections** sheet for all nine editors, full-screen field and entry editors, mobile import/export dialogs, safe-area and keyboard handling, and Android back support.
- **Local-first, and hardened like it.** No account, backend or analytics. External URIs are never fetched on page load. CHARX import rejects zip-slip paths, zip bombs and encrypted archives, and enforces 1 GB / 1000 entries / 10 MB `card.json`. PNG card chunks are checked for signature, length and CRC-32.

## Supported formats

| Format | Import | Export | What it carries |
|---|:---:|:---:|---|
| **CHARX** (`.charx`) | ✅ | ✅ | `card.json` plus every referenced asset. The lossless, recommended format. |
| **CCv3 JSON** | ✅ | ✅ | One card file; local media is inlined as data URLs by default. |
| **CCv3 PNG** | ✅ | ✅ | Portrait plus card data in a `ccv3` chunk. Extra images, audio and video are omitted. |
| **V2 PNG / JSON** | ✅ | — | Converted to V3 on import. V2 export is intentionally unsupported. |
| **Lorebook JSON** | ✅ | ✅ | A standalone `character_book`; import it from **Lorebook → Import existing**. |

Limits: 1 GB archive, 1000 entries, 10 MB `card.json`, 500 MB recommended asset budget. See [CHARX](docs/CHARX.md#security-limits) for the full table.

Out of scope: V2 export, `chara-ext-asset_` PNG chunks, Live2D/3D/font metadata beyond custom `x_` types, and executing decorators or macros. The editor preserves and validates structure; it does not run cards. See [Known limitations](https://github.com/bigsombar/character-card-studio/wiki/Known-Limitations).

## A closer look

<p align="center">
  <a href="screenshots/lorebook-editor.png">
    <img src="screenshots/lorebook-editor.png" width="100%" alt="Lorebook editor with the entry outline, entry text and activation rail">
  </a>
  <br>
  <sub><i>Lorebook workspace: searchable outline, entry document and a plain-language activation rail.</i></sub>
</p>

<p align="center">
  <a href="screenshots/assets-media.png">
    <img src="screenshots/assets-media.png" width="100%" alt="Assets panel with the media grid, filters and browser storage usage">
  </a>
  <br>
  <sub><i>Assets: the main icon, backgrounds, emotion images and audio/video in one media library.</i></sub>
</p>

<p align="center">
  <a href="screenshots/export-dialog.png">
    <img src="screenshots/export-dialog.png" width="100%" alt="Export dialog with CHARX selected and SillyTavern and RisuAI compatibility switches">
  </a>
  <br>
  <sub><i>Export: CHARX is the primary format; compatibility modes change only the downloaded copy.</i></sub>
</p>

## Your data stays local

Your project is stored in this browser profile, not on a server.

- **Cards and blobs:** IndexedDB. `localStorage` keeps the current portrait cache, the mobile dock pins and the linked-media proxy toggle. One cookie, `ccs_proxy_consent`, records the proxy risk acknowledgement.
- **No account, backend or analytics.** The app is a static bundle. Hosting providers may keep standard request logs, as any web host does.
- **`embeded://` is profile-local.** It resolves only in the browser that created it. Export CHARX, or JSON with inlined assets, to move media to another device.
- **Clearing site data deletes projects and media.** Export a backup first. The editor stores one open card, not a library.
- **Storage quotas vary by browser.** The editor budgets 500 MB and shows `navigator.storage.estimate()` in the Assets panel.

| Action | Network request |
|---|---|
| Open, edit or export local media | None — only the static app files load. |
| Preview or embed an `https://` asset | One direct request to that host. |
| Import linked media | Direct requests, or an opt-in public CORS proxy after a one-time acknowledgement. |
| Use an `http://` asset | Never fetched; metadata is kept with a warning. |

## Export and compatibility

Standard CHARX is the portable file. SillyTavern and RisuAI do not resolve `embeded://` inside message text, so the export dialog offers two opt-in rewrites:

| Target | Mode | What changes in the exported copy |
|---|---|---|
| Other CCv3 apps | none (default) | `embeded://` links and standard CCv3 asset types. |
| SillyTavern 1.19+ | **SillyTavern compatibility** | Inline image URLs point at `/characters/<name>/...` and `/user/images/<name>/...`; colliding names get `-2`, `-3`; referenced portraits get their own archive entry. |
| RisuAI | **RisuAI compatibility** | Inline media becomes `{{image::...}}`, `{{emotion::...}}`, `{{audio::...}}` or `{{video::...}}`; media assets gain `x-risu-asset` aliases. |

Limits worth knowing:

- SillyTavern skips audio and video, needs a folder-safe character name, and has no CHARX export. Import the archive before opening a chat.
- RisuAI lists aliased assets twice, and other apps show the CBS macros literally. Keep the canonical CHARX as the primary file.
- The modes are mutually exclusive and never modify your project.

More detail: [Compatibility](https://github.com/bigsombar/character-card-studio/wiki/Compatibility) and [CHARX](docs/CHARX.md#sillytavern-compatibility-optional).

## Mobile

The Studio Deck replaces the desktop rail below 900 px: four pinnable sections, a searchable sheet for all nine editors, full-screen field and entry editors, and mobile import, export, portrait and asset sheets.

<table>
  <tr>
    <td align="center" valign="top">
      <a href="screenshots/mobile-character.png"><img src="screenshots/mobile-character.png" width="240" alt="Mobile character editor with the Studio Deck dock"></a>
      <br><sub><i>Character</i></sub>
    </td>
    <td align="center" valign="top">
      <a href="screenshots/mobile-sections.png"><img src="screenshots/mobile-sections.png" width="240" alt="Mobile All sections sheet with search, pins and the wiki link"></a>
      <br><sub><i>All sections</i></sub>
    </td>
  </tr>
</table>

## Quickstart

1. **Open the app.** No install, account or setup. The second button above opens the `noindex` DEV build for unreleased changes.
2. **Import.** **Choose card file** accepts `.png`, `.json` and `.charx`. V2 cards are converted to V3; warnings are listed without blocking the load. For a lorebook on its own, use **Lorebook → Import existing**.
3. **Edit.** Switch sections with `Alt`+`1`–`9` on desktop. Manage portraits and media in **Assets**; scan card and lorebook text for remote media in **Tools → Linked media**.
4. **Export.** **Export → CHARX** keeps all media. Turn on a compatibility mode only when the target app needs it. Read the warnings before sharing.

## Run locally

Node 22 LTS is recommended. Vite 8 requires Node 20.19+ or 22.12+.

```bash
git clone https://github.com/bigsombar/character-card-studio.git
cd character-card-studio
npm ci
npm run dev
```

Optional checks:

```bash
npm run lint
npm run test:run
npm run build
npm run preview
```

The `preview` script serves the production build under `/character-card-studio/`, matching the Pages deployment.

## Documentation

| Resource | Contents |
|---|---|
| **[Wiki](https://github.com/bigsombar/character-card-studio/wiki)** | Quickstart, interface tour, field references, importing, exporting, compatibility, privacy, FAQ. Start here. |
| [CHARX guide](docs/CHARX.md) | Archive layout, asset URI rules, SillyTavern/RisuAI export behaviour, security limits. |
| [Assets guide](docs/ASSETS.md) | Asset model, supported media, linked media and CORS proxies, compression, storage. |
| [CCv3 specification](SPEC_V3.md) | The vendored Character Card V3 specification used for validation. |
| [Example card](examples/README.md) | The Nora Bennett demo archive: 24 images, 19 lorebook entries, 9 greetings. |
| [Changelog](CHANGELOG.md) | Release history and known limitations. |

## License

Character Card Studio is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE) (`AGPL-3.0-or-later`). Third-party material is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Credits

Inspired by [zer0thgear's Tavern Card Editor](https://github.com/zer0thgear/character-card-editor), published as "zer0gear", an early granular V2 editor with V3-first saving. Character Card Studio is a rewritten successor.

Character Card V3 specification by [Kwaroran](https://github.com/kwaroran/character-card-spec-v3) (MIT). The copy in [SPEC_V3.md](SPEC_V3.md) is reproduced verbatim.

The Nora Bennett example card and its 24 images are released under CC0 1.0 and were generated with Moss Image.
