/** Small wild plants put together from the flora kit's parts: each part's pivot goes on a named socket of its parent (see PIXEL_RULES in the kit). Same seed, same plant. */
import { rng } from '../trees/generate';
import raw from './flora.json';

export interface PlantPartData { file: string; size: [number, number]; pivot: [number, number]; sockets: Record<string, [number, number]> }
export interface PlantSpeciesData { parts: Record<string, PlantPartData>; commonName: string; scientificName: string }
export const FLORA = raw.species as unknown as Record<string, PlantSpeciesData>;

export const PLANT_NAMES = ['reedmace', 'yellow_flag_iris', 'white_water_lily', 'soft_rush', 'harts_tongue', 'male_fern', 'bluebell', 'wood_sorrel', 'oxeye_daisy', 'red_clover', 'ribwort', 'meadow_buttercup', 'heather', 'bilberry', 'cotton_grass', 'bracken'] as const;
export type PlantName = (typeof PLANT_NAMES)[number];

/** How far through its season a plant is: 0 young (shoots, buds), 1 in its prime (flowers, fruit), 2 late (seed, spent, bracken in autumn colour). */
export type Stage = 0 | 1 | 2;
export interface PlantShape { stage: Stage; /** stems, fronds or pads, 1 to 6 */ count: number }
export interface PlantDesign extends PlantShape { species: PlantName; seed: number }
export const PLANT_LIMITS = { count: [1, 6], seed: [1, 99999] } as const;
export const defaultPlant = (species: PlantName, seed = 1): PlantDesign => ({ species, seed, stage: 1, count: 3 });

export function sanitizePlant(v: unknown): PlantDesign {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const species = PLANT_NAMES.includes(o.species as PlantName) ? (o.species as PlantName) : 'reedmace';
  const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);
  return { species, seed: n(o.seed, PLANT_LIMITS.seed[0], PLANT_LIMITS.seed[1], 1), stage: n(o.stage, 0, 2, 1) as Stage, count: n(o.count, PLANT_LIMITS.count[0], PLANT_LIMITS.count[1], 3) };
}

export interface PlantPart { /** the picture, under /assets/flora */ file: string; name: string; x: number; y: number; w: number; h: number; flip: boolean; parent: number }
/** Parts are listed back to front; a parent always comes before its children. */
export interface Plant { species: PlantName; seed: number; size: [number, number]; parts: PlantPart[]; /** parts a recipe could not hang (see Builder) */ misses: string[] }

const MARGIN = 2;

class Builder {
  parts: PlantPart[] = [];
  /** the sockets asked for that a part does not have (a recipe's mistake: none is expected) */
  misses: string[] = [];
  constructor(readonly sp: PlantSpeciesData, readonly autumn: boolean) {}
  private data(name: string) { const d = this.sp.parts[name]; if (!d) throw new Error(`no part ${name}`); return d; }
  private file(name: string) { const f = this.data(name).file; return this.autumn ? f.replace(/^(\w+)\//, '$1/autumn/') : f; }
  /** where a socket of an already placed part is in the plant */
  socket(i: number, name: string): [number, number] | undefined {
    const p = this.parts[i], s = this.data(p.name).sockets[name];
    return s ? [p.x + (p.flip ? p.w - 1 - s[0] : s[0]), p.y + s[1]] : undefined;
  }
  private place(name: string, at: [number, number], flip: boolean, parent: number) {
    const d = this.data(name), [w, h] = d.size, px = flip ? w - 1 - d.pivot[0] : d.pivot[0];
    this.parts.push({ file: this.file(name), name, x: at[0] - px, y: at[1] - d.pivot[1], w, h, flip, parent });
    return this.parts.length - 1;
  }
  /** a part standing on the ground at `x` (its pivot on the ground line y = 0) */
  root(name: string, x = 0, y = 0, flip = false) { return this.place(name, [x, y], flip, -1); }
  /** hangs a part from a socket of `parent` (the first of the names it has); -1 when it has none of them */
  add(name: string, parent: number, socket: string | readonly string[], flip = false) {
    for (const s of typeof socket === 'string' ? [socket] : socket) { const at = this.socket(parent, s); if (at) return this.place(name, at, flip, parent); }
    this.misses.push(`${name} on ${this.parts[parent].name}.${String(socket)}`);
    return -1;
  }
  /** a picture over another, the same origin and flip (a fern's spore stripes) */
  overlay(name: string, over: number) { const o = this.parts[over]; return this.place(name, this.socketOfPivot(over), o.flip, over); }
  private socketOfPivot(i: number): [number, number] { const p = this.parts[i], d = this.data(p.name); return [p.x + (p.flip ? p.w - 1 - d.pivot[0] : d.pivot[0]), p.y + d.pivot[1]]; }
  /** where a part's pivot (its foot) stands */
  foot(i: number) { return this.socketOfPivot(i); }
}

type R = () => number;
const pick = <T,>(r: R, a: readonly T[]) => a[Math.floor(r() * a.length)];
const chance = (r: R, p: number) => r() < p;

/** What is built on a plant of one kind: stems standing on the root, the leaves behind them, and what each stem bears by stage. */
interface Spec {
  root: readonly string[];
  /** leaves round the root, drawn first: part choices, the root sockets, how many */
  skirt?: { parts: readonly string[]; at: readonly string[]; n: number };
  stems: readonly string[];
  /** shorter stems the later ones may be, so the flowers are not all at one height */
  shorter?: readonly string[];
  stemAt: readonly string[];
  /** small leaves up a stem */
  side?: { parts: readonly string[]; at: readonly string[]; chance: number };
  /** what a stem bears, by stage: [socket, part choices, chance] */
  bear: readonly [readonly (readonly [string | readonly string[], readonly string[], number?])[], readonly (readonly [string | readonly string[], readonly string[], number?])[], readonly (readonly [string | readonly string[], readonly string[], number?])[]];
  /** a branch off a stem that bears the same */
  fork?: { part: string; at: readonly string[]; chance: number };
}

const SPECS: Partial<Record<PlantName, Spec>> = {
  reedmace: {
    root: ['base'], skirt: { parts: ['leaf_arch', 'leaf_tall', 'leaf_short'], at: ['left', 'right', 'mid', 'base'], n: 4 },
    stems: ['stalk', 'stalk_lean'], stemAt: ['left', 'right', 'mid', 'base'],
    bear: [[['tip', ['spike_young']]], [['tip', ['spike_mature']]], [['tip', ['spike_split', 'spike_mature']]]],
  },
  yellow_flag_iris: {
    root: ['base'], skirt: { parts: ['leaf_arch', 'leaf_tall', 'leaf_short'], at: ['left', 'right', 'mid', 'base'], n: 4 },
    stems: ['stem'], shorter: ['fork'], stemAt: ['left', 'right', 'mid'],
    bear: [[['tip', ['bud']]], [['tip', ['flower_front', 'flower_side']]], [['tip', ['pod_green', 'pod_split']]]],
    fork: { part: 'fork', at: ['upper'], chance: 0.7 },
  },
  bluebell: {
    root: ['base'], skirt: { parts: ['leaf_arch', 'leaf_upright', 'leaf_folded'], at: ['left', 'right', 'mid'], n: 3 },
    stems: ['stalk_left', 'stalk_right'], stemAt: ['left', 'right', 'mid'],
    bear: [[['tip', ['bud']], ['upper', ['bud'], 0.6]], [['tip', ['bud']], ['upper', ['bell_down']], [['shoulder', 'mid'], ['bell_side', 'bell_down']], ['mid', ['bell_down'], 0.6]], [['tip', ['capsule']], ['upper', ['capsule']], ['mid', ['capsule'], 0.6]]],
  },
  oxeye_daisy: {
    root: ['rosette'], skirt: { parts: ['leaf_basal'], at: ['base', 'left', 'right'], n: 3 },
    stems: ['stem', 'stem_lean'], stemAt: ['tip', 'upper', 'mid'],
    side: { parts: ['leaf_upper'], at: ['mid', 'upper'], chance: 0.8 },
    bear: [[['tip', ['bud']]], [['tip', ['flower_front', 'flower_tilt']]], [['tip', ['spent_head']]]],
  },
  ribwort: {
    root: ['rosette'], skirt: { parts: ['leaf_arch', 'leaf_upright', 'leaf_low'], at: ['left', 'right', 'mid', 'base'], n: 4 },
    stems: ['stalk_short', 'stalk_tall', 'stalk_lean'], stemAt: ['left', 'right', 'tip'],
    bear: [[['tip', ['spike_young']]], [['tip', ['spike_flowering']]], [['tip', ['spike_dry']]]],
  },
  meadow_buttercup: {
    root: ['crown'], skirt: { parts: ['leaf_basal'], at: ['base', 'left', 'right'], n: 3 },
    stems: ['stem'], shorter: ['fork'], stemAt: ['tip', 'upper', 'mid'],
    side: { parts: ['leaf_upper'], at: ['mid', 'upper'], chance: 0.8 },
    bear: [[['tip', ['bud']]], [['tip', ['flower_front']]], [['tip', ['seed_head']]]],
    fork: { part: 'fork', at: ['upper'], chance: 0.8 },
  },
  cotton_grass: {
    root: ['tuft'], skirt: { parts: ['blade_arch', 'blade_tall', 'blade_short'], at: ['left', 'right', 'mid', 'base'], n: 4 },
    stems: ['stalk', 'stalk_lean'], stemAt: ['left', 'right', 'tip'],
    bear: [[['tip', ['spikelet']]], [['tip', ['head_compact', 'head_loose']]], [['tip', ['head_loose']]]],
  },
};

/** Builds the plants made of a root, a skirt of leaves and stems bearing flowers. */
function stemmed(b: Builder, r: R, spec: Spec, shape: PlantShape) {
  const root = b.root(pick(r, spec.root));
  if (spec.skirt) for (let i = 0; i < spec.skirt.n; i++) b.add(pick(r, spec.skirt.parts), root, [spec.skirt.at[i % spec.skirt.at.length], 'mid'], i % 2 === 0 ? chance(r, 0.5) : i % 4 === 1);
  for (let k = 0; k < shape.count; k++) {
    const flip = k % 2 === 1 ? chance(r, 0.7) : chance(r, 0.3), s = b.add(k > 0 && spec.shorter && chance(r, 0.7) ? pick(r, spec.shorter) : pick(r, spec.stems), root, [spec.stemAt[k % spec.stemAt.length], 'mid'], flip);
    if (s < 0) continue;
    if (spec.side) spec.side.at.forEach((at, i) => { if (chance(r, spec.side!.chance)) b.add(pick(r, spec.side!.parts), s, at, (i + k) % 2 === 1); });
    const bear = (on: number) => { for (const [at, parts, p] of spec.bear[shape.stage]) if (p === undefined || chance(r, p)) b.add(pick(r, parts), on, at, chance(r, 0.4)); };
    bear(s);
    if (spec.fork && chance(r, spec.fork.chance)) { const f = b.add(spec.fork.part, s, spec.fork.at, chance(r, 0.5)); if (f >= 0) bear(f); }
  }
}

/** three leaflets on a stalk's tip (they are drawn to stand unflipped) */
function trio(b: Builder, r: R, stalk: number, folded: boolean) {
  if (folded) { b.add('leaflet_folded', stalk, 'tip'); return; }
  b.add('leaflet_left', stalk, 'tip'); b.add('leaflet_right', stalk, 'tip'); b.add('leaflet_terminal', stalk, 'tip');
  void r;
}

function woodSorrel(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root('crown');
  for (let k = 0; k < count + 1; k++) {
    const s = b.add(k % 2 ? 'stalk_tall' : 'stalk_short', root, ['left', 'right', 'mid', 'upper'][k % 4], k % 2 === 0 ? chance(r, 0.5) : false);
    if (s >= 0) trio(b, r, s, chance(r, 0.15));
  }
  const fs = b.add('flower_stalk', root, 'tip');
  if (fs >= 0) b.add(stage === 0 ? 'bud' : stage === 1 ? 'flower_open' : 'flower_side', fs, 'tip');
  if (count > 2 && chance(r, 0.7)) { const f2 = b.add('flower_stalk', root, 'upper', true); if (f2 >= 0) b.add(stage === 2 ? 'flower_side' : 'bud', f2, 'tip'); }
}

function redClover(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root('crown');
  const leaves = Math.max(1, Math.ceil(count / 2));
  for (let k = 0; k < leaves; k++) { const s = b.add('stem_short', root, k % 2 ? 'right' : 'left', k % 2 === 0); if (s >= 0) trio(b, r, s, false); }
  for (let k = 0; k < Math.max(1, count - leaves + 1); k++) {
    const s = b.add('stem_angled', root, k === 0 ? 'right' : k === 1 ? 'tip' : 'upper', k === 2);
    if (s < 0) continue;
    if (chance(r, 0.5)) { const l = b.add('stem_short', s, 'mid', k % 2 === 1); if (l >= 0) trio(b, r, l, false); }
    if (stage > 0 && chance(r, 0.5)) b.add('bracts', s, 'tip');
    b.add(['head_young', 'head_open', 'head_dry'][stage], s, 'tip');
  }
}

function softRush(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root(chance(r, 0.6) ? 'base_narrow' : 'base_broad');
  const shoots = 3 + count * 2, ats = ['left', 'right', 'mid', 'base', 'tip'];
  for (let i = 0; i < shoots; i++) {
    const tall = pick(r, ['shoot_short', 'shoot_bowed', 'shoot_bowed', 'shoot_tall', 'shoot_tall', 'shoot_dry']), s = b.add(tall, root, [ats[i % ats.length], i % 2 ? 'upper' : 'mid'], i % 2 === 0 ? chance(r, 0.4) : chance(r, 0.7));
    if (s >= 0 && stage > 0 && tall !== 'shoot_dry' && chance(r, 0.6)) b.add(stage === 1 ? 'flowers' : 'seeds', s, 'upper');
  }
}

function frondFern(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root(chance(r, 0.7) ? 'crown_small' : 'crown_broad'), ats = ['left', 'right', 'tip', 'mid', 'base', 'upper'];
  for (let i = 0; i < count + 2; i++) {
    const at = ats[i % ats.length], left = at === 'left', right = at === 'right', s = b.add('stalk', root, left ? ['left', 'upper'] : right ? ['right', 'mid'] : at === 'base' ? ['base', 'mid'] : at, right || (!left && chance(r, 0.5)));
    if (s < 0) continue;
    const under = stage === 2 ? chance(r, 0.6) : stage === 1 && chance(r, 0.2);
    const name = stage === 0 ? pick(r, ['frond_curled', 'frond_curled', 'frond_upright']) : under ? 'frond_underside' : left ? 'frond_left' : right ? 'frond_right' : pick(r, ['frond_upright', 'frond_low', 'frond_curled', 'frond_upright']);
    const f = b.add(name, s, 'tip', under ? chance(r, 0.5) : false);
    if (f >= 0 && under) b.overlay('spore_stripes', f);
  }
}

const PINNA = ['pinna_broad', 'pinna_broad', 'pinna_broad', 'pinna_broad', 'pinna_medium', 'pinna_medium', 'pinna_narrow', 'pinna_narrow'];
const PINNA_AT = ['low', 'lower', 'mid', 'waist', 'upper', 'shoulder', 'high', 'near_tip'];

function maleFern(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root('crown');
  const spines: [string, string, boolean][] = [['spine_upright', 'tip', false], ['spine_left', 'left', false], ['spine_right', 'right', false], ['spine_upright', 'upper', true], ['spine_left', 'mid', false], ['spine_right', 'mid', false]];
  const grown = stage === 0 ? 1 : count;
  for (let k = 0; k < grown; k++) {
    const [name, at, flip] = spines[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    const first = chance(r, 0.5);
    PINNA_AT.forEach((p, i) => {
      if (stage === 2 ? chance(r, 0.85) : i > 5 || chance(r, 0.95)) b.add(PINNA[Math.max(0, Math.min(7, i + (chance(r, 0.25) ? 1 : chance(r, 0.25) ? -1 : 0)))], s, p, (i % 2 === 0) === first);
    });
    b.add('tip', s, 'tip');
  }
  if (stage === 0) for (let k = 0; k < count + 1; k++) b.add('fiddlehead', root, ['mid', 'left', 'right', 'tip', 'upper'][k % 5], k % 2 === 1);
}

function heather(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root('base');
  const twigs = (on: number) => {
    ['low', 'mid', 'upper'].forEach((at, i) => {
      const t = b.add('twig_side', on, at, i % 2 === 0);
      if (t < 0) return;
      b.add(chance(r, 0.5) ? 'spray_long' : 'spray_short', t, 'tip', i % 2 === 0);
      if (stage > 0 && chance(r, 0.85)) b.add(stage === 1 ? pick(r, ['flowers_dense', 'flowers_dense', 'flowers_sparse']) : 'flowers_spent', t, 'mid');
    });
  };
  const seq: [string, string, boolean][] = [['branch', 'left', true], ['branch', 'right', false], ['twig_upright', 'tip', false], ['branch', 'mid', true], ['branch', 'upper', false], ['twig_upright', 'left', true]];
  for (let k = 0; k < Math.min(seq.length, count + 1); k++) {
    const [name, at, flip] = seq[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    twigs(s);
    if (name === 'branch') b.add('tip', s, 'tip');
  }
}

function bilberry(b: Builder, r: R, { stage, count }: PlantShape) {
  const root = b.root('base');
  const seq: [string, string, boolean][] = [['stem_angular', 'left', true], ['stem_fork', 'tip', false], ['stem_angular', 'right', false], ['stem_angular', 'upper', true], ['stem_fork', 'mid', true]];
  for (let k = 0; k < Math.min(seq.length, count + 1); k++) {
    const [name, at, flip] = seq[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    ['mid', 'upper'].forEach((p, i) => {
      const t = b.add('twig', s, p, (i + k) % 2 === 0);
      if (t < 0) return;
      b.add(chance(r, 0.6) ? 'leaf_side' : 'leaf_front', t, 'tip', i % 2 === 0);
      if (stage === 0) b.add('flower', t, 'mid');
      else if (chance(r, 0.8)) b.add(stage === 1 ? 'berry_green' : 'berry_ripe', t, 'mid');
    });
    b.add('leaf_folded', s, 'tip');
  }
}

function bracken(b: Builder, r: R, { stage, count }: PlantShape) {
  for (let k = 0; k < Math.min(count, 4); k++) {
    const x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 26, y = k === 0 ? 0 : (k % 2 ? -2 : 2), young = stage === 0 && k !== 1;
    const root = b.root(young ? 'stalk_emerging' : 'stalk_tall', x, y, k % 2 === 1);
    if (young) { b.add('crozier', root, 'tip', k % 2 === 0); continue; }
    const fork = b.add('spine_fork', root, 'tip', false);
    if (fork < 0) continue;
    for (const [at, flip] of [['fork_left', true], ['fork_right', false]] as const) {
      const side = b.add('spine_side', fork, at, flip);
      if (side < 0) continue;
      ['low', 'lower', 'mid', 'waist', 'upper', 'shoulder'].forEach((p, i) => b.add(['pinna_broad', 'pinna_broad', 'pinna_medium', 'pinna_medium', 'pinna_narrow', 'pinna_narrow'][i], side, p, i % 2 === 1));
      b.add('tip', side, 'tip');
    }
    b.add('pinna_broad', fork, 'left', true); b.add('pinna_broad', fork, 'right');
    if (stage === 0 || chance(r, 0.3)) b.add('crozier', root, 'base', chance(r, 0.5));
  }
}

function lily(b: Builder, r: R, { stage, count }: PlantShape) {
  const pads: number[] = [];
  const n = Math.min(count, 4);
  for (let k = 0; k < n; k++) {
    const name = stage === 2 ? pick(r, ['pad_worn', 'pad_worn', 'pad_open']) : stage === 0 && chance(r, 0.4) ? 'pad_rolled' : pick(r, ['pad_open', 'pad_open', 'pad_worn']);
    pads.push(b.root(name, k * 20 + Math.floor(r() * 6) - 3, Math.floor(r() * 5) - 2, chance(r, 0.5)));
  }
  // (a flower and a bud float on the water too, in front of the pads)
  const flowers = Math.max(1, Math.ceil(n / 2));
  for (let k = 0; k < flowers; k++) {
    const [x, y] = b.foot(pads[k % pads.length]);
    b.root(stage === 0 ? 'bud' : stage === 1 ? pick(r, ['flower_open', 'flower_open', 'flower_half']) : 'flower_half', x + Math.floor(r() * 10) - 3, y - 4 - Math.floor(r() * 5), chance(r, 0.5));
  }
}

const BUILDERS: Record<PlantName, (b: Builder, r: R, shape: PlantShape) => void> = {
  reedmace: (b, r, s) => stemmed(b, r, SPECS.reedmace!, s),
  yellow_flag_iris: (b, r, s) => stemmed(b, r, SPECS.yellow_flag_iris!, s),
  white_water_lily: lily,
  soft_rush: softRush,
  harts_tongue: frondFern,
  male_fern: maleFern,
  bluebell: (b, r, s) => stemmed(b, r, SPECS.bluebell!, s),
  wood_sorrel: woodSorrel,
  oxeye_daisy: (b, r, s) => stemmed(b, r, SPECS.oxeye_daisy!, s),
  red_clover: redClover,
  ribwort: (b, r, s) => stemmed(b, r, SPECS.ribwort!, s),
  meadow_buttercup: (b, r, s) => stemmed(b, r, SPECS.meadow_buttercup!, s),
  heather,
  bilberry,
  cotton_grass: (b, r, s) => stemmed(b, r, SPECS.cotton_grass!, s),
  bracken,
};

/** The plant a seed gives, its parts moved so that the whole fits a canvas of `size` with a small margin all round. */
export function generatePlant(species: PlantName, seed: number, shape: Partial<PlantShape> = {}): Plant {
  const full: PlantShape = { stage: shape.stage ?? 1, count: Math.min(PLANT_LIMITS.count[1], Math.max(PLANT_LIMITS.count[0], Math.round(shape.count ?? 3))) };
  const b = new Builder(FLORA[species], species === 'bracken' && full.stage === 2);
  // (each species gets its own stream, so two kinds with the same seed are not alike)
  BUILDERS[species](b, rng(seed * 7919 + PLANT_NAMES.indexOf(species) * 104729 + 17), full);
  const x0 = Math.min(...b.parts.map(p => p.x)), y0 = Math.min(...b.parts.map(p => p.y));
  const dx = MARGIN - x0, dy = MARGIN - y0;
  const parts = b.parts.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }));
  return { species, seed, misses: b.misses, size: [Math.max(...parts.map(p => p.x + p.w)) + MARGIN, Math.max(...parts.map(p => p.y + p.h)) + MARGIN], parts };
}
