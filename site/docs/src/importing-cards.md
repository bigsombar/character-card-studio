# Importing cards: PNG, JSON and CHARX

**Bring a card in from anywhere: a PNG, a JSON file, or a CHARX archive.** The editor accepts V3 and V2 cards and converts V2 to V3 on the way in.

## How to import

**Desktop:** click **Choose card file** above the portrait.

**Mobile:** tap **Card menu → Import card file**.

The picker accepts `.charx`, `.json` and `.png` only. Anything else shows **Unsupported file type**.

<a href="/docs/media/mobile-character.png"><img src="/docs/media/mobile-character.png" width="300" alt="Mobile character screen with the card menu and export actions"></a>

<sub>On mobile, import and export live in the card menu and the top bar.</sub>

## What each format contains

| You have | What the editor does |
|---|---|
| **`.png` with a `ccv3` chunk** | Reads the V3 payload and uses the PNG itself as the main icon. |
| **`.png` with only a `chara` chunk** | Reads the V2 payload and upcasts it to V3. |
| **`.png` with both chunks** | Compares them. Identical → imports. Different → asks which copy to use. |
| **`.json` with `spec: "chara_card_v3"`** | Imports as CCv3. |
| **`.json` with `spec: "chara_card_v2"`** | Upcasts to V3. |
| **Legacy JSON with a `data.name`** | Treated as V2 and upcast. |
| **`.charx`** | Opens the ZIP, reads `card.json` and stores every referenced asset. |
| **Standalone lorebook JSON** | Rejected as a card: “This is a lorebook file, not a character card.” Import it from the Lorebook section instead. |

## PNG cards: when two copies disagree

A PNG can carry a V3 `ccv3` chunk and a legacy V2 `chara` chunk at the same time. When their payloads differ, the **Choose embedded card** dialog appears:

- **V3 copy** is selected by default.
- **V2 copy** is offered with its name, lorebook entry count and modified date; it is upcast during import.
- **Import selected** applies your choice; **Cancel** leaves the current card untouched.

If a PNG has several chunks with the same keyword, the editor keeps the copy with the most lorebook entries and reports a warning. Damaged chunks are skipped with a warning instead of failing the whole import.

## V2 conversion

V2 cards are welcome as input, never as output. On import the editor:

- sets `spec` to `chara_card_v3` and `spec_version` to `3.0`;
- fills V3-only fields with safe defaults (`nickname`, `group_only_greetings`, asset lists, extensions);
- defaults `use_regex` to `false` on lorebook entries;
- records a **V2 card converted to V3** warning so you know what happened.

V2 export and V2 downcasting do not exist in this editor.

## CHARX archives

A `.charx` is a ZIP with `card.json` at the root and assets under `assets/…`. On import:

- `card.json` must be at the archive root; `./card.json` is accepted with a warning.
- Every `embeded://` file is read, stored in IndexedDB and thumbnailed when possible.
- A CHARX exported with **SillyTavern compatibility** or **RisuAI compatibility** is detected and converted back to standard `embeded://` references. New exports restore the original text exactly; older exports are restored from their markers, with a warning when a reference cannot be matched.
- A missing or undecodable asset is a warning; the rest of the card still loads.
- Files that `data.assets` does not reference are ignored. Run **Assets → Clean orphans** afterwards.

Archives are checked for zip-slip paths, encrypted entries, oversized contents and corrupt ZIP data before anything is written. See [File formats](/docs/file-formats) for the exact limits.

## Warnings you may see

| Message | What it means |
|---|---|
| **Card imported with warnings** | The card loaded, but some fields or assets need a look. Warnings are listed in the dialog. |
| **PNG contains no card data** | The image has no readable `ccv3` or `chara` chunk. It was probably re-saved by an image editor or a social platform. |
| **V2 card converted to V3** | Expected. V2-only fields were filled with defaults. |
| **CHARX archive could not be read** | The ZIP is corrupt, encrypted, or missing a root `card.json`. |
| **Remote media found** | Card text links to HTTPS images/audio/video. You can download them into the card now or later. |

> **Warning**
>
> **Importing replaces the current card immediately.** There is no confirmation step and no undo. If the open card matters, export it first.

## After the import

1. Check the card name in the top bar, then the entry and asset counts in **Advanced → Content** (or in the import summary).
2. Review any warnings.
3. If the card links to remote media, decide whether to [download linked media](/docs/linked-media).
4. Export a CHARX backup before making large edits.

## Related

[File formats](/docs/file-formats) · [Privacy and local data](/docs/privacy-and-local-data) · [Troubleshooting](/docs/faq-and-troubleshooting) · [Exporting cards](/docs/exporting-cards)
