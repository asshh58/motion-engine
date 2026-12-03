---
name: motion-engine
description: Create, preview, and export deterministic Arabic and English motion graphics videos using the local Motion Engine.
---

# Motion Engine Agent Workflow

When the user asks to create a motion graphics video, reel, explainer, or product teaser:

1. **Read `STYLE.md`** first to pick the right style preset (`editorial-dark`, `kinetic-arabic`, `product-launch`, `bauhaus-geo`, `sketch-paper`, `neon-cyber`), aspect ratio (`1920x1080`, `1080x1920`, `1080x1080`), and Arabic typography rules.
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
