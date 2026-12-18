/**
 * Deterministic randomness for the sky: integer hashes and smooth value noise, so a cloud is a pure function of (world seed, region, time).
 * Nothing here touches Math.random().
 */
export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A 32-bit hash of up to four integers (any of them may be a float: it is floored). */
export function hash32(a: number, b = 0, c = 0, d = 0): number {
  // each input is folded in with its own full mix, so inputs cannot cancel each other the way an XOR of independent products can
  let h = Math.imul(a | 0, 0x9e3779b1) ^ 0x7f4a7c15;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = (h ^ (b | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (c | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x27d4eb2f); h = (h ^ (d | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
/** The same, as a number in 0 .. 1 (never 1). */
export const hash01 = (a: number, b = 0, c = 0, d = 0) => hash32(a, b, c, d) / 4294967296;

/** Smooth 1D / 2D / 3D value noise in 0 .. 1; `seed` picks the field. Cheap enough for hundreds of calls a second. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash01(i, seed), hash01(i + 1, seed), u);
}
export function noise2(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash01(ix, iy, seed), hash01(ix + 1, iy, seed), ux), lerp(hash01(ix, iy + 1, seed), hash01(ix + 1, iy + 1, seed), ux), uy);
}
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const iz = Math.floor(z), fz = z - iz, u = fz * fz * (3 - 2 * fz);
  return lerp(noise2(x + iz * 17.3, y - iz * 9.1, seed), noise2(x + (iz + 1) * 17.3, y - (iz + 1) * 9.1, seed), u);
}
/** Two octaves of noise2, still 0 .. 1. */
export const fbm2 = (x: number, y: number, seed = 0) => 0.65 * noise2(x, y, seed) + 0.35 * noise2(x * 2.07 + 5.3, y * 2.07 - 1.7, seed + 101);

/** A small seeded generator (mulberry32) for the few places that need a sequence: a formation's children. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
