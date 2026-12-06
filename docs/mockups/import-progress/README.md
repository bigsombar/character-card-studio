# Import progress — prototypes

Ten interactive mockups for the slow-import overlay. Open `index.html` in a browser (no build step).

- `D` / `M` — desktop / mobile frame, `1`–`5` — variant, `Space` — replay.
- Controls: speed, “overlay only after 2 s” (the real behaviour), “fail one asset”, reduced motion, fit/100 % zoom.
- `window.setSeek(4300)` freezes a run at 4.3 s of virtual import time for screenshots; the next click or
  Replay clears it.

Files:

| File | What it is |
|---|---|
| `index.html` | Gallery chrome and the device frame (backdrops are real app screenshots). |
| `sim.js` | Deterministic import timeline built from the real `examples/Nora Bennett.charx` entry list. |
| `views.js` | The ten renderers and their notes. |
| `mockups.css` | Tokens copied from `src/theme/tokens.js`, shared overlay primitives, per-variant styles. |
| `app.js` | Device switching, the run lifecycle, the 2 s gate and the static-inspection hook. |

The design rationale, research links and the implementation plan live in `docs/IMPORT_PROGRESS.md`.
