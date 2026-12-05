# FAQ and troubleshooting

**Symptom → cause → fix.** Start with the section that matches where things went wrong. If nothing here helps, the last section explains what to include in a bug report.

## Import

### “Unsupported file type” when I pick a card

The picker accepts only `.charx`, `.json` and `.png`. Renaming a file does not change its contents; a `.charx` renamed to `.json` is still a ZIP and will fail JSON parsing.

**Fix:** use the original file and the extension that matches its format.

### “PNG contains no card data”

The PNG has no readable `ccv3` or `chara` chunk. Chat apps, social platforms and image optimizers often strip ancillary chunks when re-saving.

**Fix:** download the original card file, not a preview or screenshot. If you only have the image, the card data is gone.

### The PNG has both V3 and V2 copies — which do I pick?

The **Choose embedded card** dialog appears when the payloads differ. **V3 copy** is preselected and recommended; **V2 copy** is upcast during import.

**Fix:** choose V3 unless you specifically need data that exists only in the V2 copy.

### My card imported as a plain image

The file is a normal image without a card chunk, or the chunk was damaged. The editor stores the image as the portrait but cannot invent missing fields.

**Fix:** use the original card file.

### Assets are missing after importing a CHARX

Possible causes: the archive referenced files that were not inside it, the files were corrupt, or they were not listed in `data.assets`.

**Fix:** check the import warnings, confirm the archive has `assets/…` entries, then run **Assets → Clean orphans** only after you are sure nothing is missing.

### “This is a lorebook file, not a character card”

You picked a standalone `lorebook_v3` JSON in the card importer.

**Fix:** open the Lorebook section and use **Import existing**, or **Book settings → Import from card**.

### My previous card disappeared

Importing replaces the open card immediately, without a confirmation step.

**Fix:** there is no built-in undo. If you exported a backup, re-import it. Export before importing — that is the rule this documentation repeats most.

## Editing and storage

### My changes were not saved

Check the indicator in the top bar:

| Indicator | Meaning | Fix |
|---|---|---|
| **Saving…** | Write in progress | Wait a moment |
| **Saved** | Persisted | — |
| **Not saved** | Browser refused storage | Leave private mode, allow site data, free disk space |
| **Loading…** | Restoring the project | Wait |

IndexedDB can also be unavailable in hardened browser profiles. The editor warns when that happens.

### The card is gone after clearing my browser

Site data is the only storage. Clearing it removes the project and every asset.

**Fix:** restore from an exported CHARX/JSON. Export regularly — see [Privacy and local data](/docs/privacy-and-local-data).

### My portrait is not used by the frontend

The portrait is the `icon` asset. JSON cards may point to `ccdefault:`, and some frontends ignore assets entirely.

**Fix:** export CHARX, or a V3 PNG where the portrait is the image itself. Check the frontend's asset support in [Compatibility](/docs/compatibility).

### An asset link does not work on another device

`embeded://` paths resolve only in the browser profile where the file is stored.

**Fix:** export CHARX (or JSON with media inlined) to move the media.

### I cannot change the type of the main icon

The only main icon cannot change type until another icon exists, because the card would be left without a portrait.

**Fix:** add a second icon first, then change the type.

## Lorebook

### My entry never activates

Check, in order:

1. **Enabled** is on.
2. A primary key actually appears in the scanned messages.
3. **Scan depth** is large enough.
4. The entry is not competing for a full **token budget**.
5. The frontend honours the card's book settings instead of overriding them.
6. For **Always** entries, the frontend supports `constant`.
7. For **Regex**, the pattern is valid and the frontend's regex semantics match.

### My regex entry matches too much or nothing

Regex support differs between frontends. Test in the target app, not only in the editor.

**Fix:** simplify the pattern, avoid `^`/`$` unless you know how the frontend wraps message text, and keep one pattern per line in the editor.

### Entries appear in the wrong order

`insertion_order` is ascending in CCv3, but some frontends present or apply it differently.

**Fix:** test the order in the target app; use **priority** for budget pressure and **insertion order** for placement.

### Group greetings do not appear

Group greetings are only offered in group chats, and many frontends ignore `group_only_greetings` entirely.

**Fix:** make the first message carry the card on its own; treat group greetings as a bonus.

### The entry name and comment disagree

The editor keeps `name` and `comment` in sync and offers **Sync labels** when they drift.

**Fix:** use **Sync labels**; conflicting non-empty labels are left untouched and reported.

## Export

### “Export blocked”

The pre-export check found structural errors. The panel lists each one.

**Fix:** correct the field or the raw JSON, then export again. Warnings never block export.

### PNG export lost my images and audio

That is the format's limit: V3 PNG keeps only the main icon and the card data.

**Fix:** export CHARX for a complete archive.

### Images are broken after importing CHARX into SillyTavern

SillyTavern does not resolve `embeded://` in message text.

**Fix:** re-export with **SillyTavern compatibility** and import the new CHARX before opening a chat. See [Compatibility](/docs/compatibility).

### RisuAI shows `{{image::…}}` literally in another app

RisuAI compatibility macros are only understood by RisuAI.

**Fix:** keep the standard CHARX as the primary file; use the RisuAI variant only for RisuAI.

### Can I import a CHARX exported with SillyTavern or RisuAI compatibility?

Yes. The importer recognizes the compatibility markers and restores standard `embeded://` references, removes the compatibility aliases and portrait mirrors, and restores asset names. New exports carry exact provenance, so the original text comes back unchanged. Older exports are restored from their markers; unresolved references stay as-is and appear in the import warnings. See [Compatibility](/docs/compatibility).

### SillyTavern compatibility left my text unchanged and warned

The character name is not a valid folder name, or the references point at audio/video/non-image files that SillyTavern's importer skips.

**Fix:** rename the character to avoid reserved filename characters (`/`, `:`, `?`, `*`, quotes, angle brackets, backslash) and trailing dots/spaces; keep audio/video in the standard export.

### HTTPS assets were not embedded during CHARX export

The host blocked the browser download (CORS) or the file was unreachable.

**Fix:** download the media first with [Linked media](/docs/linked-media), or accept the warning and keep the HTTPS references.

## Still stuck?

Open an issue with:

- the app version (the build badge in the top bar: `DEV` or `vX.Y.Z`), browser and OS;
- the file type and, if possible, the original card;
- the exact message shown in the dialog;
- a screenshot of the error;
- for lorebook problems: the entry's keys, mode, scan depth and token budget.

Do **not** paste private card content or API keys into a public issue. A minimal reproduction card is enough.

[Report an issue ↗](https://github.com/bigsombar/character-card-studio/issues)

## Related

[Known limitations](/docs/known-limitations) · [Importing cards](/docs/importing-cards) · [Lorebook entry reference](/docs/lorebook-entry-reference) · [Exporting cards](/docs/exporting-cards)
