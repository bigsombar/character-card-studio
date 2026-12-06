# Import progress — prototypes

The two chosen designs for the slow-import overlay. Open `index.html` in a browser (no build step).

- **D2 Pipeline** — desktop, 1440 px.
- **M5 Phases and ticks** — mobile, 390 px.
- `D` / `M` — switch the device frame, `Space` — replay.
- Controls: speed, “overlay only after 2 s” (the real behaviour), “fail one asset”, reduced motion, fit/100 % zoom.
- `?kiosk=m5` renders the phone design edge to edge, without the gallery chrome; tap to replay
  (`index.html?kiosk=d2` for the desktop one).
- `window.setSeek(4300)` freezes a run at 4.3 s of virtual import time for screenshots; the next click or
  Replay clears it.

Files:

| File | What it is |
|---|---|
| `index.html` | Gallery chrome and the device frame (backdrops are real app screenshots). |
| `sim.js` | Deterministic import timeline built from the real `examples/Nora Bennett.charx` entry list. |
| `views.js` | The two renderers and their notes. |
| `mockups.css` | Tokens copied from `src/theme/tokens.js`, shared overlay primitives, per-design styles. |
| `app.js` | Device switching, the run lifecycle, the 2 s gate and the static-inspection hook. |

The research, the decision and the implementation plan live in `docs/IMPORT_PROGRESS.md`.
