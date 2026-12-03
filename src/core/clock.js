/**
 * Deterministic Virtual Clock (inspired by HyperFrames & Remotion).
 * Every render pass reads frame/time from this clock rather than Date.now().
 */

export class VirtualClock {
  /**
   * @param {{ fps?: number, duration?: number }} [opts]
   */
  constructor(opts = {}) {
    this.fps = opts.fps ?? 30;
    this.duration = opts.duration ?? 10;
    this.frame = 0;
  }

  /** @returns {number} */
  get totalFrames() {
    return Math.max(1, Math.round(this.duration * this.fps));
  }

  /** @returns {number} */
  get time() {
    return this.frame / this.fps;
  }

  /** @returns {number} */
  get progress() {
    const max = Math.max(1, this.totalFrames - 1);
    return Math.min(1, Math.max(0, this.frame / max));
  }

  /**
   * Seek to an exact frame number.
   * @param {number} frame
   */
  seekFrame(frame) {
    this.frame = Math.min(Math.max(0, Math.round(frame)), this.totalFrames - 1);
  }

  /**
   * Seek to a timestamp in seconds.
   * @param {number} seconds
   */
  seekTime(seconds) {
    this.seekFrame(seconds * this.fps);
  }

  /**
   * Format current timecode MM:SS.FF
   * @returns {string}
   */
  formatTimecode() {
    const totalSeconds = this.time;
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    const remFrames = this.frame % this.fps;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(mins)}:${pad(secs)}.${pad(remFrames)}`;
  }
}
