/**
 * Every cloud family as data. Adding a species is a new atlas frame (its `type` names the family) plus, for a new family, one entry here.
 * Ranges are [low, high]; the simulation treats them as soft limits (a smooth ramp over the outer fifth), never hard cut-offs.
 */
export type FamilyId = 'stratus' | 'stratocumulus' | 'cumulus' | 'altocumulus_lenticularis' | 'nimbostratus' | 'cirrus' | 'cirrocumulus' | 'cumulonimbus';
export type Layout = 'single' | 'group' | 'street' | 'bank' | 'broken' | 'overcast' | 'front' | 'storm' | 'cap' | 'mist' | 'sheet';
export type Range = readonly [number, number];
export type Biome = 'meadow' | 'forest' | 'mountain' | 'lake' | 'desert' | 'polar';

export interface FormationKind { layout: Layout; weight: number; /** how many sprites (min, max) */ count: Range; /** the width the group spreads over (m) */ spread: Range; /** a coverage level (0..1) this kind prefers: heavier kinds win when the sky is fuller */ fullness: number }

export interface FamilyDef {
  id: FamilyId;
  /** altitude of the cloud base (m): [low, high] */ altitude: Range;
  /** air temperature (C) it forms in */ temperature: Range;
  /** relative humidity it forms in (0..1) */ humidity: Range;
  /** atmospheric instability (0 stable .. 1 explosive) */ instability: Range;
  /** how strongly a weather front is passing (0..1) */ front: Range;
  /** the wind it needs (m/s); lenticulars need a gale across a ridge */ wind: Range;
  /** the most the sky can hold of it (0..1 of the formation slots filled) */ coverage: Range;
  /** how much of the wind at its altitude moves it (0..1; a lenticular barely moves) */ windInfluence: number;
  /** its own drift on top of the wind (m/s, along the wind) */ drift: number;
  /** life from forming to gone (s of weather time) */ lifetime: Range;
  /** the share of its life spent forming, growing, mature (the rest dissolves) */ phases: readonly [number, number, number];
  /** 0..1 how fast it grows and dissolves (scales the reveal ramps) */ growth: number; dissipation: number;
  /** 0..1 how opaque it is, and how much light passes through it */ density: number; transmission: number;
  /** 0..1 how dark and how wide its ground shadow is */ shadow: number;
  /** 0..1 chance a mature cloud rains, and what falls: 'rain' | 'snow' (cold) | 'none' */ precipitation: number; lightning: number;
  /** needs a ridge upwind (mountain waves) */ needsTerrain?: boolean;
  /** extra weight per biome (default 1) and per season (winter, spring, summer, autumn) */ biomes: Partial<Record<Biome, number>>; seasons: readonly [number, number, number, number];
  /** how big each sprite is drawn relative to native (a whole number: 1 default) and the world width of one native pixel (m) */ pixelMetres: number;
  /** which formations it builds */ kinds: readonly FormationKind[];
}

const K = (layout: Layout, weight: number, count: Range, spread: Range, fullness: number): FormationKind => ({ layout, weight, count, spread, fullness });

export const FAMILIES: Record<FamilyId, FamilyDef> = {
  stratus: {
    id: 'stratus', altitude: [100, 2000], temperature: [-5, 22], humidity: [0.78, 1], instability: [0, 0.3], front: [0, 0.5], wind: [0, 6], coverage: [0.2, 0.9],
    windInfluence: 0.35, drift: 0.2, lifetime: [900, 2400], phases: [0.2, 0.15, 0.4], growth: 0.4, dissipation: 0.5, density: 0.55, transmission: 0.55, shadow: 0.35, precipitation: 0.08, lightning: 0,
    biomes: { lake: 1.8, forest: 1.3, meadow: 1, mountain: 1.2, desert: 0.1 }, seasons: [1.3, 1, 0.6, 1.3], pixelMetres: 14,
    kinds: [K('mist', 3, [4, 8], [3000, 7000], 0.4), K('sheet', 1, [5, 9], [5000, 10000], 0.8)],
  },
  stratocumulus: {
    id: 'stratocumulus', altitude: [500, 2000], temperature: [-2, 26], humidity: [0.55, 0.9], instability: [0.2, 0.55], front: [0, 0.6], wind: [1, 14], coverage: [0.2, 0.85],
    windInfluence: 0.8, drift: 0.5, lifetime: [900, 2100], phases: [0.2, 0.2, 0.4], growth: 0.5, dissipation: 0.5, density: 0.6, transmission: 0.5, shadow: 0.5, precipitation: 0.1, lightning: 0,
    biomes: { lake: 1.3, meadow: 1.1, desert: 0.3 }, seasons: [1.2, 1, 0.8, 1.2], pixelMetres: 14,
    kinds: [K('bank', 3, [5, 9], [4000, 9000], 0.55), K('broken', 3, [6, 12], [6000, 12000], 0.7), K('group', 1.5, [2, 4], [2000, 4000], 0.3)],
  },
  cumulus: {
    id: 'cumulus', altitude: [500, 3000], temperature: [8, 38], humidity: [0.4, 0.8], instability: [0.3, 0.8], front: [0, 0.3], wind: [0, 12], coverage: [0.1, 0.7],
    windInfluence: 0.9, drift: 0.3, lifetime: [600, 1500], phases: [0.25, 0.2, 0.3], growth: 0.7, dissipation: 0.7, density: 0.7, transmission: 0.35, shadow: 0.7, precipitation: 0.05, lightning: 0,
    biomes: { meadow: 1.4, forest: 1.2, desert: 0.6, mountain: 1, lake: 0.8, polar: 0.2 }, seasons: [0.3, 1, 1.5, 0.8], pixelMetres: 12,
    kinds: [K('single', 3, [1, 1], [0, 0], 0.1), K('group', 3, [2, 5], [1500, 4500], 0.3), K('street', 2, [4, 9], [6000, 12000], 0.5)],
  },
  altocumulus_lenticularis: {
    id: 'altocumulus_lenticularis', altitude: [2000, 7000], temperature: [-25, 12], humidity: [0.35, 0.8], instability: [0, 0.45], front: [0, 0.6], wind: [8, 40], coverage: [0.05, 0.4],
    windInfluence: 0.04, drift: 0, lifetime: [1500, 3600], phases: [0.15, 0.1, 0.55], growth: 0.35, dissipation: 0.35, density: 0.65, transmission: 0.4, shadow: 0.4, precipitation: 0, lightning: 0,
    needsTerrain: true, biomes: { mountain: 3, desert: 0.5, lake: 0.5, meadow: 0.1, forest: 0.2 }, seasons: [1.2, 1, 0.7, 1.2], pixelMetres: 20,
    kinds: [K('cap', 1, [2, 4], [1500, 3500], 0.2)],
  },
  nimbostratus: {
    id: 'nimbostratus', altitude: [500, 7000], temperature: [-12, 20], humidity: [0.8, 1], instability: [0.1, 0.5], front: [0.5, 1], wind: [3, 20], coverage: [0.5, 1],
    windInfluence: 0.9, drift: 0.8, lifetime: [1500, 3600], phases: [0.2, 0.15, 0.5], growth: 0.35, dissipation: 0.4, density: 0.95, transmission: 0.12, shadow: 0.9, precipitation: 0.9, lightning: 0.02,
    biomes: { forest: 1.2, lake: 1.2, mountain: 1.3, desert: 0.2 }, seasons: [1.2, 1, 0.7, 1.4], pixelMetres: 20,
    kinds: [K('overcast', 3, [8, 14], [8000, 16000], 0.9), K('front', 2, [6, 12], [10000, 20000], 0.7)],
  },
  cirrus: {
    id: 'cirrus', altitude: [5000, 13000], temperature: [-60, 8], humidity: [0.15, 0.6], instability: [0, 0.5], front: [0, 0.9], wind: [10, 60], coverage: [0.1, 0.9],
    windInfluence: 1, drift: 0.8, lifetime: [1800, 4200], phases: [0.2, 0.2, 0.4], growth: 0.3, dissipation: 0.3, density: 0.3, transmission: 0.85, shadow: 0.1, precipitation: 0, lightning: 0,
    biomes: {}, seasons: [1, 1, 1, 1], pixelMetres: 30,
    kinds: [K('single', 2, [1, 2], [0, 4000], 0.1), K('sheet', 3, [4, 9], [8000, 18000], 0.5), K('front', 1, [6, 12], [10000, 22000], 0.8)],
  },
  cirrocumulus: {
    id: 'cirrocumulus', altitude: [5000, 13000], temperature: [-60, 5], humidity: [0.2, 0.55], instability: [0.1, 0.5], front: [0, 0.5], wind: [3, 35], coverage: [0.05, 0.5],
    windInfluence: 1, drift: 0.5, lifetime: [1500, 3600], phases: [0.2, 0.2, 0.4], growth: 0.3, dissipation: 0.4, density: 0.4, transmission: 0.75, shadow: 0.15, precipitation: 0, lightning: 0,
    biomes: {}, seasons: [1.2, 1, 0.7, 1], pixelMetres: 30,
    kinds: [K('group', 3, [3, 6], [4000, 10000], 0.3), K('sheet', 1, [5, 9], [8000, 14000], 0.5)],
  },
  cumulonimbus: {
    id: 'cumulonimbus', altitude: [500, 16000], temperature: [12, 40], humidity: [0.5, 1], instability: [0.52, 1], front: [0, 0.8], wind: [0, 25], coverage: [0.03, 0.35],
    windInfluence: 0.85, drift: 0.2, lifetime: [1500, 3000], phases: [0.3, 0.2, 0.2], growth: 0.6, dissipation: 0.5, density: 1, transmission: 0.08, shadow: 1, precipitation: 0.95, lightning: 0.6,
    biomes: { meadow: 1.2, forest: 1.2, mountain: 1.1, lake: 0.9, desert: 0.5, polar: 0 }, seasons: [0, 0.6, 1.6, 0.6], pixelMetres: 20,
    kinds: [K('storm', 1, [3, 6], [3000, 7000], 0.7)],
  },
};

export const FAMILY_IDS = Object.keys(FAMILIES) as FamilyId[];

/** The six atmospheric layers, high to low. Parallax and wind factors are the defaults; a scene may override them (see `SceneLayers`). */
export interface LayerDef { id: string; /** the altitude the layer starts at (m) */ from: number; parallax: number; /** the share of the altitude's wind that moves it */ wind: number; /** how much it is tinted towards the haze (0..1) */ haze: number; opacity: number }
export const LAYERS: readonly LayerDef[] = [
  { id: 'high', from: 9000, parallax: 0.05, wind: 1, haze: 0.45, opacity: 0.85 },
  { id: 'cloudlets', from: 6000, parallax: 0.10, wind: 0.9, haze: 0.38, opacity: 0.9 },
  { id: 'middle', from: 3500, parallax: 0.20, wind: 0.8, haze: 0.3, opacity: 0.92 },
  { id: 'storm', from: 2200, parallax: 0.30, wind: 0.7, haze: 0.28, opacity: 0.95 },
  { id: 'low', from: 600, parallax: 0.45, wind: 0.55, haze: 0.15, opacity: 1 },
  { id: 'mist', from: 0, parallax: 0.70, wind: 0.35, haze: 0.05, opacity: 0.8 },
];
/** The layer an altitude falls in (fewer layers at low quality: the nearest remaining one takes it). */
export function layerOf(alt: number, count = LAYERS.length): number {
  let i = 0; while (i < LAYERS.length - 1 && alt < LAYERS[i].from) i++;
  return Math.min(count - 1, Math.floor(i * count / LAYERS.length));
}

/** A soft range membership: 1 inside, falling smoothly to 0 over the outer fifth of the range's width (at least `pad`) either side. */
export function inRange(v: number, r: Range, pad = 0): number {
  const w = Math.max(pad, (r[1] - r[0]) * 0.2), lo = r[0] - w, hi = r[1] + w;
  if (v <= lo || v >= hi) return 0;
  if (v < r[0]) { const t = (v - lo) / w; return t * t * (3 - 2 * t); }
  if (v > r[1]) { const t = (hi - v) / w; return t * t * (3 - 2 * t); }
  return 1;
}
