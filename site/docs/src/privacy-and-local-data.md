# Privacy and local data

**No account, no backend, no telemetry.** Character Card Studio is a static web app: your cards, lorebooks and media are stored in your browser, not on a server.

## What is stored, and where

| Data | Storage | Survives… |
|---|---|---|
| The open card (all fields, greetings, lorebook, asset metadata) | IndexedDB database `ccv3-editor`, one `project` record | Reload, browser restart, offline use |
| Image, audio and video files | IndexedDB `assets` store, keyed by `embeded://` URI | Reload, browser restart |
| Portrait cache, mobile dock pins, linked-media proxy preference | `localStorage` | Until site data is cleared |
| One-time proxy risk acknowledgement | Cookie `ccs_proxy_consent` | One year |
| Exported cards | Your Downloads folder | As long as you keep the file |

There is **no library**: the editor keeps one open project. Loading another card replaces it.

## What never happens

- No card, asset or note is uploaded to a server.
- No analytics, telemetry or account system.
- No remote asset is fetched just because a card was opened.
- `http://` assets are never downloaded or rendered, even after an explicit action.
- Unknown `extensions` fields are preserved, not discarded, on round-trip.

## When the app does use the network

Only on an explicit action you take:

| Action | Request |
|---|---|
| Preview an HTTPS asset | One request to that HTTPS URL |
| **Download HTTPS assets and include them in the archive** during CHARX export | Downloads each referenced HTTPS file |
| **Download linked media** in Tools | Downloads HTTPS media found in card text |
| Enable the third-party proxy fallback, then download | Requests go through a public CORS/image proxy |
| Open the app or a GitHub link | Normal web request |

CORS rules still apply: a host that does not allow browser downloads will fail, and the editor reports the failure instead of silently dropping the asset.

> **Caution**
>
> Third-party proxies can see the URL and the file contents they relay. The proxy fallback is off by default and requires a one-time risk acknowledgement. See [Linked media](/docs/linked-media).

## Clearing data, private mode and quotas

- **Clearing site data** deletes the project and every stored asset. There is no server copy to restore.
- **Private/incognito mode** may drop IndexedDB when the window closes.
- **Blocked storage** shows a warning and keeps working for the session, but nothing survives a reload.
- Browsers enforce their own quota. The app defines a 500 MB asset budget; the **Assets** panel shows `navigator.storage.estimate()` when the browser exposes it.

> **Important**
>
> **Export a backup before cleaning your browser.** A CHARX archive is the only format that keeps the card and all media together.

## Security invariants

The editor is deliberately strict about untrusted input:

- CHARX archives are checked for zip-slip paths, encrypted entries, zip bombs, oversized entries and corrupt ZIP data.
- PNG card chunks are validated for signature, length and CRC-32; damaged chunks become warnings.
- Asset paths are sanitized and never written outside `assets/`.
- External URIs are metadata only until you explicitly preview or embed them.
- The editor validates structure; it never executes card decorators, macros or scripts.

## Backups that actually work

| Backup | Keeps |
|---|---|
| **CHARX** | Card + all images, audio and video. Best for archiving and moving between devices. |
| **V3 JSON with media inlined** | Card + media as data URLs in one file. Larger, but self-contained. |
| **V3 PNG** | Card + portrait only. Not a full backup. |
| **Lorebook JSON** | One book, without the rest of the card. |

## Related

[Exporting cards](/docs/exporting-cards) · [Assets and media](/docs/assets-and-media) · [Known limitations](/docs/known-limitations) · [File formats](/docs/file-formats)
