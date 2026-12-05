# Quickstart: from an empty tab to an exported card

**Go from an empty tab to an exported card in about a minute.** No account, no installation, no file uploads — everything happens in your browser.

## What you'll need

- A modern browser (Chrome, Edge, Firefox or Safari 16+).
- A character card to play with, or just start from a blank card.
- One minute.

> **Tip**
>
> Want a real card with images, six alternate greetings and a 19-entry lorebook? Download the CC0 [Nora Bennett example](https://github.com/bigsombar/character-card-studio/blob/main/examples/Nora%20Bennett.charx) and import the `.charx` file.

## 1. Open the editor

**[Open Character Card Studio ↗](https://character-card-studio.cc/)**

The editor opens with a blank “Untitled character” and a placeholder portrait. A blank card is a valid starting point: every field is empty and ready to write.

## 2. Load a card

**On desktop:** click **Choose card file** in the strip above the portrait and pick a `.charx`, `.json` or `.png` card.

**On mobile:** tap **Card menu** in the top bar, then **Import card file**.

Imported cards are normalized to CCv3. V2 PNG and JSON cards are converted automatically. If a PNG contains both a V3 and a V2 copy, the editor asks which one to use and preselects V3.

> **Warning**
>
> Importing a file **replaces the card that is currently open**, immediately. Export or finish what you have before loading another card.

More detail: [Importing cards](/docs/importing-cards).

## 3. Edit the basics

The **Character** section holds the fields readers see first:

| Field | What to write |
|---|---|
| **Character name** | The name the frontend uses for `{{char}}` substitutions. |
| **Character description** | Who the character is: appearance, voice, history and behaviour. This is sent to the model on every request — keep it focused. |
| **Character Personality** | A short trait summary. Some frontends fold it into the description. |
| **Character Scenario** | The situation the chat starts in. |
| **First message** | The opening message of a new chat. This is where a card earns its first impression. |
| **Example messages** | Sample dialogue that teaches the model the character's voice. |

On desktop, each text field has a **Help** tooltip. Long fields show a live character count, and `{{char}}` / `{{user}}` macros are highlighted. Changes autosave to IndexedDB within about a second — there is no Save button.

<a href="/docs/media/editor-character.png"><img src="/docs/media/editor-character.png" width="860" alt="Character section with name, description and first message"></a>

## 4. Export the card

Click **Export** in the top bar (on mobile: **Export card**), choose a format and confirm.

- **CHARX** — recommended. The card plus every image, audio and video asset in one archive.
- **V3 JSON** — one portable file; embedded media is inlined by default.
- **V3 PNG** — the portrait with card data inside. Lossy: extra media is omitted.

The **Pre-export check** must show no errors. Warnings do not block export.

## Check that it worked

- ✅ The card name appears in the top bar, next to the build badge.
- ✅ The save indicator says **Saved**.
- ✅ Reload the tab — the card is still there.
- ✅ The exported file opens in your frontend or re-imports into the editor.

## Where your work lives

The open card and its media are stored in **IndexedDB in this browser profile**. Reloading keeps them. Clearing site data, using private mode or switching browsers does not. The only durable backup is an exported file — see [Privacy and local data](/docs/privacy-and-local-data).

## Next steps

- Make the card yours: [Character fields](/docs/character-fields) and [Greetings and examples](/docs/greetings-and-examples).
- Give it world knowledge: [Lorebook editor](/docs/lorebook-editor).
- Add a portrait, backgrounds and emotion images: [Assets and media](/docs/assets-and-media).
- Prepare it for a specific app: [Compatibility](/docs/compatibility).
