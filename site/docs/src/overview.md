# Character Card Studio documentation

> **Important**
>
> **Your cards never leave your device.** Projects and media are stored in your browser. There is no account, no upload and no telemetry. Clearing site data deletes your work — [export a backup](/docs/exporting-cards) before cleaning your browser.

Character Card Studio is a free, local-first editor for **Character Card V3 (CCv3)** files and lorebooks. Import V2 or V3 cards from PNG, JSON or CHARX, edit every field, manage embedded images, audio and video, then export a complete CHARX, a portable V3 JSON or a V3 PNG.

It is built for card creators, writers and developers working on characters and lorebooks for AI storytelling and roleplay.

<a href="/docs/media/editor-character.png"><img src="/docs/media/editor-character.png" width="860" alt="Character Card Studio editing the Nora Bennett example card"></a>

<sub>The editor with the CC0 **Nora Bennett** example card. Screenshots in this documentation use that card — click one to open it full size.</sub>

## Why creators choose it

| Feature | What it means |
|---|---|
| **Complete V3 editing** | Every CCv3 field in one place: greetings, group greetings, system prompts, post-history instructions, multilingual creator notes, source links, tags and raw JSON. |
| **A real lorebook workspace** | Write entries, keys, secondary keys, regex triggers, priorities, insertion order and per-entry extensions without hand-editing JSON. Drag to reorder, duplicate an entry, work comfortably on mobile. |
| **Media that stays with the card** | Add, preview, replace and delete images, audio and video. Choose the main icon, download media linked from card text, and compress large images without changing their aspect ratio. |
| **Exports for every workflow** | A complete CHARX archive, a portable V3 JSON, or an image-based V3 PNG. Cards are validated before export, so structural mistakes do not slip through. |
| **V2 cards are welcome** | Import V2 PNG and JSON cards; they are converted to V3 automatically. V2 export is intentionally not supported. |
| **Private by default** | Projects and media live in IndexedDB on your device. External asset links are never fetched automatically. |
| **Desktop and mobile** | The same editor adapts to phones with the Studio Deck shell, full-screen field editors and a list-to-detail lorebook. |

## Start here

| You want to… | Go to |
|---|---|
| **See it working in a minute** | [Quickstart](/docs/quickstart) — open the app, load a card, edit one field, export |
| **Bring an existing card** | [Importing cards](/docs/importing-cards) — PNG, JSON, CHARX and V2 conversion |
| **Learn the screen** | [Interface tour](/docs/interface-tour) — the nine sections, desktop and mobile |
| **Write a lorebook** | [Lorebook editor](/docs/lorebook-editor) — the three-pane workflow |
| **Ship a card with images** | [Exporting cards](/docs/exporting-cards) — CHARX, JSON, PNG and compatibility modes |
| **Understand the format** | [File formats](/docs/file-formats) — chunks, `embeded://`, archive layout |

## Supported formats

| Format | Import | Export | Notes |
|---|:---:|:---:|---|
| **CHARX** (`.charx`) | ✅ | ✅ | Recommended. The card and all media in one archive. |
| **V3 JSON** | ✅ | ✅ | Portable card file; media can be inlined as data URLs. |
| **V3 PNG** | ✅ | ✅ | Image card with embedded card data. Extra media is not included. |
| **V2 PNG / JSON** | ✅ | — | Converted to V3 on import. |
| **Lorebook JSON** (`lorebook_v3`) | ✅ | ✅ | Standalone lorebook files. |

## Compatibility at a glance

Cards exported here load in SillyTavern, RisuAI and other CCv3-compatible frontends. Two optional CHARX modes prepare media references for a specific app:

- **SillyTavern compatibility** rewrites inline images to the paths SillyTavern extracts on import.
- **RisuAI compatibility** converts inline media to RisuAI `{{image::name}}`-style macros.

The standard export stays untouched. See [Compatibility](/docs/compatibility) for the details and the trade-offs.

## About this documentation

This documentation tracks the current release. Each page reflects the current UI labels; when a release changes a name or a flow, the page is updated alongside it.

> **Note**
>
> The old `character-card-studio.bigsombar.workers.dev` host has been retired. Browser storage is origin-scoped, so projects saved there are not available at the current address. If a tab with the old address is still open, export your cards there before closing it.

- [Releases and changelog](https://github.com/bigsombar/character-card-studio/releases)
- [Known limitations](/docs/known-limitations)
- [Troubleshooting and FAQ](/docs/faq-and-troubleshooting)
- [Glossary](/docs/glossary)

