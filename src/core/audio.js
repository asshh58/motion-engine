/**
 * Audio, Beat Sync, Captions, and Procedural SFX
 * (Inspired by librosa beat tracking, WhisperX word timestamps, and anidoodle).
 */

import { clamp } from "./easing.js";

/**
 * Compute normalized beat pulse in [0, 1] peaking at each beat and decaying exponentially.
 * @param {number} time
 * @param {{ bpm?: number, offset?: number, beats?: number[], decay?: number }} [audio]
 * @returns {number}
 */
export function evaluateBeatPulse(time, audio = {}) {
  const decay = audio.decay ?? 7.5;
  const offset = audio.offset ?? 0;

  if (Array.isArray(audio.beats) && audio.beats.length > 0) {
    let best = 0;
    for (let i = 0; i < audio.beats.length; i++) {
      const dt = time - audio.beats[i];
      if (dt >= 0 && dt < 1.2) {
        const p = Math.exp(-dt * decay);
        if (p > best) best = p;
      }
    }
    return clamp(best, 0, 1);
  }

  const bpm = audio.bpm ?? 0;
  if (bpm <= 0 || time < offset) return 0;
  const beatLen = 60 / bpm;
  const elapsed = time - offset;
  const phase = (elapsed % beatLen) / beatLen;
  return clamp(Math.exp(-phase * decay), 0, 1);
}

/**
 * Generate an array of beat timestamps in seconds for timeline UI display.
 * @param {number} duration
 * @param {{ bpm?: number, offset?: number, beats?: number[] }} [audio]
 * @returns {number[]}
 */
export function getBeatMarkers(duration, audio = {}) {
  if (Array.isArray(audio.beats) && audio.beats.length > 0) {
    return audio.beats.filter((b) => b >= 0 && b <= duration);
  }
  const bpm = audio.bpm ?? 0;
  if (bpm <= 0) return [];
  const offset = audio.offset ?? 0;
  const step = 60 / bpm;
  const out = [];
  for (let t = offset; t <= duration; t += step) {
    if (t >= 0) out.push(Number(t.toFixed(3)));
  }
  return out;
}

/**
 * Find active caption group & word index for WhisperX-style synchronized captions.
 * @param {Array<{ text: string, start: number, end: number }>} words
 * @param {number} time
 * @param {number} [groupSize=5]
 * @returns {{ activeIndex: number, windowWords: Array<{ text: string, start: number, end: number, isActive: boolean, passed: boolean }> } | null}
 */
export function evaluateCaptions(words, time, groupSize = 5) {
  if (!words || words.length === 0) return null;

  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    if (time >= words[i].start && time <= words[i].end) {
      activeIdx = i;
      break;
    }
  }

  if (activeIdx === -1) {
    // Keep showing the current chunk briefly between words if within 0.35s gap
    for (let i = 0; i < words.length; i++) {
      if (time >= words[i].start && time <= words[i].end + 0.35) {
        activeIdx = i;
      }
    }
  }
  if (activeIdx === -1) return null;

  const chunkIndex = Math.floor(activeIdx / groupSize);
  const startIdx = chunkIndex * groupSize;
  const slice = words.slice(startIdx, startIdx + groupSize).map((w) => ({
    ...w,
    isActive: time >= w.start && time <= w.end,
    passed: time > w.end,
  }));

  return { activeIndex: activeIdx, windowWords: slice };
}

/**
 * Lightweight Web Audio synthesizer for preview & live WebM recording SFX.
 */
export class ProceduralAudioBus {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {MediaStreamAudioDestinationNode | null} */
    this.dest = null;
    this.muted = true;
    /** @type {Set<string>} */
    this.firedKeys = new Set();
  }

  ensureContext() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.dest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  resetTriggers() {
    this.firedKeys.clear();
  }

  /**
   * Trigger a procedural sound effect once per cue key during playback.
   * @param {string} key
   * @param {'pop' | 'whoosh' | 'tick' | 'sub'} type
   */
  triggerOnce(key, type) {
    if (this.muted || this.firedKeys.has(key)) return;
    this.firedKeys.add(key);
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    if (this.dest) gain.connect(this.dest);

    if (type === "pop" || type === "tick") {
      const osc = ctx.createOscillator();
      osc.type = type === "pop" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(type === "pop" ? 540 : 980, now);
      osc.frequency.exponentialRampToValueAtTime(type === "pop" ? 190 : 420, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === "sub") {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === "whoosh") {
      const bufferSize = Math.floor(ctx.sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1800, now + 0.12);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.25);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      noise.connect(filter);
      filter.connect(gain);
      noise.start(now);
    }
  }
}
