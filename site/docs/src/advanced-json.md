# Advanced JSON editing

**The escape hatch for everything the forms do not cover.** Advanced shows the live CCv3 object, lets you edit raw JSON, manage card extensions and run structural validation.

<img src="/docs/media/editor-advanced.png" width="860" alt="Advanced section with spec summary, extensions, validation and raw JSON">

## What the section shows

| Block | Contents |
|---|---|
| **Spec** | `chara_card_v3 · 3.0` |
| **Content** | Lorebook entry count and asset count |
| **Card extensions (data.extensions)** | Editable JSON object |
| **Structural validation** | Current errors and warnings |
| **Raw card JSON** | The full card object in a text area |
| **Actions** | **Apply raw JSON**, **Reset**, **Copy JSON**, **Normalize card** |

## Editing raw JSON

1. Edit the text in the raw JSON area.
2. Click **Apply raw JSON**.
3. Confirm **Replace the entire card?** — every field is replaced by the parsed object.

Rules:

- The text must be valid JSON.
- The result is normalized before it reaches the editor; unknown fields are preserved.
- **Reset** discards unapplied edits and reloads the current card.
- **Unapplied changes** appears as soon as the text differs from the live card.
- **Copy JSON** copies the current raw text.

> **Warning**
>
> Applying raw JSON replaces the whole card, including fields you did not touch. Export a backup first. There is no undo.

## When to use raw JSON

- Add or repair a field the UI does not expose.
- Inspect the exact shape of an imported card.
- Copy a card into another tool or a bug report.
- Add a custom, namespaced extension.

Do **not** use it to hand-edit the lorebook if the lorebook editor can do the job — entries are easier to break than to repair.

## Card extensions

`data.extensions` is the namespaced object for app-specific data. The dedicated field edits that object alone:

```json
{
  "my_app": {
    "theme": "noir",
    "flags": ["slow-burn"]
  }
}
```

- Must be a JSON **object**, not an array or a string.
- Unknown keys survive import, editing and export.
- Keep your data under a unique namespace to avoid collisions with other tools.

Per-entry extensions live in the lorebook entry's **Advanced JSON** tab. Book-level extensions live in [Book settings](/docs/lorebook-book-settings).

## Structural validation

The panel mirrors the pre-export check:

- **Errors** would block export — wrong `spec`, wrong field types, malformed assets, conflicting main assets.
- **Warnings** do not block — a newer `spec_version`, invalid regex keys, data that the chosen format will omit.

Validation checks structure only. It never executes decorators, macros or scripts.

## Normalize card

**Normalize card** rebuilds the card through the same normalization used on import:

- fills missing required fields with safe defaults;
- upgrades a V2-shaped object to V3;
- keeps unknown extensions;
- reports warnings and errors in a dialog.

Use it when a hand-edited or third-party card is *almost* valid and you want the editor to settle the structure. It is not a substitute for fixing real errors.

## A safe workflow

1. Export a CHARX backup.
2. Make one change at a time.
3. Apply and check the validation panel.
4. Reload the page to confirm the card persisted.
5. Export again and re-import to test the round-trip.

## Related

[CCv3 fields reference](/docs/ccv3-fields-reference) · [File formats](/docs/file-formats) · [Lorebook entry reference](/docs/lorebook-entry-reference) · [Exporting cards](/docs/exporting-cards)
