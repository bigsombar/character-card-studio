# Character card fields

**The Character section is the heart of the card.** It holds the name, the persona text and the opening message — the fields every frontend reads.

<a href="/docs/media/editor-character.png"><img src="/docs/media/editor-character.png" width="860" alt="Character section showing name, description and first message"></a>

## The six fields

| Field | CCv3 key | What it does | Practical advice |
|---|---|---|---|
| **Character name** | `name` | The display name and the value behind `{{char}}`. | Keep it short and unique. The name is sent on every request. |
| **Character description** | `description` | Appearance, history, voice, habits and behaviour — the main persona prompt. | Write in present tense, concrete details. This is the biggest permanent token cost. |
| **Character Personality** | `personality` | A compact trait summary. | Useful for quick scanning; some frontends merge it with the description. Avoid duplicating whole paragraphs. |
| **Character Scenario** | `scenario` | The situation the chat starts in. | One or two paragraphs of setting. Move reusable world detail into a [lorebook](/docs/lorebook-editor). |
| **First message** | `first_mes` | The opening message of a new chat. | Sets voice, pacing and the hook. Markdown and images are allowed if the target frontend renders them. |
| **Example messages** | `mes_example` | Sample dialogue that teaches the model how the character speaks. | Conventional format: blocks separated by `<START>`, with `{{user}}:` and `{{char}}:` lines. |

Most fields grow as you type, long text fields keep a live character count, and `{{char}}`, `{{user}}`, `*italics*` and quoted spans are highlighted. The **?** next to a label opens field help.

> **Note**
>
> Counts are characters, not tokens. The lorebook shows an approximate token estimate (`characters ÷ 4`); treat it as a rough guide, not a tokenizer.

## Writing for the model, not just the reader

- **Description is permanent context.** Name, description, personality and scenario are sent with every request. A 6,000-character description costs roughly 1,500 tokens before the conversation starts.
- **Move world detail into entries.** Places, side characters and rules that only matter sometimes belong in the [lorebook](/docs/lorebook-editor), where they are injected only when their keys match.
- **First message is sent once.** Alternate greetings give readers a choice without adding permanent cost.
- **Example messages are the first thing trimmed** when context fills. Keep them tight and characteristic.
- **One good question beats five shallow ones.** The same applies to characters: specific, opinionated details read better than exhaustive lists.

## Macros and syntax

| Syntax | Meaning |
|---|---|
| `{{char}}` | The character's name |
| `{{user}}` | The reader's name |
| `*action*` | Italic action beat, a common roleplay convention |
| `"dialogue"` | Quoted speech; highlighted for readability, not altered |

Macros are **stored as plain text**. The editor highlights them but never executes them — that is the frontend's job.

## The portrait column

The portrait is both the card's avatar and its `icon` asset.

| Control | What it does |
|---|---|
| **Upload portrait** | Replaces the main icon. PNG, JPEG, WebP, AVIF and GIF are accepted. |
| **Compress** | Resizes the portrait to a shared megapixel target, preserving aspect ratio and snapping sides to a 16 px grid. |
| **Show portrait** | Hides the preview column without removing the asset. |
| **PNG size** | Estimates the size of a V3 PNG export (portrait + embedded card data). |

The portrait is used by **V3 PNG export**; CHARX keeps every asset, not just the icon. If a card has no portrait, PNG export warns and writes the card without a main icon.

## Related

[Greetings and examples](/docs/greetings-and-examples) · [Creator and metadata](/docs/creator-and-metadata) · [Prompts](/docs/prompts) · [Assets and media](/docs/assets-and-media)
