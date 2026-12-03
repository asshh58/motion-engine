/**
 * Continuous Virtual Camera Rig (inspired by onetake & Motion Canvas).
 * Allows seamless pan, zoom, rotation, and deterministic camera shake across scenes.
 */

import { evaluateKeyframes } from "./easing.js";
import { seededValue } from "./seed.js";

/**
 * @typedef {Object} CameraTrack
 * @property {Array<{ time: number, value: number, easing?: any }>} [x]
 * @property {Array<{ time: number, value: number, easing?: any }>} [y]
 * @property {Array<{ time: number, value: number, easing?: any }>} [zoom]
 * @property {Array<{ time: number, value: number, easing?: any }>} [rotation]
 * @property {Array<{ time: number, value: number, easing?: any }>} [shake]
 */

/**
 * Evaluate camera state at a given timestamp in seconds.
 * @param {CameraTrack | undefined} camera
 * @param {number} time
 * @returns {{ x: number, y: number, zoom: number, rotation: number, shakeX: number, shakeY: number }}
 */
export function evaluateCamera(camera, time) {
  if (!camera) {
    return { x: 0, y: 0, zoom: 1, rotation: 0, shakeX: 0, shakeY: 0 };
  }

  const x = evaluateKeyframes(time, camera.x, 0);
  const y = evaluateKeyframes(time, camera.y, 0);
  const zoom = Math.max(0.05, evaluateKeyframes(time, camera.zoom, 1));
  const rotation = evaluateKeyframes(time, camera.rotation, 0);
  const shakeAmp = Math.max(0, evaluateKeyframes(time, camera.shake, 0));

  let shakeX = 0;
  let shakeY = 0;
  if (shakeAmp > 0.001) {
    // Quantize to 60Hz steps for smooth deterministic micro-shake
    const step = Math.floor(time * 60);
    shakeX = (seededValue(`cam-sx-${step}`, -1, 1)) * shakeAmp;
    shakeY = (seededValue(`cam-sy-${step}`, -1, 1)) * shakeAmp;
  }

  return { x, y, zoom, rotation, shakeX, shakeY };
}

/**
 * Apply virtual camera transform to a 2D canvas context.
 * World origin (0, 0) is the center of the stage.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {{ x: number, y: number, zoom: number, rotation: number, shakeX: number, shakeY: number }} state
 */
export function applyCameraTransform(ctx, width, height, state) {
  ctx.translate(width * 0.5 + state.shakeX, height * 0.5 + state.shakeY);
  ctx.scale(state.zoom, state.zoom);
  if (state.rotation !== 0) {
    ctx.rotate((state.rotation * Math.PI) / 180);
  }
  ctx.translate(-state.x, -state.y);
}
