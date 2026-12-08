# Design system

The editor is dark-only by design. This document records the visual, layout and accessibility rules
so new sections stay consistent.

## Visual code comes first

This document is the source of truth for how the editor looks. Visual consistency outranks external
audits, Lighthouse scores, framework defaults and generic accessibility guidance. When a requirement
cannot be met inside this visual language, adjust or reject the requirement, never the visual code.

Every UI change must reuse the tokens below and match the surrounding surfaces. A new color, border
weight, radius or one-off component override requires an explicit update to this document first.
That rule applies to audits too: do not brighten input borders, swap surfaces or add local `sx`
overrides just to satisfy an external checklist.

Form fields are not a separate visual layer. Their 1px outline uses the same `Border` token as
panels and dividers; interactivity is expressed with the `Border strong` hover and the yellow focus
ring. Do not reintroduce an input-only border color.

## Palette

| Token | Hex | Use |
|---|---|---|
| Background | `#272727` | Canvas and shell |
| Deep background | `#1E1E1E` | Inputs, code, media wells |
| Surface | `#2F2F2F` | Panels, dialogs, accordions |
| Raised surface | `#363636` | Hover states and nested panels |
| Border | `#404040` | Dividers and outlines, including input borders |
| Border strong | `#5A5A5A` | Hover, expanded and secondary control outlines |
| Text | `#F2F0E9` | Primary copy |
| Muted text | `#B3B3B3` | Secondary copy, labels |
| Disabled text | `#747474` | Disabled affordances and muted decoration |
| Yellow | `#FFE400` | Primary action, focus ring, active navigation |
| Orange | `#FF652F` | Errors and destructive actions |
| Jade | `#14A76C` | Success, main asset, secondary accent |
| On accent | `#171717` | Text on yellow/jade |

No purple and no light theme. Color is never the only signal: errors and warnings always include an
icon and a text label. Palette values come from `src/theme/tokens.js`.

## Typography

- Display: Space Grotesk for headings and the card name.
- Body: Inter.
- Monospace: JetBrains Mono for IDs, URIs, sizes and raw JSON.
- Labels are uppercase, small and letter-spaced; field names stay outside the input border.

## Layout

```text
┌──────────────────────────────────────────────┐
│ Top bar: name, save state, build, Export     │
├──────┬───────────────────────────────────────┤
│ Rail │ Toolbar: card file, portrait controls │
│      ├──────────────┬────────────────────────┤
│      │ Portrait     │ Section header         │
│      │ (400 px)     │ Scrollable fields      │
│      │              │                        │
└──────┴──────────────┴────────────────────────┘
```

- Desktop uses the vertical rail. Below the `md` breakpoint (900 px) the rail is replaced by the
  Studio Deck mobile shell.
- `Alt+1 … Alt+9` switches sections on desktop.
- Mobile uses the Studio Deck shell (`src/mobile/`): a four-pin dock with Character, Lorebook,
  Assets and Greetings, plus a **Sections** destination that opens the full nine-section map. The
  pins can be changed from the sheet and are stored in `localStorage`.
- The mobile app bar names the active section and keeps the card name/version, save state, export
  and the card menu in one row. Import, export, portrait and remove-card live in that card menu.
- The portrait column is 400 px wide on desktop when enabled. It is hidden on mobile; Character
  uses a 68 × 90 px portrait tile and a dedicated portrait sheet.
- Mobile content never nests a card inside a card: grouped panels on the canvas, list rows for
  long collections, and full-screen editors for long fields, lorebook entries and raw JSON.
- The content column is the only scroll container on desktop. On mobile the page is the scroller,
  except Lorebook, where the entry list is the single scroller. The shell never scrolls horizontally.

## Field pattern

Desktop editable fields use:

1. `FieldLabel` with an uppercase caption.
2. `InfoTooltip` from `content/fieldHelp.js`.
3. An input, textarea or select.
4. Optional helper text for counts/errors.

On mobile, a field is a read-only preview row; long text gets a clamped preview block. Tapping it
opens a full-screen editor with the label, character count, autosave status and a macro insert bar.
The editor does not autofocus: the text can be read before the keyboard opens.
`{{char}}` and `{{user}}` are the two insert actions; `*italics*` and `“quote”` are non-interactive
formatting hints. The editor paints `{{char}}`/`{{user}}`, `*italic*` and quoted spans in a mirror
layer while the transparent textarea keeps the native caret, selection, scrolling and IME
composition. Per-field help tooltips are not shown on phones: the mobile layout prioritises the
writing surface and keeps help in the desktop editor.

`CardTextInput` binds a field to card state; `DeferredTextInput` provides the local draft, debounce,
auto-growing textarea and macro highlighting. Multiline fields grow with their content so long
descriptions, greetings and lorebook entries stay visible without manual resizing.

Help entries must stay short: what the field does, what it affects, and a tiny example where useful.
Adding a desktop card field without a help entry should fail review; mobile previews stay free of per-field tooltips.

## Feedback

- `NotificationContext` + `NoticeDialog` for import/export/asset results.
- A deployment that lands while a tab is open never ends in a full-screen failure: a rejected chunk
  import retries once, then reloads the tab once (rate-limited per session, after flushing the
  pending autosave). When a reload cannot fix it, the affected section shows `ChunkLoadFallback`
  inline — a warning alert with `Reload editor` — and the rest of the editor keeps working.
- `UpdateBanner` explains a chunk failure the editor could not recover from by itself (blocked
  chunk, offline tab, stale HTML). It is one warning `Alert` inside a `Snackbar`, anchored under the
  mobile app bar and at the bottom on desktop so the section toolbar and the dock stay reachable.
  It is dismissible and offers `Reload`.
- `ValidationPanel` for structural errors and warnings.
- Errors block export; warnings do not.
- Destructive actions use `ConfirmActionDialog`.
- Empty states explain the next action instead of showing a blank panel.
- An import that runs longer than two seconds shows `ImportProgressOverlay`: desktop is the
  748 px pipeline dialog (stages, current file, byte-weighted total, ETA), phones get a full-screen
  phase list with one tick per asset. Nothing appears for faster imports, and the overlay cannot be
  dismissed while IndexedDB writes are in flight. Failures keep the import going and are summarised
  as `N skipped`; they never remove a row without a replacement record.

## Accessibility

- All icon-only buttons have `aria-label`.
- Dialogs use `aria-labelledby` and `aria-describedby` where appropriate.
- Tooltips are keyboard reachable and set `aria-describedby`.
- Desktop focus rings use `#FFE400` with a visible offset. Mobile fields intentionally have no
  outline: the caret and the full-screen editor show focus.
- Status uses icon + text, not color alone.
- The import overlay traps focus, hides the app from assistive technology while it is open and
  announces file milestones through a polite `role="status"` region, not every progress tick.
- The theme respects `prefers-reduced-motion`; the import shimmer and tick pulse stop, the colours
  and numbers stay.
- Target: Lighthouse Accessibility 100 and `axe-core` smoke tests with no violations.
- Color contrast is checked with Lighthouse rather than jsdom.
- Accessibility fixes must fit the visual code above. Never change palette tokens, borders or
  surfaces to chase a score; document the exception instead.

## Responsive behavior

Breakpoints follow MUI defaults; the shell switches to mobile below `md`.

| Width | Behavior |
|---|---|
| ≥ 1200 (`lg`) | Full desktop workspace; portrait column and two-column field grids. |
| 900–1199 (`md`) | Desktop rail and portrait column; narrower workspace and grids. |
| < 900 (`md` down) | Studio Deck mobile shell: app bar, four-pin dock, Sections sheet, full-screen editors. Desktop rail and portrait column are not rendered. |
| 375–600 | Single column, 16 px inputs, 44 px targets, full-screen editor, export and asset dialogs. |
| 600–899 | Same mobile shell, content column capped at 720 px and centered. |

Lorebook and Assets always use the full editor width and never show the portrait column.

## Component map

| Component | Responsibility |
|---|---|
| `AppProviders` | Theme, error boundary and data providers. |
| `AppShell` | Desktop rail/top bar/workspace/footer; on mobile it is only the full-height viewport. |
| `CardWorkspace` | Section routing, import/export dialogs, portrait column and lorebook header actions. On mobile it delegates to `MobileStudio`. |
| `CardTextInput` | Card field bound to `CardStoreContext`. |
| `MobileStudio` | Mobile app bar, pinned dock, Sections sheet, card menu, portrait sheet and back-gesture handling. |
| `MobileSections` | Mobile section screens; reuses the card store, assets, lorebook and export logic. |
| `MobileFieldEditor` | Full-screen mobile field editor with autosave, character count and macro insert bar. |
| `DeferredTextInput` | Debounced text input with macro highlighting. |
| `CardFilePicker` | Card file strip and hidden file input. |
| `ImportProgressOverlay` | Global slow-import progress in `src/import/`: pipeline dialog on desktop, phase/ticks screen on phones; two-second gate. |
| `ConfirmActionDialog` | Accessible confirmation dialog for destructive actions. |
| `EmbeddedCardDialog` | Chooses between differing V3 and V2 payloads in one PNG. |
| `PortraitResizeDialog` | Megapixel portrait resizing. |
| `BookFieldInputs` | Shared lorebook metadata and entry fields. |

## Voice and copy

- Concise, direct, no marketing language.
- Explain consequences ("This cannot be undone") before destructive actions.
- Say what is preserved and what is lost, especially for PNG export.
- Never imply the editor runs decorators, macros or CBS scripts.
