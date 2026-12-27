import { habitat, habitats } from '../domain/penExcavation';
import type { DigEdit } from '../domain/valley';
import { strata, tile, type TerrainArt } from './penTerrain';
import { digTip, type WarrenWork, warrenWorks } from '../domain/penColony';
import { lakeShores, lakeThings } from '../domain/penLake';
import { lakeBank, lakeBed, lakeThing } from './penLake';
import { anyCanvas } from './anyCanvas';
import { soilDetails, type SoilSheet } from './penBiomeSoil';
import { soilFeatures } from '../domain/penSoil';
import { CHUNK, type Chunk, generateChunk, type Point, randomStream } from '../domain/penWorld';
import { hash, shaftAt } from '../domain/penDeep';

type Brush = CanvasRenderingContext2D;
/** Draw a catalog sprite with its foot at (x, y), or with its top-left corner there when `corner` is set; gives its size once its page is loaded. */
export type Stamp = (id: string, x: number, y: number, corner?: boolean) => { w: number; h: number; px: number; py: number } | undefined;

// Each scanline is a solid run. Canvas arcs and diagonal strokes would add
// partially covered pixels to the walls when the camera moves.
export function oval(g: Brush, x: number, y: number, w: number, h: number, color: string | CanvasPattern) {
  g.fillStyle = color;
  for (let j = -h; j <= h; j++) {
    const half = Math.round(w * Math.sqrt(1 - j * j / (h * h)));
    g.fillRect(x - half, y + j, half * 2 + 1, 1);
  }
}
function passage(g: Brush, points: Point[], radius: number, color: string | CanvasPattern) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let j = 0; j <= n; j++) {
      const x = Math.round(a.x + (b.x - a.x) * j / n), y = Math.round(a.y + (b.y - a.y) * j / n);
      // Leave shared seams cylindrical, taper the rock along the passage.
      const rough = x < 20 || x > 236
        ? 0
        : Math.round(1.7 * Math.sin(x * .12 + y * .067) + 1.25 * Math.sin(y * .19 - x * .058));
      oval(g, x, y, radius + rough, radius + rough, color);
    }
  }
}
/** A band of groundwater. `off`: how far to the right to draw it (to carry it on into the chunk next door). */
function groundwater(g: Brush, c: Chunk, r: () => number, off = 0) {
  const { seam } = soilFeatures(c);
  if (seam) for (let i = 0; i < 256; i++) {
    const x = i - off;
    const top = seam.y + Math.round(2 * Math.sin(x / 9));
    g.fillStyle = '#2f5568';
    g.fillRect(i, top, 1, seam.h);
    g.fillStyle = '#5fa3b6';
    g.fillRect(i, top, 1, 1);
    if (r() < .08) g.fillRect(i, top + 2 + Math.floor(r() * (seam.h - 3)), 1 + Math.floor(r() * 3), 1);
  }
}
// Stones, tree roots and a groundwater seam: drawn into the soil before any burrow is cut, so the burrows go round them.
function features(g: Brush, c: Chunk, colors: string[]) {
  const f = soilFeatures(c), r = randomStream(c.seed ^ 0x2b1d);
  groundwater(g, c, r);
  for (const o of f.roots) {
    let x = o.x;
    for (let y = 0; y < o.len; y++) {
      g.fillStyle = y < 4 ? '#3a241f' : '#5a3a2c';
      g.fillRect(x, y, Math.max(1, 4 - Math.floor(y / 30)), 1);
      if (y % 4 === 0) x += o.lean + (r() < .3 ? Math.floor(r() * 3) - 1 : 0);
      if (y > 12 && r() < .05) {
        const dir = r() < .5 ? -1 : 1;
        for (let k = 1; k < 8 + Math.floor(r() * 9); k++) {
          g.fillStyle = '#4a3024';
          g.fillRect(x + dir * k, y + (k >> 2), 1, 1);
        }
      }
    }
  }
  const stone = c.region >= 12 ? ['#8aa3b5', '#a9c0cf', '#5d7388'] : ['#8a7f86', '#aaa0a5', '#5c5360'];
  for (const k of f.rocks) {
    oval(g, k.x, k.y, k.r + 2, Math.round(k.r * .72) + 2, colors[3]);
    oval(g, k.x, k.y, k.r, Math.round(k.r * .72), stone[0]);
    oval(g, k.x - 2, k.y - 2, Math.round(k.r * .6), Math.round(k.r * .4), stone[1]);
    g.fillStyle = stone[2];
    g.fillRect(k.x - 1, k.y + Math.round(k.r * .72) - 2, Math.max(2, k.r - 2), 2);
  }
}
export function cutaway(c: Chunk, bankLeft = false, bankRight = false, art?: TerrainArt, edits: DigEdit[] = [], sheet?: SoilSheet) {
  const cv = anyCanvas(CHUNK, 768);
  const g = cv.getContext('2d')!, r = randomStream(c.seed), roll = (n: number) => Math.floor(r() * n);
  const dry = [1, 2, 3, 4].includes(c.region), ice = [12, 13].includes(c.region);
  const colors = ice
    ? ['#97bac6', '#678599', '#4d617b', '#37475c']
    : dry
    ? ['#ce8b52', '#ad613d', '#814337', '#5e3840']
    : ['#955f3e', '#784632', '#603932', '#462f32'];
  g.imageSmoothingEnabled = false;
  if (art) strata(g, c, art, edits, roll, sheet);
  else {
    g.fillStyle = '#211f30';
    g.fillRect(0, 0, 256, 768);
    for (let x = 0; x < 256; x += 4) {
      for (const [k, end] of [228, 136, 70, 28].entries()) {
        g.fillStyle = colors[3 - k];
        g.fillRect(x, 0, 4, end + roll(5) + Math.round(6 * Math.sin(x * Math.PI / 64)));
      }
    }
    for (let i = 0; i < 1900; i++) {
      const x = roll(256), y = roll(768), w = 2 + roll(y < 150 ? 7 : 17), h = 1 + roll(5);
      g.fillStyle = y > 215 ? '#302b3e' : '#271e2a42';
      g.fillRect(x, y, w, h);
      g.fillStyle = y > 215 ? '#443649' : '#ffc67538';
      g.fillRect(x + 1, y - 1, Math.max(1, w - 3), 1);
    }
    for (let i = 0; i < 10; i++) {
      let x = roll(256);
      for (let y = 0; y < 15 + roll(31); y += 2) {
        g.fillStyle = '#503132';
        g.fillRect(x, y, y < 12 ? 3 : 1, 3);
        x += roll(3) - 1;
        if (roll(5) === 0) g.fillRect(x - 3, y, 5, 1);
      }
    }
  }
  if (!art && sheet) soilDetails(g, c, sheet, false);
  features(g, c, colors);
  const lake = c.water && art?.lakes[c.region] ? art.lakes : undefined;
  if (c.water) {
    for (let y = 0; y < 142; y++) {
      g.fillStyle = ['#70c4bd', '#398d98', '#297085', '#215268', '#19374e'][Math.min(4, Math.floor(y / 29))];
      g.fillRect(0, y, 256, 1);
      g.fillStyle = '#a6e8cd38';
      g.fillRect(roll(256), y, roll(17), 1);
    }
    if (!lake) for (let x = 0; x < 256; x += 4) {
      const y = 129 + Math.round(5 * Math.sin(x / 13)) + roll(4);
      g.fillStyle = '#604138';
      g.fillRect(x, y, 4, 146 - y);
      g.fillStyle = '#b28359';
      g.fillRect(x, y, 4, 2);
    }
  }
  if (lake) {
    lakeBed(g, lake, c);
    if (sheet) soilDetails(g, c, sheet, true);
    const { left, right } = lakeShores(c);
    // (the land's own layers, carried on to this side of the border)
    for (const [land, atLeft] of [[left, true], [right, false]] as const) if (land) lakeBank(g, lake, c, atLeft, () => {
      const r = randomStream(land.seed);
      strata(g, { ...land, id: c.id }, art!, [], (n) => Math.floor(r() * n));
      groundwater(g, land, r, atLeft ? -256 : 256);
    });
    const doors = [...c.entrances, ...(c.marine ? [] : warrenWorks(c).flatMap((w) => w.surface ?? []))];
    for (const t of lakeThings(c, doors)) lakeThing(g, lake, c, t);
  } else if (c.water) {
    if (sheet) soilDetails(g, c, sheet, true);
    // (without its art) Where the water meets land, the soil rises in a bank instead of a cut edge.
    for (const [on, left] of [[bankLeft, true], [bankRight, false]] as const) {
      if (!on) continue;
      for (let i = 0; i < 26; i++) {
        const h = Math.round(146 * (1 - i / 26) ** 2), x = left ? i : 255 - i;
        g.fillStyle = colors[1];
        g.fillRect(x, 0, 1, h);
        g.fillStyle = colors[0];
        g.fillRect(x, Math.max(0, h - 3), 1, Math.min(3, h));
      }
    }
  }
  const rim = ice ? '#657b99' : dry ? '#ab603e' : '#75432e';
  for (const [extra, color] of [[4, '#291e29'], [2, rim], [0, art?.interior ?? '#1c1825']] as const) {
    for (const tunnel of c.passages) passage(g, tunnel.points, tunnel.radius + extra, color);
    for (const p of c.chambers) oval(g, p.x, p.y - 4, p.rx + extra, p.ry + extra, color);
  }
  openDown(cv, c, art);
  for (const p of c.chambers) if (!p.bed) oval(g, p.x, p.y - 4, p.rx, p.ry, art?.interior ?? '#1c1825');   // (its first rim is not left across the cave it leaves)
  if (art) {
    // Soft falloff inside the shaft. Keep the irregular passage silhouette.
    for (const t of c.passages) {
      const a = t.points[0];
      if (a.y !== 0) continue;
      for (let y = 0; y < 42; y += 3) {
        const b = t.points[1], dx = Math.round((b.x - a.x) * Math.min(1, y / Math.max(1, b.y)));
        g.fillStyle = 'rgba(255,191,106,' + (.19 * (1 - y / 42)) + ')';
        g.fillRect(a.x + dx - t.radius + 2, y, 2*t.radius - 4, 3);
      }
    }
  }
  if (!c.marine) {
    for (const p of c.chambers) {
      if (!p.bed) continue;
      const w = p.rx - 7, y = p.y + p.ry - 9;
      if (art) {
        const furnishing = p.furnishing ?? habitats[habitat(c)][1];
        tile(g, art.burrow, furnishing, p.x - 16, y - 27);
        if (p.rx >= 26 && roll(3) === 0) tile(g, art.burrow, c.water ? 51 : 44, p.x - 16, p.y - p.ry - 6);
        continue;
      }
      oval(g, p.x, y, w, 4, '#674032');
      for (let i = 0; i < w; i++) {
        g.fillStyle = i % 2 ? '#ae6e3c' : '#e0a555';
        g.fillRect(p.x - w + roll(2 * w - 5), y - 3 + roll(5), 3 + roll(5), 1);
      }
    }
  }
  if (art) for (const e of edits) if (e.tool >= 39 && e.tool <= 53)
    tile(g, art.burrow, e.tool, e.x - 16, e.y - 16);
  return cv;
}

/** The way down out of the soil, where the caves under it have one (domain/penDeep.ts): from the lowest of the chunk's own caves to the soil's floor. No burrow or cave is moved for it. */
function wayDown(id: number): Point[] | null {
  const x = shaftAt(id);
  if (x === null) return null;
  const c = generateChunk(id), from = c.chambers.filter((p) => !p.bed && p.y < 700).sort((a, b) => b.y - a.y)[0];   // (as it was before anything was dug here)
  if (!from) return null;
  const y = Math.min(728, Math.round((from.y + 740) / 2)), bend = Math.round((hash(id, 2, 401) - .5) * 40);
  return [{ x: from.x, y: from.y }, { x: Math.max(34, Math.min(222, Math.round((from.x + x) / 2) + bend)), y }, { x, y: 748 }, { x, y: 790 }];
}
/** ... cut into the soil's picture */
function openDown(cv: HTMLCanvasElement, c: Chunk, art?: TerrainArt) {
  const way = wayDown(c.id), g = cv.getContext('2d')!;
  // (its rim ends a little above the floor: the rock below has none)
  if (way) for (const [extra, color] of [[4, '#291e29'], [2, '#4a3440'], [0, art?.interior ?? '#1c1825']] as const) passage(g, extra ? way.slice(0, -1) : way, 12 + extra, color);
}

// Etch only the new section of the mole's run on the cached soil canvas.
export function extendGallery(cv: HTMLCanvasElement, c: Chunk, from: number, to: number) {
  const g = cv.getContext('2d')!;
  const points = [digTip(c, from)];
  for (let t = from + .01; t < to; t += .01) points.push(digTip(c, t));
  points.push(digTip(c, to));
  for (const [r, color] of [[11, '#63392e'], [8, '#1c1825']] as const) passage(g, points, r, color);
  if (to === 1) {
    const end = digTip(c, 1);
    oval(g, end.x, end.y, 19, 12, '#1c1825');
  }
}

// Etch the part of each warren stage dug between two progress values (0..stages).
export function extendWarren(cv: HTMLCanvasElement, works: WarrenWork[], from: number, to: number, art?: TerrainArt) {
  const g = cv.getContext('2d')!;
  works.forEach((w, i) => {
    const a = Math.max(0, from - i), b = Math.min(1, to - i);
    if (b <= a) return;
    const total = w.points.slice(1).reduce((n, q, k) => n + Math.hypot(q.x - w.points[k].x, q.y - w.points[k].y), 0);
    const at = (t: number) => {
      let left = t * total;
      for (let k = 1; k < w.points.length; k++) {
        const p = w.points[k - 1], q = w.points[k], len = Math.hypot(q.x - p.x, q.y - p.y);
        if (left <= len || k === w.points.length - 1) {
          const u = len ? Math.min(1, left / len) : 1;
          return { x: Math.round(p.x + (q.x - p.x) * u), y: Math.round(p.y + (q.y - p.y) * u) };
        }
        left -= len;
      }
      return w.points[w.points.length - 1];
    };
    const steps = Math.max(2, Math.ceil((b - a) * total / 3)), line: Point[] = [];
    for (let k = 0; k <= steps; k++) line.push(at(a + (b - a) * k / steps));
    for (const [r, color] of [[w.radius + 3, '#63392e'], [w.radius, '#1c1825']] as const) passage(g, line, r, color);
    if (b === 1 && w.chamber) {
      const end = w.points[w.points.length - 1];
      oval(g, end.x, end.y - 4, w.chamber.rx + 3, w.chamber.ry + 3, '#63392e');
      oval(g, end.x, end.y - 4, w.chamber.rx, w.chamber.ry, '#1c1825');
      oval(g, end.x, end.y + w.chamber.ry - 11, w.chamber.rx - 7, 4, w.wet ? '#3f6e86' : '#674032');
      if (art && !w.wet) tile(g, art.burrow, 39 + i, end.x - 16, end.y + w.chamber.ry - 36);
      if (w.wet) oval(g, end.x - 3, end.y + w.chamber.ry - 12, Math.round((w.chamber.rx - 7) * .6), 1, '#7fc0cf');
    }
  });
}

/** Which pixels of a chunk's soil are dug out: its own passages and rooms, and what its colony has added (1: open). */
export function hollow(c: Chunk, works: WarrenWork[], dig: number, warren: number) {
  const cv = anyCanvas(CHUNK, 768);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  if (dig > 0) extendGallery(cv, c, 0, dig);
  if (warren > 0) extendWarren(cv, works, 0, warren);
  for (const t of c.passages) passage(g, t.points, t.radius, '#1c1825');
  for (const p of c.chambers) oval(g, p.x, p.y - 4, p.rx, p.ry, '#1c1825');
  const down = wayDown(c.id);
  if (down) passage(g, down, 12, '#1c1825');
  const { data } = g.getImageData(0, 0, CHUNK, 768), open = new Uint8Array(CHUNK * 768);
  for (let i = 0; i < open.length; i++) open[i] = data[i * 4 + 3] && data[i * 4] !== 0x63 ? 1 : 0;   // (#63392e: the rim of what was dug)
  return open;
}

/** Redraw a larder chamber with `n` stores (nuts, berries, roots) lying on its floor. */
export function restock(cv: HTMLCanvasElement, work: WarrenWork, n: number, art?: TerrainArt) {
  if (!work.chamber) return;
  const g = cv.getContext('2d')!, end = work.points[work.points.length - 1], { rx, ry } = work.chamber;
  oval(g, end.x, end.y - 4, rx, ry, '#1c1825');
  oval(g, end.x, end.y + ry - 11, rx - 7, 4, work.wet ? '#3f6e86' : '#674032');
  if (art && n > 0) {
    tile(g, art.burrow, n > 2 ? 47 : 46, end.x - 16, end.y + ry - 36);
  }
  const kinds = ['#c2793a', '#8d3b49', '#d8b64e', '#5f8f4a'];
  for (let i = 0; i < n; i++) {
    const x = end.x - rx + 14 + Math.round((2 * rx - 28) * (i + .5) / 4), y = end.y + ry - 13 - (i % 2);
    g.fillStyle = '#3c2a22';
    g.fillRect(x - 1, y + 1, 7, 2);
    g.fillStyle = kinds[i % 4];
    g.fillRect(x, y - 2, 5, 3);
    g.fillStyle = '#ffffff55';
    g.fillRect(x + 1, y - 2, 2, 1);
  }
}

const HOLE_X = 40, HOLE_Y = 16, holes = new Map<string, HTMLCanvasElement>();
/** the bare earth and the dark of a mouth, painted once a kind (row by row it is some 40 rectangles, for every mouth in every frame) */
function earthOf(kind: 'plain' | 'sett' | 'den') {
  let c = holes.get(kind);
  if (!c) {
    c = anyCanvas(HOLE_X * 2 + 1, HOLE_Y * 2);
    const g = c.getContext('2d')!, x = HOLE_X, y = HOLE_Y;
    if (kind === 'sett') {
      oval(g, x - 24, y - 1, 13, 5, '#7a5238');
      oval(g, x + 24, y - 1, 11, 4, '#7a5238');
      oval(g, x - 24, y - 3, 8, 2, '#9a6b46');
      oval(g, x + 24, y - 3, 6, 2, '#9a6b46');
    }
    oval(g, x, y - 2, kind === 'den' ? 15 : 19, kind === 'den' ? 8 : 10, '#725039');
    oval(g, x, y - 2, kind === 'den' ? 9 : 13, kind === 'den' ? 5 : 8, '#211925');
    holes.set(kind, c);
  }
  return c;
}

/** An entrance on the ground, built from the world's own sprites round a dark hole: small stones at a warren, boulders and spoil heaps at a sett, roots and a hollow stump over a den; water burrows open from the bank. */
export function mouth(g: Brush, x: number, y: number, kind: 'plain' | 'sett' | 'den' | 'water', seed: number, idle = 0, stamp?: Stamp, art?: TerrainArt, entrance = 28) {
  if (kind === 'water') {
    if (art) tile(g, art.burrow, entrance, x - 16, y - 23);
    else oval(g, x, y, 12, 8, '#142436');
    return;
  }
  const n = Math.abs(Math.floor(seed)), two = (k: number) => String(k).padStart(2, '0');
  g.drawImage(earthOf(kind), x - HOLE_X, y - HOLE_Y);
  if (stamp) {
    if (kind === 'plain') {
      stamp('s-RCK-02-' + two(1 + n % 6), x - 19, y + 2);
      stamp('s-RCK-02-' + two(1 + (n + 3) % 6), x + 18, y + 2);
    } else if (kind === 'sett') {
      stamp('s-RCK-03-' + two(1 + n % 4), x - 33, y + 3);
      stamp('s-RCK-03-' + two(1 + (n + 2) % 4), x + 33, y + 3);
      stamp('s-RCK-02-' + two(1 + (n + 1) % 6), x + 17, y + 2);
    } else {
      // Roots arch over the opening and a hollow stump stands beside it.
      stamp('s-VEG-03-' + two(1 + n % 3), x, y + 1);
      stamp('s-VEG-18-03', x + 27, y + 2);
      stamp('s-RCK-02-' + two(1 + (n + 4) % 6), x - 24, y + 2);
    }
  }
  if (art) tile(g, art.burrow, entrance, x - 16, y - 24);
  if (idle >= 1) neglected(g, x, y, Math.min(1, idle / 3), seed);
}

// A burrow nobody has used for days: leaves drift into the mouth and a cobweb is slung across it.
function neglected(g: Brush, x: number, y: number, amount: number, seed: number) {
  const r = randomStream(seed * 31 + 5);
  for (let i = 0; i < 3 + Math.round(amount * 8); i++) {
    g.fillStyle = ['#8a5a2e', '#a87a3a', '#6e4a2a'][Math.floor(r() * 3)];
    g.fillRect(x - 12 + Math.floor(r() * 25), y - 3 + Math.floor(r() * 4), 2 + Math.floor(r() * 2), 1);
  }
  g.fillStyle = 'rgba(235,240,245,' + (.35 + amount * .4).toFixed(2) + ')';
  for (let k = -2; k <= 2; k++) {
    g.fillRect(x + k * 4, y - 9 + Math.abs(k), 1, 7 - Math.abs(k));
  }
  g.fillRect(x - 9, y - 6, 19, 1);
  g.fillRect(x - 6, y - 8, 13, 1);
}
