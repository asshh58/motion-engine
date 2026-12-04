---
name: motion-engine
description: Create, preview, and export deterministic Arabic and English motion graphics videos using the local Motion Engine.
---

# Motion Engine Agent Workflow

When the user asks to create a motion graphics video, reel, explainer, or product teaser:

1. **Read `STYLE.md` and `docs/THMANYAH-FONTS.md`** first. For every Arabic motion request, use the Thmanyah font family by default when locally installed: Thmanyah Sans for UI, captions and most body copy; Thmanyah Serif Display for short, high-impact headlines; Thmanyah Serif Text for longer editorial text. Respect an explicit user font choice. If local files are absent, follow the official-download/setup instructions; never silently substitute another family when the user expects Thmanyah—report the missing font and use a sensible system fallback only to keep previewing.
1.5. **Load fonts before preview/render**: ensure the browser/Canvas rendering context has loaded the chosen family and wait for `document.fonts.ready` before capturing frames; inspect Arabic shaping, RTL order and weights in Studio. Font binaries are intentionally excluded from GitHub; see `docs/THMANYAH-FONTS.md`.
2. **Design the Storyboard & Scene File**:
   - Create a scene JSON or JS module inside `scenes/<name>.json` (or `src/demos/`) using `defineComposition` schema:
     - `camera`: continuous `x`, `y`, `zoom`, `rotation` keyframes (`onetake` style).
     - `audio`: `{ bpm, offset, beats }` for beat-reactive layers (`beatScale`).
     - `layers`: `particles`, `shape` (`ring`, `circle`, `rect`, `pill`, `line`, `rough-rect`, `rough-circle`, `rough-line`), `card`, `text` (with `reveal: "clip-rtl"` for Arabic), `path`, `captions` (word-level timestamps), `image`.
3. **Preview & Inspect in Chrome Studio**:
   - Start `sh bin/serve.sh 8787` and open `http://127.0.0.1:8787/studio/index.html?scene=/scenes/<name>.json` in the browser to scrub frames, inspect Arabic RTL shaping, and verify safe margins (`HUD`).
4. **Export Video**:
   - In the browser Studio: click **"تصدير فيديو WebM"**.
   - Or via CLI (when Node.js & FFmpeg are installed):
     `node cli/render.mjs --scene scenes/<name>.json --out output/<name>.mp4`
