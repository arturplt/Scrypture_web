/**
 * What in the Pen is solid, and how much ground each thing takes up (domain/penBlocks.ts): trees by their trunks, houses, rocks and furniture by what
 * of their picture touches the ground. Grass, flowers and other small plants, snowdrifts, rugs, things hung on a wall and the animals are walked through.
 */
import { type Block, seaBeside, shuts } from '../domain/penBlocks';
import type { CatalogEntry } from '../domain/catalog';
import type { TreeDesign } from '../domain/trees/design';
import { BACK, JETTY, SEA } from '../domain/penMeadow';
import { CHUNK, wrapChunk, type Chunk } from '../domain/penWorld';
import { type Built, type Furnishing, REGION_PW } from '../domain/valley';
import { OAK } from '../domain/trees/oakParts';
import { SPECIES } from '../domain/trees/species';
import { OAK_H, OAK_W } from './penTrees';
import { ROW_FEET } from './penSurface';
import type { ValleyPainter } from './penValley';

/** a thing's foot, in its picture's own pixels: the stretches of it that touch the ground, the line they end on, and how tall it is above that */
export interface Foot { runs: [number, number][]; base: number; tall: number }
/** how many rows from its lowest one count as touching the ground; the widest gap in its foot that nobody fits through */
const TOUCH = 5, GAP = 22;
/** the foot of a picture (its pixels, RGBA); null: it is empty */
export function footOf(a: Uint8ClampedArray, w: number, h: number): Foot | null {
  const solid = (x: number, y: number) => a[(y * w + x) * 4 + 3] > 127;
  let top = -1, base = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { if (top < 0) top = y; base = y; break; }
  if (base < 0) return null;
  const runs: [number, number][] = [];
  for (let x = 0; x < w; x++) for (let y = Math.max(0, base - TOUCH); y <= base; y++) if (solid(x, y)) {
    const last = runs[runs.length - 1];
    if (last && x - last[1] <= GAP) last[1] = x; else runs.push([x, x]);
    break;
  }
  return { runs, base, tall: base - top + 1 };
}

/** what is flat on the floor, or only a picture of light, weather or something fallen */
const SOFT = /\b(snowdrift|rug|carpet|mat|floor|leaves|petal|puddle|splash|ripple|rain|raindrop|glow|beam|pulse|smoke|mist|spark|track|marking|patch|impact|dust|pool)(e?s)?\b/i;
/** What of a thing is in the way: all of its foot, only its trunk, or nothing. `indoors`: potted plants too. */
export function kindOf(e: Pick<CatalogEntry, 'category' | 'shelf' | 'name' | 'type' | 'mat'>, indoors = false): 'foot' | 'trunk' | null {
  if (SOFT.test(e.name) || e.type === 'snowdrift' || e.shelf === 'studiov2' || e.category === 'friends') return null;
  if (e.category === 'trees' || e.type === 'cactus') return 'trunk';
  if (e.category === 'plants') return indoors ? 'foot' : null;
  if (e.mat === 'magic' && e.shelf === 'world') return null;
  return 'foot';
}

/** shorter than this it is stepped over; up to `LOW` a jump clears it */
const STEP = 12, LOW = 26;
/** The ground a thing takes up, its picture's left edge being at `x` and its top at `y` (on the ground's own scale). */
export function blocksOf(f: Foot, kind: 'foot' | 'trunk', x: number, y: number, w: number, pivot: number, flip = false): Block[] {
  if (f.tall < STEP) return [];
  const y1 = y + f.base, low = f.tall <= LOW || undefined;
  let runs = f.runs;
  if (kind === 'trunk') {   // (its roots spread, and a willow's twigs reach the ground: the trunk is where it stands)
    const at = runs.find(([a, b]) => pivot >= a - 4 && pivot <= b + 4) ?? [pivot, pivot], half = Math.min(12, Math.max(5, (at[1] - at[0]) / 2)), mid = Math.min(Math.max(pivot, at[0] + half), Math.max(at[0] + half, at[1] - half));
    runs = [[mid - half, mid + half]];
  }
  return runs.filter(([a, b]) => b - a >= 2).map(([a, b]) => {
    const deep = Math.min(14, Math.max(5, (b - a) * .3));
    return { x0: x + (flip ? w - 1 - b : a), x1: x + (flip ? w - 1 - a : b), y0: y1 - deep, y1, low };
  });
}

export interface Outdoors { left: number; w: number; built: readonly Built[]; trees: readonly TreeDesign[]; /** the valley's cottages are shown */ buildings: boolean; /** the Start Here sign stands in the pen */ sign: boolean; chunk(id: number): Chunk }
const FARM = ['cottage', 'barn', 'shed'];
/** flat things a room can have (NativePen's FLAT) */
export const FLAT = new Set(['w-HOM-069', 'w-HOM-070', 'w-HOM-151', 'w-HOM-193']);

export function createSolids(painter: ValleyPainter, image: (url: string) => HTMLImageElement | null) {
  const feet = new Map<string, Foot | null>();
  let missing = false, had: readonly Block[] = [], key = '', built: unknown, trees: unknown, tries = 0;
  let pen: HTMLCanvasElement | null = null;
  /** measured once for each picture */
  const measure = (id: string, img: HTMLImageElement | null, rect?: readonly number[]) => {
    const known = feet.get(id);
    if (known !== undefined) return known;
    if (!img) { missing = true; return null; }
    const [x, y, w, h] = rect ?? [0, 0, img.naturalWidth, img.naturalHeight];
    let f: Foot | null = null;
    try {
      pen ??= document.createElement('canvas');
      pen.width = w; pen.height = h;
      const g = pen.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, x, y, w, h, 0, 0, w, h);
      f = footOf(g.getImageData(0, 0, w, h).data, w, h);
    } catch { /* (its pixels cannot be read: it is walked through) */ }
    feet.set(id, f);
    return f;
  };
  /** a catalog thing standing at x, y */
  const thing = (out: Block[], id: string, x: number, y: number, flip = false, indoors = false) => {
    const e = painter.catalog?.byId.get(id), kind = e && !FLAT.has(id) && kindOf(e, indoors);
    if (!e || !kind) return;
    const f = measure(id, painter.page(e), e.rect), [, , w] = e.rect, [px, py] = e.pivot;
    if (f) out.push(...blocksOf(f, kind, x - (flip ? w - 1 - px : px), y - py, w, px, flip));
  };
  /** a house or a cave's mouth: solid all along, since its door is gone through with E or a tap */
  const front = (out: Block[], f: Foot | null, x: number, y: number) => {
    if (f?.runs.length) { const y1 = y + f.base; out.push({ x0: x + f.runs[0][0], x1: x + f.runs[f.runs.length - 1][1], y0: y1 - 14, y1 }); }
  };
  /** the same list as before, unless something about it has changed (`k`, or pictures still coming in) */
  const kept = (k: string, a: unknown, b: unknown, make: (out: Block[]) => void) => {
    if (k === key && a === built && b === trees && !(missing && ++tries > 30)) return had;
    key = k; built = a; trees = b; missing = false; tries = 0;
    const out: Block[] = [];
    make(out);
    return had = out;
  };
  return {
    /** around the view, and a chunk past each edge of it: `x` is the world's */
    outdoors({ left, w, built, trees, buildings, sign, chunk }: Outdoors) {
      const from = Math.floor(left / 64) * 64 - CHUNK, to = from + w + CHUNK * 2 + 64;
      return kept(['out', from, w, painter.ready, buildings, sign].join(), built, trees, (out) => {
        if (!painter.catalog || !painter.layout) missing = true;
        const mid = (from + to) / 2 / CHUNK;
        if (painter.catalog) for (let row = 0; row < ROW_FEET.length; row++) for (const t of painter.things(row, mid, (to - from) / 2 / CHUNK, built)) {
          thing(out, t.entry, Math.round(t.x * CHUNK), BACK + ROW_FEET[row] - Math.round((1 - Math.min(1, t.depth * ROW_FEET.length - row)) * 6), t.flip);   // (as penValley.row stands it)
        }
        for (let n = Math.floor(from / CHUNK); n <= Math.floor(to / CHUNK); n++) {
          const id = wrapChunk(n), region = Math.floor(id / REGION_PW), x = n * CHUNK, c = chunk(id);
          let tree: Block | undefined;
          if (region >= 5 && region <= 9 && (id % 2 === 1 || region === 6) && trees.length) {   // (the pen's own trees: penSurface.ts)
            const sp = SPECIES[trees[Math.floor(id / 2) % trees.length].species] ?? OAK, tx = x + 114 - Math.floor(OAK_W / 2) + Math.floor((OAK_W - sp.canvas[0]) / 2) + sp.ground[0], y1 = BACK - 34 - OAK_H + sp.ground[1];
            out.push(tree = { x0: tx - 9, x1: tx + 9, y0: y1 - 7, y1 });
          }
          if (!c.building || (!buildings && FARM.includes(c.building))) continue;
          const n0 = out.length, dx = x + c.door, farm = FARM.includes(c.building);
          if (c.building === 'oak' || c.building === 'lodge') {
            const e = painter.catalog?.byId.get('t-' + c.building);
            if (e) front(out, measure(e.id, painter.page(e), e.rect), dx - e.pivot[0], BACK - 21 - e.pivot[1]);
          } else {
            const url = '/assets/entrances/' + (farm ? 'cottage' : c.building) + '_albedo.png';
            front(out, measure(url, image(url)), dx - 48, BACK - 115);
          }
          const house = out[n0];
          if (house && tree && tree.x0 < house.x1 && tree.x1 > house.x0) house.y0 = Math.min(house.y0, tree.y0);   // (a tree right behind it: no corner between them to be caught in)
          for (const [id, at] of c.building === 'barn' ? [['w-HOM-194', -52], ['w-HOM-176', 54]] as const : c.building === 'shed' ? [['w-HOM-114', -52], ['w-HOM-097', 54]] as const : []) thing(out, id, dx + at, BACK + 2);
        }
        if (sign) for (let k = Math.floor(from / CHUNK / 3); k <= Math.ceil(to / CHUNK / 3); k++) {
          const url = '/assets/raw/starthere.png', f = measure(url, image(url)), x = Math.round((.46 + 3 * k) * CHUNK);
          if (f) out.push(...blocksOf(f, 'foot', x - 45, BACK - 12 - 84, 90, 45));
        }
        // at sea there is only the jetty to walk on, all the way along (one stretch of water, however many pieces it is drawn in)
        const atSea = (n: number) => SEA.includes(Math.floor(wrapChunk(n) / REGION_PW));
        for (let n = Math.floor(from / CHUNK), end = Math.floor(to / CHUNK); n <= end; n++) {
          if (!atSea(n)) continue;
          const first = n;
          while (n < end && atSea(n + 1)) n++;
          const x0 = first * CHUNK, x1 = (n + 1) * CHUNK, [back, front] = JETTY;
          for (let i = out.length - 1; i >= 0; i--) if (out[i].x1 > x0 && out[i].x0 < x1 && shuts(out[i], back, front)) out.splice(i, 1);
          out.push(...seaBeside(x0, x1, back, front));
        }
      });
    },
    /** a room's: `x` from its middle, `y` from the back of its floor, which is `back` below the foot of the wall */
    room(name: string, pieces: readonly (readonly [string, number, number])[], placed: readonly Furnishing[], back: number) {
      return kept(['in', name, pieces.length, painter.ready].join(), placed, null, (out) => {
        if (!painter.catalog) missing = true;
        for (const [id, x, y] of pieces) if (y > 0) thing(out, id, x, y - back, false, true);
        for (const f of placed) if (f.y > 0) thing(out, f.entry, f.x, f.y - back, false, true);
      });
    },
  };
}
