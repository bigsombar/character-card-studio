# Exporting cards

**Three formats, three jobs.** CHARX is the complete archive, JSON is the portable file, PNG is the image card. Pick by what the destination can read, not by what looks smallest.

<a href="/docs/media/export-dialog.png"><img src="/docs/media/export-dialog.png" width="860" alt="Export dialog with CHARX selected, JSON and PNG alternatives, and compatibility switches"></a>

## Choose a format

| | **CHARX** | **V3 JSON** | **V3 PNG** |
|---|---|---|---|
| **Best for** | Sharing, archiving, round-tripping | Tools and frontends that read JSON | Image-based card platforms |
| **Card data** | ✅ | ✅ | ✅ inside `ccv3` |
| **Portrait** | ✅ as an asset | ✅ if inlined | ✅ the PNG itself |
| **Extra images** | ✅ | ✅ (inlined by default) | ❌ |
| **Audio / video** | ✅ | ✅ (inlined by default) | ❌ |
| **Lossless** | ✅ | ✅ with media inlined | ❌ lossy |
| **Recommended** | ✅ | — | — |

The dialog says it plainly: *“CHARX is the primary format and keeps all media. JSON and PNG exist for tools that cannot read archives.”*

## CHARX

CHARX writes:

- `card.json` at the archive root;
- every local `embeded://` file under `assets/{type}/{kind}/…`;
- `data:` assets decoded into files and rewritten to `embeded://`;
- `https://` assets downloaded when **Download HTTPS assets and include them in the archive** is on (default);
- `http://` assets left as metadata with a warning;
- `ccdefault:` assets without a file, because the frontend supplies them.

Missing blobs are omitted with a warning. Paths are sanitized, collisions get `-2`, `-3`, … and nothing is written outside `assets/`.

**Compatibility options** — see [Compatibility](/docs/compatibility) — rewrite only the exported copy:

- **RisuAI compatibility** converts inline media to `{{image::name}}`-style macros and adds `x-risu-asset` aliases.
- **SillyTavern compatibility** rewrites inline images to `/characters/<name>/…` and `/user/images/<name>/…`.

The two options are mutually exclusive because they rewrite the same references. The editor card and the standard export stay untouched.

Compatibility exports also write a `character_card_studio.compat` block into `data.extensions`. It records the original references so importing the same CHARX back into the editor restores the card exactly. Standard exports never include it. Older compatibility exports without the block are still detected and restored on a best-effort basis.

## V3 JSON

- **Inline embeded:// media as data URLs** (default) makes the JSON self-contained, at the cost of size.
- Turning it off keeps `embeded://` URIs and adds a warning: the file will not carry the media.
- Text references that point at local assets are inlined together with the asset list.

Use JSON when a tool cannot open archives, or when you want a diff-friendly text file.

## V3 PNG

PNG embeds the card in a `ccv3` chunk inside the portrait image.

- Only the **main icon** is kept; audio, video and extra images are omitted with a warning.
- The embedded asset URI is `ccdefault:`, which points at the PNG itself.
- Re-importing the PNG converts that placeholder back into a local main icon asset.

> **Warning**
>
> Never treat a V3 PNG as a backup of a media-rich card. Export CHARX if the images matter.

## The pre-export check

Before writing anything, the dialog validates the card:

- **Errors** block export — the button is disabled and the panel explains each issue.
- **Warnings** do not block export — they list things like omitted media, unreachable HTTPS assets, or references that compatibility modes could not rewrite.

Fix errors in the relevant section or in [Advanced → raw JSON](/docs/advanced-json), then export again.

## Filenames and dates

- The filename is derived from the card name: unsafe characters become `_`, whitespace is collapsed, and the result is capped at 120 characters.
- CHARX compatibility exports add ` (RisuAI)` or ` (SillyTavern)`.
- A missing `creation_date` is stamped; `modification_date` is always set to the export time.
- A declared `spec_version` is preserved; otherwise the card is written as `3.0`.
- `spec` is always forced to `chara_card_v3`.

## After export

| Notice | Meaning |
|---|---|
| **CHARX exported** | The archive was written and downloaded. Warnings, if any, are listed. |
| **V3 JSON exported** | The JSON file was downloaded. |
| **V3 PNG exported** | The image card was downloaded. |
| **Export blocked** | Structural errors must be fixed first. |
| **… export failed** | The browser could not write the file; check storage permission and try again. |

## Related

[Compatibility](/docs/compatibility) · [File formats](/docs/file-formats) · [Assets and media](/docs/assets-and-media) · [Known limitations](/docs/known-limitations)
