import { hash01 } from '../domain/worldgen';
import atlas from '../assets/flight-wildlife.json';
import url from '../assets/flight-wildlife.png';
import { sceneryTier } from './flightScenery';
import type { GroundChunk, UV, WorldGL } from './worldgl';

export const wildlifeWidth = atlas.width, wildlifeHeight = atlas.height;
type Species = keyof typeof atlas.clips;
type Frame = { uv: UV; reverse: UV; w: number; h: number; dx: number; dy: number };
const spans: Record<Species, number> = {
  swallow: 0.37, raven: 0.56, goose: 0.72, gull: 0.57, buzzard: 0.71, kestrel: 0.48, owl: 0.57,
  fox: 0.53, hare: 0.38, frog: 0.18,
};
const wings = [0, 1, 2, 1];
const birdOf = ['swallow', 'raven', 'goose', 'kestrel', 'gull', 'buzzard', 'raven'] as const;

export function wildlifePage(x: number, y: number, cell: (x: number, y: number, w: number, h: number) => UV) {
  const clips = {} as Record<Species, Frame[][]>;
  for (const name of Object.keys(atlas.clips) as Species[]) {
    clips[name] = atlas.clips[name].map((frames, tier) => frames.map(([left, top, w, h, ax, ay]) => {
      const uv = cell(x + left, y + top, w, h), unit = 2 ** tier;
      return { uv, reverse: { ...uv, u0: uv.u1, u1: uv.u0 }, w: w * unit, h: h * unit,
        dx: (w / 2 - ax) * unit, dy: (ay - h / 2) * unit };
    }));
  }
  return { x, y, clips, url, ready: false, requested: false, tiers: new WeakMap<Uint32Array, Uint8Array>() };
}

export function birdFor(biome: number, daylight: number, roll: number): Species | undefined {
  if (daylight < 0.3) return biome < 4 && roll < 0.55 ? 'owl' : undefined;
  if (roll < 0.23 && biome !== 4) return 'buzzard';
  return birdOf[biome];
}

// Use a chunk's existing patches as habitat. Paths are absolute functions of simulation
// time, so visibility, chunk eviction and frame rate cannot restart a flock's animation.
export function drawWildlife(view: WorldGL, page: ReturnType<typeof wildlifePage>, chunks: GroundChunk[],
  px: number, py: number, seed: number, time: number, day: number, density: number, scale: number,
  m: ArrayLike<number>, focal: number, birds = true, shown = 1) {
  const R = view.R, U = view.U;
  let budget = Math.ceil(48 * density / 100);
  function draw(species: Species, x: number, y: number, z: number, facing: number, pose: number, tiers: Uint8Array, slot: number, near: number) {
    const depth = m[3] * x + m[7] * y + m[11] * z + m[15];
    const span = spans[species] * scale;
    if (depth <= 0.15 || focal * span < 3 * depth ||
        Math.abs(m[0]*x + m[4]*y + m[8]*z + m[12]) > depth + span * Math.abs(m[0] || 1) * 2 ||
        Math.abs(m[1]*x + m[5]*y + m[9]*z + m[13]) > depth + span * 3) return;
    const fade = Math.min(1, near, (focal * span / depth - 3) / 2) * shown;   // (fills in as it comes into range, or as it grows from 3 to 5 pixels)
    if (fade <= 0) return;
    const k = span / 80;
    const tier = sceneryTier(focal * k / depth, tiers[slot] - 1);
    tiers[slot] = tier + 1;
    const frame = page.clips[species][tier][pose];
    const dx = frame.dx * k * (facing < 0 ? -1 : 1), dy = frame.dy * k;
    const w = frame.w * k / 2, h = frame.h * k / 2;
    view.quad('solid', x + R[0]*dx + U[0]*dy, y + R[1]*dx + U[1]*dy, z + R[2]*dx + U[2]*dy,
      R[0]*w, R[1]*w, R[2]*w, U[0]*h, U[1]*h, U[2]*h, facing < 0 ? frame.reverse : frame.uv, 1, 1, 1, fade);
    budget--;
  }
  for (const { cx, cy, cover, fade = 1 } of chunks) {
    if (!cover || budget <= 0) continue;
    const ox = cx * 16, oy = cy * 16, cx0 = ox + 8, cy0 = oy + 8;
    const d2 = (cx0 - px) ** 2 + (cy0 - py) ** 2;
    if (d2 > 64 ** 2) continue;
    const roll = hash01(cx, cy, seed, 801);
    if (roll >= density / 100) continue;
    const phase = hash01(cx, cy, seed, 802), key = hash01(cx, cy, seed, 803);
    const patch = cover[Math.floor(phase * cover.length)];
    const biome = cover.length ? (patch >>> 8) & 7 : 4;
    let tiers = page.tiers.get(cover);
    if (!tiers) { tiers = new Uint8Array(6); page.tiers.set(cover, tiers); }
    const bird = birds ? birdFor(biome, day, key) : undefined;
    if (bird && hash01(cx, cy, seed, 804) < 0.52) {
      const soaring = bird === 'buzzard' || bird === 'kestrel';
      const count = soaring || bird === 'owl' ? 1 : 2 + Math.floor(key * 4);
      const angle = phase * 2 * Math.PI + time * (soaring ? 0.26 : 0.39 + key * 0.15);
      for (let i = 0; i < count && budget > 0; i++) {
        const a = angle - i * 0.14, r = 5.8 + (i % 2 ? -1 : 1) * i * 0.34;
        const x = cx0 + r * Math.cos(a), y = cy0 + r * Math.sin(a);
        const height = (soaring ? 5 : 1.5) + phase * 3 + Math.sin(a * 2 + i) * 0.35;
        const z = -(view.terrainSoft?.(x, y) ?? view.groundH(x, y)) - height;
        const glide = (time + phase * 10 + i * 0.13) % 5 < (soaring ? 4.25 : 1.2);
        const pose = glide ? 1 : wings[Math.floor(time * (bird === 'swallow' ? 14 : 9) + i * 1.3 + phase * 8) % 4];
        draw(bird, x, y, z, -R[0]*Math.sin(a) + R[1]*Math.cos(a), pose, tiers, i, fade * (64 - Math.sqrt(d2)) / 12);
      }
    }
    if (!cover.length || !budget || d2 > 32 ** 2 || biome > 2) continue;
    const animal = biome === 2 ? 'frog' : biome === 1 || key < 0.28 ? 'fox' : 'hare';
    // Stay within a single worker-approved tile, with a pause at each end of the walk.
    const t = (time * (animal === 'frog' ? 0.38 : 0.26) + phase * 2) % 2;
    const direction = t < 1 ? 1 : -1, progress = Math.min(1, (t % 1) * 1.6);
    const x = ox + (patch & 15) + 0.5 + direction * (progress - 0.5) * 0.68;
    // Walk along the opposite side of the patch from its rock or tuft.
    const y = oy + ((patch >>> 4) & 15) + (((patch >>> 18) & 15) < 8 ? 0.82 : 0.18);
    const steps = Math.max(1, Math.round(0.68 / (spans[animal] * 33.6 / 80)));
    draw(animal, x, y, -view.groundH(x, y), direction * R[0], Math.floor(progress * steps * 8) % 8, tiers, 5, fade * (32 - Math.sqrt(d2)) / 8);
  }
}
