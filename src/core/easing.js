/**
 * Easing, Cubic-Bezier, Analytical Spring Physics, and Keyframe Interpolation
 * (Inspired by GSAP, Motion, anime.js, and Remotion).
 */

/** @typedef {(t: number) => number} EasingFn */

/**
 * Clamp a number between min and max.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Linear interpolation.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Create a CSS-style cubic-bezier easing function using Newton-Raphson + bisection.
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @returns {EasingFn}
 */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      const dx = sampleDX(t);
      if (Math.abs(err) < 1e-6) return sampleY(t);
      if (Math.abs(dx) < 1e-6) break;
      t -= err / dx;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 16; i++) {
      const val = sampleX(t);
      if (Math.abs(val - x) < 1e-6) break;
      if (x > val) lo = t;
      else hi = t;
      t = (lo + hi) * 0.5;
    }
    return sampleY(t);
  };
}

/**
 * Analytical damped harmonic oscillator spring (100% deterministic at any time t).
 * @param {{ stiffness?: number, damping?: number, mass?: number, overshootClamping?: boolean }} [config]
 * @returns {EasingFn}
 */
export function spring(config = {}) {
  const stiffness = config.stiffness ?? 180;
  const damping = config.damping ?? 18;
  const mass = config.mass ?? 1;
  const overshootClamping = config.overshootClamping ?? false;

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  // Reference duration (~1.2s mapped onto [0, 1] progress)
  const durationSec = 1.25;

  return (progress) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    const t = progress * durationSec;
    let value;
    if (zeta < 1) {
      const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
      const envelope = Math.exp(-zeta * omega0 * t);
      value =
        1 -
        envelope *
          (Math.cos(omegaD * t) +
            ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
    } else if (Math.abs(zeta - 1) < 1e-5) {
      const envelope = Math.exp(-omega0 * t);
      value = 1 - envelope * (1 + omega0 * t);
    } else {
      const gamma = omega0 * Math.sqrt(zeta * zeta - 1);
      const r1 = -omega0 * zeta + gamma;
      const r2 = -omega0 * zeta - gamma;
      value =
        1 -
        (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
    }
    if (overshootClamping) {
      return clamp(value, 0, 1);
    }
    return value;
  };
}

/** @type {Record<string, EasingFn>} */
export const EASINGS = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) =>
    t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  easeOutQuart: (t) => 1 - Math.pow(1 - t, 4),
  easeInOutQuart: (t) =>
    t < 0.5 ? 8 * Math.pow(t, 4) : 1 - Math.pow(-2 * t + 2, 4) / 2,
  easeOutExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  easeInOutExpo: (t) =>
    t <= 0
      ? 0
      : t >= 1
        ? 1
        : t < 0.5
          ? Math.pow(2, 20 * t - 10) / 2
          : (2 - Math.pow(2, -20 * t + 10)) / 2,
  snappy: cubicBezier(0.16, 1, 0.3, 1),
  editorial: cubicBezier(0.22, 1, 0.36, 1),
  whip: cubicBezier(0.76, 0, 0.24, 1),
  overshoot: cubicBezier(0.34, 1.56, 0.64, 1),
  anticipation: cubicBezier(0.68, -0.55, 0.265, 1.55),
  springSnappy: spring({ stiffness: 260, damping: 20, mass: 1 }),
  springSoft: spring({ stiffness: 120, damping: 14, mass: 1 }),
  springBouncy: spring({ stiffness: 220, damping: 11, mass: 0.9 }),
};

/**
 * Resolve an easing name, tuple [x1,y1,x2,y2], or function into an EasingFn.
 * @param {string | [number, number, number, number] | EasingFn | undefined} easing
 * @returns {EasingFn}
 */
export function resolveEasing(easing) {
  if (typeof easing === "function") return easing;
  if (Array.isArray(easing) && easing.length === 4) {
    return cubicBezier(easing[0], easing[1], easing[2], easing[3]);
  }
  if (typeof easing === "string" && EASINGS[easing]) {
    return EASINGS[easing];
  }
  return EASINGS.snappy;
}

/**
 * Remotion-style multi-stop interpolation.
 * @param {number} input
 * @param {number[]} inputRange
 * @param {number[]} outputRange
 * @param {{ easing?: string | [number, number, number, number] | EasingFn, extrapolateLeft?: 'clamp' | 'extend', extrapolateRight?: 'clamp' | 'extend' }} [options]
 * @returns {number}
 */
export function interpolate(input, inputRange, outputRange, options = {}) {
  if (inputRange.length < 2 || inputRange.length !== outputRange.length) {
    throw new Error("interpolate requires equal-length ranges with >= 2 stops");
  }
  const ease = resolveEasing(options.easing ?? "linear");
  const left = options.extrapolateLeft ?? "clamp";
  const right = options.extrapolateRight ?? "clamp";

  if (input <= inputRange[0]) {
    if (left === "clamp") return outputRange[0];
    const span = inputRange[1] - inputRange[0] || 1;
    const t = (input - inputRange[0]) / span;
    return lerp(outputRange[0], outputRange[1], t);
  }

  const last = inputRange.length - 1;
  if (input >= inputRange[last]) {
    if (right === "clamp") return outputRange[last];
    const span = inputRange[last] - inputRange[last - 1] || 1;
    const t = (input - inputRange[last - 1]) / span;
    return lerp(outputRange[last - 1], outputRange[last], t);
  }

  for (let i = 0; i < last; i++) {
    const start = inputRange[i];
    const end = inputRange[i + 1];
    if (input >= start && input <= end) {
      const span = end - start || 1;
      const t = ease(clamp((input - start) / span, 0, 1));
      return lerp(outputRange[i], outputRange[i + 1], t);
    }
  }
  return outputRange[last];
}

/**
 * Evaluate a keyframe track: [{ time, value, easing? }].
 * @param {number} time
 * @param {Array<{ time: number, value: number, easing?: string | [number, number, number, number] | EasingFn }>} keyframes
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function evaluateKeyframes(time, keyframes, fallback = 0) {
  if (!keyframes || keyframes.length === 0) return fallback;
  if (keyframes.length === 1) return keyframes[0].value;

  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return sorted[0].value;
  if (time >= sorted[sorted.length - 1].time) {
    return sorted[sorted.length - 1].value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (time >= k0.time && time <= k1.time) {
      const span = k1.time - k0.time || 1;
      const ease = resolveEasing(k1.easing ?? k0.easing ?? "snappy");
      const t = ease(clamp((time - k0.time) / span, 0, 1));
      return lerp(k0.value, k1.value, t);
    }
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Compute stagger delay in seconds for item index out of total.
 * @param {number} index
 * @param {number} total
 * @param {{ each?: number, from?: 'start' | 'end' | 'center' }} [opts]
 * @returns {number}
 */
export function staggerDelay(index, total, opts = {}) {
  const each = opts.each ?? 0.06;
  const from = opts.from ?? "start";
  if (from === "end") return Math.max(0, total - 1 - index) * each;
  if (from === "center") {
    const mid = (total - 1) / 2;
    return Math.abs(index - mid) * each;
  }
  return index * each;
}
