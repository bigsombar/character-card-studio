# Assets and media

**Images, audio and video that travel with the card.** The Assets section stores the files in your browser and keeps only lightweight metadata inside the card itself.

<a href="/docs/media/editor-assets.png"><img src="/docs/media/editor-assets.png" width="860" alt="Assets panel with filters, storage usage and media cards"></a>

## How assets are stored

- **Metadata** lives in `card.data.assets`: `{ type, uri, name, ext }`.
- **Bytes** live in IndexedDB, keyed by the `embeded://` URI.
- The card JSON therefore stays small, and CHARX export can write the original files.
- `embeded://` paths are local to this browser profile. They do not resolve on another device or after site data is cleared.

## Supported media

| Kind | Extensions | Per-file limit |
|---|---|---|
| **Image** | `png`, `jpg`, `jpeg`, `webp`, `avif`, `gif` | 20 MB |
| **Audio** | `mp3`, `wav`, `ogg` | 50 MB |
| **Video** | `mp4`, `webm` | 250 MB |
| **Total asset budget** | — | 500 MB recommended; the browser may allow less |

Asset **type** is a role, not a file format:

| Media | Types |
|---|---|
| Image | `icon`, `background`, `emotion`, `user_icon`, `other` |
| Audio | `x_audio`, `x_voice`, `x_sfx`, `x_bgm`, `other` |
| Video | `x_video`, `x_background`, `other` |

Custom `x_` types are preserved. An `other` asset still has to be one of the supported image, audio or video formats.

## Adding media

1. Click **Add media**.
2. Drop files or choose them in the picker.
3. Give each file a **Name** and a **Type**.
4. Optionally mark an image as **main** (only `icon` and `background` can be main).
5. Confirm the batch.

Default rules:

- The first image becomes `icon/main` if the card has no icon yet.
- Extra images default to `other`.
- Audio defaults to `x_audio`; video to `x_video`.
- Exactly one `icon` and one `background` can be named `main`. Naming a new one renames the old one to `<type>-alt`.
- Deleting the main asset promotes the first surviving asset of that type.

## Asset actions

Click an asset to open its details:

| Action | What it does |
|---|---|
| **Set as main** | Makes this the main icon or background. The previous main becomes `icon-alt` / `background-alt`. |
| **Replace file** | Swaps the bytes, keeps the name and type; the extension may change. All text references keep working. Use **Rename** to change the name. |
| **Rename** | Edit the name in the dialog. The editor moves the stored file and URI to the new name, updates the CCv3 `name`, and rewrites embedded references. Type and extension stay the same. A name that keeps the same file name (for example a case change or a trailing extension) updates only the name without moving the file. Press Enter or leave the field to apply; Escape restores the old name. |
| **Copy Link** | Copies `![Name](embeded://…)` to the clipboard for use in card text. Disabled for data URLs. |
| **Delete** | Removes the card entry and the stored file after a confirmation. |
| **Type selector** | Moves a local asset to another type, rewrites references and preserves main rules. |

<a href="/docs/media/asset-details.png"><img src="/docs/media/asset-details.png" width="860" alt="Asset details dialog with preview, type, size and actions"></a>

> **Note**
>
> The only main icon cannot change type, and the only main icon or background cannot be renamed, until another asset of that type exists. Renaming is also blocked when the stored file is missing, so replace or delete that asset instead. The editor explains this inline instead of letting you break the card.

## Compressing images

**Compress images** resizes locally stored PNG, JPEG and WebP assets to a shared megapixel target:

- presets: **2 MP**, **1.5 MP**, **1 MP**, **0.5 MP** — only those that would shrink at least one file are shown;
- aspect ratio is preserved and sides snap to a 16 px grid, so images are centre-cropped rather than stretched;
- GIF and AVIF are skipped to preserve animation and format;
- asset URIs and extensions stay the same;
- the dialog shows per-file progress and how much space was reclaimed.

## Orphans and storage

- **Clean orphans** removes blobs in IndexedDB that the current card no longer references. Run it after hand-editing JSON or an interrupted import.
- **Browser storage** shows `X used of Y` when the browser exposes `navigator.storage.estimate()`.

## URI schemes

| URI | Behaviour |
|---|---|
| `embeded://path` | Looked up in IndexedDB with an exact, case-sensitive match |
| `data:image/*`, `data:audio/*`, `data:video/*` | Loaded directly |
| `https://` | Loaded only on explicit preview/embed action |
| `http://` | Metadata kept, never rendered or downloaded |
| `ccdefault:` | The frontend supplies its built-in asset; the preview shows a placeholder |
| Other schemes | Metadata kept, no network access, preview reports an error |

## What each export does with assets

| Format | Assets |
|---|---|
| **CHARX** | All local assets, lossless, under `assets/{type}/…` |
| **V3 JSON** | Inlined as data URLs by default; otherwise `embeded://` references are kept with a warning |
| **V3 PNG** | Main icon only; audio, video and extra images are omitted |

## Related

[Linked media](/docs/linked-media) · [Exporting cards](/docs/exporting-cards) · [File formats](/docs/file-formats) · [Privacy and local data](/docs/privacy-and-local-data)
