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
/** How the plant stands: 0 compact (a tight clump), 1 spread (separate plants well apart), 2 wild (loose and uneven, some plants younger than others). */
export type Variant = 0 | 1 | 2;
export interface PlantShape { stage: Stage; /** stems, fronds or pads, 1 to 6 */ count: number; variant: Variant }
export interface PlantDesign extends PlantShape { species: PlantName; seed: number }
export const PLANT_LIMITS = { count: [1, 6], seed: [1, 99999] } as const;
export const defaultPlant = (species: PlantName, seed = 1): PlantDesign => ({ species, seed, stage: 1, count: 3, variant: 0 });

export function sanitizePlant(v: unknown): PlantDesign {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const species = PLANT_NAMES.includes(o.species as PlantName) ? (o.species as PlantName) : 'reedmace';
  const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);
  return { species, seed: n(o.seed, PLANT_LIMITS.seed[0], PLANT_LIMITS.seed[1], 1), stage: n(o.stage, 0, 2, 1) as Stage, count: n(o.count, PLANT_LIMITS.count[0], PLANT_LIMITS.count[1], 3), variant: n(o.variant, 0, 2, 0) as Variant };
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
  /** which way a part leans as drawn: -1 left, 1 right, 0 upright (its tip, or if it has none the middle of it, against its pivot) */
  lean(name: string) {
    const d = this.data(name), t = d.sockets.tip ? d.sockets.tip[0] : (d.size[0] - 1) / 2, dx = t - d.pivot[0];
    return Math.abs(dx) < 3 ? 0 : dx < 0 ? -1 : 1;
  }
  /** whether to mirror a part so that it leans the way wanted (a coin when either has no lean) */
  flipFor(name: string, want: number, r: R) { const l = this.lean(name); return l === 0 || want === 0 ? chance(r, 0.5) : l !== want; }
  /** the heads that stand so far (their part numbers), which a new one must keep clear of */
  heads: number[] = [];
  mark() { return [this.parts.length, this.misses.length] as const; }
  rewind([parts, misses]: readonly [number, number]) { this.parts.length = parts; this.misses.length = misses; }
  /** the part's picture without the margins it has */
  private core(i: number) { const p = this.parts[i]; return [p.x + 3, p.y + 3, p.x + p.w - 3, p.y + p.h - 3] as const; }
  /** whether any of these heads sits on one that stands already */
  crowded(heads: readonly number[]) {
    return heads.some(h => { const a = this.core(h); return this.heads.some(o => { const c = this.core(o), w = Math.min(a[2], c[2]) - Math.max(a[0], c[0]), v = Math.min(a[3], c[3]) - Math.max(a[1], c[1]); return w > 0 && v > 0 && w * v > 0.12 * Math.min((a[2] - a[0]) * (a[3] - a[1]), (c[2] - c[0]) * (c[3] - c[1])); }); });
  }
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
    bear: [[['tip', ['bud']], ['upper', ['bud'], 0.6]], [['tip', ['bud']], ['upper', ['bell_down']], ['bell_shoulder', ['bell_side', 'bell_down']], ['mid', ['bell_down'], 0.6]], [['tip', ['capsule']], ['upper', ['capsule']], ['mid', ['capsule'], 0.6]]],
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

};

/** One plant of a stand: where it stands, and what it is given. */
interface Slot {
  x: number; y: number;
  /** -1 on the left of the stand, 1 on the right, 0 in the middle (or alone) */
  side: number;
  /** its own stems, fronds or shoots */
  stems: number;
  stage: Stage;
  /** which of the stand it is, left to right */
  k: number;
}

/** How far apart (in pixels) the plants of a stand are, by kind; the big ones (a fern, a bush) need more room. */
const GAP: Partial<Record<PlantName, number>> = { reedmace: 16, yellow_flag_iris: 24, bluebell: 16, oxeye_daisy: 15, ribwort: 24, meadow_buttercup: 18, wood_sorrel: 15, red_clover: 16, cotton_grass: 18, soft_rush: 24, harts_tongue: 34, male_fern: 38, heather: 38, bilberry: 36 };
const BIG: readonly PlantName[] = ['soft_rush', 'harts_tongue', 'male_fern', 'heather', 'bilberry'];

/** Splits the count into plants standing apart: compact (fewer, close), spread (each its own plant, well apart) or wild (loose, uneven, some younger than the rest). Back to front. */
function colony(r: R, species: PlantName, { count, stage, variant }: PlantShape): Slot[] {
  const big = BIG.includes(species);
  const n = big ? (variant === 0 ? 1 : Math.min(3, 1 + Math.ceil(count / 3))) : variant === 0 ? Math.ceil(count / 2) : variant === 1 ? count : Math.max(1, Math.ceil(count * 0.75));
  const gap = (GAP[species] ?? 16) * [0.9, 1.2, 1.05][variant], slots: Slot[] = [];
  for (let k = 0; k < n; k++) {
    const x = Math.round((k - (n - 1) / 2) * gap + (r() - 0.5) * gap * (variant === 0 ? 0.2 : 0.6));
    const y = -Math.floor(r() * (variant === 0 ? 2 : 4)), younger = chance(r, 0.35), up = chance(r, 0.5);
    slots.push({
      x, y, k, side: n === 1 ? 0 : (k - (n - 1) / 2) / ((n - 1) / 2),
      stems: big ? Math.max(1, variant === 0 ? count : Math.round(count * (variant === 1 ? 0.7 : 0.4 + r() * 0.7))) : Math.max(1, Math.floor(count / n) + (k < count % n ? 1 : 0)),
      stage: (variant === 2 && younger ? Math.max(0, Math.min(2, stage + (up ? 1 : -1))) : stage) as Stage,
    });
  }
  return slots.sort((a, b) => a.y - b.y);   // (the ones further back are painted first)
}

/** Tries to put a stem, with what it bears, where its heads do not sit on those of the stems already standing: a crowded try is taken back and the next leans the other way, and in the end the last is kept. `attempt` returns its heads. */
function clear(b: Builder, attempt: (n: number) => number[]) {
  for (let n = 0; n < 5; n++) {
    const mark = b.mark(), heads = attempt(n);
    if (n === 4 || !b.crowded(heads)) { b.heads.push(...heads); return; }
    b.rewind(mark);
  }
}

/** the way the n-th stem of a plant leans: they alternate, and a plant alone at the side of its stand leans outward */
const lean = (r: R, slot: Slot, k: number) => (slot.stems === 1 ? (Math.abs(slot.side) > 0.25 ? Math.sign(slot.side) : chance(r, 0.5) ? -1 : 1) : k % 2 === 0 ? -1 : 1);

/** Builds a plant made of a root, a skirt of leaves and stems bearing flowers. */
function stemmed(b: Builder, r: R, spec: Spec, slot: Slot) {
  const root = b.root(pick(r, spec.root), slot.x, slot.y);
  if (spec.skirt) for (let i = 0; i < spec.skirt.n; i++) {
    const at = spec.skirt.at[i % spec.skirt.at.length], part = pick(r, spec.skirt.parts), want = at === 'left' ? -1 : at === 'right' ? 1 : chance(r, 0.5) ? -1 : 1;
    b.add(part, root, [at, 'mid'], b.flipFor(part, want, r));
  }
  for (let k = 0; k < slot.stems; k++) {
    const dir0 = lean(r, slot, k), shorter = spec.shorter && (k > 0 || slot.k > 0) && chance(r, 0.7);
    clear(b, n => {
      const dir = n % 2 ? -dir0 : dir0, name = spec.shorter && (n >= 1 || shorter) ? pick(r, spec.shorter) : pick(r, spec.stems);
      const s = b.add(name, root, [dir < 0 ? 'left' : 'right', 'mid'], b.flipFor(name, dir, r)), heads: number[] = [];
      if (s < 0) return heads;
      if (spec.side) spec.side.at.forEach((at, i) => { if (chance(r, spec.side!.chance)) b.add(pick(r, spec.side!.parts), s, at, (i + k) % 2 === 1); });
      const bear = (on: number) => {
        for (const [at, parts, probability] of spec.bear[slot.stage]) {
          if (probability !== undefined && !chance(r, probability)) continue;
          const part = pick(r, parts), parent = b.parts[on], isBell = part === 'bell_side' || part === 'bell_down';
          const h = b.add(part, on, at, isBell ? (parent.name === 'stalk_left') !== parent.flip : chance(r, 0.4));
          if (h >= 0) heads.push(h);
        }
      };
      bear(s);
      if (spec.fork && n < 3 && chance(r, spec.fork.chance)) {
        // (what the fork bears must keep clear of what its own stem bears, too)
        const own = heads.length, mark = b.mark();
        b.heads.push(...heads);
        const f = b.add(spec.fork.part, s, spec.fork.at, chance(r, 0.5));
        if (f >= 0) bear(f);
        const forked = heads.slice(own);
        const crowded = b.crowded(forked);
        b.heads.length -= own;
        if (crowded) { b.rewind(mark); heads.length = own; }
      }
      return heads;
    });
  }
}

/** three leaflets on a stalk's tip (they are drawn to stand unflipped) */
function trio(b: Builder, stalk: number, folded: boolean) {
  if (folded) { b.add('leaflet_folded', stalk, 'tip'); return; }
  b.add('leaflet_left', stalk, 'tip'); b.add('leaflet_right', stalk, 'tip'); b.add('leaflet_terminal', stalk, 'tip');
}

function woodSorrel(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('crown', slot.x, slot.y);
  for (let k = 0; k < slot.stems + 1; k++) {
    const name = k % 2 ? 'stalk_tall' : 'stalk_short', s = b.add(name, root, ['left', 'right', 'mid', 'upper'][k % 4], b.flipFor(name, k % 2 ? 1 : -1, r) !== (k % 4 > 1));
    if (s >= 0) trio(b, s, chance(r, 0.15));
  }
  clear(b, n => {
    const heads: number[] = [], fs = b.add('flower_stalk', root, n % 2 ? 'upper' : 'tip', n % 2 === 1);
    if (fs >= 0) { const h = b.add(stage === 0 ? 'bud' : stage === 1 ? 'flower_open' : 'flower_side', fs, 'tip'); if (h >= 0) heads.push(h); }
    return heads;
  });
  if (slot.stems > 1 && chance(r, 0.7)) clear(b, n => { const f2 = b.add('flower_stalk', root, n % 2 ? 'tip' : 'upper', n % 2 === 0), heads: number[] = []; if (f2 >= 0) { const h = b.add(stage === 2 ? 'flower_side' : 'bud', f2, 'tip'); if (h >= 0) heads.push(h); } return heads; });
}

function redClover(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('crown', slot.x, slot.y), leaves = Math.max(1, Math.ceil(slot.stems / 2));
  for (let k = 0; k < leaves; k++) { const s = b.add('stem_short', root, k % 2 ? 'right' : 'left', k % 2 === 0); if (s >= 0) trio(b, s, false); }
  for (let k = 0; k < Math.max(1, slot.stems - leaves + 1); k++) {
    const dir0 = lean(r, slot, k);
    clear(b, n => {
      const dir = n % 2 ? -dir0 : dir0, heads: number[] = [], s = b.add('stem_angled', root, [dir < 0 ? 'left' : 'right', 'tip'], b.flipFor('stem_angled', dir, r));
      if (s < 0) return heads;
      if (chance(r, 0.5)) { const l = b.add('stem_short', s, 'mid', k % 2 === 1); if (l >= 0) trio(b, l, false); }
      if (stage > 0 && chance(r, 0.5)) b.add('bracts', s, 'tip');
      const h = b.add(['head_young', 'head_open', 'head_dry'][stage], s, 'tip'); if (h >= 0) heads.push(h);
      return heads;
    });
  }
}

function softRush(b: Builder, r: R, slot: Slot) {
  // (a tussock: the bowed shoots arch outward at the sides, the tall ones stand up in the middle, short ones low in front)
  const { stage } = slot, root = b.root(chance(r, 0.6) ? 'base_narrow' : 'base_broad', slot.x, slot.y);
  const shoots = 6 + slot.stems * 3;
  for (let i = 0; i < shoots; i++) {
    const outer = i < 4, tall = outer ? (i < 2 ? 'shoot_bowed' : pick(r, ['shoot_bowed', 'shoot_short'])) : pick(r, ['shoot_tall', 'shoot_tall', 'shoot_short', 'shoot_bowed', 'shoot_dry']);
    const at = outer ? (i % 2 === 0 ? 'left' : 'right') : ['mid', 'upper', 'tip', 'base'][i % 4], want = at === 'left' ? -1 : at === 'right' ? 1 : i % 2 ? 1 : -1;
    const s = b.add(tall, root, [at, i % 2 ? 'upper' : 'mid'], b.flipFor(tall, want, r));
    if (s >= 0 && stage > 0 && tall !== 'shoot_dry' && chance(r, 0.6)) b.add(stage === 1 ? 'flowers' : 'seeds', s, 'upper');
  }
}

function frondFern(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root(chance(r, 0.7) ? 'crown_small' : 'crown_broad', slot.x, slot.y), ats = ['left', 'right', 'tip', 'mid', 'base', 'upper'];
  for (let i = 0; i < slot.stems + 2; i++) {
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

function maleFern(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('crown', slot.x, slot.y);
  const spines: [string, string, boolean][] = [['spine_upright', 'tip', false], ['spine_left', 'left', false], ['spine_right', 'right', false], ['spine_upright', 'upper', true], ['spine_left', 'mid', false], ['spine_right', 'mid', false]];
  const grown = stage === 0 ? 1 : Math.min(slot.stems, 6);
  for (let k = 0; k < grown; k++) {
    const [name, at, flip] = spines[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    const first = chance(r, 0.5);
    PINNA_AT.forEach((p, i) => {
      if (stage === 2 ? chance(r, 0.85) : i > 5 || chance(r, 0.95)) b.add(PINNA[Math.max(0, Math.min(7, i + (chance(r, 0.25) ? 1 : chance(r, 0.25) ? -1 : 0)))], s, p, (i % 2 === 0) === first);
    });
    b.add('tip', s, 'tip');
  }
  if (stage === 0) for (let k = 0; k < slot.stems + 1; k++) b.add('fiddlehead', root, ['mid', 'left', 'right', 'tip', 'upper'][k % 5], k % 2 === 1);
}

function heather(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('base', slot.x, slot.y);
  const twigs = (on: number) => {
    ['low', 'mid', 'upper'].forEach((at, i) => {
      const t = b.add('twig_side', on, at, i % 2 === 0);
      if (t < 0) return;
      b.add(chance(r, 0.5) ? 'spray_long' : 'spray_short', t, 'tip', i % 2 === 0);
      if (stage > 0 && chance(r, 0.85)) b.add(stage === 1 ? pick(r, ['flowers_dense', 'flowers_dense', 'flowers_sparse']) : 'flowers_spent', t, 'mid');
    });
  };
  const seq: [string, string, boolean][] = [['branch', 'left', true], ['branch', 'right', false], ['twig_upright', 'tip', false], ['branch', 'mid', true], ['branch', 'upper', false], ['twig_upright', 'left', true]];
  for (let k = 0; k < Math.min(seq.length, slot.stems + 1); k++) {
    const [name, at, flip] = seq[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    twigs(s);
    if (name === 'branch') b.add('tip', s, 'tip');
  }
}

function bilberry(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('base', slot.x, slot.y);
  const seq: [string, string, boolean][] = [['stem_angular', 'left', true], ['stem_fork', 'tip', false], ['stem_angular', 'right', false], ['stem_angular', 'upper', true], ['stem_fork', 'mid', true]];
  for (let k = 0; k < Math.min(seq.length, slot.stems + 1); k++) {
    const [name, at, flip] = seq[k], s = b.add(name, root, at, flip);
    if (s < 0) continue;
    ['mid', 'upper'].forEach((p, i) => {
      const t = b.add('twig', s, p, (i + k) % 2 === 0);
      if (t < 0) return;
      b.add(chance(r, 0.6) ? 'leaf_side' : 'leaf_front', t, 'tip', i % 2 === 0);
      const setsFruit = chance(r, 0.8);
      if (stage === 0 || setsFruit) b.add(['flower', 'berry_green', 'berry_ripe'][stage], t, 'mid');
    });
    b.add('leaf_folded', s, 'tip');
  }
}

function bracken(b: Builder, r: R, { stage, count, variant }: PlantShape) {
  // (a thicket: fronds close together, on stalks of different heights, the shorter ones in front; spread apart, or uneven with some still shoots)
  const fronds = Math.min(count + 1, 6), gap = [17, 36, 28][variant];
  const order = Array.from({ length: fronds }, (_, k) => k);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach((k, n) => {
    const x = Math.round((k - (fronds - 1) / 2) * gap + (r() - 0.5) * gap * (variant === 0 ? 0.3 : 0.6)), short = n > 0 && chance(r, variant === 2 ? 0.7 : 0.5);
    const young = stage === 0 ? n % 3 !== 1 : variant === 2 && n > 0 && chance(r, 0.3);
    const root = b.root(young || short ? 'stalk_emerging' : 'stalk_tall', x, 0, chance(r, 0.5));
    if (young) { b.add('crozier', root, 'tip', chance(r, 0.5)); return; }
    const stalk = b.add('spine_fork', root, 'tip', chance(r, 0.5));
    if (stalk < 0) return;
    // (the pinnae of a side spine: one on each side of it, not one alternate)
    const spine = (side: number) => {
      ['low', 'lower', 'mid', 'waist', 'upper', 'shoulder'].forEach((p, i) => {
        const name = ['pinna_broad', 'pinna_broad', 'pinna_broad', 'pinna_medium', 'pinna_medium', 'pinna_narrow'][i];
        b.add(name, side, p, i % 2 === 1);
        if (chance(r, 0.8)) b.add(i < 3 ? 'pinna_medium' : 'pinna_narrow', side, p, i % 2 === 0);
      });
      b.add('tip', side, 'tip');
    };
    for (const [at, flip] of [['fork_left', true], ['fork_right', false]] as const) { const side = b.add('spine_side', stalk, at, flip); if (side >= 0) spine(side); }
    b.add('pinna_broad', stalk, 'left', true); b.add('pinna_broad', stalk, 'right');
    ['mid', 'upper'].forEach((p, i) => { if (chance(r, 0.7)) b.add('pinna_medium', stalk, p, i % 2 === 0); });
    if (stage === 0 || chance(r, 0.3)) b.add('crozier', root, ['base', 'mid'], chance(r, 0.5));
  });
}

function cottonGrass(b: Builder, r: R, slot: Slot) {
  const { stage } = slot, root = b.root('tuft', slot.x, slot.y);
  ['blade_arch', 'blade_tall', 'blade_short', 'blade_arch'].forEach((blade, i) => b.add(blade, root, ['left', 'right', 'mid', 'base'][i], i === 0));
  for (let k = 0; k < slot.stems; k++) {
    const dir0 = lean(r, slot, k);
    clear(b, n => {
      const dir = n % 2 ? -dir0 : dir0, flip = dir < 0, heads: number[] = [], name = pick(r, ['stalk', 'stalk_lean']);
      const stalk = b.add(name, root, [dir < 0 ? 'left' : 'right', 'tip'], b.flipFor(name, dir, r));
      const fork = stalk < 0 ? -1 : b.add('fork', stalk, 'tip', flip);
      if (fork < 0) return heads;
      const push = (h: number) => { if (h >= 0) heads.push(h); };
      if (stage === 2) { const terminal = b.add('stalklet', fork, 'tip', flip); push(b.add('head_loose', terminal, 'tip', flip)); }
      else push(b.add(stage === 0 ? 'spikelet' : 'head_compact', fork, 'tip', flip));
      const side = b.add('stalklet', fork, 'mid', !flip);
      push(b.add(stage === 0 ? 'spikelet' : 'head_loose', side, 'tip', !flip));
      return heads;
    });
  }
}

function lily(b: Builder, r: R, { stage, count, variant }: PlantShape) {
  const pads: number[] = [], space = [20, 38, 26][variant], jitter = variant === 0 ? 3 : variant === 1 ? 4 : 7;
  for (let k = 0; k < count; k++) {
    const name = stage === 2 ? pick(r, ['pad_worn', 'pad_worn', 'pad_open']) : (stage === 0 || variant === 2) && chance(r, 0.4) ? 'pad_rolled' : pick(r, ['pad_open', 'pad_open', 'pad_worn']);
    const row = Math.floor(k / 3);
    const x = (k % 3) * space + row * Math.round(space / 2) + Math.floor(r() * (jitter * 2 + 1)) - jitter;
    const y = row * (variant === 1 ? 22 : 18) + Math.floor(r() * (jitter * 2 + 1)) - jitter;
    pads.push(b.root(name, x, y, chance(r, 0.5)));
  }
  // (a flower and a bud float on the water too, in front of the pads)
  const flowers = Math.max(1, Math.ceil(count / 2));
  for (let k = 0; k < flowers; k++) {
    const [x, y] = b.foot(pads[Math.min(pads.length - 1, k * 2)]);
    b.root(stage === 0 ? 'bud' : stage === 1 ? pick(r, ['flower_open', 'flower_open', 'flower_half']) : 'flower_half', x + Math.floor(r() * 10) - 3, y - 4 - Math.floor(r() * 5), chance(r, 0.5));
  }
}

/** Plants made of one or more individuals of one build: each gets its place in the stand. */
const stand = (build: (b: Builder, r: R, slot: Slot) => void) => (b: Builder, r: R, shape: PlantShape, species: PlantName) => { for (const slot of colony(r, species, shape)) build(b, r, slot); };
const spec = (name: PlantName) => stand((b, r, slot) => stemmed(b, r, SPECS[name]!, slot));

type Build = (b: Builder, r: R, shape: PlantShape, species: PlantName) => void;
const BUILDERS: Record<PlantName, Build> = {
  reedmace: spec('reedmace'),
  yellow_flag_iris: spec('yellow_flag_iris'),
  white_water_lily: lily,
  soft_rush: stand(softRush),
  harts_tongue: stand(frondFern),
  male_fern: stand(maleFern),
  bluebell: spec('bluebell'),
  wood_sorrel: stand(woodSorrel),
  oxeye_daisy: spec('oxeye_daisy'),
  red_clover: stand(redClover),
  ribwort: spec('ribwort'),
  meadow_buttercup: spec('meadow_buttercup'),
  heather: stand(heather),
  bilberry: stand(bilberry),
  cotton_grass: stand(cottonGrass),
  bracken,
};

/** The plant a seed gives, its parts moved so that the whole fits a canvas of `size` with a small margin all round. */
export function generatePlant(species: PlantName, seed: number, shape: Partial<PlantShape> = {}): Plant {
  const full = sanitizePlant({ ...shape, species, seed });
  species = full.species;
  seed = full.seed;
  const b = new Builder(FLORA[species], species === 'bracken' && full.stage === 2);
  // (each species gets its own stream, so two kinds with the same seed are not alike)
  BUILDERS[species](b, rng(seed * 7919 + PLANT_NAMES.indexOf(species) * 104729 + 17), full, species);
  const x0 = Math.min(...b.parts.map(p => p.x)), y0 = Math.min(...b.parts.map(p => p.y));
  const dx = MARGIN - x0, dy = MARGIN - y0;
  const parts = b.parts.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }));
  return { species, seed, misses: b.misses, size: [Math.max(...parts.map(p => p.x + p.w)) + MARGIN, Math.max(...parts.map(p => p.y + p.h)) + MARGIN], parts };
}
