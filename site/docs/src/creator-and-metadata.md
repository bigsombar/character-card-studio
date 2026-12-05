# Creator notes and metadata

**The details that make a card attributable, searchable and maintainable.** Creator metadata does not change the roleplay prompt, but it is what readers and frontends use to identify, filter and version a card.

<a href="/docs/media/editor-creator.png"><img src="/docs/media/editor-creator.png" width="860" alt="Creator section with creator name, version, nickname, notes and tags"></a>

## Fields

| Field | CCv3 key | Notes |
|---|---|---|
| **Character Creator** | `creator` | Your name or handle. Plain text, no URL required. |
| **Character version** | `character_version` | Your own revision label (`1.0`, `2026-12`, …). It is not the CCv3 spec version. |
| **Character Nickname** | `nickname` | A short alias. CCv3-only; many frontends display only the name. |
| **Tags** | `tags[]` | Comma-separated in the UI, stored as an array. Used for discovery, never for prompting. |
| **Source** | `source[]` | Read-only. Tracked automatically when a card is imported or exported. |
| **Creation date** | `creation_date` | Unix seconds. Set once for a new card and preserved afterwards. |
| **Modification date** | `modification_date` | Unix seconds. Stamped automatically when the card is exported. |

Dates are shown as numbers in the UI; the editor does not expose a calendar picker. That is deliberate — the values must stay portable across frontends.

## Multilingual creator notes

**Creator notes** are the human-facing notes attached to a card: usage tips, content warnings, credits, a short author statement.

**Creator notes by language** adds localized versions:

1. Click **Add language**.
2. Enter a lowercase two-letter **ISO 639-1** code (`en`, `ru`, `ja`, `zh`, `de`, `fr`, `es`, `pt`, `ko`, …).
3. Write the localized notes.

Rules enforced by the editor:

- Codes must be exactly two lowercase letters.
- Duplicate codes are rejected.
- If a language is missing, readers fall back to **English**, then to the main creator notes.

The main **Creator notes** field stays the canonical text. Use it for the primary language and the language rows for translations.

> **Tip**
>
> Put the most important warning in the first line of the main notes. Frontends that do not understand `creator_notes_multilingual` still show the main field.

## Source links

`source` records where the card came from. It is populated automatically during import and export and is shown read-only here. Hand-editing it is possible from [Advanced → raw JSON](/docs/advanced-json), but most creators never need to.

## A good metadata checklist

- [ ] Creator name filled in
- [ ] `character_version` bumped for a meaningful revision
- [ ] 3–8 specific tags (setting, genre, tone), not generic ones
- [ ] Creator notes explain what the card is and what it expects
- [ ] Localized notes for the audiences you actually write for
- [ ] Source/credit lines preserved for third-party art or text

## Related

[Character fields](/docs/character-fields) · [Prompts](/docs/prompts) · [Exporting cards](/docs/exporting-cards) · [Glossary](/docs/glossary)
