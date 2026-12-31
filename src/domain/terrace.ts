/**
 * The terraced world ("Hills"): an infinite, seeded height field cut into flat layers, after the contour terraces of Godus.
 * Elevation is a smooth field in LAYER units (below 0 is the sea); `terraceH` turns it into stepped ground: each layer is a level shelf and the step
 * to the next is a vertical wall, standing exactly on the elevation's contour (`terraceChunkMesh` cuts the mesh along it), so the edges flow like the noise.
 *
 * Everything is a pure function of (seed, x, y). Heights are read thousands of times a frame, so a chunk's elevations are worked out once on a grid
 * of SUB points a tile (the same points the chunk's mesh is built on) and looked up from there, linearly in the grid's triangles (see `heightAt`).
 * Coordinates as the rest of the world: x east, y south, in tiles; heights in tiles (the renderer's unit).
 */

import { makeRealTerrain, realElevation, realLand, realLake, realLakeSheet, realLakeTile, realLakeShore, type RealTerrain } from './terrainreal';
import type { LakeData } from './lakedistrict';
import { DEFAULT_GEN, paramsHash, type GenParams } from './genparams';
import { sculptAt, sculptDense } from './sculpt';
import { GN, canonInto, newCanon, capAt, canonTile, canonTileKey, canonChunk, netToDir, insideFace, CAP_LEVEL, MOON_N, CUBE_N_FIRST, type Canon } from './cube';

/** Tiles per chunk side (worldgen's CHUNK; repeated here so this file needs nothing from worldgen). */
const CHUNK = 16;
/** Height of one layer, in tiles. */
export const TERRACE_STEP = 0.45;
/** Grid points a tile for the height grid and the chunk mesh: 2 = every half tile, fine enough for the ledges to read as edges. */
export const TERRACE_SUB = 2;

/**
 * Stepping over a ledge on foot: up a layer the eye hops (a quick arc on top of the ground's own easing), down one it dips a little as
 * the bobr lands. Times in seconds, heights in tiles.
 */
export const HOP = { UP_T: 0.3, UP_H: TERRACE_STEP * 0.4, DOWN_T: 0.2, DOWN_H: TERRACE_STEP * 0.15 };
/** How far the eye is lifted (or, down a ledge, lowered) `age` seconds into a hop; 0 once it is over. */
export function hopOffset(age: number, up: boolean): number {
  const T = up ? HOP.UP_T : HOP.DOWN_T;
  if (!(age >= 0) || age >= T) return 0;
  return (up ? HOP.UP_H : -HOP.DOWN_H) * Math.sin((Math.PI * age) / T);
}
/** Whether a step on foot from ground height h0 to h1 (tiles) crossed a ledge: 'up', 'down', or null on the level. */
export const ledgeStep = (h0: number, h1: number): 'up' | 'down' | null => (h1 - h0 > TERRACE_STEP * 0.5 ? 'up' : h0 - h1 > TERRACE_STEP * 0.5 ? 'down' : null);
/** Nominal real metres a layer stands for (for code that compares heights in metres, e.g. which side of a dam is uphill). */
export const TERRACE_LAYER_M = 30;
/** Layers from which the tops are bare (sand and rocks, no trees). */
export const TERRACE_BARE = 27;

// ---- a real map as the ground ------------------------------------------------------------------------------------------------------------

/** The map the ground is read from (see terrainreal.ts), or null for the seeded hills. One at a time: set when a world opens (`World`), and cleared by any world that is not on a real map. */
let REAL: RealTerrain | null = null, realFor: LakeData | null = null;
/** Read the ground from this loaded map (null: the seeded hills again). The same map twice is not worked out again. */
export function setRealTerrain(d: LakeData | null) {
  if (!d) { REAL = null; return; }
  if (REAL && realFor === d) return;
  REAL = makeRealTerrain(d, TERRACE_LAYER_M); realFor = d;
}
/** Is the ground a real map? */
export const realTerrainOn = (): boolean => REAL !== null;
/** From which layer the tops are bare: 700 m on a real map (the fells), else TERRACE_BARE. */
const bareFrom = (): number => (REAL ? Math.ceil(700 / TERRACE_LAYER_M) : TERRACE_BARE - G_COLD);
/** The first layer of the bare tops (sand-coloured ground on purpose). */
export const terraceBareFrom = bareFrom;

// ---- the world's generation settings (see genparams.ts) ------------------------------------------------------------------------------------

/**
 * The settings of the world whose ground is being read, as the numbers the formulas use. One set at a time, like `GN` and `REAL`: a `World` sets them when it opens, and anything that reads another set
 * (the far-mesh worker job, the generator's preview) goes through `withGen`, which puts the old set back, and never yields while a foreign set is active. Every value's default is an exact 1 (multiplied) or
 * an exact 0 (added or taken off) put at the same place in its expression, so the default ground is bit for bit what it was before there were settings. Real maps ignore them.
 */
let G_SEA = 0, G_CF = 1, G_MW = 1, G_MA = 0, G_MOFF = false, G_PK = 1, G_HILLS = 1, G_MOIST = 0, G_COLD = 0, G_KEY = 0;
let G_NOW: Readonly<GenParams> = DEFAULT_GEN;
/** The macro sculpt's dense values (null: none, and the ground is untouched, bit for bit), made once for a settings object. */
let G_SC: Int16Array | null = null;
const SC_OF = new WeakMap<object, Int16Array | null>();
function scOf(g: Readonly<GenParams>): Int16Array | null { if (!g.sculpt || !g.sculpt.length) return null; let d = SC_OF.get(g); if (d === undefined) { d = sculptDense(g.sculpt); SC_OF.set(g, d); } return d; }
/** Use these settings from now on (null or none: the defaults). Take them from `sanitizeGen`. */
export function setGenParams(p: Readonly<GenParams> | null | undefined) {
  const g = p ?? DEFAULT_GEN;
  G_NOW = g; G_KEY = paramsHash(g);
  G_SEA = g.sea; G_CF = g.continents; G_MW = g.mountains; G_MA = (g.mountains - 1) * 0.25; G_MOFF = g.mountains <= 0; G_PK = g.peaks; G_HILLS = g.hills; G_MOIST = g.moisture; G_COLD = g.cold; G_SC = scOf(g);
}
/** The settings in use now. */
export const genParams = (): Readonly<GenParams> => G_NOW;
/** Run `fn` with these settings in use, and put the old ones back (also when it throws). `fn` must not yield. */
export function withGen<T>(p: Readonly<GenParams> | null | undefined, fn: () => T): T {
  const was = G_NOW; setGenParams(p);
  try { return fn(); } finally { setGenParams(was); }
}

// ---- noise (own copy of worldgen's hash and value noise, so the two files do not import each other) ---------------------------------

/** A lattice hash, 0..1: one multiply-xor chain over the cell and the seed, then a single avalanche (noise() calls it four times a sample, thousands of samples a chunk, so it is kept short). */
function hash01(a: number, b: number, c: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ c;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
function noise(x: number, y: number, seed: number): number {   // -1..1
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
  const a = hash01(xi, yi, seed), b = hash01(xi, yi + 1, seed), c = hash01(xi + 1, yi, seed), d = hash01(xi + 1, yi + 1, seed);
  const x1 = a + u * (c - a), x2 = b + u * (d - b);
  return (x1 + v * (x2 - x1)) * 2 - 1;
}
function nz(x: number, y: number, f: number, seed: number, ox = 0, oy = 0): number { return noise(x * f + ox, y * f + oy, seed); }
/** Scratch for the canonical point of the sample being worked out (the field's callers are single-threaded and do not nest). */
const CN: Canon = newCanon();

// ---- the cube-sphere's ground: the same fields as noise on the ball ------------------------------------------------------------------
/** A lattice hash of three cells and a seed, 0..1. */
function hash3(a: number, b: number, c: number, d: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1) ^ d;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** 3D value noise, -1..1 (quintic fade over the eight corners of the lattice cell). */
function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  const a = hash3(xi, yi, zi, seed), b = hash3(xi + 1, yi, zi, seed), c = hash3(xi, yi + 1, zi, seed), d = hash3(xi + 1, yi + 1, zi, seed);
  const e = hash3(xi, yi, zi + 1, seed), f = hash3(xi + 1, yi, zi + 1, seed), g = hash3(xi, yi + 1, zi + 1, seed), h = hash3(xi + 1, yi + 1, zi + 1, seed);
  const x1 = a + u * (b - a), x2 = c + u * (d - c), x3 = e + u * (f - e), x4 = g + u * (h - g), y1 = x1 + v * (x2 - x1), y2 = x3 + v * (x4 - x3);
  return (y1 + w * (y2 - y1)) * 2 - 1;
}
/** The noise at a point of the ball (tiles from the planet's centre) at frequency f (cycles a tile): features have the same size everywhere on it. */
const nz3 = (px: number, py: number, pz: number, f: number, seed: number): number => noise3(px * f, py * f, pz * f, seed);
/** The place of a net point on the ball, in tiles from the planet's centre (PX, PY, PZ), and its canonical net coordinates (CX, CY). Read them at once: the next call overwrites them. */
let PX = 0, PY = 0, PZ = 0, CX = 0, CY = 0;
const DV = [0, 0, 0];
function pt(x: number, y: number) {
  canonInto(x, y, CN); CX = CN.x; CY = CN.y; netToDir(CX, CY, DV);
  const R = (2 * GN) / Math.PI; PX = DV[0] * R; PY = DV[1] * R; PZ = DV[2] * R;
}
const smooth = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Elevation in layers at a point (below 0 = sea). A domain warp bends everything so the contours flow; a slow "continent" field makes the
 * coast and the open sea; hills (with a ridged octave for crests) stand on the land, more of them further inland. Small and wiggly
 * detail keeps the terrace edges from tracing the noise's lattice.
 */
export function elevation(x: number, y: number, seed: number, lakes = LAKE_ALL): number {
  if (REAL) return realElevation(REAL, x, y);
  const s = (seed ^ 0x7e77ace) | 0;
  lowAt(x, y, s, LOW_TMP, 0);
  return detailAt(x, y, s, LOW_TMP, 0, lakes);
}
/**
 * The broad shape of the ground at a point, in layers: the continent, the big hills, the mountain ranges, the giant and (on a globe) the polar cap, without the small hills, the rolls and the lakes.
 * For a map of a whole world, where one pixel is dozens of tiles and the fine detail would only be a speckle.
 */
export function elevationBroad(x: number, y: number, seed: number): number {
  const s = (seed ^ 0x7e77ace) | 0, lo = LOW_TMP;
  if (GN) {
    peakOf(s);   // (worked out first: it uses the point scratch)
    lowAt(x, y, s, lo, 0); pt(x, y);
    const cx = CX, cy = CY, wx = PX + lo[0], wy = PY + lo[1], wz = PZ + lo[8], cont = lo[2], land = smooth(-0.1, 0.3, cont), hills = Math.max(0, lo[3] * 0.65 + 0.12 * lo[4] - 0.05);
    let e = (((cont + 0.08) * 11 + Math.pow(hills, 1.5) * HILL_LAYERS * G_HILLS * land + lo[4] * 2.2 * G_HILLS * land) * 1.5 + rangeAtCube(cx, cy, s, lo, 0, wx, wy, wz)) * LK + peakAt(cx, cy, s);
    const cap = capAt(cx, cy);
    if (G_SC) e += sculptAt(G_SC, cx, cy, GN);   // (the sculpt, once, on the base ground)
    if (GN === MOON_N) return lunarHeight(e);
    return cap > 0 ? e + (CAP_LEVEL - e) * cap : e;
  }
  lowAt(x, y, s, lo, 0);
  const wx = x + lo[0], wy = y + lo[1], cont = lo[2], land = smooth(-0.1, 0.3, cont), hills = Math.max(0, lo[3] * 0.65 + 0.12 * lo[4] - 0.05);
  return ((cont + 0.08) * 11 + Math.pow(hills, 1.5) * HILL_LAYERS * G_HILLS * land + lo[4] * 2.2 * G_HILLS * land) * 1.5 + rangeAt(x, y, s, lo, 0, wx, wy) + peakAt(x, y, s);
}
/**
 * A cube-sphere's continents: land and sea on the scale of the planet (a few great masses a few thousand to ten thousand tiles across, a third or so of the planet land), with the usual coast and
 * islands of `cont` laid over them. The world begins on a landmass: it is lifted round the middle of the front face (where the plane starts) so there is always home ground, and the sea is open water elsewhere.
 */
function cubeCont(wx: number, wy: number, wz: number, s: number, cont: number): number {
  const C = 4 * GN;   // (tiles round the planet: lattice cells 3, 6 and 13 round it)
  const big = 0.6 * nz3(wx, wy, wz, (3.2 / C) * G_CF, s + 23) + 0.75 * nz3(wx, wy, wz, (6.3 / C) * G_CF, s + 24) + 0.3 * nz3(wx, wy, wz, (13.1 / C) * G_CF, s + 25);
  // (the distance from the spawn is measured over the ball, from the point's place on it (the scratch PX, set by `pt`): the net's own distance jumps across a cut edge. The radii scale with the planet.)
  const R = (2 * GN) / Math.PI, arc = R * Math.acos(Math.max(-1, Math.min(1, PX / R))), k = GN / CUBE_N_FIRST;
  const home = 0.55 * (1 - smooth(1500 * k, 6000 * k, arc));
  return 0.4 * cont + 1.4 * big + home - 0.04 - G_SEA;
}
/** The slow parts of the elevation (they change over tens of tiles: a chunk's grid works them out every 2 tiles and blends between): the warp (2, and on a cube-sphere a third in slot 8), the continent, the big hills, the big rolls. */
const LOW_N = 9, LOW_TMP = new Float64Array(LOW_N);
function lowAt(x: number, y: number, s: number, out: Float64Array | Float32Array, o: number) {
  if (GN) {   // (the cube-sphere: the field is a function of the point's place on the ball, so it has no seams and no stretching)
    pt(x, y); const px = PX, py = PY, pz = PZ;
    const dx = 26 * nz3(px, py, pz, 0.006, s + 11), dy = 26 * nz3(px, py, pz, 0.006, s + 12), dz = 26 * nz3(px, py, pz, 0.006, s + 13), wx = px + dx, wy = py + dy, wz = pz + dz;
    out[o] = dx; out[o + 1] = dy; out[o + 8] = dz;
    out[o + 2] = cubeCont(wx, wy, wz, s, (nz3(wx, wy, wz, 0.0032 * G_CF, s + 21) + 0.5 * nz3(wx, wy, wz, 0.0081 * G_CF, s + 22)) / 1.5);
    out[o + 3] = nz3(wx, wy, wz, 0.011, s + 31); out[o + 4] = nz3(wx, wy, wz, 0.022, s + 51);
    out[o + 5] = nz3(wx, wy, wz, 0.0011, s + 61); out[o + 6] = nz3(wx, wy, wz, 0.00045, s + 62); out[o + 7] = (nz3(wx, wy, wz, 0.0006, s + 63) + 1) / 2;
    return;
  }
  const dx = 26 * nz(x, y, 0.006, s + 11), dy = 26 * nz(x, y, 0.006, s + 12, 31.7, -17.3), wx = x + dx, wy = y + dy;
  out[o] = dx; out[o + 1] = dy;
  out[o + 2] = (nz(wx, wy, 0.0032 * G_CF, s + 21) + 0.5 * nz(wx, wy, 0.0081 * G_CF, s + 22)) / 1.5 - G_SEA;   // the continent, about -0.7..0.7 (`G_SEA` raises the sea: less land)
  out[o + 3] = nz(wx, wy, 0.011, s + 31);
  out[o + 4] = nz(wx, wy, 0.022, s + 51);
  out[o + 5] = nz(wx, wy, 0.0011, s + 61);   // the mountain ranges (see rangeAt): where the axes run (a range stands along the line where this is 0), ...
  out[o + 6] = nz(wx, wy, 0.00045, s + 62);   // ... where along them it stands (so a range ends, and another picks up further on), ...
  out[o + 7] = (nz(wx, wy, 0.0006, s + 63) + 1) / 2;   // ... and which kind of range it is, 0..1
}
// Compress low basins smoothly into dry plains. Keep a layer of clearance
// for the interpolated far mesh and use the same floor on the orbital map.
const lunarHeight = (h: number) => 1 + 0.5 * (h - 1 + Math.hypot(h - 1, 2));

/** The elevation from the slow parts and the quick ones, with the inland lakes laid in: a lake is a level shelf (half a layer above its whole number) with a shore of level ground round it, and its water inset one step below that shore, which then blends into the land over a stretch, so it stands in a basin and the ground falls away in steps, not in a sheer drop. */
function detailAt(x: number, y: number, s: number, lo: Float64Array | Float32Array, o: number, lakes = LAKE_ALL): number {
  if (!GN) return detailCore(x, y, s, lo, o, lakes);
  if (GN === MOON_N) {
    canonInto(x, y, CN);
    return lunarHeight(baseAt(CN.x, CN.y, s, lo, o));
  }
  canonInto(x, y, CN); const cx = CN.x, cy = CN.y, cap = CN.cap ? 1 : capAt(cx, cy), e = cap >= 1 ? CAP_LEVEL : detailCore(cx, cy, s, lo, o, lakes);
  return cap > 0 ? e + (CAP_LEVEL - e) * cap : e;   // (a cube-sphere: each corner is one flat sheet, so the cone there never shows)
}
function detailCore(x: number, y: number, s: number, lo: Float64Array | Float32Array, o: number, lakes: number): number {
  const base = baseAt(x, y, s, lo, o);
  lakeProbe(x, y, s, lakes);
  if (lkW <= 0) return base;
  const w = lkW, level = lkLevel, depthIn = lkDepth, deep = lkDeep, sw = lkSw;
  // The edge of the water is a smooth curve: the ground eases from the shore (half a layer over the lake's layer) down to the bed (half under) across a tile's width, centred on the rim, so the
  // whole-layer line, where the mesh is cut into a wall, lies exactly on the rim and follows it like any contour. The bed then steps down towards the middle in rings (terraces like the hills',
  // but negative): it falls one layer every `sw` tiles in from the edge, a smooth slope cut along whole-layer lines, so each step is a wall in a smooth curve, down to `deep` layers below the shore.
  const bed = level - 0.5 - Math.min(deep - 1, Math.max(0, depthIn) / sw), shore = level + 0.5;
  const into = lkWater || depthIn > -0.6 ? smooth(0, 1, (depthIn + 0.6) / 1.2) : 0;   // 0 outside the rim, 1 inside it by more than 0.6 of a tile
  const target = shore + (bed - shore) * into;
  return base + (target - base) * w;
}

// ---- inland lakes ----------------------------------------------------------------------------------------------------------------------

/**
 * Lakes of three sizes, each on its own grid of coarse cells with at most one lake a cell: big ones (a hundred tiles or so across, now and then), middling ones, and small tarns. Every lake is
 * a rough disc wholly inside its own cell (with its shore and its blend), so a point looks at one cell a scale only; the bigger scale wins where they overlap. How many cells have a lake follows
 * a slow "wetness" noise, so they gather in some regions and leave others dry, instead of standing in rows.
 *
 * A lake fills a basin: its place is a dip of the ground (lower than all round it on a lattice), its radius the biggest the dip holds with the ground on a ring round it standing over its middle, and its
 * level the lowest shelf of that ring (where it would spill), so it is never perched above lower country; a dip whose ring is steep, runs down to the sea or is no bowl is turned down. Real basins are
 * few on hillsides that mostly slope, so there are fewer lakes than there were when any fairly even patch would do. The water is a disc; round it is a shore of level ground (sand) SHORE tiles wide, and past that the elevation blends back into the land over a stretch
 * that grows with the lake, so the ground falls away in a run of terraces and there is always level ground before any drop.
 */
const LAKE_SCALES = [
  { cell: 192, odds: 0.9, rMin: 14, rSpan: 14 },
  { cell: 96, odds: 1.0, rMin: 7, rSpan: 6 },
  { cell: 56, odds: 0.95, rMin: 3, rSpan: 2.5 },
] as const;
/** How far, as a multiple of its radius, a lake's odd shape (stretched, and lobed) can reach from its centre. */
const LAKE_REACH = 1.9;
/** How many of the lake scales (biggest first) a point looks at: all of them, normally. */
const LAKE_ALL = 3;
/**
 * The lake scales worth looking at for samples `step` tiles apart (the far meshes): a lake much smaller than the step is a vertex or nothing, hit or missed at random, so it is left out.
 * It matters for speed more than looks: every new cell of a scale costs dozens of noise samples to place its lake, and a coarse far level spans hundreds of thousands of the small cells
 * (and they would push the cells the near ground needs out of the cache).
 */
export const lakeScalesFor = (step: number): number => { let n = 0; for (const sc of LAKE_SCALES) if ((sc.rMin + sc.rSpan) * 2 >= step * 0.6) n++; else break; return n; };
const LAKE_MIN_LEVEL = 3, LAKE_SHORE = 2.6, LAKE_MAX_SPREAD = 6;
interface Lake { x: number; y: number; r: number; level: number; spill: number; blend: number; deep: number; sw: number; phi: number; sa: number; p2: number; p3: number; p5: number; a2: number; a3: number; a5: number }
const LAKE_TMP = new Float64Array(LOW_N), lakeCaches = new Map<number, Map<number, Lake | null>>();
const baseDirect = (x: number, y: number, s: number): number => { lowAt(x, y, s, LAKE_TMP, 0); return baseAt(x, y, s, LAKE_TMP, 0); };
/** How far from its middle a lake of radius r reaches with its shore and blend (it must fit wholly in its cell). */
const lakeEdge = (r: number): number => r * LAKE_REACH + LAKE_SHORE + 6 + r * 0.4 + 1;
/** A lake is a real basin: the ground on a ring all round it stands at least BASIN_MIN_DEPTH layers over its middle (and at most BASIN_MAX_DEPTH, so no pit on a mountain is filled to the brim), and the radius shrinks by these fractions until the ring is a rim. */
const BASIN_FRACS = [1, 0.8, 0.62, 0.48, 0.36, 0.27], BASIN_RING = 16, BASIN_MIN_DEPTH = 0.3, BASIN_SLACK = 0.3, BENCH_SPREAD = 2.5, BASIN_MAX_DEPTH = 8;
/**
 * The dips of the square from (x0, y0), `room` tiles a side, where a lake could sit: the ground is sampled on a lattice (about 2.5 tiles apart, at most 14 a side) and every point lower than all eight
 * neighbours is a dip, lowest first. A point on the edge of the square is where the ground runs on down past it (the foot of a slope, not a basin), so the lattice's rim is never a dip. At most
 * BASIN_TRIES come back.
 */
function basinDips(x0: number, y0: number, room: number, s: number): { x: number; y: number; e: number }[] {
  const n = Math.min(10, Math.max(4, Math.round(room / 3))), pitch = room / n, w = n + 1, g = BASIN_GRID;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g[j * w + i] = baseDirect(x0 + i * pitch, y0 + j * pitch, s);
  const dips: { x: number; y: number; e: number }[] = [];
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const e = g[j * w + i];
    if (e < g[j * w + i - 1] && e < g[j * w + i + 1] && e < g[(j - 1) * w + i] && e < g[(j + 1) * w + i] && e < g[(j - 1) * w + i - 1] && e < g[(j - 1) * w + i + 1] && e < g[(j + 1) * w + i - 1] && e < g[(j + 1) * w + i + 1]) dips.push({ x: x0 + i * pitch, y: y0 + j * pitch, e });
  }
  return dips.sort((a, b) => a.e - b.e).slice(0, BASIN_TRIES);
}
const BASIN_GRID = new Float64Array(11 * 11), BASIN_TRIES = 3;
/** The lake of a cell of one scale: whether there is one (odds raised or lowered by the region's wetness), its place and radius from hashes, and its level and blend. Remembered per seed and scale. */
const lastCx = [NaN, NaN, NaN], lastCy = [NaN, NaN, NaN], lastS = [NaN, NaN, NaN], lastLake: (Lake | null)[] = [null, null, null]; let lastGN = 0, lastKey = 0;   // (each scale's last cell: neighbouring points nearly always fall in the same one)
function lakeOfCell(si: number, cx: number, cy: number, s: number): Lake | null {
  if (GN === MOON_N) return null;
  if (cx === lastCx[si] && cy === lastCy[si] && s === lastS[si] && GN === lastGN && G_KEY === lastKey) return lastLake[si];
  const l = lakeOfCellSlow(si, cx, cy, s);
  lastCx[si] = cx; lastCy[si] = cy; lastS[si] = s; lastGN = GN; lastKey = G_KEY; lastLake[si] = l;
  return l;
}
/** Is a lake's cell wholly inside a face, 100 tiles clear of its edges (a cube-sphere)? */
const cellInterior = (cell: number, cx: number, cy: number): boolean => insideFace((cx + 0.5) * cell, (cy + 0.5) * cell, cell / 2 + 100);
function lakeOfCellSlow(si: number, cx: number, cy: number, s: number): Lake | null {
  const ck = (s + si * 1000003 + GN * 7919 + G_KEY) | 0;
  let cache = lakeCaches.get(ck); if (!cache) { if (lakeCaches.size > 24) lakeCaches.clear(); cache = new Map(); lakeCaches.set(ck, cache); }
  const key = (cx + 32768) * 65536 + (cy + 32768); let l = cache.get(key);
  if (l !== undefined) return l;
  l = null;
  const sc = LAKE_SCALES[si];
  if (GN && !cellInterior(sc.cell, cx, cy)) { cache.set(key, null); return null; }   // (a cube-sphere: no lake in a cell the edge of a face would cut, or near it)
  let wetN: number;
  if (GN) { pt((cx + 0.5) * sc.cell, (cy + 0.5) * sc.cell); wetN = nz3(PX, PY, PZ, 0.0035, s + 81); } else wetN = nz((cx + 0.5) * sc.cell, (cy + 0.5) * sc.cell, 0.0035, s + 81);
  const wet = (wetN + 1) / 2;
  if (hash01(cx, cy, s + 71 + si * 10) < sc.odds * (0.15 + 1.7 * wet * wet * 1.6)) {
    const rWant = sc.rMin + hash01(cx, cy, s + 72 + si * 10) * sc.rSpan, edge = lakeEdge(rWant), room = sc.cell - 2 * edge;
    dips: for (const low of room > 2 ? basinDips(cx * sc.cell + edge, cy * sc.cell + edge, room, s) : []) for (const f of BASIN_FRACS) {   // the dips of the cell (ground lower than all round it, not just the foot of a slope), lowest first; the first that holds a lake takes it, at the biggest radius (up to the one the hashes asked for) whose ring is a rim
      const r = Math.max(2, rWant * f), ring = r * 1.3 + LAKE_SHORE + 1;
      let lo = Infinity, hi = -Infinity, spill = 0;   // the ground on a ring just outside the shore: the lake fills up to its lowest shelf, and the ground must not be steep or run down to the sea (where it is lowest, the lake spills over)
      for (let k = 0; k < BASIN_RING; k++) { const a = (k / BASIN_RING) * Math.PI * 2, e = baseDirect(low.x + Math.cos(a) * ring, low.y + Math.sin(a) * ring, s); if (e < lo) { lo = e; spill = a; } hi = Math.max(hi, e); }
      const level = Math.floor(lo), depth = lo - low.e;
      if (level >= LAKE_MIN_LEVEL && depth <= BASIN_MAX_DEPTH && (depth >= BASIN_MIN_DEPTH && hi - lo <= LAKE_MAX_SPREAD || depth >= -BASIN_SLACK && hi - lo <= BENCH_SPREAD)) {
        const blend = 6 + r * 0.4, deep = Math.max(1, Math.min(level - 1, r < 6 ? 1 : r < 12 ? 2 : r < 22 ? 3 : 4)), h = (k: number) => hash01(cx, cy, s + 75 + si * 10 + k * 7);
        // an odd shape: stretched along some direction (up to 1.8 to 1), and lobed by a few harmonics round its rim, each with its own phase and a strength of its own
        l = { x: low.x, y: low.y, r, level, spill, blend, deep, sw: Math.max(1.5, (r - 1) / deep), phi: h(1) * Math.PI, sa: Math.sqrt(1 + h(2) * 0.8), p2: h(3) * 6.283, p3: h(4) * 6.283, p5: h(5) * 6.283, a2: 0.05 + h(6) * 0.13, a3: 0.04 + h(7) * 0.12, a5: 0.02 + h(8) * 0.08 };
        break dips;
      }
    }
  }
  if (cache.size > 32768) cache.clear();   // (roomy: a far level spans thousands of cells, and a smaller cap would throw out the cells the near ground is built from, each dozens of noise samples to place again)
  cache.set(key, l);
  return l;
}
/** What the last `lakeProbe` found: how much the lake's shelf replaces the ground here (1 on the water and its shore, easing to 0 across the blend), the shelf's layer, and whether this is water or shore. */
let lkW = 0, lkLevel = 0, lkWater = false, lkShore = false, lkDepth = -1e9, lkDeep = 1, lkSw = 3;
function lakeProbe(x: number, y: number, s: number, lakes = LAKE_ALL) {
  lkW = 0; lkWater = false; lkShore = false; lkDepth = -1e9;
  if (GN === MOON_N) return;
  let px = 0, py = 0, pz = 0;
  if (GN) { pt(x, y); if (CN.cap || capAt(CX, CY) > 0) return; x = CX; y = CY; px = PX; py = PY; pz = PZ; }   // (a cube-sphere: lakes are laid out on the canonical net, and there are none on the corner caps)
  for (let si = 0; si < lakes; si++) {
    const c = LAKE_SCALES[si].cell, l = lakeOfCell(si, Math.floor(x / c), Math.floor(y / c), s); if (!l) continue;
    const dx = x - l.x, dy = y - l.y, far = l.r * LAKE_REACH + LAKE_SHORE + l.blend + 4;
    if (dx * dx + dy * dy > far * far) continue;
    // the distance to the rim, in the lake's own odd shape: the point is turned to the lake's long axis and squeezed to make an ellipse, then the rim is pushed in and out by lobes (harmonics of the angle) and a slow wobble
    const cs = Math.cos(l.phi), sn = Math.sin(l.phi), u = (dx * cs + dy * sn) / l.sa, v = (-dx * sn + dy * cs) * l.sa, th = Math.atan2(v, u);
    const lobes = 1 + l.a2 * Math.cos(2 * th + l.p2) + l.a3 * Math.cos(3 * th + l.p3) + l.a5 * Math.cos(5 * th + l.p5);
    const d = Math.hypot(u, v) / lobes + Math.min(1.2, l.r * 0.1) * (GN ? nz3(px, py, pz, 0.07, s + 61 + si) : nz(x, y, 0.07, s + 61 + si));
    const flat = l.r + LAKE_SHORE;
    const w = d <= flat ? 1 : d >= flat + l.blend ? 0 : 1 - smooth(0, 1, (d - flat) / l.blend);
    if (w <= lkW) continue;   // (where the blend of one lake meets the water of another, the lake with the most say wins; the bigger scale on a tie)
    lkW = w; lkLevel = l.level; lkWater = d < l.r; lkShore = !lkWater && d <= flat; lkDepth = l.r - d; lkDeep = l.deep; lkSw = l.sw;
    if (w >= 1) return;
  }
}
/** The layer of the surface of the inland lake at a point (its shore's own layer: the water is flush with it), or -1 if the point is not in a lake's water. */
export const terraceLakeTopAt = (x: number, y: number, seed: number): number => { if (REAL) return realLakeTile(REAL, x, y); lakeProbe(x, y, (seed ^ 0x7e77ace) | 0); return lkWater ? lkLevel : -1; };
/** The layer of the surface of the inland lake over a point if the point is over the lake's water or the first half tile of its rim (so a sheet piece cut along the rim is counted), or -1. */
export const terraceLakeSheetAt = (x: number, y: number, seed: number): number => { if (REAL) return realLakeSheet(REAL, x, y); lakeProbe(x, y, (seed ^ 0x7e77ace) | 0); return lkW >= 1 && lkDepth > -0.5 ? lkLevel : -1; };
/** Is the point (a tile's centre, say) in an inland lake's water? */
export const terraceLakeAt = (x: number, y: number, seed: number, lakes = LAKE_ALL): boolean => { if (REAL) return realLakeTile(REAL, x, y) >= 0; lakeProbe(x, y, (seed ^ 0x7e77ace) | 0, lakes); return lkWater; };
/** The inland lakes whose middles lie in a box: where, how big (radius), the layer of their water and the angle they spill over at. For checks and tools. */
export function terraceLakesIn(x0: number, y0: number, x1: number, y1: number, seed: number): { x: number; y: number; r: number; level: number; spill: number }[] {
  if (REAL) return [];
  const s = (seed ^ 0x7e77ace) | 0, out: { x: number; y: number; r: number; level: number; spill: number }[] = [];
  for (let si = 0; si < LAKE_SCALES.length; si++) {
    const c = LAKE_SCALES[si].cell;
    for (let cy = Math.floor(y0 / c); cy <= Math.floor(y1 / c); cy++) for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++) {
      const l = lakeOfCell(si, cx, cy, s); if (l && l.x >= x0 && l.x <= x1 && l.y >= y0 && l.y <= y1) out.push({ x: l.x, y: l.y, r: l.r, level: l.level, spill: l.spill });
    }
  }
  return out;
}
/**
 * Where the inland lakes whose middles lie in a box spill over: along each lake's lowest side (where it fills to), the first tile out past its water and shore that lies a layer or more below the
 * lake's own shelf, the drop the overflow runs off. A lake whose low side never falls away there (a closed basin) has none. The ecosystem sends runoff from these, which cuts a beck downhill.
 */
export function terraceLakeOutlets(x0: number, y0: number, x1: number, y1: number, seed: number): { x: number; y: number; level: number }[] {
  if (REAL) return [];   // (the real lakes spill nowhere yet: their outlets are not worked out)
  const s = (seed ^ 0x7e77ace) | 0, out: { x: number; y: number; level: number }[] = [];
  for (let si = 0; si < LAKE_SCALES.length; si++) {
    const c = LAKE_SCALES[si].cell;
    for (let cy = Math.floor(y0 / c); cy <= Math.floor(y1 / c); cy++) for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++) {
      const l = lakeOfCell(si, cx, cy, s); if (!l || l.x < x0 || l.x > x1 || l.y < y0 || l.y > y1) continue;
      let o = OUTLETS.get(l);
      if (o === undefined) {
        o = null;
        const reach = l.r * LAKE_REACH + LAKE_SHORE + l.blend + 10, ca = Math.cos(l.spill), sa = Math.sin(l.spill);
        for (let d = l.r; d <= reach && !o; d += 0.7) {
          const tx = Math.floor(l.x + ca * d), ty = Math.floor(l.y + sa * d);
          lakeProbe(tx + 0.5, ty + 0.5, s); if (lkWater || lkShore) continue;
          if (layerOf(elevation(tx + 0.5, ty + 0.5, seed)) <= l.level - 1) o = { x: tx, y: ty, level: l.level };
        }
        OUTLETS.set(l, o);
      }
      if (o) out.push(o);
    }
  }
  return out;
}
const OUTLETS = new WeakMap<Lake, { x: number; y: number; level: number } | null>();
/** Is the point on the sand shore of an inland lake (the first tile or two beside its water)? */
export const terraceLakeShoreAt = (x: number, y: number, seed: number): boolean => { if (REAL) return realLakeShore(REAL, x, y); lakeProbe(x, y, (seed ^ 0x7e77ace) | 0); return lkShore; };

/** The elevation without the lakes: the slow parts and the quick ones (smaller hills, crests, small rolls, the wiggle along the edges), and the world's one giant. */
function baseAt(x: number, y: number, s: number, lo: Float64Array | Float32Array, o: number): number {
  const b = baseRaw(x, y, s, lo, o) + peakAt(x, y, s);
  return G_SC && GN ? b + sculptAt(G_SC, x, y, GN) : b;   // (the macro sculpt: added once, to the ground the lakes read and the terraces are cut from)
}
/** Layers the hills add at their tallest, before the 1.5 on the whole (26 gave tops near 56 layers; 55 gives about 100). */
const HILL_LAYERS = 55;
/** A cube planet has a quarter of the layers (hills to ~25, ranges to ~60): fewer, wider terraces, and less to draw. Applied to the whole height; the sea level stays where it was. */
const LK = 0.25;
function baseRaw(x: number, y: number, s: number, lo: Float64Array | Float32Array, o: number): number {
  if (GN) {   // (the cube-sphere: the same hills, rolls and wiggle, as noise at the point's place on the ball, warped by the three slow warp fields)
    pt(x, y); const px = PX, py = PY, pz = PZ, cx = CX, cy = CY, wx = px + lo[o], wy = py + lo[o + 1], wz = pz + lo[o + 8], cont = lo[o + 2], h1 = lo[o + 3], land = smooth(-0.1, 0.3, cont);
    const h2 = nz3(wx, wy, wz, 0.027, s + 32), rg = 1 - Math.abs(nz3(wx, wy, wz, 0.045, s + 33)), hills = Math.max(0, (h1 * 0.65 + h2 * 0.3 + rg * rg * 0.35 - 0.05));
    const roll = (lo[o + 4] * 2.2 + nz3(wx, wy, wz, 0.06, s + 52) * 0.8) * G_HILLS, wig = 0.22 * nz3(px, py, pz, 0.12, s + 41);
    return (((cont + 0.08) * 11 + Math.pow(hills, 1.5) * HILL_LAYERS * G_HILLS * land + (roll + wig) * land) * 1.5 + rangeAtCube(cx, cy, s, lo, o, wx, wy, wz)) * LK;
  }
  const wx = x + lo[o], wy = y + lo[o + 1], cont = lo[o + 2], h1 = lo[o + 3];
  const land = smooth(-0.1, 0.3, cont);
  const h2 = nz(wx, wy, 0.027, s + 32);
  const rg = 1 - Math.abs(nz(wx, wy, 0.045, s + 33));
  const hills = Math.max(0, (h1 * 0.65 + h2 * 0.3 + rg * rg * 0.35 - 0.05));   // 0..~1
  const roll = (lo[o + 4] * 2.2 + nz(wx, wy, 0.06, s + 52) * 0.8) * G_HILLS;   // rolling ground everywhere on land, so a shelf is tens of tiles, not hundreds
  const wig = 0.22 * nz(x, y, 0.12, s + 41);
  return ((cont + 0.08) * 11 + Math.pow(hills, 1.5) * HILL_LAYERS * G_HILLS * land + (roll + wig) * land) * 1.5 + rangeAt(x, y, s, lo, o, wx, wy);
}

// ---- mountain ranges -----------------------------------------------------------------------------------------------------------------

/**
 * Long ranges: each stands along a winding axis (the contour where a slow noise is 0) hundreds to thousands of tiles long, and breaks off where a second slow noise dips, so one range ends and another
 * begins further on. How high and how rough it is depends on the kind of range, a slow field of its own, blended between the stops of RANGE_KINDS:
 * Bieszczady (long, rounded, wooded-looking ridges, ~50 layers), the Lake District (fells with deep valleys, ~80), the Tatras (sharp crags, ~130) and the Himalayas (wide, enormous, ~240, the rarest).
 * Near the middle of the world there are none, so a world begins in gentle country.
 */
const RANGE_KINDS: readonly (readonly [number, number, number, number])[] = [[0, 50, 0.1, 0.25], [0.3, 80, 0.3, 0.5], [0.6, 130, 0.7, 0.35], [0.85, 200, 0.95, 0.3], [1, 240, 1, 0.3]];   // [kind, height in layers, crag strength, how much of the height is crest lines]
const rangeKind = (u: number): [number, number, number] => {
  const K = RANGE_KINDS; let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const t = Math.max(0, Math.min(1, (u - K[i][0]) / (K[i + 1][0] - K[i][0])));
  return [K[i][1] + (K[i + 1][1] - K[i][1]) * t, K[i][2] + (K[i + 1][2] - K[i][2]) * t, K[i][3] + (K[i + 1][3] - K[i][3]) * t];
};
/** The layers the ranges add at a point (0 away from any range). */
/** `rangeAt` on the ball: (cx, cy) the canonical net point (for the distance from the start), (wx, wy, wz) the warped place on the ball. */
function rangeAtCube(cx: number, cy: number, s: number, lo: Float64Array | Float32Array, o: number, wx: number, wy: number, wz: number): number {
  if (G_MOFF) return 0;
  const u = lo[o + 7], hw = (0.17 + 0.13 * u) * G_MW, belt = 1 - Math.abs(lo[o + 5]) / hw;
  if (belt <= 0) return 0;
  const along = smooth(-0.55 - G_MA, -0.05 - G_MA, lo[o + 6]);
  if (along <= 0) return 0;
  const away = smooth(150, 600, Math.sqrt(cx * cx + cy * cy)), land = smooth(-0.7, -0.15, lo[o + 2]);
  const core = smooth(0, 1, belt) * along * away * land;
  if (core <= 0) return 0;
  const [amp0, crag, crest] = rangeKind(u), amp = amp0 * G_PK;
  const ridge = 1 - Math.abs(nz3(wx, wy, wz, 0.008, s + 64)), c = 1 - Math.abs(nz3(wx, wy, wz, 0.035, s + 65));
  return amp * core * (1 - crest + crest * ridge * ridge * 1.4) + amp * 0.2 * crag * core * (c * c - 0.35);
}
function rangeAt(x: number, y: number, s: number, lo: Float64Array | Float32Array, o: number, wx: number, wy: number): number {
  if (G_MOFF) return 0;
  const u = lo[o + 7], hw = (0.17 + 0.13 * u) * G_MW, belt = 1 - Math.abs(lo[o + 5]) / hw;
  if (belt <= 0) return 0;
  const along = smooth(-0.55 - G_MA, -0.05 - G_MA, lo[o + 6]);
  if (along <= 0) return 0;
  const away = smooth(150, 600, Math.sqrt(x * x + y * y)), land = smooth(-0.7, -0.15, lo[o + 2]);
  const core = smooth(0, 1, belt) * along * away * land;
  if (core <= 0) return 0;
  const [amp0, crag, crest] = rangeKind(u), amp = amp0 * G_PK;
  const ridge = 1 - Math.abs(nz(wx, wy, 0.008, s + 64)), c = 1 - Math.abs(nz(wx, wy, 0.035, s + 65));
  return amp * core * (1 - crest + crest * ridge * ridge * 1.4) + amp * 0.2 * crag * core * (c * c - 0.35);
}

// ---- the giant ---------------------------------------------------------------------------------------------------------------------------

/** One giant mountain a world: its summit stands PEAK_M real metres up (TERRACE_LAYER_M a layer), over a skirt PEAK_R tiles wide that falls as (1 - d/R)^PEAK_P, so the foot is broad and gentle and the top steep. */
export const PEAK_M = 8000, PEAK_R = 600, PEAK_P = 1.8;
/** How far from the middle of the world the giant's summit stands (tiles): the skirt starts well clear of where a world begins. */
const PEAK_AT = [1100, 1500];
/** On a cube planet the giant's distances scale with the planet (they were set for faces of CUBE_N_FIRST tiles), and its height with the layers (LK). */
const peakK = (): number => (GN > 0 ? GN / CUBE_N_FIRST : 1);
interface Peak { x: number; y: number; add: number }
let peakSeed = NaN, peakGN = 0, peakKey = 0, peakNow: Peak = { x: 0, y: 0, add: 0 };
/** Where the giant of a seed stands: of 32 places on two rings round the middle, the highest ground (the most inland), and how many layers are added there for the summit to reach PEAK_M. */
export function peakOf(s: number): Peak {
  if (s === peakSeed && peakGN === GN && peakKey === G_KEY) return peakNow;
  const tmp = new Float64Array(LOW_N); let best = -Infinity, bx = 0, by = 0;
  for (const d of PEAK_AT) for (let k = 0; k < 16; k++) {
    const a = (k + hash01(k, d, s + 91)) / 16 * Math.PI * 2, x = Math.round(Math.cos(a) * d * peakK()), y = Math.round(Math.sin(a) * d * peakK());
    lowAt(x, y, s, tmp, 0); const e = baseRaw(x, y, s, tmp, 0);
    if (e > best) { best = e; bx = x; by = y; }
  }
  const add = ((PEAK_M * G_PK) / TERRACE_LAYER_M) * (GN > 0 ? LK : 1) - best;
  peakSeed = s; peakGN = GN; peakKey = G_KEY; peakNow = { x: bx, y: by, add: G_PK === 1 ? add : Math.max(0, add) };   // (a lower giant is never a pit: the summit stays at least as high as the ground it stands on)
  return peakNow;
}
/** The layers the giant adds at a point (0 beyond its skirt). */
function peakAt(x: number, y: number, s: number): number {
  const p = peakOf(s), dx = x - p.x, dy = y - p.y, R = PEAK_R * peakK();
  if (dx > R || dx < -R || dy > R || dy < -R) return 0;
  const t = Math.sqrt(dx * dx + dy * dy) / R;
  return t >= 1 ? 0 : p.add * Math.pow(1 - t, PEAK_P);
}

/** A hash of two whole numbers, 0..1 (the tile dither of the biome edges). */
const dither = (x: number, y: number): number => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };

/**
 * How moist a terraced world's region is, 0..1 (below 0.2 it is dry country: sand). A few hundredths of dither is mixed in tile by tile, so where one biome gives way to the next the edge is
 * stippled (a mixed band some tiles wide, in pixel art's own way of blending) instead of a smooth line cut through the hills.
 */
export const terraceMoist = (x: number, y: number, seed: number): number => {
  if (GN) {
    pt(x, y); const cap = CN.cap ? 1 : capAt(CX, CY), m = (nz3(PX, PY, PZ, 0.004, (seed ^ 0xd00d) | 0) + 1) / 2;
    return m * (1 - cap) + (dither(CX, CY) - 0.5) * 0.05;   // (a cube-sphere's corner caps are dry, bare ground)
  }
  const m = (nz(x, y, 0.004, (seed ^ 0xd00d) | 0) + 1) / 2;
  return (REAL ? 0.15 + 0.75 * m : m) + (dither(x, y) - 0.5) * 0.05;   // (a real map is the Lake District: wet, never dry country)
};

/** Each shelf is a little wetter or drier than its region says (up to 0.04), by its own layer: where the biome changes it likes to change at a ledge, so the edge follows the lie of the land, in steps, instead of cutting across it. */
const layerMoist = (layer: number): number => (dither(layer, 17.3) - 0.5) * 0.08;

/** A terraced world's biome (index into BIOME_LIST) from a tile's layer and how moist its region is (0..1). */
export function terraceBiome(layer: number, moistRaw: number): number {
  if (layer < 0) return 5;
  if (layer >= bareFrom()) return 3;                 // bare tops
  const moist = moistRaw + layerMoist(layer) + (REAL ? 0 : G_MOIST);
  if (moist < 0.2) return 3;                         // dry country: sand
  if (layer <= 4) return moist > 0.62 ? 2 : 0;       // the low shelves: wet ground or meadows
  if (layer <= 18) return moist > 0.36 ? 1 : 0;      // the hillsides: woods
  return 0;                                          // the high shelves: open, bushes and rocks
}
/** Stepped ground height in tiles for an elevation: a level shelf a layer, whole steps, nothing between; the sea and the lowest shelf are one flat sheet at 0. */
export function terraceH(e: number): number { return e < 1 ? 0 : TERRACE_STEP * Math.floor(e); }
/** The layer (shelf) of an elevation: -1 for the sea. */
export const layerOf = (e: number): number => (e < 0 ? -1 : Math.floor(e));

// ---- the band colours (shared by the maps and the far mesh; the shader has the same ramp) ---------------------------------------------

/**
 * The grass tint's stops: [layer, r, g, b], blended linearly between them (and held past the ends). The one source of the colours: `bandTint` (the maps, the far mesh) reads it,
 * and the shader's ramp is written from it (`bandGlsl`), so the three cannot drift apart. Pale and creamy low down, soft yellow-green in the middle, paler again on the tops, after Godus.
 */
export const BAND_STOPS: readonly (readonly [number, number, number, number])[] = [[0, 1.85, 1.38, 2.2], [6, 1.5, 1.24, 1.7], [15, 1.02, 1.04, 1.0], [27, 1.25, 1.14, 1.35]];
/** Each layer's own hue on top of that ramp: a cycle of six distinct tints (yellow, fresh green, orange, blue-green, lime, plain), so two neighbouring layers never share a colour, whatever the height. */
export const BAND_CYCLE: readonly (readonly [number, number, number])[] = [[1, 1, 1], [1.24, 1.07, 0.70], [0.78, 1.14, 0.90], [1.18, 0.92, 0.78], [0.84, 1.02, 1.24], [1.02, 1.18, 0.76]];
/** Kept for callers that still ask: layers are no longer darkened every other one, the cycle tells them apart. */
export const BAND_ALT = 1;
/** How a layer tints the grass (see BAND_STOPS and BAND_CYCLE). */
export function bandTint(layer: number, cycle = true): [number, number, number] {   // (`cycle` off: the plain height ramp, for the far meshes, whose vertices lie further apart than a layer is wide: each layer's own colour there is only noise that shimmers as the view moves)
  const S = BAND_STOPS, last = S[S.length - 1];
  let r = last[1], g = last[2], b = last[3];
  if (layer <= S[0][0]) { r = S[0][1]; g = S[0][2]; b = S[0][3]; }
  else for (let i = 0; i < S.length - 1; i++) if (layer < S[i + 1][0]) {
    const t = (layer - S[i][0]) / (S[i + 1][0] - S[i][0]);
    r = S[i][1] + (S[i + 1][1] - S[i][1]) * t; g = S[i][2] + (S[i + 1][2] - S[i][2]) * t; b = S[i][3] + (S[i + 1][3] - S[i][3]) * t; break;
  }
  if (!cycle) return [r, g, b];
  const c = BAND_CYCLE[((layer % 6) + 6) % 6];
  return [r * c[0], g * c[1], b * c[2]];
}
/**
 * The look of the terraced world: flat colour by height, after Terraced Terrain Generator's planets (sand, light green, green, brown, grey, white), no texture, no per-layer hue cycle.
 * [first layer, r, g, b]: every layer from that one up to the next stop is that colour (a hard edge, so the zones read as bands of terraces); each layer is a hair lighter or darker than its
 * neighbour (`TTG_ALT`), just enough to tell the shelves apart. The far mesh (`terraceFarMesh`) and the shader (`ttgGlsl`) read the same table.
 */
export const TTG_STOPS: readonly (readonly [number, number, number, number])[] = [
  [0, 0.98, 0.93, 0.62], [2, 0.55, 0.80, 0.28], [6, 0.30, 0.65, 0.17], [12, 0.16, 0.46, 0.14], [19, 0.60, 0.34, 0.14], [30, 0.52, 0.52, 0.54], [45, 0.36, 0.36, 0.40], [60, 0.96, 0.96, 0.98],
];
export const TTG_ALT = 0.035;
/** TTG water: depth below the surface in layers (1 = shore), light cyan to deep blue. */
export const TTG_WATER: readonly (readonly [number, number, number])[] = [[0.38, 0.82, 1.0], [0.26, 0.58, 0.95], [0.20, 0.40, 0.82], [0.15, 0.25, 0.64], [0.11, 0.14, 0.44]];
export function ttgTint(layer: number): [number, number, number] {
  const S = TTG_STOPS; let k = 0;
  for (let i = 0; i < S.length; i++) if (layer >= S[i][0]) k = i;
  const a = 1 + (((layer % 2) + 2) % 2 - 0.5) * 2 * TTG_ALT;
  return [S[k][1] * a, S[k][2] * a, S[k][3] * a];
}
/** The same as GLSL: `vec3 ttgRamp(float lay)` (the layer's colour) and `vec3 ttgWater(float depth)`. */
export function ttgGlsl(): string {
  const f = (v: number) => v.toFixed(4), S = TTG_STOPS;
  let c = `vec3(${f(S[0][1])}, ${f(S[0][2])}, ${f(S[0][3])})`;
  for (let i = 1; i < S.length; i++) c = `(lay >= ${f(S[i][0])} ? vec3(${f(S[i][1])}, ${f(S[i][2])}, ${f(S[i][3])}) : ${c})`;
  const W = TTG_WATER.map((v) => `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`).join(', ');
  return `vec3 ttgZone(float lay) { return ${c}; }\nvec3 ttgRamp(float lay) { lay = floor(lay + 0.5); return ttgZone(lay) * (1.0 + (mod(lay, 2.0) - 0.5) * ${f(2 * TTG_ALT)}); }\nconst vec3 TTG_W[5] = vec3[5](${W});\nvec3 ttgWater(float d) { return TTG_W[int(clamp(floor(d + 0.5) - 1.0, 0.0, 4.0))]; }`;
}
/** The same as a GLSL function `vec3 bandTint(float lay)` (the shader blends two of them along a slope). */
export function bandGlsl(): string {
  const f = (v: number) => v.toFixed(4), S = BAND_STOPS;
  let c = `vec3(${f(S[0][1])}, ${f(S[0][2])}, ${f(S[0][3])})`;
  for (let i = 0; i < S.length - 1; i++) c = `mix(${c}, vec3(${f(S[i + 1][1])}, ${f(S[i + 1][2])}, ${f(S[i + 1][3])}), clamp((lay - ${f(S[i][0])}) / ${f(S[i + 1][0] - S[i][0])}, 0.0, 1.0))`;
  const cyc = BAND_CYCLE.map((v) => `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`).join(', ');
  return `const vec3 BAND_CYC[6] = vec3[6](${cyc});\nvec3 bandRamp(float lay) { return ${c}; }\nvec3 bandCyc(float lay) { return BAND_CYC[int(mod(floor(lay + 0.5), 6.0))]; }\nvec3 bandTint(float lay) { return bandRamp(lay) * bandCyc(lay); }`;
}

// ---- the field: a seed and its cached chunk grids -----------------------------------------------------------------------------------

/** The grid side of a chunk: CHUNK x SUB cells, one more point to close it. */
export const TERRACE_G = CHUNK * TERRACE_SUB + 1;
/** `base`: the natural elevation, kept only for a chunk with water laid over it (then `e` is the field with the water's flat sheets in it). */
interface Grid { e: Float32Array; base?: Float32Array }
const GRID_MAX = 900;
/**
 * The grid is worked out on a margin of GRID_M points round the chunk, so that the elevation can be opened (and closed) with the neighbours' own values at the chunk's border: both
 * chunks work out the same points the same way, and so agree. The margin must reach 2 points for each 5 x 5 filter (4 for the opening alone, 8 with the closing) and be a multiple of COARSE.
 */
/** Fill the little pits too (a closing after the opening)? It costs a wider margin: a grid takes ~1.0 ms instead of ~0.55. */
const FILL_PITS = true;
const COARSE = 4, GRID_M = FILL_PITS ? 8 : 4, GRID_W = TERRACE_G + GRID_M * 2;
/** The coarse lattice for the slow parts of the elevation, in grid points (4 = every 2 tiles); it must divide the grid's side and the margin. */
const LOW_GRID = new Float64Array(((GRID_W - 1) / COARSE + 1) ** 2 * LOW_N), LOW_PT = new Float64Array(LOW_N);
const RAW = new Float32Array(GRID_W * GRID_W), PASS = new Float32Array(GRID_W * GRID_W), PASS2 = new Float32Array(GRID_W * GRID_W);
/** A square min (erode) or max (dilate) filter of half-width 2 (a 5 x 5 window) over a GRID_W square, separably and unrolled; the window is cut short at the edges (the margin keeps that out of the chunk). */
function sweep(src: Float32Array, out: Float32Array, tmp: Float32Array, max: boolean) {
  const n = GRID_W, sg = max ? -1 : 1;   // (min of sg x value: one code for both)
  const f = (a: number, b: number) => (sg * a < sg * b ? a : b);
  for (let j = 0; j < n; j++) {
    const o = j * n;
    for (let i = 0; i < n; i++) tmp[o + i] = f(f(f(src[o + (i < 2 ? 0 : i - 2)], src[o + (i < 1 ? 0 : i - 1)]), f(src[o + i], src[o + (i > n - 2 ? n - 1 : i + 1)])), src[o + (i > n - 3 ? n - 1 : i + 2)]);
  }
  for (let j = 0; j < n; j++) {
    const o = j * n, o1 = (j < 1 ? 0 : j - 1) * n, o2 = (j < 2 ? 0 : j - 2) * n, p1 = (j > n - 2 ? n - 1 : j + 1) * n, p2 = (j > n - 3 ? n - 1 : j + 2) * n;
    for (let i = 0; i < n; i++) out[o + i] = f(f(f(tmp[o2 + i], tmp[o1 + i]), f(tmp[o + i], tmp[p1 + i])), tmp[p2 + i]);
  }
}

/** The key of a tile in the sculpting and the water: on a cube-sphere the key of its canonical tile (a tile just past a cut edge is the neighbour's, whichever side it is asked from). */
const fillKey = (x: number, y: number): number => (GN ? canonTileKey(x, y) : (x + 1048576) * 2097152 + (y + 1048576));
/** The key of a sculpted tile: on a globe, of the tile's canonical place (the same tile whichever lap it is seen on). The water (`fills`) is weather and stays on the unrolled plane. */
const reliefKey = fillKey;
/** The water the weather makes (see `TerraceField.setFill`) is blurred into a smooth field before it shapes the ground: the blur's sigma in tiles, where its edge lies, and how wide the ground eases across it. */
const FILL_SIGMA = 0.5, FILL_RIM = 0.3, FILL_EASE = 0.1;
/** The normal distribution's cumulative function (an Abramowitz and Stegun error function). */
function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Sculpting: how many layers a tile may be raised or lowered from the generated ground, and how many sculpted tiles a world keeps. */
export const RELIEF_MAX = 8, MAX_RELIEF = 20000;
/** How far (tiles) a sculpted tile reaches: the blur's two tiles, plus the chunk's margin and the ring of layers it reads round itself (MARGIN + R in worldgen). */
export const RELIEF_REACH = 7;
/** Sculpted tiles: tile key -> layers added (negative: dug away). A world's game field and maps field share one. */
export type Relief = Map<number, number>;
const RELIEF_UP = new Float64Array(RELIEF_MAX), RELIEF_DOWN = new Float64Array(RELIEF_MAX);

/** A change to a field's water, as a value that can be replayed: tiles are flat [x, y, x, y, ...]. */
/** A chunk's key in the field's chunk tables: on a cube-sphere always the canonical chunk's. */
const chunkKey = (cx: number, cy: number): number => { if (GN) [cx, cy] = canonChunk(cx, cy); return (cx + 32768) * 65536 + (cy + 32768); };
export type FieldOp = { k: 'fill'; tiles: number[]; cls: number | null; top?: number; kind: number };
export class TerraceField {
  readonly seed: number;
  private grids = new Map<number, Grid>();
  private lastKey = NaN; private last: Grid | null = null;
  /** The settings (see `setGenParams`) the cached grids were made under. */
  private gen = G_KEY;
  private readonly max: number;
  /** The player's sculpting, laid over the generated ground in every grid (see `setRelief`). */
  readonly relief: Relief;
  /** Counts every change to the ground the grids are made from (sculpting and water); `adoptGrid` uses it to know a grid made elsewhere is not out of date. */
  epoch = 0;
  private touchedAt = new Map<number, number>();
  private allAt = 0;
  /** Told of every `setFill` (a plain value, replayable on another field of the same seed: the chunk worker keeps its own copy of the ground, see chunkclient.ts). */
  sink: ((op: FieldOp) => void) | null = null;
  /**
   * `max`: how many chunk grids to keep (the game's field keeps GRID_MAX; the maps' own field keeps a few, so reading the explored chunks never pushes out the grids the screen is drawn from).
   * `relief`: the sculpting to share with another field of the same world.
   */
  constructor(seed: number, max = GRID_MAX, relief: Relief = new Map()) { this.seed = seed; this.max = max; this.relief = relief; }

  /**
   * A chunk's grid: the elevation at every 1/SUB tile, TERRACE_G x TERRACE_G (row-major, y down). It is the field's elevation *opened*: eroded and dilated with a 5 x 5 window, which takes
   * off every bump narrower than 5 points (2.5 tiles), then closed (the other way round), which fills the pits as narrow. Without that, wherever the smooth field only just rises over a layer's line it leaves a tiny plateau, a little brown
   * block standing on the shelf; the opening keeps every broad terrace exactly as it was and shaves those tops off (and the tiniest islands and spits of land with them).
   */
  grid(cx: number, cy: number): Grid {
    if (this.gen !== G_KEY) { this.grids.clear(); this.lastKey = NaN; this.gen = G_KEY; }   // (the settings changed under it: another world's ground is not this one's)
    const key = (cx + 32768) * 65536 + (cy + 32768);
    if (key === this.lastKey) return this.last!;
    let g = this.grids.get(key);
    if (!g) {
      const W = GRID_W, M = GRID_M, raw = RAW, x0 = cx * CHUNK - M / TERRACE_SUB, y0 = cy * CHUNK - M / TERRACE_SUB, s = (this.seed ^ 0x7e77ace) | 0;
      const C = COARSE, cn = (W - 1) / C + 1, lo = LOW_GRID, pt = LOW_PT;   // the slow parts on a coarse lattice (every C points), blended to each point
      if (REAL) { for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) raw[j * W + i] = realLand(REAL, x0 + i / TERRACE_SUB, y0 + j / TERRACE_SUB); }   // (a real map: the land read straight off it; its lakes are cut in after the smoothing, below)
      else for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) lowAt(x0 + (i * C) / TERRACE_SUB, y0 + (j * C) / TERRACE_SUB, s, lo, (j * cn + i) * LOW_N);
      if (!REAL) for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const ci = Math.min(cn - 2, Math.floor(i / C)), cj = Math.min(cn - 2, Math.floor(j / C)), tx = i / C - ci, ty = j / C - cj;
        const a = (cj * cn + ci) * LOW_N, b = a + LOW_N, c = a + cn * LOW_N, d = c + LOW_N;
        for (let q = 0; q < LOW_N; q++) pt[q] = (lo[a + q] + (lo[b + q] - lo[a + q]) * tx) * (1 - ty) + (lo[c + q] + (lo[d + q] - lo[c + q]) * tx) * ty;
        raw[j * W + i] = detailAt(x0 + i / TERRACE_SUB, y0 + j / TERRACE_SUB, s, pt, 0);
      }
      if (FILL_PITS) { sweep(raw, PASS2, PASS, true); sweep(PASS2, raw, PASS, false); }   // dilate, then erode: a closing (fills the little pits)
      sweep(raw, PASS2, PASS, false); sweep(PASS2, raw, PASS, true);   // erode, then dilate: an opening (takes off the little bumps); last, so it is the one that is guaranteed: no block narrower than the window is left
      const n = TERRACE_G, e = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) e[j * n + i] = raw[(j + M) * W + i + M];
      if (REAL) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) e[j * n + i] = realLake(REAL, cx * CHUNK + i / TERRACE_SUB, cy * CHUNK + j / TERRACE_SUB, e[j * n + i]);   // (after the opening and closing, which would fill a narrow lake in: the lake's own shape stands)
      if (this.relief.size) this.layRelief(e, cx, cy);   // after the opening, which would shave a lone raised tile off again; before the water, which measures the ground as sculpted
      g = { e };
      if (this.fills.size) this.layFills(g, cx, cy);
      this.grids.set(key, g);
      if (this.grids.size > this.max) this.grids.delete(this.grids.keys().next().value!);
    }
    this.lastKey = key; this.last = g;
    return g;
  }
  // ---- sculpting -----------------------------------------------------------------------------------------------------------------------
  /**
   * The layers sculpting adds at a point. Each level of a tile's change is blurred like the water (sigma half a tile) and counts in full past the same rim, so one raised tile is a round knoll
   * a tile across, a row of them a smooth bank, and a filled area is lifted evenly with rounded edges; the stepped height then makes its edge a wall like any other ledge.
   */
  reliefAt(px: number, py: number): number {
    const tx0 = Math.floor(px) - 2, ty0 = Math.floor(py) - 2, wx: number[] = [], wy: number[] = [];
    for (let k = 0; k < 5; k++) { wx.push(normCdf((tx0 + k + 1 - px) / FILL_SIGMA) - normCdf((tx0 + k - px) / FILL_SIGMA)); wy.push(normCdf((ty0 + k + 1 - py) / FILL_SIGMA) - normCdf((ty0 + k - py) / FILL_SIGMA)); }
    const up = RELIEF_UP.fill(0), down = RELIEF_DOWN.fill(0); let any = false;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      const d = this.relief.get(reliefKey(tx0 + i, ty0 + j)); if (!d) continue;
      const w = wx[i] * wy[j], to = d > 0 ? up : down; any = true;
      for (let k = 0; k < Math.min(RELIEF_MAX, Math.abs(d)); k++) to[k] += w;
    }
    if (!any) return 0;
    const ease = (s: number) => (s <= FILL_RIM - FILL_EASE ? 0 : smooth(0, 1, (s - (FILL_RIM - FILL_EASE)) / (2 * FILL_EASE)));
    let out = 0;
    for (let k = 0; k < RELIEF_MAX; k++) out += ease(up[k]) - ease(down[k]);
    return out;
  }
  private reliefChunks = new Map<number, number>();
  private layRelief(e: Float32Array, cx: number, cy: number) {
    let near = false;   // most chunks have no sculpting anywhere near: skip the 33 x 33 blurs
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const [qx, qy] = canonChunk(cx + dx, cy + dy); if (this.reliefChunks.get((qx + 32768) * 65536 + (qy + 32768))) { near = true; break; } }
    if (!near && this.reliefChunks.size) return;
    const n = TERRACE_G, x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = this.reliefAt(x0 + i / TERRACE_SUB, y0 + j / TERRACE_SUB); if (r) e[j * n + i] += r; }
  }
  /** Count the sculpted tiles per chunk again (after loading, or when another field shares the relief and changed it). */
  private recountRelief() {
    this.reliefChunks.clear();
    for (const k of this.relief.keys()) { const x = Math.floor(k / 2097152) - 1048576, y = (k % 2097152) - 1048576, ck = (Math.floor(x / CHUNK) + 32768) * 65536 + (Math.floor(y / CHUNK) + 32768); this.reliefChunks.set(ck, (this.reliefChunks.get(ck) ?? 0) + 1); }
  }
  /**
   * Raise (by > 0) or lower the ground at these tiles by whole layers, each tile at most RELIEF_MAX from the generated ground. `floor`: a tile is never dug below this layer (the beach,
   * so the sea is not let in). Returns the chunks whose ground changed, as [cx, cy]; their grids are dropped (and noted for `takeDirty`, so the renderer cuts their meshes again).
   */
  setRelief(tiles: readonly (readonly [number, number])[], by: number, floor = 0): [number, number][] {
    const changed: [number, number][] = [];
    for (const [x, y] of tiles) {
      const k = reliefKey(x, y), cur = this.relief.get(k) ?? 0, next = Math.max(-RELIEF_MAX, Math.min(RELIEF_MAX, cur + by));
      if (next === cur || (by < 0 && this.layerAt(x, y) + by < floor)) continue;
      if (next) this.relief.set(k, next); else this.relief.delete(k);
      changed.push([x, y]);
    }
    if (!changed.length) return [];
    this.recountRelief();
    const touched = new Set<number>();
    for (const [x, y] of changed) for (let dy = -RELIEF_REACH; dy <= RELIEF_REACH; dy += RELIEF_REACH) for (let dx = -RELIEF_REACH; dx <= RELIEF_REACH; dx += RELIEF_REACH) touched.add(chunkKey(Math.floor((x + dx) / CHUNK), Math.floor((y + dy) / CHUNK)));
    this.epoch++;
    for (const key of touched) { this.grids.delete(key); this.touchedAt.set(key, this.epoch); this.dirty.add(key); }
    this.lastKey = NaN;
    return [...touched].map(k => [Math.floor(k / 65536) - 32768, (k % 65536) - 32768] as [number, number]);
  }
  /** Forget these chunks' grids (the relief this field shares was changed through another field). */
  dropGrids(chunks: readonly (readonly [number, number])[]) {
    this.recountRelief();
    for (const [cx, cy] of chunks) this.grids.delete((cx + 32768) * 65536 + (cy + 32768));
    this.lastKey = NaN;
  }
  /** The sculpting as [x, y, layers] for the save. */
  reliefList(): [number, number, number][] {
    return [...this.relief].map(([k, d]) => [Math.floor(k / 2097152) - 1048576, (k % 2097152) - 1048576, d]);
  }
  /** Lay saved sculpting over the ground (before any grid is built, as a world opens). */
  loadRelief(list: readonly (readonly [number, number, number])[]) {
    for (const [x, y, d] of list) if (d) this.relief.set(reliefKey(x, y), Math.max(-RELIEF_MAX, Math.min(RELIEF_MAX, d)));
    this.recountRelief();
    this.grids.clear(); this.lastKey = NaN;
    this.epoch++; this.allAt = this.epoch;
  }
  /**
   * Take a grid that was worked out on another field of the same seed (the chunk worker's), so this thread does not work it out again. Only if it has none for the chunk yet, and nothing
   * that goes into a grid (sculpting, water) has changed there since `at`, the `epoch` this field had when the other one was asked: otherwise the grid may be out of date, and is dropped.
   */
  adoptGrid(cx: number, cy: number, e: Float32Array, base: Float32Array | undefined, at: number): boolean {
    const key = (cx + 32768) * 65536 + (cy + 32768);
    if (this.grids.has(key) || e.length !== TERRACE_G * TERRACE_G || !this.untouchedSince(cx, cy, at)) return false;
    this.grids.set(key, base ? { e, base } : { e });
    if (this.grids.size > this.max) this.grids.delete(this.grids.keys().next().value!);
    if (this.touchedAt.size > 8192) { this.touchedAt.clear(); this.allAt = this.epoch; }   // (a long game: forget the old touches, and refuse anything asked before now)
    return true;
  }

  /** Has the ground of this chunk stayed as it was at epoch `at`? (What was worked out elsewhere then still holds.) */
  untouchedSince(cx: number, cy: number, at: number): boolean { return this.allAt <= at && (this.touchedAt.get((cx + 32768) * 65536 + (cy + 32768)) ?? 0) <= at; }

  // ---- water laid over the ground (ponds, tarns) --------------------------------------------------------------------------------------
  /** Tiles with water standing on them: the shelf (layer class) their sheet lies at. A flooded tile is lifted to that shelf, so a pond is a flat sheet. Kept apart from the noise, so the natural ground is still there to ask about. */
  private fills = new Map<number, number>();
  /** The layer of the surface of the water on each filled tile (the shelf beside it): the sheets of water lie up to it, however deep the bed. */
  private tops = new Map<number, number>();
  /** Which filled tiles are a beaver's pond (the water is tinted differently): 1; the rest 0. */
  private kinds = new Map<number, number>();
  private dirty = new Set<number>();
  /** How many filled tiles each chunk holds: a point far from any is quickly known to be dry (`waterTopAt` is asked for every piece of ground the mesh is cut into). */
  private fillChunks = new Map<number, number>();
  private fillsNear(x: number, y: number): boolean {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.fillChunks.get(chunkKey(cx + dx, cy + dy))) return true;
    return false;
  }
  /**
   * The water tiles blurred into one smooth field at a point: `s` is how much of the point's surroundings is water (a gaussian blur of the tiles, sigma half a tile, 0 to 1), and `bed` and `top` are the
   * bed's layer and the surface's layer averaged over the water tiles by the same weights. The rim of the water is where `s` crosses FILL_RIM, so a lone tile is a small round pool, a row of tiles
   * (a beck) one smooth channel, and tiles that touch run together, instead of square pits with straight walls.
   */
  private blurAt(px: number, py: number): { s: number; bed: number; top: number; kind: number } {
    const tx0 = Math.floor(px) - 2, ty0 = Math.floor(py) - 2, wx: number[] = [], wy: number[] = [];
    for (let k = 0; k < 5; k++) { wx.push(normCdf((tx0 + k + 1 - px) / FILL_SIGMA) - normCdf((tx0 + k - px) / FILL_SIGMA)); wy.push(normCdf((ty0 + k + 1 - py) / FILL_SIGMA) - normCdf((ty0 + k - py) / FILL_SIGMA)); }
    let s = 0, bed = 0, top = 0, kind = 0;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      const key = fillKey(tx0 + i, ty0 + j), b = this.fills.get(key); if (b === undefined) continue;
      const w = wx[i] * wy[j]; s += w; bed += w * b; top += w * (this.tops.get(key) ?? b + 1); kind += w * (this.kinds.get(key) ?? 0);
    }
    return s > 0 ? { s, bed: bed / s, top: top / s, kind: kind / s } : { s: 0, bed: 0, top: 0, kind: 0 };
  }
  /** Lay the water over a chunk's grid, keeping the natural elevation in `base`: where the blurred water field is past the rim, the ground eases down to the bed (half a layer above the bed's layer); the whole-layer line, where the mesh becomes a wall, falls on the rim. */
  private layFills(g: Grid, cx: number, cy: number) {
    const x0 = cx * CHUNK, y0 = cy * CHUNK, n = TERRACE_G; let any = false;
    if (g.base) g.e.set(g.base);
    const todo = new Set<number>();
    for (let ty = y0 - 3; ty <= y0 + CHUNK + 2; ty++) for (let tx = x0 - 3; tx <= x0 + CHUNK + 2; tx++) {
      if (!this.fills.has(fillKey(tx, ty))) continue;
      if (!any) { any = true; g.base ??= g.e.slice(); }
      for (let dj = -3; dj <= TERRACE_SUB + 3; dj++) for (let di = -3; di <= TERRACE_SUB + 3; di++) {   // the points within a tile and a half of it
        const i = (tx - x0) * TERRACE_SUB + di, j = (ty - y0) * TERRACE_SUB + dj;
        if (i >= 0 && i < n && j >= 0 && j < n) todo.add(j * n + i);
      }
    }
    for (const k of todo) {
      const i = k % n, j = (k - i) / n, f = this.blurAt(x0 + i / TERRACE_SUB, y0 + j / TERRACE_SUB);
      if (f.s <= FILL_RIM - FILL_EASE) continue;
      const ease = smooth(0, 1, (f.s - (FILL_RIM - FILL_EASE)) / (2 * FILL_EASE)), bed = f.bed + 0.5;
      g.e[k] += (bed - g.e[k]) * ease;
    }
    if (!any && g.base) { g.base = undefined; }
  }
  /**
   * Put water on these tiles at a shelf (a layer class: the sheet lies at that layer's height), or take it off (null). The chunks it touches are patched in place and noted as changed
   * (`takeDirty`), so the renderer builds their meshes again; `heightAt` follows at once.
   */
  setFill(tiles: readonly (readonly [number, number])[], cls: number | null, top?: number, kind = 0) {
    if (this.sink) { const flat: number[] = []; for (const [x, y] of tiles) flat.push(x, y); this.sink({ k: 'fill', tiles: flat, cls, top, kind }); }
    const touched = new Set<number>();
    for (const [x, y] of tiles) {
      const k = fillKey(x, y);
      const ck = chunkKey(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
      if (cls === null) { if (!this.fills.delete(k)) continue; this.tops.delete(k); this.kinds.delete(k); this.fillChunks.set(ck, (this.fillChunks.get(ck) ?? 1) - 1); } else { if (!this.fills.has(k)) this.fillChunks.set(ck, (this.fillChunks.get(ck) ?? 0) + 1); const t = top ?? cls + 1; if (this.fills.get(k) === cls && this.tops.get(k) === t && (this.kinds.get(k) ?? 0) === kind) continue; this.fills.set(k, cls); this.tops.set(k, t); if (kind) this.kinds.set(k, kind); else this.kinds.delete(k); }
      for (let dy = -3; dy <= 3; dy += 3) for (let dx = -3; dx <= 3; dx += 3) touched.add(chunkKey(Math.floor((x + dx) / CHUNK), Math.floor((y + dy) / CHUNK)));   // (the blur reaches two tiles: every chunk within three)
    }
    this.epoch++;
    for (const key of touched) {
      this.touchedAt.set(key, this.epoch);
      this.dirty.add(key);
      const g = this.grids.get(key); if (g) this.layFills(g, Math.floor(key / 65536) - 32768, (key % 65536) - 32768);
    }
    this.lastKey = NaN;
  }
  /** The water now standing, as `fill` operations (one per bed layer, surface and kind) that lay the same water on another field of the same seed. */
  fillOps(): FieldOp[] {
    const groups = new Map<string, number[]>();
    for (const [k, bed] of this.fills) {
      const top = this.tops.get(k), kind = this.kinds.get(k) ?? 0, id = `${bed}|${top ?? ''}|${kind}`;
      let g = groups.get(id); if (!g) groups.set(id, g = []);
      g.push(Math.floor(k / 2097152) - 1048576, (k % 2097152) - 1048576);
    }
    return [...groups].map(([id, tiles]) => { const [bed, top, kind] = id.split('|'); return { k: 'fill' as const, tiles, cls: Number(bed), top: top === '' ? undefined : Number(top), kind: Number(kind) }; });
  }
  /** The chunks whose ground changed under water since the last call, as [cx, cy]. */
  takeDirty(): [number, number][] {
    const out = [...this.dirty].map(k => [Math.floor(k / 65536) - 32768, (k % 65536) - 32768] as [number, number]);
    this.dirty.clear();
    return out;
  }
  /** The layer of the surface of inland water at a point (a lake, a beck, a tarn, a pond: the layer of the shore beside it), or -1 if there is none: where the renderer lays translucent sheets of water, down to the bed. */
  waterTopAt(x: number, y: number): number {
    if (this.fills.size && this.fillsNear(x, y)) { const f = this.blurAt(x, y); if (f.s >= FILL_RIM - 0.03) return Math.round(f.top); }
    return terraceLakeSheetAt(x, y, this.seed);
  }
  /** `waterTopAt`, plus a quarter if the water here is a beaver's pond (for the mesh, which tints those sheets). */
  waterSheetAt(x: number, y: number): number {
    if (this.fills.size && this.fillsNear(x, y)) { const f = this.blurAt(x, y); if (f.s >= FILL_RIM - 0.03) return Math.round(f.top) + (f.kind > 0.5 ? 0.5 : 0); }
    return terraceLakeSheetAt(x, y, this.seed);
  }
  /** The elevation at a tile's centre without any water over it: what a pond measures the ground by. */
  naturalAt(x: number, y: number): number {
    if (GN) [x, y] = canonTile(x, y);
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), g = this.grid(cx, cy), a = g.base ?? g.e;
    return a[((y - cy * CHUNK) * TERRACE_SUB + 1) * TERRACE_G + (x - cx * CHUNK) * TERRACE_SUB + 1];
  }
  /** Is this chunk's grid cached? */
  has(cx: number, cy: number): boolean { return this.grids.has((cx + 32768) * 65536 + (cy + 32768)); }
  /** Build the grids of these chunks that are not cached yet, nearest first as given, for up to `ms`: worked out a little a frame ahead of the plane, so a new chunk's tiles and mesh find their grids (and its neighbours') already there. Returns how many it built. */
  prewarm(list: readonly (readonly [number, number])[], ms: number): number {
    const t0 = performance.now(); let n = 0;
    for (const [cx, cy] of list) { if (performance.now() - t0 >= ms) break; if (this.has(cx, cy)) continue; this.grid(cx, cy); n++; }
    return n;
  }
  /**
   * The elevation at a point: linear in the grid's triangles, each cell cut along its top-left to bottom-right diagonal (the same triangles `terraceChunkMesh` draws, so what you stand on
   * is what you see).
   */
  elevationNear(px: number, py: number): number {
    if (GN) { canonInto(px, py, CN); px = CN.x; py = CN.y; }   // (a cube-sphere: a point past a cut edge is the neighbour's, and the height is the same whichever way the chart turns)
    const gx = px * TERRACE_SUB, gy = py * TERRACE_SUB, ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy;
    const span = CHUNK * TERRACE_SUB, cx = Math.floor(ix / span), cy = Math.floor(iy / span), g = this.grid(cx, cy).e;
    const li = ix - cx * span, lj = iy - cy * span, k = lj * TERRACE_G + li;
    const a = g[k], b = g[k + 1], c = g[k + TERRACE_G], d = g[k + TERRACE_G + 1];
    return tx >= ty ? a + (b - a) * tx + (d - b) * ty : a + (d - c) * tx + (c - a) * ty;
  }
  /**
   * The elevation at a point without ever building a grid (about 8 ms on the page): from a cached one where there is one, otherwise a single sample of the noise, which misses the smoothing
   * and any water or blurred sculpting. For looks and guesses about ground that is not built yet, never for what the plane stands on.
   */
  elevationQuick(px: number, py: number): number {
    const x = px, y = py;
    if (GN) { canonInto(px, py, CN); px = CN.x; py = CN.y; }
    const cx = Math.floor(px / CHUNK), cy = Math.floor(py / CHUNK);
    if (this.has(cx, cy)) return this.elevationNear(x, y);
    const tx = Math.floor(px), ty = Math.floor(py);
    return elevation(px, py, this.seed) + (this.relief.size ? this.relief.get(reliefKey(tx, ty)) ?? 0 : 0);
  }
  quickHeightAt(px: number, py: number): number { return terraceH(this.elevationQuick(px, py)); }
  quickSoftHeightAt(px: number, py: number): number { return Math.max(0, this.elevationQuick(px, py)) * TERRACE_STEP; }
  /** How many times `heightAt` has been called (for the ?perf readout: how hard the hot path is hit). */
  calls = 0;
  /** Ground height in tiles at a point: the stepped height of the elevation there (a wall is a jump, not a slope). */
  heightAt(px: number, py: number): number { this.calls++; return terraceH(this.elevationNear(px, py)); }
  /** The ground without the steps: the elevation read linearly, in tiles (never lower than `heightAt`, at most one step over it). For the camera, which must clear the ground but should not jump a step at every ledge. */
  softHeightAt(px: number, py: number): number { return Math.max(0, this.elevationNear(px, py)) * TERRACE_STEP; }
  /** Elevation at a tile's centre, from the grid (the centre is a grid point). */
  elevationAt(x: number, y: number): number {
    if (GN) [x, y] = canonTile(x, y);
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), g = this.grid(cx, cy).e;
    return g[((y - cy * CHUNK) * TERRACE_SUB + 1) * TERRACE_G + (x - cx * CHUNK) * TERRACE_SUB + 1];
  }
  /** The layer of a tile (-1 = sea). */
  layerAt(x: number, y: number): number { return layerOf(this.elevationAt(x, y)); }
  /** The layer of a tile straight from the noise, nothing cached: for maps that read far more tiles than the game keeps. */
  layerDirect(x: number, y: number): number { return layerOf(elevation(x + 0.5, y + 0.5, this.seed) + (this.relief.size ? this.relief.get(reliefKey(x, y)) ?? 0 : 0)); }   // (the tile's own sculpting, unblurred: near enough for a map)
}

/** Is a tile on a ledge (a neighbour on another layer)? Trees and rocks keep off these: they would hang over the edge. */
export const onLedge = (layer: (x: number, y: number) => number, x: number, y: number): boolean => {
  const l = layer(x, y);
  return layer(x + 1, y) !== l || layer(x - 1, y) !== l || layer(x, y + 1) !== l || layer(x, y - 1) !== l;
};

/** Where a new terraced world starts: the nearest tile (spiralling out from the middle) on a low shelf, away from any ledge. */
export const terraceSpawn = (seed: number): { x: number; y: number } => findTerraceSpawn(seed) ?? { x: 0, y: 0 };
/** `terraceSpawn`, or null when there is no such ground within reach (a world mostly sea: the generator then refuses to make it). */
export function findTerraceSpawn(seed: number): { x: number; y: number } | null {
  const f = new TerraceField(seed), lay = (x: number, y: number) => f.layerDirect(x, y);
  for (let r = 0; r < 4000; r += 4) {
    const n = Math.max(1, Math.floor(r * 0.8));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = Math.round(Math.cos(a) * r), y = Math.round(Math.sin(a) * r), l = lay(x, y);
      if (l >= 2 && l <= 10 && !terraceLakeAt(x + 0.5, y + 0.5, seed) && terraceMoist(x, y, seed) > 0.3 && !onLedge(lay, x, y) && !onLedge(lay, x + 1, y) && !onLedge(lay, x, y + 1) && !onLedge(lay, x - 1, y) && !onLedge(lay, x, y - 1)) return { x, y };
    }
  }
  return null;
}

// ---- the chunk mesh -------------------------------------------------------------------------------------------------------------------

/** How many layers the sea's bed steps down below sea level (the drawn bed only: the ground you walk and fly over is still flat at 0 there). */
export const SEA_DEEP = 4;
/** A mesh's height for an elevation: whole layers, the beach at 0 and the sea's bed stepping down to SEA_DEEP layers below it. */
const meshH = (e: number): number => TERRACE_STEP * Math.max(Math.floor(e), -SEA_DEEP);
/** The depth shade a piece of ground under water carries (1 .. 5 layers down to the surface), kept in the mesh's `sub`. */
const depthOf = (top: number, bed: number): number => Math.max(1, Math.min(5, top - bed));
/** A terraced chunk's ground: positions (z is minus the height, the renderer's axis), unit normals, and triangle indices. */
export interface TerraceMesh { pos: Float32Array; nrm: Float32Array; idx: Uint32Array; sub: Uint8Array; wpos: Float32Array; widx: Uint32Array; wkind: Uint8Array }
/** The most sheets of water stacked over one tile (one a layer from the bed to the surface): each is see-through, so the deeper the bed, the darker the water over it. */
export const WATER_SHEETS_MAX = 5;

/**
 * A chunk's ground as right-angled terraces. The elevation grid is a mesh of triangles over which the elevation is linear, so a contour (where it crosses a whole layer) is a straight
 * cut through a triangle, and the cuts of neighbouring triangles join into the smooth flowing edge of the noise. Each triangle is cut along the contours that cross it into level pieces,
 * every piece at its own layer's height, and a vertical wall is stood on each cut, from the shelf below to the shelf above. A triangle that no contour crosses is just two of the grid's own
 * vertices and a third, shared with the neighbours (the grid's points are the first TERRACE_G^2 vertices), so flat country costs next to nothing. Chunks join without a crack: they cut the
 * same edge of the same two grid points the same way.
 */
/** `waterTop(x, y)` gives the layer of the surface of inland water at a point (-1 for none), plus a quarter if it is a beaver's pond. */
export function terraceChunkMesh(e: Float32Array, cx: number, cy: number, waterTop?: (x: number, y: number) => number, groundAt?: (x: number, y: number) => number): TerraceMesh {
  const G = TERRACE_G, st = 1 / TERRACE_SUB, x0 = cx * CHUNK, y0 = cy * CHUNK;
  let pos = new Float32Array(G * G * 6 + 4096), nrm = new Float32Array(pos.length), sub = new Uint8Array(pos.length / 3), vn = 0;
  let idx = new Uint32Array(G * G * 6 + 4096), tn = 0;
  const vert = (x: number, y: number, h: number, nx: number, ny: number, nz: number, under = 0): number => {
    if ((vn + 1) * 3 > pos.length) { const p = new Float32Array(pos.length * 2), q = new Float32Array(pos.length * 2), u = new Uint8Array(pos.length * 2 / 3); p.set(pos); q.set(nrm); u.set(sub); pos = p; nrm = q; sub = u; }
    sub[vn] = under;
    pos[vn * 3] = x; pos[vn * 3 + 1] = y; pos[vn * 3 + 2] = -h; nrm[vn * 3] = nx; nrm[vn * 3 + 1] = ny; nrm[vn * 3 + 2] = nz;
    return vn++;
  };
  const tri = (a: number, b: number, c: number) => {
    if (tn + 3 > idx.length) { const q = new Uint32Array(idx.length * 2); q.set(idx); idx = q; }
    idx[tn++] = a; idx[tn++] = b; idx[tn++] = c;
  };
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) vert(x0 + i * st, y0 + j * st, meshH(e[j * G + i]), 0, 0, -1);
  // the slope of the elevation at each grid point (central differences, one-sided at the chunk's edge), blended between the points: a wall's two ends take their facing from it, so a run of wall pieces
  // (one for each triangle, each with its own flat gradient) shades as one smooth curved cliff and not as a row of facets with a vertical stripe between them
  const gX = new Float32Array(G * G), gY = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(G - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(G - 1, j + 1);
    gX[j * G + i] = (e[j * G + i1] - e[j * G + i0]) / ((i1 - i0) * st); gY[j * G + i] = (e[j1 * G + i] - e[j0 * G + i]) / ((j1 - j0) * st);
  }
  /** The unit horizontal direction a cliff faces (downhill) at a point, from the blended slope; `fx, fy` when it is flat there. */
  const facing = (x: number, y: number, fx: number, fy: number): [number, number] => {
    const u = Math.max(0, Math.min(G - 1 - 1e-6, (x - x0) / st)), v = Math.max(0, Math.min(G - 1 - 1e-6, (y - y0) / st)), i = Math.floor(u), j = Math.floor(v), tx = u - i, ty = v - j, k = j * G + i;
    const bl = (a: Float32Array) => (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + G] * (1 - tx) + a[k + G + 1] * tx) * ty;
    const sx = -bl(gX), sy = -bl(gY), l = Math.hypot(sx, sy);
    return l < 1e-6 ? [fx, fy] : [sx / l, sy / l];
  };
  // the sheets of inland water (a lake, a beck, a tarn, a pond): over each piece of ground that lies under water (the callback says, at the piece's middle, the layer of the surface there, or -1),
  // a copy at each layer from just over the piece up to the surface, so the water is flush with the ground beside it and, being see-through, shows the bed and the foot of the walls; the more
  // layers (the deeper the bed), the darker it is. The sheets are cut from the same pieces as the ground, so their edge is the smooth curve of the bed's own wall.
  const cls = (v: number) => Math.max(Math.floor(v), -SEA_DEEP);
  const seaV = new Int32Array(G * G).fill(-1);   // (the sea's one sheet shares a vertex at every grid point, so a whole bay costs a thousand vertices a chunk, not thousands)
  const wp: number[] = [], wi: number[] = [], wk: number[] = [];
  let kindNow = 0;   // (what the last sheetTop found: 0 for a lake, a beck, a tarn; 1 for a beaver's pond, which is tinted differently)
  const sheetTop = (pts: number[][]): number => {
    if (!waterTop) return -1;
    let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; }
    const v = waterTop(mx / pts.length, my / pts.length), top = Math.floor(v + 1e-9);
    kindNow = v - top > 0.25 ? 1 : 0;
    return top;
  };
  const ground = groundAt ?? ((x: number, y: number): number => {   // the ground's height at a point, from this chunk's own grid when the caller gave none (clamped to the chunk: beyond it the nearest edge)
    const gx = Math.max(0, Math.min(G - 1 - 1e-6, (x - x0) / st)), gy = Math.max(0, Math.min(G - 1 - 1e-6, (y - y0) / st)), ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy, k = iy * G + ix;
    const ea = e[k], eb = e[k + 1], ec = e[k + G], ed = e[k + G + 1];
    return terraceH(tx >= ty ? ea + (eb - ea) * tx + (ed - eb) * ty : ea + (ed - ec) * tx + (ec - ea) * ty);
  });
  /** The open sides of a sheet: along each edge of a piece of water where the water beside it (or, with none, the ground) lies lower than this surface, a curtain of falling water hangs from the one down to the other, facing outward. It does not depend on a wall standing there: on level ground the water's edge simply ends. */
  const falls = (pts: number[][], top: number) => {
    let cxm = 0, cym = 0; for (const p of pts) { cxm += p[0]; cym += p[1]; } cxm /= pts.length; cym /= pts.length;
    const surf = TERRACE_STEP * top;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k], b = pts[(k + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-4) continue;
      let nx = dy / len, ny = -dx / len; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (nx * (mx - cxm) + ny * (my - cym) < 0) { nx = -nx; ny = -ny; }   // (outward: away from the piece's middle)
      const ox = mx + nx * 0.08, oy = my + ny * 0.08, v = waterTop!(ox, oy), tp = v < 0 ? -1 : Math.floor(v + 1e-9);
      if (tp === top) continue;   // (the same water on the other side: nothing falls)
      const g = ground(ox, oy), low = tp >= 0 && g < TERRACE_STEP * tp - 1e-6 ? TERRACE_STEP * tp : g;
      if (low >= surf - 1e-6) continue;   // (the water beside it is as high, or a bank stands as high: it is held)
      const o = 0.02, ex = dx / len * 0.03, ey = dy / len * 0.03, b0 = wp.length / 3;
      const ax = a[0] - ex + nx * o, ay = a[1] - ey + ny * o, bx = b[0] + ex + nx * o, by = b[1] + ey + ny * o;   // (a hair outward of the edge, and a hair longer at each end, so neighbouring curtains overlap round a bend)
      wp.push(ax, ay, -low, bx, by, -low, bx, by, -surf, ax, ay, -surf);
      const dir = 2 + Math.round((Math.atan2(ny, nx) + Math.PI) / (2 * Math.PI) * 250);   // (kind 2 and up marks a curtain, and says which way it faces in 250 steps of the compass: the renderer draws it only to a viewer in front of it)
      wk.push(dir, dir, dir, dir); wi.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  };
  const sheets = (pts: number[][], bed: number, top: number) => {
    for (let L = top === 0 ? 0 : Math.max(bed + 1, top - WATER_SHEETS_MAX + 1); L <= top; L++) {   // (the sea has one sheet, at sea level: its depth is told by the bed's colour)
      const b = wp.length / 3;
      for (const p of pts) { wp.push(p[0], p[1], -TERRACE_STEP * L); wk.push(kindNow); }
      for (let k = 2; k < pts.length; k++) wi.push(b, b + k - 1, b + k);
    }
    if (waterTop) falls(pts, top);
  };
  // the polygon being cut: x, y, e of each corner (at most 3 + one per cut)
  type P = [number, number, number][];
  const clip = (poly: P, t: number, above: boolean): P => {   // keep the part with e >= t (above) or e < t
    const out: P = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], pin = above ? p[2] >= t : p[2] < t, qin = above ? q[2] >= t : q[2] < t;
      if (pin) out.push(p);
      if (pin !== qin) { const s = (t - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, t]); }
    }
    return out;
  };
  const cut = (x1: number, y1: number, e1: number, x2: number, y2: number, e2: number, x3: number, y3: number, e3: number) => {
    const lo = Math.min(e1, e2, e3), hi = Math.max(e1, e2, e3), tMin = Math.max(Math.floor(lo) + 1, 1 - SEA_DEEP), tMax = Math.floor(hi);
    const det = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
    if (Math.abs(det) < 1e-12) return;
    const gx = ((e2 - e1) * (y3 - y1) - (e3 - e1) * (y2 - y1)) / det, gy = ((e3 - e1) * (x2 - x1) - (e2 - e1) * (x3 - x1)) / det, gl = Math.hypot(gx, gy) || 1;
    const wx = -gx / gl, wy = -gy / gl;   // a wall faces downhill
    const T = tMax - tMin + 1;   // the contours that cross this triangle: tMin .. tMax
    for (let m = 0; m <= T; m++) {   // the pieces: below tMin, between each pair of contours, from tMax up
      let poly: P = [[x1, y1, e1], [x2, y2, e2], [x3, y3, e3]];
      if (m > 0) poly = clip(poly, tMin + m - 1, true);
      if (m < T && poly.length) poly = clip(poly, tMin + m, false);
      if (poly.length < 3) continue;
      let area = 0; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }
      if (Math.abs(area) < 1e-9) continue;
      const h = m === 0 ? meshH(lo) : TERRACE_STEP * (tMin + m - 1), bedL = Math.round(h / TERRACE_STEP), top0 = sheetTop(poly), top = bedL < 0 && top0 < 0 ? 0 : top0, under = top >= 0 && bedL < top ? depthOf(top, bedL) : 0, v0 = vert(poly[0][0], poly[0][1], h, 0, 0, -1, under);
      let prev = vert(poly[1][0], poly[1][1], h, 0, 0, -1, under);
      for (let k = 2; k < poly.length; k++) { const cur = vert(poly[k][0], poly[k][1], h, 0, 0, -1, under); tri(v0, prev, cur); prev = cur; }
      if (under) sheets(poly, bedL, top);
    }
    for (let t = tMin; t <= tMax; t++) {   // a wall on each contour: the two points where it leaves the triangle
      const q: number[] = [], xs = [x1, x2, x3], ys = [y1, y2, y3], es = [e1, e2, e3];
      for (let k = 0; k < 3; k++) {
        const a = k, b = (k + 1) % 3;
        if ((es[a] < t) !== (es[b] < t)) { const s = (t - es[a]) / (es[b] - es[a]); q.push(xs[a] + (xs[b] - xs[a]) * s, ys[a] + (ys[b] - ys[a]) * s); }
      }
      if (q.length < 4 || Math.hypot(q[0] - q[2], q[1] - q[3]) < 1e-6) continue;
      if ((q[3] - q[1]) * wx - (q[2] - q[0]) * wy < 0) q.push(...q.splice(0, 2));   // (its ends in the order that winds it like the shelves, seen from the side it faces: the graphics card can then skip the walls that face away)
      const top = TERRACE_STEP * t, bot = TERRACE_STEP * (t - 1);
      const wv = waterTop ? waterTop((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) : -1, wl = wv < 0 ? (t <= 0 ? 0 : -1) : Math.floor(wv + 1e-9), wd = wl >= t ? depthOf(wl, t - 1) : 0;   // (a wall standing in water, up to its top at the surface or under it, carries the depth of its foot)
      const [n0x, n0y] = facing(q[0], q[1], wx, wy), [n1x, n1y] = facing(q[2], q[3], wx, wy);   // (the same at both ends of every piece that meets there, so the shading runs on across them)
      const a = vert(q[0], q[1], bot, n0x, n0y, 0, wd), b = vert(q[2], q[3], bot, n1x, n1y, 0, wd), c = vert(q[2], q[3], top, n1x, n1y, 0, wd), d = vert(q[0], q[1], top, n0x, n0y, 0, wd);
      tri(a, b, c); tri(a, c, d);
    }
  };
  for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
    const a = j * G + i, b = a + 1, c = a + G, d = c + 1;
    for (let half = 0; half < 2; half++) {   // (a, b, d) and (a, d, c): the triangles `elevationNear` reads
      const p = half === 0 ? [a, b, d] : [a, d, c], e1 = e[p[0]], e2 = e[p[1]], e3 = e[p[2]];
      const xy = (k: number) => [x0 + (k % G) * st, y0 + Math.floor(k / G) * st];
      if (cls(e1) === cls(e2) && cls(e2) === cls(e3)) {
        tri(p[0], p[1], p[2]);
        const bedL = cls(e1);
        if (bedL < 0 && !waterTop || bedL < 0 && sheetTop([xy(p[0]), xy(p[1]), xy(p[2])]) < 0) {   // the open sea: one sheet at sea level over the stepped bed (the bed's depth shades it)
          sub[p[0]] = Math.max(sub[p[0]], depthOf(0, bedL)); sub[p[1]] = Math.max(sub[p[1]], depthOf(0, bedL)); sub[p[2]] = Math.max(sub[p[2]], depthOf(0, bedL));
          for (const q of p) { if (seaV[q] < 0) { seaV[q] = wp.length / 3; wp.push(x0 + (q % G) * st, y0 + Math.floor(q / G) * st, 0); wk.push(0); } wi.push(seaV[q]); }
        } else if (waterTop) { const pts = [xy(p[0]), xy(p[1]), xy(p[2])], top = sheetTop(pts); if (top >= 0 && bedL < top) { const d = depthOf(top, bedL); for (const q of p) sub[q] = Math.max(sub[q], d); sheets(pts, bedL, top); } }
        continue;
      }
      const [xa, ya] = xy(p[0]), [xb, yb] = xy(p[1]), [xc, yc] = xy(p[2]);
      cut(xa, ya, e1, xb, yb, e2, xc, yc, e3);
    }
  }
  return { pos: pos.slice(0, vn * 3), nrm: nrm.slice(0, vn * 3), idx: idx.slice(0, tn), sub: sub.slice(0, vn), wpos: new Float32Array(wp), widx: new Uint32Array(wi), wkind: new Uint8Array(wk) };
}

// ---- far view -------------------------------------------------------------------------------------------------------------------------


export interface TerraceFarMesh { cols: number; rows: number; step: number; cx: number; cy: number; pos: Float32Array; col: Float32Array; idx: Uint32Array; /** (an unstepped level only) per vertex: the height's slope east and south, and its signed height (below 0 at sea), so the shader can work out the ground between the vertices, see `aux` of TerraceFarMesh */ aux?: Float32Array }

/**
 * A coarse mesh for the far view, `step` tiles a vertex, `half` tiles each way from (cx, cy), coloured by band and lit from the north-west. With `stepped` the heights are the
 * terraces' own (`terraceH`), so near hills keep their shelves and ledges and meet the real chunks without a change of shape; without it they are the smooth elevation
 * (past a few hundred tiles the terraces are finer than a vertex). Built a few rows at a time (a generator), so building one never stalls a frame; the last value it yields is the mesh.
 */
export function* terraceFarMesh(seed: number, cx: number, cy: number, stepIn: number, half: number, stepped = false, open = 0, up = 1, inset = 0): Generator<null, TerraceFarMesh, void> {
  const cc = Math.floor((half * 2) / stepIn) + 1, x0 = cx - half, y0 = cy - half;   // (the elevations are sampled `stepIn` apart ...)
  // Cube faces use zero inset. Both neighbours own the edge and must sample it exactly.
  const CX = (d: number) => Math.min(Math.max(x0 + d, x0 + inset), x0 + half * 2 - inset), CY = (d: number) => Math.min(Math.max(y0 + d, y0 + inset), y0 + half * 2 - inset);
  const ec = new Float32Array(cc * cc), lakes = lakeScalesFor(stepIn);
  for (let j = 0; j < cc; j++) {
    for (let i = 0; i < cc; i++) ec[j * cc + i] = elevation(CX(i * stepIn), CY(j * stepIn), seed, lakes);
    if ((j & 1) === 1) yield null;
  }
  // ... and with `up` > 1 the mesh has `up` vertices where they were one, on a smooth (cubic) curve through the samples: the contours, the coasts and the shading come out round, not as the straight edges of a coarse grid
  const cols = up > 1 ? (cc - 1) * up + 1 : cc, rows = cols, n = cols * rows, step = stepIn / (up > 1 ? up : 1);
  const ev = up > 1 ? upsampleCubic(ec, cc, up) : ec;
  if (up > 1) yield null;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const eh = open > 0 ? openGrid(ev, cols, rows, open) : ev;   // (the heights: the elevations with the peaks narrower than a few vertices shaved off, so the far tops are flat shelves, not spikes)
  const H = (i: number, j: number) => { const e = eh[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))]; return e <= 0 ? 0 : stepped ? terraceH(e) : Math.max(0, e - 0.5) * TERRACE_STEP; };   // (smooth ground stands half a layer lower than the elevation: the real chunks' shelves are the elevation rounded down, so on average half a layer below it, and a smooth level at the full elevation would stand over them. The shader still draws the layer lines at the true height)
  const L = [-0.55, -0.55, 0.63];
  // An unstepped level also gives each vertex the slope of the ground and its signed height. The shader lays a plane of that slope through every vertex and blends the three of a triangle, so the height between vertices is a smooth curve: the contour lines, the coasts and the shading come out round at any size of cell, not as the straight edges of the triangles.
  const aux = stepped ? undefined : new Float32Array(n * 3), Hs = (i: number, j: number) => eh[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))] * TERRACE_STEP;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i, e = ev[k], h = H(i, j);
      if (aux) { const i0 = Math.max(0, i - 1), i1 = Math.min(cols - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1); aux[k * 3] = (Hs(i1, j) - Hs(i0, j)) / ((i1 - i0) * step); aux[k * 3 + 1] = (Hs(i, j1) - Hs(i, j0)) / ((j1 - j0) * step); aux[k * 3 + 2] = Hs(i, j); }
      pos[k * 3] = CX(i * step); pos[k * 3 + 1] = CY(j * step); pos[k * 3 + 2] = -h;
      let r: number, g: number, b: number;
      if (aux && e < 0) { r = 1; g = 1; b = 1; }   // (the sea of an unstepped level: the shader draws it where the ground is below 0, so its vertices carry the shore's colour, and the coast is a clean curve, not a blend of blue and sand)
      else if (e < 0 || (lakes > 0 || REAL) && terraceLakeAt(CX(i * step), CY(j * step), seed, lakes)) { r = TTG_WATER[1][0]; g = TTG_WATER[1][1]; b = TTG_WATER[1][2]; }
      else {
        const t = aux ? [1, 1, 1] : ttgTint(Math.floor(e)); r = t[0]; g = t[1]; b = t[2];   // (a smooth level carries only the light: the shader picks the layer's colour per pixel from the height, so the zones' edges are crisp)   // (flat colour by height: no biome, no texture, no per-layer hue)
        const gx = (H(i + 1, j) - H(i - 1, j)) / (2 * step), gy = (H(i, j + 1) - H(i, j - 1)) / (2 * step), nl = Math.hypot(gx, gy, 1);
        const sh = Math.max(0.55, Math.min(1.25, 0.5 + 0.9 * Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / nl)));
        if (!aux) { r *= sh; g *= sh; b *= sh; }   // (a smooth level is lit in the shader: flat tops and a riser at every layer, see the far block there)
      }
      col[k * 3] = Math.min(1, r); col[k * 3 + 1] = Math.min(1, g); col[k * 3 + 2] = Math.min(1, b);
    }
    yield null;   // (a row a slice: the colouring reads the lakes and the moisture, several times the cost of the heights)
  }
  return { cols, rows, step, cx, cy, pos, col, idx: farIndices(cols), aux };
}
/** A square grid of `cc` x `cc` samples made `up` times finer (cubic Catmull-Rom through the samples, along x then along y; each new value is kept within the range of the four samples it comes from, so there is no ringing at a coast or a cliff). */
function upsampleCubic(g: Float32Array, cc: number, up: number): Float32Array {
  const m = (cc - 1) * up + 1, tmp = new Float32Array(m * cc), out = new Float32Array(m * m);
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const v = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const lo = Math.min(p0, p1, p2, p3), hi = Math.max(p0, p1, p2, p3);
    return v < lo ? lo : v > hi ? hi : v;
  };
  for (let j = 0; j < cc; j++) for (let i = 0; i < m; i++) {
    const a = Math.min(cc - 2, Math.floor(i / up)), t = i / up - a, r = j * cc, c = (k: number) => g[r + Math.max(0, Math.min(cc - 1, k))];
    tmp[j * m + i] = t === 0 && i === (cc - 1) * up ? c(cc - 1) : cr(c(a - 1), c(a), c(a + 1), c(a + 2), t);
  }
  for (let j = 0; j < m; j++) {
    const a = Math.min(cc - 2, Math.floor(j / up)), t = j / up - a, c = (k: number) => Math.max(0, Math.min(cc - 1, k)) * m;
    for (let i = 0; i < m; i++) out[j * m + i] = cr(tmp[c(a - 1) + i], tmp[c(a) + i], tmp[c(a + 1) + i], tmp[c(a + 2) + i], t);
  }
  return out;
}
/** A grid opened: eroded then dilated by a square window `r` vertices each way (min, then max), which cuts off every bump narrower than 2r + 1 vertices at the height of what it stands on (and so leaves wider tops as they are). */
function openGrid(g: Float32Array, cols: number, rows: number, r: number): Float32Array {
  const pass = (src: Float32Array, min: boolean): Float32Array => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { let v = src[j * cols + i]; for (let d = Math.max(0, i - r); d <= Math.min(cols - 1, i + r); d++) { const q = src[j * cols + d]; if (min ? q < v : q > v) v = q; } tmp[j * cols + i] = v; }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { let v = tmp[j * cols + i]; for (let d = Math.max(0, j - r); d <= Math.min(rows - 1, j + r); d++) { const q = tmp[d * cols + i]; if (min ? q < v : q > v) v = q; } out[j * cols + i] = v; }
    return out;
  };
  return pass(pass(g, true), false);
}
/** The triangle indices of a cols x cols far mesh: the same for every mesh of that size, so they are made once and shared (the renderer keeps one GPU buffer for them too). */
const IDX_CACHE = new Map<number, Uint32Array>();
/** The triangles of a far level of `cols` x `cols` vertices (one array per size, shared: it depends only on the size). */
export function farIndices(cols: number): Uint32Array {
  let idx = IDX_CACHE.get(cols);
  if (!idx) {
    idx = new Uint32Array((cols - 1) * (cols - 1) * 6);
    for (let j = 0, o = 0; j < cols - 1; j++) for (let i = 0; i < cols - 1; i++, o += 6) { const a = j * cols + i, c = a + cols; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = c + 1; idx[o + 3] = a; idx[o + 4] = c + 1; idx[o + 5] = c; }
    IDX_CACHE.set(cols, idx);
  }
  return idx;
}
/** The far levels for a terraced world: fine, medium, coarse, then two for height (step, half-size in tiles, and how far the eye may move before it is rebuilt). Each is about the same number of vertices: the higher the eye, the coarser and wider the ground, so it costs no more to build. */
export const TERRACE_FAR_LODS = [{ step: 5, half: 1000, moveBy: 200, stepped: true, open: 2, up: 1 }, { step: 12, half: 2400, moveBy: 480, stepped: true, open: 2, up: 1 }, { step: 32, half: 4000, moveBy: 800, stepped: true, open: 1, up: 1 }, { step: 128, half: 12000, moveBy: 2400, stepped: false, open: 0, up: 1 }, { step: 400, half: 40000, moveBy: 8000, stepped: false, open: 0, up: 1 }] as const;
/** The finest far level worth having when the eye is this high (tiles above the ground) or this far from where it will be when a level is rebuilt (the flying speed, tiles a second, times about 25 s): from up there the finer ones are pixels, or the plane is off their edge before they are ready, so they are neither built nor drawn. */
export const FAR_LEVEL_FROM = [0, 500, 1600, 5000, 16000] as const;
export const farLevelFor = (eyeH: number, from: readonly number[] = FAR_LEVEL_FROM) => { let lo = 0; for (let i = 0; i < from.length; i++) if (eyeH >= from[i]) lo = i; return lo; };
/**
 * The seeded hills' far levels: one finer level in front of the others (2 tiles a vertex, 220 each way), which stands in for the real chunks beyond `HILLS_NEAR` tiles of the eye. The real chunks are
 * cut exactly along every contour, and on steep range country that is up to ten thousand triangles a chunk; this level shows the same terraces from two-tile vertices for a few tens of thousands in all.
 * (A real map keeps TERRACE_FAR_LODS and the real chunks out to their old reach.)
 */
export const TERRACE_FAR_LODS_HILLS = [{ step: 2, half: 220, moveBy: 60, stepped: true, open: 1, up: 1 }, { step: 5, half: 1000, moveBy: 200, stepped: false, open: 0, up: 1 }, { step: 12, half: 2400, moveBy: 480, stepped: false, open: 0, up: 1 }, { step: 32, half: 4000, moveBy: 800, stepped: false, open: 0, up: 1 }, TERRACE_FAR_LODS[3], TERRACE_FAR_LODS[4]] as const;   // (past the finest ring, which meets the real chunks, the ground is the smooth elevation, not the stepped one, and the shader works out its shape between the vertices (see `aux` of TerraceFarMesh): round hills, round coasts; the contour lines in the shader still show the layers)
export const FAR_LEVEL_FROM_HILLS = [0, 60, 500, 1600, 5000, 16000] as const;
/** How far (tiles, times the draw distance setting) the real chunks reach in the seeded hills; beyond it the fine far level draws. */
export const HILLS_NEAR = 64;
