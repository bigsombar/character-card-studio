# File formats: CCv3 PNG, JSON and CHARX

**What is actually inside a card file.** Useful when a card will not load, when you are checking an export by hand, or when you are building a tool around CCv3.

## The three containers

| Container | What it carries | Best for |
|---|---|---|
| **PNG** | The image plus card JSON in a `tEXt` chunk | Universal single-image cards |
| **JSON** | The card object, optionally with media as data URLs | Tools, diffs, APIs |
| **CHARX** | A ZIP with `card.json` and binary assets | Complete, lossless cards |

## PNG cards

A PNG/APNG card stores the card JSON as base64 in a `tEXt` chunk:

| Chunk keyword | Payload |
|---|---|
| `ccv3` | CCv3 JSON |
| `chara` | V2 JSON (legacy) |

- If both exist, readers **should** prefer `ccv3`.
- The editor validates the PNG signature, each chunk's length, type and **CRC-32**, and reports damaged chunks as warnings.
- If the two payloads differ, the editor asks which copy to import and preselects V3. See [Importing cards](/docs/importing-cards).
- The PNG image itself becomes the card's main icon on import.

A PNG card cannot carry audio, video or extra images. That is a format limit, not an editor limit.

## JSON cards

The V3 JSON file is exactly the CCv3 object:

```json
{
  "spec": "chara_card_v3",
  "spec_version": "3.0",
  "data": {
    "name": "Nora Bennett",
    "description": "…",
    "assets": [
      {
        "type": "icon",
        "uri": "embeded://assets/icon/images/main.png",
        "name": "main",
        "ext": "png"
      }
    ]
  }
}
```

- V3 JSON may inline media as `data:` URLs.
- V2 JSON (`spec: "chara_card_v2"`) is detected and upcast on import.
- A standalone `lorebook_v3` JSON is not a character card and is rejected by the card importer.

## CHARX archives

CHARX is a plain ZIP. `card.json` must be at the root.

```text
my-card.charx
├── card.json
└── assets/
    └── {type}/
        ├── images/
        ├── audio/
        ├── video/
        └── other/
```

Rules:

- Asset URIs use **`embeded://`** — deliberately spelled with **one `d`** by the spec. `embedded://` is not the canonical form.
- The path after `embeded://` is the exact, case-sensitive path inside the ZIP.
- Media is grouped by extension: images, audio, video, other.
- Media is stored without ZIP compression (already compressed); `card.json` is deflated.
- Root-level app-specific JSON files are allowed and preserved.

### Asset types

| Kind | Types |
|---|---|
| Image | `icon`, `background`, `emotion`, `user_icon`, `other` |
| Audio | `x_audio`, `x_voice`, `x_sfx`, `x_bgm`, `other` |
| Video | `x_video`, `x_background`, `other` |

Custom types start with `x_`. `ccdefault:` means “use the frontend's built-in asset”.

## Import limits and rejections

| Limit | Value |
|---|---|
| Maximum archive size | 1 GB |
| Maximum entries | 1000 |
| Maximum total uncompressed size | 1 GB |
| Maximum `card.json` size | 10 MB |
| Maximum single image | 20 MB |
| Maximum single audio | 50 MB |
| Maximum single video | 250 MB |
| Recommended total asset budget | 500 MB |

The importer rejects:

- paths with `..`, backslashes, absolute paths, drive letters or NUL bytes;
- encrypted entries and encrypted central directories;
- archives without a root `card.json`;
- archives that exceed the limits;
- corrupt ZIP data.

Errors are rewritten as `CHARX archive could not be read: …` so raw library traces never reach the UI.

## Standalone lorebooks

```json
{
  "spec": "lorebook_v3",
  "data": {
    "name": "Northbridge Data",
    "scan_depth": 6,
    "token_budget": 1200,
    "recursive_scanning": false,
    "extensions": {},
    "entries": []
  }
}
```

No `spec_version`, no `assets`. Export it from [Book settings](/docs/lorebook-book-settings).

## Not implemented

- `chara-ext-asset_` PNG chunks — the spec recommends CHARX instead.
- Automatic Live2D/3D/font/code handling beyond `x_` types and generic files.
- Running decorators, macros or scripts.
- V2 export or downcasting. V2 is input-only.

## Related

[CCv3 fields reference](/docs/ccv3-fields-reference) · [Importing cards](/docs/importing-cards) · [Exporting cards](/docs/exporting-cards) · [Assets and media](/docs/assets-and-media)
