# SillyTavern and RisuAI compatibility

**A card is portable, but frontends are not identical.** This page explains what the two compatibility modes change, and what different apps actually read. Verified against releases and source in **December 2026**; re-verify against the current frontend release, and treat this as a snapshot rather than a permanent spec.

<a href="/docs/media/export-dialog.png"><img src="/docs/media/export-dialog.png" width="860" alt="Export dialog with RisuAI and SillyTavern compatibility switches"></a>

## Format support at a glance

| Frontend | PNG `chara` | PNG `ccv3` | CHARX | Runtime assets | Lorebook |
|---|:---:|:---:|:---:|:---:|---|
| **SillyTavern** 1.19+ | ✅ | ✅ preferred | ✅ import | Extracted on import | ✅ World Info |
| **RisuAI** | ✅ | ✅ preferred | ✅ native | ✅ first-class | ✅ incl. decorators |
| **Agnai** | ⚠️ first chunk only | ⚠️ often not detected | ❌ | ❌ | ⚠️ V2 cards only |
| **Chub** | ✅ | ⚠️ undocumented | ❌ documented | ❌ | ✅ character book |
| **KoboldAI / Lite** | ⚠️ basic fields | ❌ | ❌ | ❌ | Separate world info |
| **JanitorAI** | Closed platform | — | — | — | Native, not card-importable |
| **Backyard AI** | Service shut down | — | — | — | BYAF legacy format |

“Preferred” means the app looks for `ccv3` first when a PNG carries both chunks.

## SillyTavern compatibility

SillyTavern imports `.charx` natively and copies raster images out of the archive into its own folders. It has **no `embeded://` resolver at chat time**, so a standard CHARX leaves inline images pointing into the archive after import.

Turn on **SillyTavern compatibility** to rewrite only the exported copy of the card:

| Asset type | SillyTavern stores it at | Reference written by the export |
|---|---|---|
| `emotion`, `expression` | `characters/<name>/<label>.<ext>` | `/characters/<name>/<label>.<ext>` |
| `background` | `characters/<name>/backgrounds/<label>.<ext>` | `/characters/<name>/backgrounds/<label>.<ext>` |
| Every other image | `user/images/<name>/<label>.<ext>` | `/user/images/<name>/<label>.<ext>` |

Additional behaviour:

- File names follow SillyTavern's normalization: lowercase, `-` for sprites, `_` for backgrounds and other images.
- Colliding names get `-2`, `-3`, … and the asset `name` is updated too.
- Referenced `icon` / `user_icon` images are mirrored as extra archive entries, because the avatar filename is not predictable.
- Audio, video and non-image files are skipped by SillyTavern's importer; their references stay `embeded://` and the export warns.
- If the character name is not a valid folder name, the export warns and leaves the text unchanged instead of guessing.

> **Important**
>
> Import the CHARX into SillyTavern **before** opening a chat. The rewritten URLs only resolve once SillyTavern has extracted the files.

## RisuAI compatibility

RisuAI supports CHARX and treats assets as first-class: emotion images, inlays and additional screens.

Its sanitizer drops `embeded://`, so inline media in message text loses its source. **RisuAI compatibility** fixes that in the exported copy:

- inline `embeded://` images, audio and video become `{{image::name}}`, `{{emotion::name}}`, `{{audio::name}}` or `{{video::name}}`;
- referenced assets gain `x-risu-asset` aliases pointing at the same archive paths;
- emotion references use the standard `emotion` type and need no alias;
- only `card.json` grows — media is not written twice.

Trade-offs:

- Other CCv3 apps show the macros literally.
- RisuAI lists aliased assets twice (as a character image and under Additional Assets).
- References that cannot be converted are left unchanged and reported as warnings.

RisuAI requires `card.json` to declare `spec: "chara_card_v3"`; the editor always does. A V2 payload inside a CHARX is not accepted by RisuAI.

## Importing a compatibility export back

Compatibility modes change only the downloaded CHARX, so the archive itself is enough to return to a normal card. Importing a CHARX that was exported with either mode automatically restores standard `embeded://` references:

- **SillyTavern** paths are mapped back to the asset they point at; the extra portrait mirror is removed and collision-renamed assets get their original names back.
- **RisuAI** macros are resolved through their `x-risu-asset` aliases (or the emotion asset name), and the aliases added by the export are removed.

New compatibility exports also store the original reference text in `data.extensions.character_card_studio.compat`. The block is ignored by SillyTavern, RisuAI and other CCv3 apps, and it lets the editor restore the exported text exactly, including alt text, markdown/BBCode/HTML wrappers and titles.

Archives created before this metadata existed are still detected by their markers. SillyTavern paths are restored exactly; RisuAI macros are restored from the asset behind each macro, but the original alt text and markup wrapper cannot be recovered. Unresolved references are left untouched and reported in the import warnings.

> **Note**
>
> This applies to CHARX imports only. V3 JSON and PNG exports do not have compatibility modes and are imported as standard cards.

## Why the modes are mutually exclusive

Both modes rewrite the same inline media references, in incompatible ways. The export dialog therefore allows one at a time. The **standard export** — and your editor card — remain canonical CCv3 either way.

## Field-level reality check

| Field | What tends to happen |
|---|---|
| `alternate_greetings` | Widely supported; some simple importers keep only `first_mes` |
| `group_only_greetings` | Frequently ignored outside group-chat-aware apps |
| `mes_example` | Often trimmed first when context fills |
| `system_prompt`, `post_history_instructions` | Applied only if the app has per-character prompts enabled |
| `insertion_order` | CCv3 sorts ascending; frontends may present the number differently |
| `scan_depth`, `token_budget` | User settings may override the card's defaults |
| `use_regex` | Semantics differ; test regex entries in the target app |
| `assets[]` | Only apps that implement assets use them; remote URLs may be ignored |
| `extensions` | Usually preserved; keep app data namespaced |

## Practical portability tips

1. **Ship a CHARX plus a V3 PNG.** The archive is complete; the PNG is the universal fallback.
2. **Test in a 1:1 chat and a group chat** when the card has group greetings.
3. **Prefer the standard export** unless the destination specifically needs RisuAI or SillyTavern mode.
4. **Keep image references simple.** One asset per concept, stable names.
5. **Do not rely on audio/video** outside asset-aware apps such as RisuAI.
6. **Check the frontend's JSON support** before sending `.json`; several apps only read V2 JSON.

## Related

[Exporting cards](/docs/exporting-cards) · [File formats](/docs/file-formats) · [Known limitations](/docs/known-limitations) · [Troubleshooting](/docs/faq-and-troubleshooting)
