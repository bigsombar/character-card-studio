# CCv3 fields reference

**A map of the CCv3 object to the editor.** Use this page when you need to know which key sits behind a field, or when you are checking raw JSON in **Advanced**.

The normative source is the [Character Card V3 specification](https://github.com/kwaroran/character-card-spec-v3/blob/main/SPEC_V3.md). This page is a practical summary, not a replacement.

## Envelope

```json
{
  "spec": "chara_card_v3",
  "spec_version": "3.0",
  "data": { }
}
```

| Key | Type | Notes |
|---|---|---|
| `spec` | string | Must be `chara_card_v3`. The editor forces it on export. |
| `spec_version` | string | Usually `3.0`. The spec compares it as a float. |
| `data` | object | Every card field lives here. Unknown keys belong in `data.extensions`. |

## Prompt fields

| Key | Type | Editor section | Purpose |
|---|---|---|---|
| `name` | string | Character | Display name and `{{char}}` value |
| `description` | string | Character | Main persona prompt |
| `personality` | string | Character | Trait summary |
| `scenario` | string | Character | Starting situation |
| `first_mes` | string | Character | Opening message |
| `mes_example` | string | Character | Example dialogue blocks |
| `system_prompt` | string | Prompts | Per-character system instruction override |
| `post_history_instructions` | string | Prompts | Instruction injected after history |
| `alternate_greetings` | string[] | Greetings | Extra openings |
| `group_only_greetings` | string[] | Groups | Openings reserved for group chats (required array, may be empty) |

## Metadata

| Key | Type | Editor section | Purpose |
|---|---|---|---|
| `creator` | string | Creator | Author name or handle |
| `character_version` | string | Creator | Author-managed revision label |
| `nickname` | string | Creator | Short alias (V3) |
| `creator_notes` | string | Creator | Human-facing notes |
| `creator_notes_multilingual` | object | Creator | `{ "en": "…", "ru": "…" }` keyed by ISO 639-1 |
| `tags` | string[] | Creator | Discovery labels |
| `source` | string[] | Creator (read-only) | Origin URLs/paths |
| `creation_date` | number | Creator (read-only) | Unix seconds, set once |
| `modification_date` | number | Creator (read-only) | Unix seconds, updated on export |

## Assets

| Key | Type | Notes |
|---|---|---|
| `assets` | array | `{ type, uri, name, ext }` objects |
| `assets[].type` | string | `icon`, `background`, `emotion`, `user_icon`, `other`, or custom `x_…` |
| `assets[].uri` | string | `embeded://…`, `data:…`, `https://…`, `ccdefault:…` |
| `assets[].name` | string | Identifier; the selected icon/background is `main` |
| `assets[].ext` | string | Lowercase extension without a dot |

Exactly one `icon` should be named `main` when several icons exist. The editor enforces this.

## Lorebook

| Key | Type | Notes |
|---|---|---|
| `character_book` | object | Embedded book, optional |
| `character_book.name` | string | Book name |
| `character_book.description` | string | Author note, not prompted |
| `character_book.scan_depth` | number | Recent messages searched for keys |
| `character_book.token_budget` | number | Cap on injected book tokens |
| `character_book.recursive_scanning` | boolean | Entries may trigger other entries |
| `character_book.extensions` | object | Preserved verbatim |
| `character_book.entries` | array | See [entry reference](/docs/lorebook-entry-reference) |

A standalone file wraps the same object:

```json
{ "spec": "lorebook_v3", "data": { "entries": [] } }
```

There is no `spec_version` on `lorebook_v3`.

## Round-trip rules

- **Unknown keys** in `data.extensions`, `character_book.extensions` and each entry's `extensions` are preserved on export.
- **Unknown asset fields** are preserved.
- `spec_version` is preserved when declared; otherwise export writes `3.0`.
- `modification_date` is always refreshed; `creation_date` is filled only when missing.
- The editor validates structure. It does **not** execute decorators, macros or scripts.

## Validation summary

Errors that block export include:

- `spec` not equal to `chara_card_v3`;
- required prompt/metadata fields of the wrong type;
- `tags`, `alternate_greetings` or `group_only_greetings` not being arrays;
- `extensions` not being an object;
- malformed asset records (wrong types, uppercase extensions, a dot in `ext`);
- more than one `icon` named `main`, or more than one `background` named `main`;
- lorebook entries with invalid required types.

Warnings include newer `spec_version` values, invalid regex keys, and data that a chosen export format will omit.

## Related

[Lorebook entry reference](/docs/lorebook-entry-reference) · [File formats](/docs/file-formats) · [Exporting cards](/docs/exporting-cards) · [Glossary](/docs/glossary)
