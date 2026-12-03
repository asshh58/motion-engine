/**
 * Deterministic HTML5 Canvas 2D Motion Renderer
 * Supports:
 * - Native Arabic RTL ligature-safe text & clipped reveals
 * - Virtual Camera Rig (onetake-style continuous pan/zoom/rotation)
 * - Rough.js-inspired deterministic hand-drawn strokes
 * - Glass/UI cards, WhisperX-style captions, particles, SVG/vector paths
 * - Film grain, subtle grid, and vignette post-processing
 */

import { evaluateBeatPulse, evaluateCaptions } from "./audio.js";
import { applyCameraTransform, evaluateCamera } from "./camera.js";
import { resolvePreset } from "./presets.js";
import { evaluateLayer } from "./scene.js";
import { createRng, hashSeed } from "./seed.js";

const ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

/**
 * Detect if string contains Arabic script.
 * @param {string} text
 */
function hasArabic(text) {
  return ARABIC_REGEX.test(text);
}

/**
 * Draw rounded rectangle path.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draw a deterministic Rough.js-style hand-drawn line between (x1,y1) and (x2,y2).
 */
function drawRoughLine(ctx, x1, y1, x2, y2, seedKey, roughness = 2.2) {
  const rng = createRng(hashSeed(seedKey));
  const passes = 2;
  for (let p = 0; p < passes; p++) {
    ctx.beginPath();
    const midX = (x1 + x2) * 0.5 + (rng() - 0.5) * roughness * 3;
    const midY = (y1 + y2) * 0.5 + (rng() - 0.5) * roughness * 3;
    ctx.moveTo(x1 + (rng() - 0.5) * roughness, y1 + (rng() - 0.5) * roughness);
    ctx.quadraticCurveTo(midX, midY, x2 + (rng() - 0.5) * roughness, y2 + (rng() - 0.5) * roughness);
    ctx.stroke();
  }
}

export class MotionRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Unable to acquire 2D canvas context");
    this.ctx = ctx;
    /** @type {Map<string, HTMLImageElement>} */
    this.imageCache = new Map();
    /** @type {HTMLCanvasElement | null} */
    this.grainTile = null;
  }

  /**
   * Preload external image layers & fonts before deterministic CLI capture.
   * @param {any} composition
   */
  async preload(composition) {
    const urls = [];
    for (const layer of composition.layers ?? []) {
      if (layer.type === "image" && layer.src && !this.imageCache.has(layer.src)) {
        urls.push(layer.src);
      }
    }
    await Promise.all(
      urls.map(
        (src) =>
          new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              this.imageCache.set(src, img);
              resolve(true);
            };
            img.onerror = () => resolve(false);
            img.src = src;
          })
      )
    );
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await document.fonts.ready;
    }
  }

  /**
   * Lazily build a deterministic 128x128 film grain tile.
   */
  getGrainTile() {
    if (this.grainTile) return this.grainTile;
    const tile = document.createElement("canvas");
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext("2d");
    if (tctx) {
      const img = tctx.createImageData(128, 128);
      const rng = createRng(90210);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(rng() * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      tctx.putImageData(img, 0, 0);
    }
    this.grainTile = tile;
    return tile;
  }

  /**
   * Render a single deterministic frame at `time` (seconds).
   * @param {any} composition
   * @param {number} time
   * @param {{ showHud?: boolean, presetOverride?: string, audioBus?: any }} [opts]
   */
  render(composition, time, opts = {}) {
    const width = composition.width ?? 1920;
    const height = composition.height ?? 1080;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const ctx = this.ctx;
    const preset = resolvePreset(opts.presetOverride ?? composition.preset);
    const beatPulse = evaluateBeatPulse(time, composition.audio);
    const cam = evaluateCamera(composition.camera, time);

    ctx.save();
    // 1. Background
    this.drawBackground(ctx, width, height, preset, beatPulse);

    // 2. World space with Virtual Camera Rig
    ctx.save();
    applyCameraTransform(ctx, width, height, cam);

    if (preset.grid) {
      this.drawWorldGrid(ctx, width, height, cam, preset.gridColor);
    }

    const layers = [...(composition.layers ?? [])].sort(
      (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)
    );

    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const state = evaluateLayer(layer, time, beatPulse, preset.defaultEasing);
      if (!state.visible) continue;

      if (opts.audioBus && layer.sfx && state.localTime < 0.08) {
        opts.audioBus.triggerOnce(`${layer.id ?? i}-${layer.start ?? 0}`, layer.sfx);
      }

      ctx.save();
      ctx.globalAlpha = state.opacity;
      ctx.translate(state.x, state.y);
      if (state.rotation !== 0) {
        ctx.rotate((state.rotation * Math.PI) / 180);
      }
      ctx.scale(state.scaleX, state.scaleY);
      if (state.blur > 0.2) {
        ctx.filter = `blur(${state.blur.toFixed(1)}px)`;
      }

      this.drawLayer(ctx, layer, state, preset, time, beatPulse, width, height);
      ctx.restore();
    }

    ctx.restore(); // exit camera

    // 3. Screen-space post-processing (Vignette & Film Grain)
    this.drawPostProcessing(ctx, width, height, preset, time);

    // 4. Optional Studio HUD (Safe Zones + Camera Crosshair)
    if (opts.showHud) {
      this.drawHud(ctx, width, height, cam, beatPulse);
    }

    ctx.restore();
  }

  drawBackground(ctx, width, height, preset, beatPulse) {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, preset.backgroundAccent ?? preset.background);
    grad.addColorStop(1, preset.background);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (beatPulse > 0.02) {
      ctx.save();
      ctx.globalAlpha = beatPulse * 0.08;
      ctx.fillStyle = preset.accent;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  drawWorldGrid(ctx, width, height, cam, color = "rgba(255,255,255,0.04)") {
    const span = Math.max(width, height) * (1.8 / Math.max(0.25, cam.zoom));
    const step = 120;
    const minX = Math.floor((cam.x - span) / step) * step;
    const maxX = Math.ceil((cam.x + span) / step) * step;
    const minY = Math.floor((cam.y - span) / step) * step;
    const maxY = Math.ceil((cam.y + span) / step) * step;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1 / cam.zoom;
    ctx.beginPath();
    for (let x = minX; x <= maxX; x += step) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = minY; y <= maxY; y += step) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawLayer(ctx, layer, state, preset, time, beatPulse, stageW, stageH) {
    switch (layer.type) {
      case "text":
        this.drawTextLayer(ctx, layer, state, preset);
        break;
      case "shape":
        this.drawShapeLayer(ctx, layer, state, preset);
        break;
      case "card":
        this.drawCardLayer(ctx, layer, state, preset);
        break;
      case "captions":
        this.drawCaptionsLayer(ctx, layer, state, preset, time);
        break;
      case "particles":
        this.drawParticlesLayer(ctx, layer, preset, time, beatPulse, stageW, stageH);
        break;
      case "path":
        this.drawPathLayer(ctx, layer, state, preset);
        break;
      case "image":
        this.drawImageLayer(ctx, layer, preset);
        break;
      default:
        break;
    }
  }

  drawTextLayer(ctx, layer, state, preset) {
    const text = String(layer.text ?? "");
    const arabic = layer.dir === "rtl" || (layer.dir !== "ltr" && hasArabic(text));
    const fontSize = layer.fontSize ?? 72;
    const fontWeight = layer.fontWeight ?? 700;
    const fontFamily = layer.fontFamily ?? (arabic ? preset.fontArabic : preset.fontLatin);
    const color =
      layer.color === "accent"
        ? preset.accent
        : layer.color === "secondary"
          ? preset.textSecondary
          : (layer.color ?? preset.textPrimary);

    ctx.save();
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textAlign = layer.align ?? "center";
    ctx.textBaseline = "middle";
    ctx.direction = arabic ? "rtl" : "ltr";

    const lines = text.split("\n");
    const lineHeight = fontSize * (layer.lineHeight ?? 1.28);
    const totalH = lines.length * lineHeight;

    // Measure max width for clip-mask reveals (preserves Arabic ligatures!)
    let maxW = 0;
    for (const line of lines) {
      const m = ctx.measureText(line).width;
      if (m > maxW) maxW = m;
    }

    const revealMode = layer.reveal ?? "none";
    if (revealMode === "clip-rtl" || revealMode === "clip-ltr") {
      const pad = 40;
      const boxW = maxW + pad * 2;
      const boxH = totalH + pad * 2;
      const anchorOffset =
        ctx.textAlign === "center"
          ? -boxW / 2
          : ctx.textAlign === "right"
            ? -boxW + pad
            : -pad;
      const clipW = boxW * state.reveal;
      ctx.beginPath();
      if (revealMode === "clip-rtl") {
        ctx.rect(anchorOffset + (boxW - clipW), -boxH / 2, clipW, boxH);
      } else {
        ctx.rect(anchorOffset, -boxH / 2, clipW, boxH);
      }
      ctx.clip();
    }

    if (layer.glow) {
      ctx.shadowColor = layer.glowColor ?? preset.accent;
      ctx.shadowBlur = layer.glow === true ? 24 : layer.glow;
    }

    for (let i = 0; i < lines.length; i++) {
      const y = (i - (lines.length - 1) * 0.5) * lineHeight;
      if (layer.strokeWidth) {
        ctx.lineWidth = layer.strokeWidth;
        ctx.strokeStyle = layer.strokeColor ?? preset.background;
        ctx.strokeText(lines[i], 0, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(lines[i], 0, y);
    }
    ctx.restore();
  }

  drawShapeLayer(ctx, layer, state, preset) {
    const kind = layer.shape ?? "rect";
    const w = layer.width ?? 240;
    const h = layer.height ?? 240;
    const r = layer.radius ?? 24;
    const fill =
      layer.fill === "accent"
        ? preset.accent
        : layer.fill === "accent2"
          ? preset.accentSecondary
          : layer.fill === "surface"
            ? preset.surface
            : layer.fill;
    const stroke =
      layer.stroke === "accent"
        ? preset.accent
        : layer.stroke === "accent2"
          ? preset.accentSecondary
          : layer.stroke;

    ctx.save();
    if (layer.glow) {
      ctx.shadowColor = stroke ?? fill ?? preset.accent;
      ctx.shadowBlur = layer.glow === true ? 28 : layer.glow;
    }

    if (kind === "rough-rect" || (preset.handDrawn && kind === "rect")) {
      ctx.strokeStyle = stroke ?? fill ?? preset.accent;
      ctx.lineWidth = layer.strokeWidth ?? 4;
      ctx.lineCap = "round";
      if (fill) {
        ctx.save();
        ctx.globalAlpha *= 0.16;
        ctx.fillStyle = fill;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
      const id = layer.id ?? "rr";
      drawRoughLine(ctx, -w / 2, -h / 2, w / 2, -h / 2, `${id}-t`);
      drawRoughLine(ctx, w / 2, -h / 2, w / 2, h / 2, `${id}-r`);
      drawRoughLine(ctx, w / 2, h / 2, -w / 2, h / 2, `${id}-b`);
      drawRoughLine(ctx, -w / 2, h / 2, -w / 2, -h / 2, `${id}-l`);
      ctx.restore();
      return;
    }

    if (kind === "rough-circle" || (preset.handDrawn && kind === "circle")) {
      const rad = (layer.radius ?? w / 2);
      const rng = createRng(hashSeed(layer.id ?? "rc"));
      ctx.strokeStyle = stroke ?? fill ?? preset.accent;
      ctx.lineWidth = layer.strokeWidth ?? 4;
      for (let p = 0; p < 2; p++) {
        ctx.beginPath();
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2 * state.strokeProgress;
          const jitter = 1 + (rng() - 0.5) * 0.04;
          const px = Math.cos(a) * rad * jitter;
          const py = Math.sin(a) * rad * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (kind === "rough-line") {
      ctx.strokeStyle = stroke ?? preset.accent;
      ctx.lineWidth = layer.strokeWidth ?? 4;
      ctx.lineCap = "round";
      const x2 = (layer.x2 ?? 200) * state.strokeProgress;
      const y2 = (layer.y2 ?? 0) * state.strokeProgress;
      drawRoughLine(ctx, 0, 0, x2, y2, layer.id ?? "rl");
      ctx.restore();
      return;
    }

    if (kind === "circle" || kind === "ring") {
      const rad = layer.radius ?? w / 2;
      ctx.beginPath();
      ctx.arc(0, 0, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.strokeProgress);
      if (kind === "circle" && fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke || kind === "ring") {
        ctx.strokeStyle = stroke ?? preset.accent;
        ctx.lineWidth = layer.strokeWidth ?? 6;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    } else if (kind === "line") {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((layer.x2 ?? w) * state.strokeProgress, (layer.y2 ?? 0) * state.strokeProgress);
      ctx.strokeStyle = stroke ?? preset.accent;
      ctx.lineWidth = layer.strokeWidth ?? 4;
      ctx.lineCap = "round";
      ctx.stroke();
    } else {
      roundRectPath(ctx, -w / 2, -h / 2, w, h, kind === "pill" ? h / 2 : r);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = layer.strokeWidth ?? 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawCardLayer(ctx, layer, state, preset) {
    const w = layer.width ?? 620;
    const h = layer.height ?? 320;
    const r = layer.radius ?? 28;
    const title = layer.title ?? "";
    const subtitle = layer.subtitle ?? "";
    const badge = layer.badge ?? "";
    const arabic = hasArabic(title) || hasArabic(subtitle) || hasArabic(badge);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.38)";
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
    ctx.fillStyle = layer.background ?? preset.surface;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = layer.borderColor ?? "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pad = 42;
    const rightEdge = w / 2 - pad;
    const leftEdge = -w / 2 + pad;
    const textX = arabic ? rightEdge : leftEdge;

    if (badge) {
      ctx.font = `700 22px ${arabic ? preset.fontArabic : preset.fontLatin}`;
      const bw = ctx.measureText(badge).width + 36;
      const bx = arabic ? rightEdge - bw : leftEdge;
      const by = -h / 2 + pad;
      roundRectPath(ctx, bx, by, bw, 42, 21);
      ctx.fillStyle = preset.accent;
      ctx.fill();

      ctx.fillStyle = "#080A0F";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = arabic ? "rtl" : "ltr";
      ctx.fillText(badge, bx + bw / 2, by + 22);
    }

    ctx.textAlign = arabic ? "right" : "left";
    ctx.textBaseline = "middle";
    ctx.direction = arabic ? "rtl" : "ltr";

    if (title) {
      ctx.fillStyle = preset.textPrimary;
      ctx.font = `800 44px ${arabic ? preset.fontArabic : preset.fontLatin}`;
      ctx.fillText(title, textX, -10);
    }
    if (subtitle) {
      ctx.fillStyle = preset.textSecondary;
      ctx.font = `500 26px ${arabic ? preset.fontArabic : preset.fontLatin}`;
      ctx.fillText(subtitle, textX, 56);
    }

    if (typeof layer.progress === "number") {
      const barW = w - pad * 2;
      const barY = h / 2 - pad - 10;
      roundRectPath(ctx, leftEdge, barY, barW, 10, 5);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fill();
      roundRectPath(ctx, leftEdge, barY, barW * Math.max(0.02, layer.progress * state.reveal), 10, 5);
      ctx.fillStyle = preset.accent;
      ctx.fill();
    }
    ctx.restore();
  }

  drawCaptionsLayer(ctx, layer, _state, preset, time) {
    const res = evaluateCaptions(layer.words ?? [], time, layer.groupSize ?? 5);
    if (!res) return;
    const fontSize = layer.fontSize ?? 44;
    const arabic = res.windowWords.some((w) => hasArabic(w.text));
    const font = `800 ${fontSize}px ${arabic ? preset.fontArabic : preset.fontLatin}`;

    ctx.save();
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.direction = arabic ? "rtl" : "ltr";

    const gap = 22;
    const widths = res.windowWords.map((w) => ctx.measureText(w.text).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.length - 1);

    // Draw pill backdrop
    roundRectPath(ctx, -totalW / 2 - 36, -fontSize * 0.85, totalW + 72, fontSize * 1.7, 22);
    ctx.fillStyle = "rgba(5, 7, 12, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Order left-to-right visually, or right-to-left for Arabic
    let cursor = arabic ? totalW / 2 : -totalW / 2;
    for (let i = 0; i < res.windowWords.length; i++) {
      const w = res.windowWords[i];
      const ww = widths[i];
      const cx = arabic ? cursor - ww / 2 : cursor + ww / 2;

      if (w.isActive) {
        roundRectPath(ctx, cx - ww / 2 - 12, -fontSize * 0.62, ww + 24, fontSize * 1.24, 14);
        ctx.fillStyle = preset.accent;
        ctx.fill();
        ctx.fillStyle = "#080A0F";
      } else {
        ctx.fillStyle = w.passed ? preset.textPrimary : preset.textSecondary;
      }

      ctx.fillText(w.text, cx, 0);
      cursor = arabic ? cursor - ww - gap : cursor + ww + gap;
    }
    ctx.restore();
  }

  drawParticlesLayer(ctx, layer, preset, time, beatPulse, stageW, stageH) {
    const count = layer.count ?? 45;
    const rng = createRng(hashSeed(layer.id ?? "particles"));
    const spanW = layer.spreadX ?? stageW * 1.4;
    const spanH = layer.spreadY ?? stageH * 1.4;

    ctx.save();
    for (let i = 0; i < count; i++) {
      const bx = (rng() - 0.5) * spanW;
      const by = (rng() - 0.5) * spanH;
      const size = (layer.size ?? 4) * (0.5 + rng() * 1.4) * (1 + beatPulse * 0.35);
      const vx = (rng() - 0.5) * 32;
      const vy = -12 - rng() * 28;
      const px = bx + vx * time;
      const py = ((by + vy * time + spanH * 0.5) % spanH) - spanH * 0.5;
      const alpha = 0.15 + rng() * 0.55;

      ctx.globalAlpha *= alpha;
      ctx.fillStyle = i % 3 === 0 ? preset.accent : i % 3 === 1 ? preset.accentSecondary : preset.textPrimary;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPathLayer(ctx, layer, state, preset) {
    const pts = layer.points ?? [];
    if (pts.length < 2) return;
    const segs = pts.length - 1;
    const exact = segs * state.strokeProgress;
    const full = Math.floor(exact);
    const frac = exact - full;

    ctx.save();
    ctx.strokeStyle = layer.stroke === "accent" ? preset.accent : (layer.stroke ?? preset.accent);
    ctx.lineWidth = layer.strokeWidth ?? 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= full && i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    if (full < segs) {
      const p0 = pts[full];
      const p1 = pts[full + 1];
      ctx.lineTo(p0[0] + (p1[0] - p0[0]) * frac, p0[1] + (p1[1] - p0[1]) * frac);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawImageLayer(ctx, layer, _preset) {
    const img = this.imageCache.get(layer.src);
    if (!img) return;
    const w = layer.width ?? img.naturalWidth;
    const h = layer.height ?? img.naturalHeight;
    const r = layer.radius ?? 0;

    ctx.save();
    if (r > 0) {
      roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
      ctx.clip();
    }
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  drawPostProcessing(ctx, width, height, preset, time) {
    if (preset.vignette > 0) {
      const v = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.28,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, `rgba(0,0,0,${preset.vignette})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, width, height);
    }

    if (preset.grain > 0 && typeof document !== "undefined") {
      const tile = this.getGrainTile();
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = preset.grain;
        ctx.globalCompositeOperation = "overlay";
        const ox = Math.floor((time * 47) % 128);
        const oy = Math.floor((time * 73) % 128);
        ctx.translate(-ox, -oy);
        ctx.fillStyle = pattern;
        ctx.fillRect(ox, oy, width, height);
        ctx.restore();
      }
    }
  }

  drawHud(ctx, width, height, cam, beatPulse) {
    ctx.save();
    const mx = width * 0.08;
    const my = height * 0.08;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(mx, my, width - mx * 2, height - my * 2);

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(width / 2 - 18, height / 2);
    ctx.lineTo(width / 2 + 18, height / 2);
    ctx.moveTo(width / 2, height / 2 - 18);
    ctx.lineTo(width / 2, height / 2 + 18);
    ctx.stroke();

    ctx.fillStyle = "rgba(10, 14, 22, 0.82)";
    roundRectPath(ctx, 24, 24, 340, 40, 10);
    ctx.fill();
    ctx.fillStyle = "#38BDF8";
    ctx.font = "600 14px Menlo, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `CAM x:${cam.x.toFixed(0)} y:${cam.y.toFixed(0)} z:${cam.zoom.toFixed(2)} | BEAT:${beatPulse.toFixed(2)}`,
      40,
      44
    );
    ctx.restore();
  }
}
