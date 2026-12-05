# Known limitations

**What the editor deliberately does not do — and what to do instead.** Knowing the edges saves time and prevents “is this a bug?” issues.

## Formats and export

| Limitation | Why | Workaround |
|---|---|---|
| **V3 PNG export is lossy** | The format carries the portrait and card data only | Export CHARX for a complete card |
| **No V2 export or downcasting** | V2 is input-only by design | Keep a V2 copy before importing if an old tool needs it |
| **No `chara-ext-asset_` PNG chunks** | The V3 spec recommends CHARX for assets | Use CHARX |
| **No Live2D/3D/font/code pipeline** | Only `x_` custom types and generic files are stored | Keep those files outside the card or as `x_` assets |
| **Spec 3.1 is not implemented** | The published spec is 3.0; 3.1 is an unmerged proposal | `spec_version` is preserved, but new 3.1 semantics are not edited |

## Storage

| Limitation | Why | Workaround |
|---|---|---|
| **One project, no library** | The editor is a single-card workspace | Export each card; keep backups outside the browser |
| **Browser storage only** | No account or backend | Export CHARX/JSON; use the same browser profile |
| **No undo or version history** | Autosave overwrites the open project | Export before risky edits |
| **No “export everything”** | There is no library to export | Back up each card as you finish it |
| **Clearing site data deletes everything** | IndexedDB is the only store | Keep exported archives |
| **Private mode may not persist** | Browser policy | Use a normal profile |
| **Quota is browser-defined** | The app suggests 500 MB, the browser decides | Compress images, clean orphans |

## Editing

| Limitation | Why | Workaround |
|---|---|---|
| **Import replaces the open card without confirmation** | Import is treated as “open this card” | Export first |
| **The only main icon cannot change type** | The card must keep a portrait | Add another icon first |
| **No embedding/vectorization editor** | Frontend-specific and not part of the portable UI | Set it in the frontend or raw JSON/extensions |
| **No decorator execution** | The editor is not a runtime | Decorators are preserved for the frontend |
| **UI is English-only** | — | The documentation is English; card content can be any language |
| **No light theme** | Dark-only design | — |
| **No offline install/service worker** | The app is a static SPA, not a PWA cache | The tab keeps working after load; a reload needs network |

## Compatibility

| Limitation | Why | Workaround |
|---|---|---|
| **SillyTavern skips audio/video and non-images** | Its CHARX importer only extracts raster images | Keep audio/video in the standard export |
| **SillyTavern mode needs a folder-safe character name** | Asset URLs include the name | Avoid reserved filename characters and trailing dots/spaces |
| **RisuAI macros are literal elsewhere** | `{{image::…}}` is RisuAI syntax | Use the standard CHARX as the primary file |
| **RisuAI lists aliased assets twice** | Aliases point at the same files | Accept it, or skip the RisuAI variant |
| **Older compatibility exports lose presentation details on re-import** | Macros store the asset, not the original alt text or markup wrapper | Re-export with the current version; new exports store provenance and round-trip exactly |
| **Group greetings are often ignored** | No shared group-chat behaviour | Make the first message self-sufficient |
| **Remote `https://` assets may be ignored** | Frontends may refuse remote assets for safety | Download them into the card with [Linked media](/docs/linked-media) |
| **Some apps only read V2 JSON** | Format support varies | Ship CHARX or a PNG, or keep a V2 copy |
| **Frontends may override scan depth / token budget** | User settings take precedence | Test in the target app |

## Network

| Limitation | Why | Workaround |
|---|---|---|
| **CORS can block downloads** | Browsers enforce it | Use a host that allows CORS or the opt-in proxy fallback |
| **Proxies can see URLs and files** | They relay the content | Use only for trusted public media |
| **`http://` is never fetched** | Security invariant | Use HTTPS |
| **No automatic fetching on load** | Privacy invariant | Download assets explicitly |

## Related

[Privacy and local data](/docs/privacy-and-local-data) · [Compatibility](/docs/compatibility) · [Troubleshooting](/docs/faq-and-troubleshooting) · [Releases and changelog](https://github.com/bigsombar/character-card-studio/releases)
