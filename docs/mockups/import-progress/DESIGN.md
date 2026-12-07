# Import progress prototypes

Interactive prototypes for the import overlay that appears when a card import takes longer than two seconds.
The gallery is `index.html` in this folder; no build step is needed.

```
Open index.html in a browser.
D / M       switch between the desktop and phone frame
Space       replay the simulated import
?kiosk=m5   phone-only view, edge to edge, tap to replay
```

Controls in the header: simulation speed, "overlay only after 2 s" (the real behaviour), "fail one asset",
reduced motion and fit/100 % zoom. `window.setSeek(4300)` freezes a run at 4.3 s of virtual time for
screenshots; the next click or Replay clears it.

The simulation uses the real entry list and byte sizes of `examples/Nora Bennett.charx`: 25 entries, 24 PNG
assets, 36.3 MB of media. The backdrops are real screenshots of the editor.

## Research

| Question | Finding | Source |
|---|---|---|
| When to show a progress indicator | Nothing under 1 s, an indicator for 1–10 s, percentages and a clear progress model above 10 s. A full-screen overlay should not appear before 1–2 s or it flashes on fast imports | [NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/), [Material 3](https://m3.material.io/components/progress-indicators/guidelines) |
| Whether to block the UI | Block only when a parallel action could corrupt state. While assets are being written to IndexedDB, a second import or a card delete can | [Siemens IX](https://ix.siemens.io/docs/components/loading-modal/guide), [Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/modal/guidelines) |
| Indeterminate progress | Never simulate percentages with a timer. Show absolute work instead ("12 files written"). Weight batch progress by bytes, or one large file jumps to 90 % and then stalls | [NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/), [CompleteFrontend](https://completefrontend.com/system-design/problems/file-uploader) |
| Completed items | Do not drop them: context is lost and screen readers never get a final list. Keep them or fold them into a counter | [Monarch UI](https://monarchui.dev/components/upload-queue/), [Saasframe](https://www.saasframe.io/patterns/file-uploader) |
| Motion | Exits are faster than entrances: 150–200 ms on an accelerating curve, 30–50 ms stagger | [Material 3 easing](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) |
| `backdrop-filter` | Expensive: it re-blurs every frame, with reported drops from 60 to 18–29 fps. Prefer a plain dim on phones and never animate the blur | [Dimensa](https://dimensa.dev/en/backdrop-filter-performance), [Chrome](https://developer.chrome.com/blog/animated-blur) |
| Accessibility | `role="dialog"` + `aria-modal` + focus move + `inert` background. `role="progressbar"` is not a live region, so milestones need a separate `role="status"`/`aria-live="polite"` node | [APG Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [ARIA25](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA25) |
| Phones | Bottom sheets suit short glances, not long lists; a blocking write belongs on a full screen | [NN/g bottom sheets](https://www.nngroup.com/articles/bottom-sheet/) |
| Cancellation | Only offer it when the work is genuinely interruptible, and state the consequence ("files already written stay") | [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/progress-indicators) |

Both chosen designs avoid the disappearing rows problem: nothing vanishes. The desktop design keeps a
counter and the stage list; the phone design keeps ticks and a stream of finished names.

## Chosen designs

### D2 Pipeline — desktop

A 748 px dialog. Five stages on the left (`Read archive → Parse card → Validate → Write assets → Finish`)
with done/active/pending states. On the right: the current file with its own bar and step caption
(`Sniff · strip · thumbnail`), a three-item "Next in queue", a large written-file counter and a byte total
(`10.7 of 36.3 MB`). The header carries the overall bar, the percentage and an ETA.

It answers "what is it doing?" without a 25-row list. The stages explain the gaps between files
(validation, finalisation), byte weighting keeps a large file from owning the bar, and the ETA removes more
anxiety than a bare percentage. Finished work stays visible in the counter and the stages.

### M5 Phases and ticks — phone

Full screen: a large percentage, four phases (`Archive → Card JSON → Assets → Save`), and under the assets
phase 24 ticks, one per file — jade for written, pulsing yellow for the active one, grey for queued. Below
that a card with the current file and its own bar, then a stream of the last three finished names, and at
the bottom the ETA and a "keep this screen open" note.

It reads at arm's length and still gives per-file detail without a scrolling list of 25 rows that would not
fit anyway. The ticks show the volume at a glance; the names show what has already been written.

### Dropped directions

D1 Manifest, D3 Tray, D4 Asset shelf, D5 Focus ring, M1 Import screen, M2 Bottom sheet, M3 Compact card,
M4 Progress pill. Main reasons: D1/M1 need a long scrolling list and vanishing rows, D3/M4 do not block the
IndexedDB write, D4 depends on thumbnails, D5/M3 say too little about what is happening. The eight extra
prototypes were removed so there is only one thing to maintain.

## Implementation notes

### Mount point

Every import already funnels through `handleCardFile` (`src/components/workspace/CardWorkspace.jsx:228`),
including desktop, mobile and lorebook-only imports. But `CardWorkspace` unmounts when the shell switches
between desktop and mobile, and `MobileStudio` is lazy-loaded, so the overlay must live higher:

```
src/App.jsx → AppProviders
    ThemeProvider → CssBaseline → ErrorBoundary → CardStoreProvider → AssetProvider
        → NotificationProvider   (already renders NoticeDialog)
            → ImportTaskProvider (new; renders <ImportProgressOverlay/>)
                → ExportProvider → children
```

Keep the task state in a `useSyncExternalStore`-style mini store rather than a ticking React context,
otherwise every progress event re-renders `CardWorkspace`, `MobileSections` and `AssetContext`. The overlay
subscribes on its own.

### Task model

```js
// src/import/importTaskStore.js
beginTask({ format: 'CHARX', fileName, bytes })
addPhase('read' | 'card' | 'validate' | 'assets' | 'finalize')
trackFile({ id, path, bytes, phase })
fileProgress(id, { loaded, total })
fileDone(id, { failed, warning })
endTask({ warnings, skipped })
subscribe(listener) / getSnapshot()
```

- Weight progress by bytes, not by file count; CHARX already exposes `uncompressedSize` per ZIP entry.
- Gate the overlay with a 2 s timer started in `handleCardFile` before the first `await`. If the import
  finishes sooner it never mounts. Once shown, keep it for at least 400 ms to avoid a flash.
- The overlay must own the whole operation, including `commitImportedCard`. Today `setImportProgress(null)`
  runs in the CHARX `finally` (`CardWorkspace.jsx:324`), before `ingestCardAssets`/`ensureMainIcon`, so the
  status claims "CHARX imported" while assets are still being written.
- `handleCardFile` has no busy guard (unlike export). Ignore a second file pick while a task is active.
- Asset failures keep the import going, as today: D2 shows `1 skipped`, M5 shows an orange line.

### Where the data comes from

| Source | Today | Needed |
|---|---|---|
| `importCharx` (`src/charx/charxImport.js`) | three events: `reading`, `assets` (name only), `done` | `getEntries({ onprogress })` for the directory; `entry.getData(writer, { onprogress(loaded, total) })` — supported by zip.js via `EntryDataOnprogressOptions` and not passed today. Add `path`, `bytes`, `entry.filename` to the event |
| `ingestCardAssets` / `ensureMainIcon` (`src/context/AssetContext.jsx`) | no progress | pass `onFile` / `onFileProgress`; emit around `putAsset` and `createThumbnail` |
| PNG (`extractPngTextPayloads`) | one opaque `await` | phases `read → parse → validate → assets → save`, one or two files |
| JSON | `JSON.parse(await file.text())` | same phases, one `card.json` row |
| Lorebook from CHARX | imports every asset although only `character_book` is kept | either show all 24 files or add an `assets: false` option |

Until per-file progress exists the active row stays indeterminate; the first `onprogress` makes it
determinate. No simulated percentages.

### Visual rules

Follow `docs/DESIGN.md`. Surface `#2F2F2F`, border `#404040`, radius 12 px on desktop and 16 px on phones.
Yellow `#FFE400` is the active bar, tick and current file; jade `#14A76C` marks finished stages, ticks and
names; orange `#FF652F` is reserved for errors and always comes with an icon and text. Space Grotesk for
headings, JetBrains Mono for paths, Inter for labels, uppercase letterspaced overlines.

Backdrop blur only on desktop and static (`blur(9px)`); on phones use a plain dim without
`backdrop-filter`. D2: 6 px file bar, 4 px overall bar, 12 px stage dots with a vertical line. M5: ticks in
8 columns × 3 rows, 10 px tall, 1 px radius, the active one pulsing every 1.1 s. With
`prefers-reduced-motion` the pulse and shimmer stop while colours and numbers remain; the theme already
resets animations globally, so keep the transitions in CSS rather than rAF.

### Accessibility

- D2 uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`; the background gets `inert`.
- M5 is a full-screen dialog; `Escape` and outside clicks must not close it during the write. Leaving the
  page still cancels the import, which is why both designs carry a short keep-open note.
- `role="progressbar"` with `aria-valuenow` on the overall and current bars; a separate
  `role="status" aria-live="polite"` announces milestones ("10 of 25 files imported"), not every tick.
- Ticks are decorative (`aria-hidden="true"`); their state is repeated as text ("6 of 25 files").
- `src/a11y.test.jsx` renders the app and expects zero violations: the overlay must be absent from the DOM
  when idle.

## Measured on a phone

`25053PC47G`, 1280 × 2772 @ 520 dpi → 394 CSS px, Chrome 158. File `Nora Bennett.charx`, 38.1 MB, 25 entries.

- start → "Reading CHARX…": **0.09 s**
- first asset: **0.28 s**
- last asset: **6.79 s**
- card applied: **7.06 s**

Reading, `card.json` and validation take 0.6 s; the remaining ~6.4 s are 24 assets at ~265 ms each. During
all of it the user sees an empty "Untitled character" card and a single 12 px line in the app bar
("Importing happy…") replacing "Saved".

The main thread stays responsive: 19 long tasks, maximum **90 ms**, worst frame gap 96 ms, none above
100 ms. The overlay animation will stay smooth and the 2 s gate will fire, leaving the overlay visible for
about 5 s.

## Follow-ups (separate from the overlay)

The overlay hides the wait, it does not make the import faster. For this archive (all entries stored, no
inflate) the time goes into copies and canvas work:

1. `probeBlob` reads `MAX_HEADER_PROBE_BYTES` = 1 MB per file (24 MB extra) while sniffing needs 64 KB.
2. `stripTrailingData` always copies the whole blob into an `ArrayBuffer` (~38 MB of copies) even when there
   is nothing to strip; the PNG header already carries the data length.
3. `createThumbnail` (decode + webp encode ×24) is the main CPU cost and is not required for a correct
   card; it can run as a second pass after `setCardData`.
4. 24 separate `putAsset` calls could be one transaction per import.
5. `probeBlob`, `strip` and `thumbnail` can run with bounded concurrency (2–3) instead of strictly in series.

All security checks stay as they are: only the order and the number of copies change.

## Status

The two chosen designs are implemented in `src/import/`:

| File | Role |
|---|---|
| `importTaskStore.js` | Gated task store: stages, per-file state, byte-weighted progress, ETA, 2 s gate. |
| `ImportProgressOverlay.jsx` | MUI Dialog host; traps focus, blocks the page, picks the desktop or phone view. |
| `DesktopImportProgress.jsx` | D2 pipeline dialog. |
| `MobileImportProgress.jsx` | M5 phases and ticks screen. |
| `importProgressCopy.js` | Stage labels and captions per format. |
| `importProgress.css` | Tokens arrive as CSS custom properties from `src/theme/tokens.js`. |

`importCharx` now reports the archive stage, the queue and per-entry sub-progress; `handleCardFile`
owns the whole run, including `commitImportedCard`, and finishes or aborts the task in one place.

Small deviations from the prototypes: the overlay is a MUI Dialog (focus trap, inert background),
ticks are grouped into at most 48 columns on very large cards, and skipped files are summarised in a
chip/footer line as well as the orange tick.
