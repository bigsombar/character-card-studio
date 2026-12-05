# Power tools

**Bulk edits for prose that is already written.** The Tools section is intentionally small: three actions that are tedious to do by hand, with no scripting layer.

<img src="/docs/media/editor-tools.png" width="860" alt="Tools section with linked media, emphasis cleanup and find and replace">

## Find and replace

A literal, case-sensitive replacement across the prose fields:

| Included | Not included |
|---|---|
| Description | Character name |
| Personality | Creator notes |
| Scenario | System prompt / post-history instructions |
| First message | Tags, nickname, version |
| Example messages | Lorebook entries |
| Alternate greetings | Asset names and text |
| Group-only greetings | Raw `extensions` |

How it works:

1. Type the text to find and the replacement.
2. Click **Find and replace**.
3. Confirm the action in the dialog.

Details worth knowing:

- It is **literal** text replacement, not a regex. `\n` does not mean a newline.
- It is **case-sensitive**: `Nora` and `nora` are different searches.
- It replaces **every** occurrence in the included fields.
- There is **no undo**. Export first if the result matters.

An empty **Find text** shows **Nothing to find** and changes nothing.

## Remove emphasis markup

Strips paired asterisk markers from card prose:

- `*action*`, `**bold**` and `***bold italic***` become plain text;
- only balanced runs of one to three asterisks are treated as markup;
- literal asterisks, multiplication signs, unclosed markers and markers padded with spaces are preserved;
- paragraphs and line breaks stay intact.

Scope: first message, example messages, alternate greetings and group-only greetings. The description, personality and scenario are **not** touched.

You get a confirmation first: *“Paired emphasis markers will be removed from the first message, examples and every greeting. There is no undo.”*

> **Tip**
>
> This is useful before exporting to a frontend that renders asterisks literally, or when cleaning up a card that mixes roleplay conventions.

## Linked media

The third panel downloads images, GIFs, audio and video linked from card text, then rewrites those URLs to local `embeded://` assets.

- only HTTPS links;
- up to four downloads at a time;
- per-link errors with retry;
- optional, gated proxy fallback for CORS-blocked hosts.

Full guide: [Linked media](/docs/linked-media).

> **Warning**
>
> Both text tools change the card immediately and cannot be undone. Export a CHARX backup before a large find-and-replace or an emphasis cleanup.

## Related

[Linked media](/docs/linked-media) · [Advanced JSON](/docs/advanced-json) · [Exporting cards](/docs/exporting-cards) · [Troubleshooting](/docs/faq-and-troubleshooting)
