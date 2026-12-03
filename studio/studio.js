import {
  MotionRenderer,
  ProceduralAudioBus,
  STYLE_PRESETS,
  VirtualClock,
  defineComposition,
  getBeatMarkers,
} from "../src/index.js";
import { arabicLaunchDemo } from "../src/demos/arabicLaunch.js";
import { onetakeProductDemo } from "../src/demos/onetakeProduct.js";
import { sketchExplainerDemo } from "../src/demos/sketchExplainer.js";

const DEMOS = {
  [arabicLaunchDemo.id]: arabicLaunchDemo,
  [onetakeProductDemo.id]: onetakeProductDemo,
  [sketchExplainerDemo.id]: sketchExplainerDemo,
};

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("stageCanvas"));
const demoSelect = /** @type {HTMLSelectElement} */ (document.getElementById("demoSelect"));
const presetSelect = /** @type {HTMLSelectElement} */ (document.getElementById("presetSelect"));
const ratioSelect = /** @type {HTMLSelectElement} */ (document.getElementById("ratioSelect"));
const hudToggle = document.getElementById("hudToggle");
const sfxToggle = document.getElementById("sfxToggle");
const exportBtn = document.getElementById("exportBtn");
const exportOverlay = document.getElementById("exportOverlay");
const exportStatus = document.getElementById("exportStatus");
const layersPanel = document.getElementById("layersPanel");
const jsonEditor = /** @type {HTMLTextAreaElement} */ (document.getElementById("jsonEditor"));
const applyJsonBtn = document.getElementById("applyJsonBtn");
const jsonError = document.getElementById("jsonError");
const prevFrameBtn = document.getElementById("prevFrameBtn");
const playBtn = document.getElementById("playBtn");
const nextFrameBtn = document.getElementById("nextFrameBtn");
const speedSelect = /** @type {HTMLSelectElement} */ (document.getElementById("speedSelect"));
const timecodeEl = document.getElementById("timecode");
const scrubber = /** @type {HTMLInputElement} */ (document.getElementById("scrubber"));
const beatMarkersEl = document.getElementById("beatMarkers");

const renderer = new MotionRenderer(canvas);
const audioBus = new ProceduralAudioBus();

let composition = structuredClone(arabicLaunchDemo);
let clock = new VirtualClock({ fps: composition.fps, duration: composition.duration });
let isPlaying = false;
let showHud = false;
let playbackSpeed = 1;
let lastRafTime = 0;
let accumulator = 0;

function populateSelectors() {
  demoSelect.innerHTML = Object.values(DEMOS)
    .map((d) => `<option value="${d.id}">${d.title}</option>`)
    .join("");

  presetSelect.innerHTML = Object.values(STYLE_PRESETS)
    .map((p) => `<option value="${p.id}">${p.labelAr} (${p.id})</option>`)
    .join("");
}

function syncUiFromComposition() {
  clock = new VirtualClock({ fps: composition.fps, duration: composition.duration });
  presetSelect.value = composition.preset ?? "editorial-dark";
  ratioSelect.value = `${composition.width}x${composition.height}`;
  scrubber.max = String(Math.max(0, clock.totalFrames - 1));
  scrubber.value = "0";
  jsonEditor.value = JSON.stringify(composition, null, 2);
  renderBeatMarkers();
  renderFrame();
}

function renderBeatMarkers() {
  const beats = getBeatMarkers(composition.duration, composition.audio);
  beatMarkersEl.innerHTML = beats
    .map((b) => {
      const pct = (b / Math.max(0.01, composition.duration)) * 100;
      return `<div class="beat-dot" style="left:${pct.toFixed(2)}%"></div>`;
    })
    .join("");
}

function updateInspectorLayers() {
  const t = clock.time;
  layersPanel.innerHTML = (composition.layers ?? [])
    .map((layer) => {
      const s = layer.start ?? 0;
      const e = layer.end ?? composition.duration;
      const active = t >= s && t <= e;
      return `
        <div class="layer-item ${active ? "is-active" : ""}">
          <div class="layer-top">
            <span>${layer.id ?? layer.type}</span>
            <span>${layer.type}</span>
          </div>
          <div class="layer-meta">${s.toFixed(2)}s → ${Number.isFinite(e) ? e.toFixed(2) : composition.duration}s</div>
        </div>
      `;
    })
    .join("");
}

function renderFrame() {
  renderer.render(composition, clock.time, {
    showHud,
    audioBus: isPlaying ? audioBus : null,
  });
  scrubber.value = String(clock.frame);
  timecodeEl.textContent = `${clock.formatTimecode()} • F${clock.frame} / ${clock.totalFrames}`;
  updateInspectorLayers();
}

function tick(now) {
  if (!isPlaying) return;
  if (!lastRafTime) lastRafTime = now;
  const dt = ((now - lastRafTime) / 1000) * playbackSpeed;
  lastRafTime = now;
  accumulator += dt;

  const frameDur = 1 / clock.fps;
  if (accumulator >= frameDur) {
    const steps = Math.floor(accumulator / frameDur);
    accumulator -= steps * frameDur;
    let next = clock.frame + steps;
    if (next >= clock.totalFrames) {
      next = 0;
      audioBus.resetTriggers();
    }
    clock.seekFrame(next);
    renderFrame();
  }
  requestAnimationFrame(tick);
}

function setPlaying(play) {
  isPlaying = play;
  playBtn.textContent = play ? "إيقاف ⏸" : "تشغيل ▶";
  if (play) {
    audioBus.resetTriggers();
    lastRafTime = 0;
    accumulator = 0;
    requestAnimationFrame(tick);
  }
}

async function exportWebM() {
  if (typeof MediaRecorder === "undefined") {
    alert("المتصفح لا يدعم MediaRecorder.");
    return;
  }
  setPlaying(false);
  exportOverlay.classList.remove("hidden");
  exportStatus.textContent = "جاري تحضير البث وتصدير الفيديو...";

  const stream = canvas.captureStream(clock.fps);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  /** @type {Blob[]} */
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start();
  const frameMs = 1000 / clock.fps;
  for (let f = 0; f < clock.totalFrames; f++) {
    clock.seekFrame(f);
    renderFrame();
    exportStatus.textContent = `جاري التصدير: إطار ${f + 1} من ${clock.totalFrames}`;
    await new Promise((r) => setTimeout(r, frameMs));
  }
  recorder.stop();
  const blob = /** @type {Blob} */ (await done);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${composition.id}-${composition.width}x${composition.height}.webm`;
  a.click();
  URL.revokeObjectURL(url);
  exportOverlay.classList.add("hidden");
}

// Event bindings
demoSelect.addEventListener("change", async () => {
  setPlaying(false);
  composition = structuredClone(DEMOS[demoSelect.value] ?? arabicLaunchDemo);
  await renderer.preload(composition);
  syncUiFromComposition();
});

presetSelect.addEventListener("change", () => {
  composition.preset = presetSelect.value;
  jsonEditor.value = JSON.stringify(composition, null, 2);
  renderFrame();
});

ratioSelect.addEventListener("change", () => {
  const [w, h] = ratioSelect.value.split("x").map(Number);
  composition.width = w;
  composition.height = h;
  jsonEditor.value = JSON.stringify(composition, null, 2);
  renderFrame();
});

hudToggle?.addEventListener("click", () => {
  showHud = !showHud;
  hudToggle.classList.toggle("active", showHud);
  renderFrame();
});

sfxToggle?.addEventListener("click", () => {
  audioBus.muted = !audioBus.muted;
  if (!audioBus.muted) audioBus.ensureContext();
  sfxToggle.textContent = audioBus.muted ? "SFX: كتم" : "SFX: مفعّل";
  sfxToggle.classList.toggle("active", !audioBus.muted);
});

exportBtn?.addEventListener("click", exportWebM);
playBtn?.addEventListener("click", () => setPlaying(!isPlaying));
prevFrameBtn?.addEventListener("click", () => {
  setPlaying(false);
  clock.seekFrame(clock.frame - 1);
  renderFrame();
});
nextFrameBtn?.addEventListener("click", () => {
  setPlaying(false);
  clock.seekFrame(clock.frame + 1);
  renderFrame();
});
speedSelect.addEventListener("change", () => {
  playbackSpeed = Number(speedSelect.value) || 1;
});
scrubber.addEventListener("input", () => {
  setPlaying(false);
  clock.seekFrame(Number(scrubber.value));
  renderFrame();
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.getAttribute("data-tab");
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`${target}Panel`)?.classList.add("active");
  });
});

applyJsonBtn?.addEventListener("click", async () => {
  try {
    const parsed = JSON.parse(jsonEditor.value);
    composition = defineComposition(parsed);
    jsonError.textContent = "";
    await renderer.preload(composition);
    syncUiFromComposition();
  } catch (err) {
    jsonError.textContent = err instanceof Error ? err.message : "Invalid JSON";
  }
});

// Global deterministic Headless Chrome / CLI bridge (HyperFrames pattern)
window.__MOTION_ENGINE__ = {
  async loadComposition(spec) {
    setPlaying(false);
    composition = defineComposition(spec);
    await renderer.preload(composition);
    syncUiFromComposition();
    return { totalFrames: clock.totalFrames, fps: clock.fps, width: composition.width, height: composition.height };
  },
  seekFrame(frame) {
    setPlaying(false);
    clock.seekFrame(frame);
    renderer.render(composition, clock.time, { showHud: false });
    return { frame: clock.frame, time: clock.time };
  },
  getMeta() {
    return {
      id: composition.id,
      fps: clock.fps,
      duration: composition.duration,
      totalFrames: clock.totalFrames,
      width: composition.width,
      height: composition.height,
    };
  },
};

// Boot
(async function init() {
  populateSelectors();
  const params = new URLSearchParams(window.location.search);
  if (params.get("render") === "1") {
    document.body.classList.add("render-mode");
  }
  const sceneUrl = params.get("scene");
  if (sceneUrl) {
    try {
      const res = await fetch(sceneUrl);
      composition = defineComposition(await res.json());
    } catch {
      // fallback to default demo
    }
  } else if (params.get("demo") && DEMOS[params.get("demo")]) {
    composition = structuredClone(DEMOS[params.get("demo")]);
  }
  await renderer.preload(composition);
  syncUiFromComposition();
})();
