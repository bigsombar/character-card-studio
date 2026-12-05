# Glossary

**The vocabulary of character cards, in one place.** Terms are grouped by topic; the CCv3-specific spellings are kept exactly as the spec defines them.

## Formats

| Term | Meaning |
|---|---|
| **Character card** | A single file that bundles a roleplay persona's prompt fields, greetings, metadata and optional lorebook so a frontend can load it as a chat participant. |
| **CCv3** | Character Card V3. The JSON envelope is `{ "spec": "chara_card_v3", "spec_version": "3.0", "data": { … } }`. |
| **V2 (TavernCardV2)** | The previous spec. Same `data` shape with fewer fields. Accepted as import, never exported. |
| **PNG card** | A PNG/APNG whose `tEXt` chunk carries base64 card JSON: `ccv3` for V3, `chara` for V1/V2. |
| **CHARX** | A ZIP-based `.charx` container with `card.json` at the root and binary assets under `assets/{type}/…`. |
| **`embeded://`** | The CCv3 URI scheme for files inside a CHARX. **One `d`** — the spec misspells it on purpose. Case-sensitive. |
| **`ccdefault:`** | A URI meaning “use the frontend's built-in asset”. A V3 PNG points its icon here. |
| **`lorebook_v3`** | The standalone lorebook envelope `{ "spec": "lorebook_v3", "data": { … } }`. No `spec_version`. |
| **`spec_version`** | The declared spec revision, normally `"3.0"`. Compared as a float by the spec. |
| **`data.extensions`** | A free-form, namespaced object for app-specific data. Preserved verbatim. |

## Card content

| Term | Meaning |
|---|---|
| **`first_mes`** | The default opening message of a new chat. |
| **Alternate greetings** | `alternate_greetings[]` — extra openings a reader can choose instead of the first message. |
| **Group greetings** | `group_only_greetings[]` — openings offered only in multi-character chats. |
| **Example messages** | `mes_example` — sample dialogue, conventionally separated by `<START>`, that teaches the character's voice. |
| **System prompt** | `system_prompt` — a per-character override for the frontend's main instruction. |
| **Post-history instructions** | `post_history_instructions` — text injected after the chat history. |
| **Creator notes** | Human-facing notes about the card, not sent as a prompt. |
| **Multilingual notes** | `creator_notes_multilingual` — localized notes keyed by ISO 639-1 language code. |
| **`nickname`** | A short alias added in CCv3. Many frontends ignore it. |
| **`character_version`** | The author's own revision label, not the spec version. |
| **`assets[]`** | The list of files a card carries: `{ type, uri, name, ext }`. |

## Lorebooks

| Term | Meaning |
|---|---|
| **Lorebook / world info** | A set of keyword-triggered entries injected only when their keys match the conversation. |
| **`character_book`** | The lorebook embedded in a character card. |
| **Entry** | One lorebook record: keys, content, activation and ordering. |
| **Keys** | Trigger strings (or regex patterns) that activate an entry. |
| **Secondary keys** | Extra strings that must also appear when `selective` is on. |
| **`use_regex`** | Treat keys as regular expressions instead of literal text. |
| **`constant`** | “Always active” — the entry ignores keys and is always inserted. |
| **Scan depth** | How many recent messages are searched for keys. |
| **Token budget** | A cap on how many tokens the whole book may inject. |
| **Recursive scanning** | Whether an activated entry may trigger other entries. |
| **Insertion order** | Sort position among activated entries; CCv3 uses ascending order. |
| **Priority** | Tie-breaker used when the budget is tight. |
| **Position** | Where content lands: `before_char`, `after_char`, or the frontend default. |
| **Decorator** | A `@@name value` line at the top of entry text, interpreted by the frontend. |
| **Vectorized** | An entry that may activate by embedding similarity instead of keyword matching (frontend-dependent; not edited here). |

## Editor terms

| Term | Meaning |
|---|---|
| **Studio Deck** | The mobile shell: app bar, four-pin dock and the **All sections** sheet. |
| **Section** | One of the nine editor screens: Character, Greetings, Creator, Prompts, Lorebook, Assets, Groups, Tools, Advanced. |
| **Pre-export check** | Structural validation shown in the export dialog. Errors block; warnings do not. |
| **Orphan** | A stored media file no longer referenced by the card. **Clean orphans** removes them. |
| **Main asset** | The one `icon` or `background` named `main`. Used as the portrait/background. |
| **Autosave** | Debounced write of the open project to IndexedDB. There is no Save button. |

## Related

[File formats](/docs/file-formats) · [CCv3 fields reference](/docs/ccv3-fields-reference) · [Lorebook entry reference](/docs/lorebook-entry-reference) · [FAQ](/docs/faq-and-troubleshooting)
