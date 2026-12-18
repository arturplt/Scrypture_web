/**
 * Formations: the clouds of one place, planned deterministically. A plan is a pure function of (world seed, cell, epoch, slot, family): the same
 * cell always grows the same cloud at the same time, whatever the camera did, whatever the quality, and across a save and a load.
 *
 * A formation is born at `birth`, lives `life` seconds and sits still in the moving air frame (weather.ts). It owns its sprites (`children`),
 * each with a small offset from its centre: layouts build isolated clouds, groups, streets, banks, broken and continuous overcast, fronts,
 * storm cells, mountain caps and valley mist.
 */
import { FAMILIES, FAMILY_IDS, inRange, layerOf, type FamilyDef, type FamilyId, type Layout } from './defs';
import type { CloudManifest } from './atlas';
import { atmosAt, frameShift, newAtmos, windFactor, type Atmos, type Env } from './weather';
import { clamp, hash01, hash32, lerp, makeRng } from './rng';

/** Seconds of weather time in one generation epoch: formations are born once per epoch per slot. */
export const EPOCH = 900;
export const SLOTS = 3;
export const MAX_CHILDREN = 16;
export const MAX_LIFE = 4200;

export interface Child { family: FamilyId; /** index into manifest.frames */ frame: number; dx: number; dy: number; dalt: number; flip: boolean; /** when in the formation's growth it appears (0..1): the first to appear are the last to go */ order: number }
export interface Plan {
  id: number; /** which of the six altitude layers the whole formation lives in */ layer: number; family: FamilyId; layout: Layout; epoch: number; slot: number;
  /** position in the air frame (m) */ fx: number; fy: number; alt: number; birth: number; life: number;
  /** how much of the 3 km wind moves it */ k: number; radius: number; /** width of the whole spread along the wind axis, and its direction */ axis: number;
  /** 0..1 how wet the air was at birth: rainy formations and thick banks */ wet: number; rains: boolean; snows: boolean; lightning: number;
  children: Child[];
}
export type Catalog = Record<FamilyId, number[]>;

/** Which frames of the atlas belong to which family: a new species is just a new frame whose `type` names a family. */
export function buildCatalog(m: CloudManifest): Catalog {
  const c = {} as Catalog;
  for (const id of FAMILY_IDS) c[id] = (m.byType.get(id) ?? []).map(f => f.index);
  return c;
}

export const cellSizeOf = (d: FamilyDef) => clamp(Math.max(...d.kinds.map(k => k.spread[1])) * 1.0, 9000, 24000);

/** How well the air suits a family right now (0..1): a product of soft range memberships, weighted by season and biome. */
export function suitability(def: FamilyDef, a: Atmos, biomeWeight = 1): number {
  const hum = def.id === 'cirrus' || def.id === 'cirrocumulus' ? Math.max(a.humidityHigh, a.humidity * 0.5) : a.humidity;
  const s = inRange(a.temperature, def.temperature, 4) * inRange(hum, def.humidity, 0.05) * inRange(a.instability, def.instability, 0.08) * inRange(a.front, def.front, 0.08) * inRange(a.windSpeed * windFactor(def.altitude[0] + 1000) * 0.5 + a.windSpeed * 0.5, def.wind, 1.5);
  const se = a.season, sw = def.seasons;   // winter, spring, summer, autumn: blended smoothly around the year by `season` (0 winter .. 1 summer)
  const seasonal = se < 0.5 ? lerp(sw[0], (sw[1] + sw[3]) / 2, se * 2) : lerp((sw[1] + sw[3]) / 2, sw[2], (se - 0.5) * 2);
  return s * seasonal * biomeWeight;
}

const A = newAtmos();

/** Plans the formation of (family, cell, epoch, slot), or null when the air that epoch does not suit it. Allocation here is fine: plans are made once and cached. */
export function planFormation(env: Env, cat: Catalog, manifest: CloudManifest, family: FamilyId, cx: number, cy: number, epoch: number, slot: number): Plan | null {
  const def = FAMILIES[family], variants = cat[family];
  if (!variants.length) return null;
  const cell = cellSizeOf(def), seed = env.seed | 0, fi = FAMILY_IDS.indexOf(family);
  const base = hash32(seed + fi * 7919, cx, cy, epoch * 8 + slot), h = (n: number) => hash01(base, n, 0x51ed);
  const birth = (epoch + h(1)) * EPOCH, life = lerp(def.lifetime[0], def.lifetime[1], h(2));
  let fx = (cx + h(3)) * cell, fy = (cy + h(4)) * cell;
  const k = def.windInfluence * windFactor(lerp(def.altitude[0], def.altitude[1], 0.5));
  const sh = frameShift(env, birth, k, SH);
  let wx = fx + sh[0], wy = fy + sh[1];
  const mid = birth + life * 0.5;
  atmosAt(env, mid, wx, wy, A);
  const biome = env.biome?.(wx, wy);
  let suit = suitability(def, A, biome ? (def.biomes[biome] ?? 1) : 1);
  if (def.needsTerrain) {   // stand downwind of the strongest ridge found in this cell
    if (!env.ridge) return null;
    let best = 0, bx = wx, by = wy;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const px = (cx + (i + 0.5) / 4) * cell + sh[0], py = (cy + (j + 0.5) / 4) * cell + sh[1], r = env.ridge(px, py, A.windDir);
      if (r > best) { best = r; bx = px; by = py; }
    }
    if (best < 0.25) return null;
    suit *= best; wx = bx + Math.cos(A.windDir) * 2500; wy = by + Math.sin(A.windDir) * 2500; fx = wx - sh[0]; fy = wy - sh[1];
  }
  const wet = Math.max(A.humidity, A.front);
  if (suit <= 0.001) return null;
  const chance = (env.coverage ?? 1) * Math.pow(suit, 0.7) * lerp(def.coverage[0], def.coverage[1], clamp((wet - 0.3) / 0.6)) * (family === 'cumulonimbus' ? 0.9 : 1);
  if (h(5) >= chance) return null;
  // pick a layout, favouring the ones whose fullness matches how wet it is
  const kinds = def.kinds; let tot = 0; const ws = kinds.map(kd => { const w = kd.weight * (1.2 - Math.abs(kd.fullness - wet)); tot += w; return w; });
  let r = h(6) * tot, ki = 0; while (ki < kinds.length - 1 && r >= ws[ki]) { r -= ws[ki]; ki++; }
  const kind = kinds[ki], rng = makeRng(hash32(base, 0xc10d));
  const n = Math.min(MAX_CHILDREN, Math.round(lerp(kind.count[0], kind.count[1], rng())));
  const spread = lerp(kind.spread[0], kind.spread[1], rng());
  const axis = A.windDir;
  const alt = def.id === 'cumulus' || def.id === 'stratocumulus' ? lerp(def.altitude[0], def.altitude[1], clamp((1 - A.humidity) * 1.4 + rng() * 0.25)) : lerp(def.altitude[0], def.altitude[1], def.id === 'stratus' ? rng() * 0.3 : rng());
  const children = layout(kind.layout, n, spread, axis, variants, manifest, family, cat, rng);
  let radius = 0;
  for (const c of children) radius = Math.max(radius, Math.hypot(c.dx, c.dy) + (manifest.frames[c.frame].w * FAMILIES[c.family].pixelMetres) / 2);
  const cold = A.temperature < 1;
  return {
    id: base | 1, layer: layerOf(alt), family, layout: kind.layout, epoch, slot, fx, fy, alt, birth, life, k, radius, axis, wet,
    rains: def.precipitation > 0 && rng() < def.precipitation * clamp(wet * 1.2) && wet > 0.55, snows: cold, lightning: def.lightning * A.instability, children,
  };
}
const SH: [number, number] = [0, 0];

function layout(kind: Layout, n: number, spread: number, axis: number, variants: number[], m: CloudManifest, family: FamilyId, cat: Catalog, rng: () => number): Child[] {
  const out: Child[] = [], ca = Math.cos(axis), sa = Math.sin(axis);
  const widthOf = (frame: number, fam: FamilyId) => m.frames[frame].w * FAMILIES[fam].pixelMetres;
  let lastVar = -1, prevVar = -1;
  const pick = (vs: number[]) => {   // weighted pick that avoids the two most recent variants while there are others to choose from
    if (vs.length <= 1) return vs[0];
    let v = vs[Math.floor(rng() * vs.length)], tries = 0;
    while ((v === lastVar || (vs.length > 2 && v === prevVar)) && tries++ < 6) v = vs[Math.floor(rng() * vs.length)];
    prevVar = lastVar; lastVar = v; return v;
  };
  const add = (u: number, v: number, dalt: number, fam: FamilyId = family, frame = pick(fam === family ? variants : cat[fam])) => {
    out.push({ family: fam, frame, dx: u * ca - v * sa, dy: u * sa + v * ca, dalt, flip: rng() < 0.5, order: 0 });
  };
  const w0 = widthOf(variants[0], family), free = (u: number, v: number, gap: number) => out.every(c => Math.hypot((c.dx * ca + c.dy * sa) - u, (-c.dx * sa + c.dy * ca) - v) > w0 * gap);
  const scatter = (rx: number, ry: number, gap: number) => {
    for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) { const a = rng() * Math.PI * 2, d = Math.sqrt(rng()); const u = Math.cos(a) * d * rx, v = Math.sin(a) * d * ry; if (free(u, v, gap)) { add(u, v, (rng() - 0.5) * 220); i++; } }
  };
  switch (kind) {
    case 'single': add(0, 0, 0); break;
    case 'group': scatter(spread / 2, spread / 5, 0.55); break;
    case 'street': for (let i = 0; i < n; i++) add(((i + 0.5) / n - 0.5) * spread + (rng() - 0.5) * w0 * 0.3, (rng() - 0.5) * spread * 0.03, (rng() - 0.5) * 80); break;
    case 'bank': case 'sheet': { const rows = n > 6 ? 2 : 1, per = Math.ceil(n / rows); for (let i = 0; i < n; i++) { const row = Math.floor(i / per), col = i % per; add(((col + 0.5) / per - 0.5) * spread + (rng() - 0.5) * w0 * 0.25, (row - (rows - 1) / 2) * w0 * 0.45 + (rng() - 0.5) * 300, (rng() - 0.5) * 160); } break; }
    case 'broken': { const cols = Math.ceil(n * 1.35); let placed = 0; for (let i = 0; i < cols && placed < n; i++) { if (rng() < 0.28) continue; add(((i + 0.5) / cols - 0.5) * spread + (rng() - 0.5) * w0 * 0.3, (rng() - 0.5) * w0 * 0.6, (rng() - 0.5) * 140); placed++; } break; }
    case 'overcast': { const rows = 3, per = Math.ceil(n / rows); for (let i = 0; i < n; i++) { const row = Math.floor(i / per), col = i % per; add(((col + 0.5) / per - 0.5) * spread + (row % 2) * w0 * 0.25, (row - 1) * w0 * 0.3 + (rng() - 0.5) * 200, (rng() - 0.5) * 120 - row * 40); } break; }
    case 'front': for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; add(t * t * spread * 0.4 + (rng() - 0.5) * w0 * 0.3, t * spread, (rng() - 0.5) * 140); } break;
    case 'mist': for (let i = 0; i < n; i++) add(((i + 0.5) / n - 0.5) * spread, (rng() - 0.5) * 800, rng() * 260 - 100); break;
    case 'cap': for (let i = 0; i < n; i++) add((rng() - 0.5) * w0 * 0.2, (rng() - 0.5) * w0 * 0.1, i * (260 + rng() * 140)); break;
    case 'storm': {
      add(0, 0, 0, 'cumulonimbus');
      const lowers = cat.cumulus.length ? 'cumulus' : family;
      for (let i = 1; i < n; i++) { const a = rng() * Math.PI * 2, d = 0.45 + 0.55 * rng(); if (i % 3 === 0 && cat.cumulonimbus.length) add(Math.cos(a) * d * spread * 0.5, Math.sin(a) * d * spread * 0.2, -100 - rng() * 200, 'cumulonimbus'); else add(Math.cos(a) * d * spread * 0.55, Math.sin(a) * d * spread * 0.25, -300 - rng() * 300, lowers); }
      break;
    }
  }
  // the order they appear in: from the centre outwards, with some chance in it; the first to appear are the last to go
  const ranked = out.map((c, i) => ({ i, d: Math.hypot(c.dx, c.dy) + rng() * w0 * 0.6 })).sort((a, b) => a.d - b.d);
  ranked.forEach((r, rank) => { out[r.i].order = out.length > 1 ? 0.04 + 0.9 * (rank / (out.length - 1)) : 0.04; });
  return out;
}
