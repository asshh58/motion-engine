/**
 * Deterministic pseudo-random utilities (inspired by anidoodle & Rough.js).
 * Ensures every frame renders identically across previews, browsers, and CLI renders.
 */

/**
 * Hash a string into a 32-bit unsigned integer seed.
 * @param {string} str
 * @returns {number}
 */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning values in [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic random float in [min, max) from an integer/string key.
 * @param {string | number} key
 * @param {number} [min=0]
 * @param {number} [max=1]
 * @returns {number}
 */
export function seededValue(key, min = 0, max = 1) {
  const s = typeof key === "number" ? key : hashSeed(String(key));
  const r = createRng(s)();
  return min + r * (max - min);
}
