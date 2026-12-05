# Interface tour: desktop studio and mobile deck

**One workspace, nine sections, no menus to hunt through.** The editor is a single screen: the left rail switches sections, the portrait column stays visible when it makes sense, and the right side is the writing surface.

<a href="/docs/media/editor-character.png"><img src="/docs/media/editor-character.png" width="860" alt="Desktop editor layout with the section rail, portrait column and character fields"></a>

<sub>Desktop: section rail · card file strip and portrait · active section.</sub>

## Desktop layout

| Area | What it does |
|---|---|
| **Top bar** | Card name, autosave state, build badge (`DEV` on the playground, the release version in production) and the **Export** button. |
| **Section rail** (left) | Switches between the nine sections. Each label has a one-line hint on hover. |
| **Card file strip** | **Choose card file** / **Remove card file** and the current file name. |
| **Portrait column** | The card's main icon: **Upload portrait**, **Compress**, **Show portrait**, and the estimated PNG size. |
| **Workspace** | The fields, lists and tables of the active section. It is the only scrolling column on desktop. |

The portrait column is hidden automatically in **Lorebook** and **Assets** so those workspaces get the full width.

## The nine sections

| Section | What lives there | Open it when you… |
|---|---|---|
| **Character** | Name, description, personality, scenario, first message, example messages | Write the core of the character |
| **Greetings** | Alternate greetings, plus the first message for reference | Add different opening scenes |
| **Creator** | Creator name, character version, nickname, tags, source links, dates, multilingual notes | Finish the card's metadata |
| **Prompts** | System prompt and post-history instructions | Override the frontend's default prompts |
| **Lorebook** | Character book, entries and activation rules | Add world info |
| **Assets** | Images, audio and video stored in the card | Add a portrait, backgrounds or emotion sprites |
| **Groups** | Group-only greetings | Write openings for multi-character chats |
| **Tools** | Find and replace, remove emphasis markup, linked media downloads | Clean up or bulk-edit text |
| **Advanced** | Raw card JSON, extensions, structural validation, normalization | Inspect or repair the underlying data |

## Mobile: the Studio Deck

Below 900 px the rail becomes a **four-pin dock** with a **Sections** button. The default pins are **Character**, **Lorebook**, **Assets** and **Greetings**; you can pin any four sections.

- **All sections** is a searchable sheet grouped into **Write**, **World** and **Card setup**.
- Long fields open in a **full-screen editor** with a character count, autosave state and a `{{char}}` / `{{user}}` insert bar.
- Import, export, portrait and **Remove card** live in the **Card menu**.
- Android back and `Escape` close sheets and editors before leaving the page.

<a href="/docs/media/mobile-sections.png"><img src="/docs/media/mobile-sections.png" width="300" alt="Mobile All sections sheet with search and pin controls"></a>

<sub>The mobile **All sections** sheet. Tap the pin icon to change the four dock shortcuts.</sub>

## Shortcuts

| Keys | Action |
|---|---|
| `Alt` + `1` … `Alt` + `9` | Switch to Character, Greetings, Creator, Prompts, Lorebook, Assets, Groups, Tools, Advanced |
| `Escape` | Close a dialog, sheet or full-screen editor |
| `Enter` | Commit a key chip, or finish a single-line mobile field |

There is no command palette and no other global shortcut.

## Save state, explained

| Indicator | Meaning |
|---|---|
| **Saving…** | An edit is being written to IndexedDB. |
| **Saved** | The card is on disk in this browser profile. |
| **Not saved** | The browser refused to persist; check private mode or storage permissions. |
| **Loading…** | The previous project is being restored. |

Saving is debounced by about a second. Field drafts commit after a short pause or when you leave the field, so typing is never blocked by a write.

> **Note**
>
> The editor stores **one open card**, not a library. Loading another file replaces it. Keep exported backups of cards you care about.

## Next steps

- [Importing cards](/docs/importing-cards)
- [Character fields](/docs/character-fields)
- [Assets and media](/docs/assets-and-media)
- [Exporting cards](/docs/exporting-cards)
