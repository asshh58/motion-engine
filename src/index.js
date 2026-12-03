export { VirtualClock } from "./core/clock.js";
export {
  clamp,
  lerp,
  cubicBezier,
  spring,
  EASINGS,
  resolveEasing,
  interpolate,
  evaluateKeyframes,
  staggerDelay,
} from "./core/easing.js";
export { hashSeed, createRng, seededValue } from "./core/seed.js";
export { evaluateCamera, applyCameraTransform } from "./core/camera.js";
export {
  evaluateBeatPulse,
  getBeatMarkers,
  evaluateCaptions,
  ProceduralAudioBus,
} from "./core/audio.js";
export { STYLE_PRESETS, resolvePreset } from "./core/presets.js";
export {
  defineComposition,
  track,
  fromTo,
  resolveProp,
  evaluateLayer,
} from "./core/scene.js";
export { MotionRenderer } from "./core/renderer.js";
