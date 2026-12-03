/**
 * Declarative Scene Graph & Keyframe Evaluator
 * (Combines Remotion's determinism, Motion Canvas's clarity, and JSON portability).
 */

import { clamp, evaluateKeyframes, resolveEasing } from "./easing.js";

/**
 * Helper to create a keyframe array from simple values.
 * @param {Array<[number, number, any?]>} stops
 */
export function track(...stops) {
  return stops.map(([time, value, easing]) => ({ time, value, easing }));
}

/**
 * Helper for a 2-keyframe transition [startTime -> endTime].
 * @param {number} startTime
 * @param {number} endTime
 * @param {number} from
 * @param {number} to
 * @param {any} [easing='snappy']
 */
export function fromTo(startTime, endTime, from, to, easing = "snappy") {
  return [
    { time: startTime, value: from },
    { time: endTime, value: to, easing },
  ];
}

/**
 * Define and normalize a composition object.
 * @param {any} spec
 */
export function defineComposition(spec) {
  return {
    id: spec.id ?? "untitled",
    title: spec.title ?? "Untitled Motion",
    fps: spec.fps ?? 30,
    duration: spec.duration ?? 10,
    width: spec.width ?? 1920,
    height: spec.height ?? 1080,
    preset: spec.preset ?? "editorial-dark",
    audio: spec.audio ?? {},
    camera: spec.camera ?? {},
    layers: Array.isArray(spec.layers) ? spec.layers : [],
  };
}

/**
 * Resolve a numeric property that may be static OR a keyframe track.
 * @param {number | Array<{ time: number, value: number, easing?: any }> | undefined} prop
 * @param {number} time
 * @param {number} fallback
 * @returns {number}
 */
export function resolveProp(prop, time, fallback) {
  if (typeof prop === "number") return prop;
  if (Array.isArray(prop)) return evaluateKeyframes(time, prop, fallback);
  return fallback;
}

/**
 * Evaluate layer visibility, enter/exit envelope, transforms, and beat reactivity at `time`.
 * @param {any} layer
 * @param {number} time
 * @param {number} beatPulse
 * @param {string} defaultEasing
 */
export function evaluateLayer(layer, time, beatPulse, defaultEasing) {
  const start = layer.start ?? 0;
  const end = layer.end ?? Infinity;
  if (time < start || time > end) {
    return { visible: false };
  }

  const localTime = time - start;
  const enterDur = layer.enter?.duration ?? 0.55;
  const exitDur = layer.exit?.duration ?? 0.4;

  let enterT = 1;
  if (layer.enter && enterDur > 0) {
    const raw = clamp(localTime / enterDur, 0, 1);
    enterT = resolveEasing(layer.enter.easing ?? defaultEasing)(raw);
  }

  let exitT = 1;
  if (layer.exit && Number.isFinite(end) && exitDur > 0) {
    const rem = end - time;
    if (rem < exitDur) {
      const raw = clamp(rem / exitDur, 0, 1);
      exitT = resolveEasing(layer.exit.easing ?? "easeOutCubic")(raw);
    }
  }

  const envelope = clamp(Math.min(enterT, exitT), 0, 1);
  const enterOffsetY = layer.enter?.y ?? (layer.enter?.type === "slide-up" ? 48 : 0);
  const enterOffsetX = layer.enter?.x ?? 0;
  const enterScale = layer.enter?.scale ?? (layer.enter?.type === "pop" ? 0.72 : 1);

  const anim = layer.animate ?? {};
  const x =
    resolveProp(anim.x ?? layer.x, time, 0) +
    (1 - enterT) * enterOffsetX;
  const y =
    resolveProp(anim.y ?? layer.y, time, 0) +
    (1 - enterT) * enterOffsetY;
  const scaleBase =
    resolveProp(anim.scale ?? layer.scale, time, 1) *
    (enterScale + (1 - enterScale) * enterT);
  const beatScale = (layer.beatScale ?? 0) * beatPulse;
  const scale = scaleBase + beatScale;

  const scaleX = resolveProp(anim.scaleX ?? layer.scaleX, time, 1) * scale;
  const scaleY = resolveProp(anim.scaleY ?? layer.scaleY, time, 1) * scale;
  const rotation = resolveProp(anim.rotation ?? layer.rotation, time, 0);
  const opacity =
    clamp(resolveProp(anim.opacity ?? layer.opacity, time, 1), 0, 1) *
    (layer.enter?.fade === false ? 1 : envelope);
  const reveal = resolveProp(anim.reveal ?? layer.revealProgress, time, enterT);
  const strokeProgress = resolveProp(anim.strokeProgress ?? layer.strokeProgress, time, 1);
  const blur = resolveProp(anim.blur ?? layer.blur, time, 0);

  return {
    visible: opacity > 0.002,
    localTime,
    enterT,
    exitT,
    x,
    y,
    scaleX,
    scaleY,
    rotation,
    opacity,
    reveal: clamp(reveal, 0, 1.05),
    strokeProgress: clamp(strokeProgress, 0, 1),
    blur,
  };
}
