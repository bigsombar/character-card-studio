# Lorebook editor

**A lorebook keeps world detail out of the permanent prompt.** Entries are injected only when their keys match the conversation, so you can write far more setting than the character description could hold.

<a href="/docs/media/editor-lorebook.png"><img src="/docs/media/editor-lorebook.png" width="860" alt="Lorebook editor with entry outline, entry text and activation rail"></a>

## What a lorebook is

A lorebook (also called **world info**) is a set of entries attached to the card:

- each entry has trigger **keys** and **content**;
- when a key appears in the last few messages, the content is inserted into the prompt;
- entries can be always-on, regex-driven, ordered, prioritised and scoped to a position.

In CCv3 the book lives at `data.character_book`. A standalone lorebook file uses the `lorebook_v3` envelope. The editor handles both.

## Attach or import a book

| Action | Where | Result |
|---|---|---|
| **Attach new lorebook** | Empty Lorebook section | Creates an empty `character_book` |
| **Import existing** | Empty state | Opens a file picker for JSON, PNG or CHARX |
| **Import from card** | **Book settings → Import / export** | Replaces the current book with one found in a card, PNG or archive |
| **Download lorebook** | **Book settings → Import / export** | Saves `{ "spec": "lorebook_v3", "data": … }` as JSON |

Import rules:

- a standalone JSON must be `lorebook_v3` or contain `data.character_book`;
- a PNG is read for `character_book`;
- a CHARX is read from `card.json`;
- if nothing is found, the editor says so and leaves the current book alone.

## The three-pane workspace

| Pane | Contents |
|---|---|
| **Entries** (left) | Searchable outline: name, key count, approximate token cost, enabled dot. Drag to reorder. |
| **Document** (middle) | Entry name and ID, **Entry text** / **Advanced JSON** tabs, character count. |
| **Activation** (right) | Mode, keys, secondary keys, behaviour, ordering and insertion point, with a plain-language summary. |

Below 1200 px the layout becomes a list plus a full-screen entry editor. On a phone the flow is **list → entry**, with the same fields.

<a href="/docs/media/mobile-lorebook.png"><img src="/docs/media/mobile-lorebook.png" width="300" alt="Mobile lorebook entry list"></a> <a href="/docs/media/mobile-entry.png"><img src="/docs/media/mobile-entry.png" width="300" alt="Mobile lorebook entry editor"></a>

<sub>Mobile: the entry list and the full-screen entry editor.</sub>

## Working with entries

- **Add entry** creates an entry and opens it.
- **Search entries…** matches names, keys, secondary keys and content.
- On mobile, filter chips switch between **All**, **On**, **Off** and **Regex** entries.
- **Drag to reorder** changes the list order. Entry IDs are renumbered positionally after every insert, delete or reorder — the footer reminds you with `IDs renumber`.
- **Duplicate** (the icon next to the delete button, tooltip “Duplicate this entry and keep its activation rules”) copies the entry, keeps its activation rules, clears name, primary and secondary keys, and text, and inserts the copy directly below.
- **Remove entry** asks for confirmation. There is no undo.

The book name is shown as a chip under the **Lorebook** header. A book with zero entries still shows its name; edit it in **Book settings**.

## The activation summary

The rail reads the entry back to you as a sentence, for example:

> When any key appears in the last **4** messages → insert **after the character description**.

The scan-depth and insertion-point controls are inline in that sentence. If you change the mode to **Regex** or **Always**, the summary updates to match.

> **Tip**
>
> Write the entry text as a self-contained block. The model does not see the keys, only the content, and it may see several entries at once.

## A repeatable authoring loop

1. Create the entry and give it a clear **Entry name**.
2. Write the content as if it must stand alone.
3. Add 2–5 primary keys, including the words a reader would actually use.
4. Choose the mode: **Keywords**, **Always** or **Regex**.
5. Set insertion point, order and priority.
6. Test the wording against a real chat; adjust keys, not just content.

The full field list is in [Lorebook entry reference](/docs/lorebook-entry-reference); book-wide settings are in [Book settings](/docs/lorebook-book-settings).

## Related

[Lorebook entry reference](/docs/lorebook-entry-reference) · [Book settings](/docs/lorebook-book-settings) · [Glossary](/docs/glossary) · [Compatibility](/docs/compatibility)
