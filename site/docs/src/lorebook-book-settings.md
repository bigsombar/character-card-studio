# Book settings

**Book-wide settings live in one drawer.** Open **Book settings** in the Lorebook header to change the name, retrieval budget and recursion, or to import and export the whole book.

<a href="/docs/media/lorebook-book-settings.png"><img src="/docs/media/lorebook-book-settings.png" width="860" alt="Lorebook book settings drawer with name, scan depth, token budget and import/export"></a>

## Book identity

| Field | CCv3 key | Notes |
|---|---|---|
| **Lorebook name** | `name` | Shown as a chip under the Lorebook header. A book with no entries still shows its name. |
| **Lorebook description** | `description` | Author-facing note about what the book covers. Not injected into the prompt. |

## Retrieval

| Setting | CCv3 key | What it does |
|---|---|---|
| **Scan depth** | `scan_depth` | How many recent messages are searched for keys. Larger = more context, more chance of accidental triggers. |
| **Token budget** | `token_budget` | Cap on how many tokens the whole book may inject. Lower-priority entries are trimmed first. |
| **Recursive scanning** | `recursive_scanning` | Allows an activated entry to trigger other entries. Powerful, but can cascade. |

The drawer explains it in one line: *“Scan depth limits how many recent messages are checked. The token budget caps the whole book.”*

> **Tip**
>
> Start with a scan depth of **4–6** and a budget in the **800–1500 token** range for a normal character. Increase depth only when entries legitimately depend on older messages.

Frontends may override these per user or per chat. The values here are the card author's defaults, not a guarantee.

## Extensions

**Lorebook extensions (JSON)** is the book-level `extensions` object. Use it for namespaced, app-specific data. Unknown keys are preserved verbatim; invalid JSON blocks **Apply JSON** with an error.

## Import and export

| Action | What it does |
|---|---|
| **Import from card** | Replaces the current book with the one inside a card, PNG or CHARX. Accepts `.json`, `.png`, `.charx` app-wide. |
| **Download lorebook** | Saves the book as a standalone `lorebook_v3` JSON file. |

The downloaded file looks like this:

```json
{
  "spec": "lorebook_v3",
  "data": {
    "name": "Northbridge Data",
    "description": "…",
    "scan_depth": 6,
    "token_budget": 1200,
    "recursive_scanning": false,
    "extensions": {},
    "entries": []
  }
}
```

> **Note**
>
> `lorebook_v3` has **no `spec_version`** field. That is correct, not a bug.

Importing a book replaces the current one; export first if you need the old version.

## Removing the book

**Remove lorebook** deletes the book and every entry from the card after a confirmation:

> “The whole lorebook and every entry will be removed from this card. There is no undo.”

The rest of the card (fields, greetings, assets) is untouched.

## Related

[Lorebook editor](/docs/lorebook-editor) · [Lorebook entry reference](/docs/lorebook-entry-reference) · [File formats](/docs/file-formats) · [Troubleshooting](/docs/faq-and-troubleshooting)
