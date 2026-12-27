import { GROUND_H } from '../domain/penMeadow';
import { DEFAULT_TREES } from '../domain/trees/design';
import { DEFAULT_PLANTS } from '../domain/flora/penPlants';
import { wavePhase, windAt } from '../domain/environmentWind';
import { CHUNK, wrapChunk } from '../domain/penWorld';
import { type Built, REGION_PW } from '../domain/valley';
import type { PenSettings } from '../domain/penSettings';
import { createPenTree, OAK_H, OAK_W, type PenTree, perchPoints } from './penTrees';
import { createPenPlant, type PenPlant } from './penPlants';
import type { ValleyPainter } from './penValley';
import type { PenLight } from './penLight';
import { penView, type Cover } from './penView';
import { reliefOf } from './torchRelief';
import type { Standing } from './torchScene';
import { letGo } from './anyCanvas';
import { atSea, createMeadowMaker, createMeadowPainter, ROW_FEET, ROW_SHEET, soilGround, STRIP_H } from './penMeadowPaint';
import { penFlag } from './penPerf';
import { createWaves } from './penWaves';

/** How far the meadow reaches up from the floor line, as in /build: the ground band is this tall, with the four rows of things standing on it. */
export { GROUND_H, ROW_FEET };
/** how much taller the pen's ground is than the path picture alone (the sky and ranges stay where they were) */
export const GROUND_EXTRA = GROUND_H - 61;
/** how far above its row's line the pictures of a row end, about (they stand up to 6 back in it, over an empty row or two): whoever's feet are nearer than that is in front of them, or his boots would show under a drift that hides his legs */
const SET_BACK = 5;

/** a short name for a design, for as long as it is around */
const names = new WeakMap<object, number>();
let named = 0;
const nameOf = (o: object) => { let n = names.get(o); if (!n) names.set(o, n = ++named); return n; };

/** one piece of the meadow, a chunk wide: its picture, and its four rows apart too, so that whoever walks among them can go behind the nearer ones */
interface Tile {
  n: number; strip: HTMLCanvasElement; rows: HTMLCanvasElement[];
  /** once a torch is carried by night, the cut-outs of what stands in each row (from the piece's left edge and the row's foot), and how often to look again for ones still loading */
  cuts: (Standing[] | null)[]; wait: number[];
  /** which of its parts is painted next (the four rows, then the whole); PARTS: it is ready */ part: number;
  /** it has been painted through at least once */ whole: boolean;
  /** what it was painted for: the light and what is chosen, */ look: string; /** and, if some of its pictures were still missing, how many had come in by then */ short: number;
  /** which edit of the valley it shows */ edit: number; /** `painter.ready` when its cut-outs were last looked for */ seen: number;
}
const PARTS = ROW_FEET.length + 1;
/** what a piece was asked from the worker for */
interface Asked { tile: Tile; look: string; edit: number; ready: number }
/** how many pieces are kept ready beyond each edge of the view */
const AHEAD = 1;

// The stationary scenery is kept apart from the rigged Floralite specimens, in pieces a chunk wide. As the view moves on, the next piece is
// painted before it comes into sight, by a worker (penMeadowPaint.ts); its pictures are taken over one a frame, since each has to go to the
// graphics card. Without a worker the page paints them, a part at a time, so no single frame pays for a whole meadow. (`?pen=onpage`: so it does then too)
export function createSurface(painter: ValleyPainter) {
  const perches = new Map<number, { x: number; y: number }[]>();
  const trees = new Map<number, PenTree>(), plants = new Map<number, PenPlant>();
  const tiles = new Map<number, Tile>(), spare: Tile[] = [];
  const meadow = createMeadowPainter(painter), maker = penFlag('onpage') ? null : createMeadowMaker<Asked>();
  const sheet = (h: number) => { const c = document.createElement('canvas'); c.width = CHUNK; c.height = h; return c; };
  const tileAt = (n: number) => {
    let t = tiles.get(n);
    if (!t) {
      t = spare.pop() ?? { n, strip: sheet(STRIP_H), rows: ROW_FEET.map(() => sheet(ROW_SHEET)), cuts: [], wait: [], part: 0, whole: false, look: '', short: -1, edit: -1, seen: -1 };
      t.n = n;
      t.cuts = ROW_FEET.map(() => null);
      t.wait = ROW_FEET.map(() => 60);
      t.part = 0;
      t.whole = false;
      tiles.set(n, t);
    }
    return t;
  };
  const waves = createWaves((k, w) => painter.path(k, 2 * CHUNK, w));   // (well out at sea)
  let edited = '', previous: readonly Built[] | undefined, lastLeft = 0, edit = 0, taking: { n: number; from: Asked; all: boolean; pictures: ImageBitmap[]; at: number } | null = null, onWorker = !!maker?.live;
  /** paints the next part of a piece */
  const paint = (t: Tile, look: string, built: readonly Built[], light: PenLight) => {
    if (t.part >= PARTS) t.part = 0;
    if (t.part === 0) { t.look = look; t.short = -1; }
    const missing = () => { if (t.short < 0) t.short = painter.ready; };
    if (t.part < ROW_FEET.length) {
      const i = t.part, row = t.rows[i];
      const all = meadow.row(row.getContext('2d')!, t.n, i, built, light, penView.build.selected);
      if (!all) missing();
      t.cuts[i] = null;
      t.wait[i] = 60;
    } else {
      if (!meadow.strip(t.strip.getContext('2d')!, t.n, t.rows, light, waves.ready)) missing();
      t.whole = true;
    }
    t.part++;
  };
  /** the worker's rounds: takes over what it has painted, and asks for the piece wanted most */
  const send = (first: number, last: number, right: boolean, look: string, built: readonly Built[], light: PenLight) => {
    const inSight = (t: Tile) => !t.whole && t.n >= first && t.n <= last;
    for (let fresh = false;;) {
      const m = !taking && maker!.take();
      if (m) taking = { n: m.n, from: m.asked, all: m.all, pictures: m.pictures, at: 0 };
      if (!taking) break;
      const { from: { tile: t, ...was }, all, pictures } = taking;
      if (t.n !== taking.n || tiles.get(t.n) !== t) { pictures.slice(taking.at).forEach((b) => b.close()); taking = null; continue; }   // (walked away from meanwhile; its sheets may be another piece's by now)
      if (fresh && !inSight(t)) break;
      const i = taking.at++, b = pictures[i], g = (i < ROW_FEET.length ? t.rows[i] : t.strip).getContext('2d')!;
      fresh = true;
      g.clearRect(0, 0, b.width, b.height);
      g.drawImage(b, 0, 0);
      b.close();
      if (i < ROW_FEET.length) { t.cuts[i] = null; t.wait[i] = 60; }
      else { Object.assign(t, { whole: true, part: PARTS, look: was.look, edit: was.edit, short: all ? -1 : was.ready }); taking = null; }
    }   // (one that is in sight and not there yet: all of it now)
    const ready = maker!.ready + painter.ready, stale = (t: Tile) => !t.whole || t.edit !== edit || t.look !== look || (t.short >= 0 && t.short !== ready);
    const seen = Array.from({ length: last - first + 1 }, (_, k) => tileAt(first + k)), ahead = (right ? [last + AHEAD, first - AHEAD] : [first - AHEAD, last + AHEAD]).map(tileAt);
    const holes = seen.filter((t) => !t.whole);
    while (maker!.free(holes.length ? 4 : 1)) {
      const coming = new Set([...maker!.coming, ...(taking ? [taking.from] : [])].map((a) => a.tile)), wanted = (t: Tile) => !coming.has(t);
      const next = holes.find(wanted) ?? (coming.size ? undefined : seen.find((t) => t.edit !== edit) ?? ahead.find((t) => !t.whole) ?? seen.find(stale) ?? [...tiles.values()].find(stale));
      if (!next) break;
      maker!.ask({ n: next.n, light, selected: penView.build.selected, open: !atSea(next.n) || waves.ready }, built, { tile: next, look, edit, ready });
    }
  };
  const surface = (
    g: CanvasRenderingContext2D,
    left: number,
    floor: number,
    w: number,
    built: readonly Built[],
    settings: PenSettings,
    light: PenLight,
    time: number,
    cover?: Cover[],
  ) => {
    const selected = penView.build.selected ?? '', look = light.join(',') + '|' + selected, old = (t: Tile) => t.look !== look || (t.short >= 0 && t.short !== painter.ready);
    const first = Math.floor(left / CHUNK), last = Math.floor((left + w - 1) / CHUNK), began = performance.now();
    for (const [n, t] of tiles) if (n < first - AHEAD - 1 || n > last + AHEAD + 1) { tiles.delete(n); if (spare.length < 4) spare.push(t); else [t.strip, ...t.rows].forEach(letGo); }
    // (something was built, moved or chosen: that shows at once)
    if (previous !== built || edited !== selected) {
      previous = built;
      edited = selected;
      edit++;
      if (!onWorker) for (const t of tiles.values()) { t.part = 0; if (t.n >= first && t.n <= last) t.whole = false; }
    }
    if (onWorker && !maker!.live) {   // (it has failed: the page paints from here on)
      onWorker = false; taking = null;
      for (const t of tiles.values()) t.part = 0;
    }
    const right = left >= lastLeft, budget = left === lastLeft ? 3 : 1;
    lastLeft = left;
    if (onWorker) send(first, last, right, look, built, light);
    else {
      for (let n = first; n <= last; n++) { const t = tileAt(n); while (!t.whole) paint(t, look, built, light); }
      // Then a little work on what is coming: the pieces beyond the edges, the way the view is going first, and then those painted for another light or before all their pictures were in.
      const ahead = right ? [last + AHEAD, first - AHEAD] : [first - AHEAD, last + AHEAD];
      do {
        let next = ahead.map(tileAt).find((t) => !t.whole);
        if (!next) for (const t of tiles.values()) if (t.part < PARTS || old(t)) { next = t; if (t.part < PARTS) break; }
        if (!next) break;
        paint(next, look, built, light);
      } while (performance.now() - began < budget);
    }
    let sea = first;
    for (let n = first; n <= last + 1; n++) {   // (one stretch of sea at a time)
      if (n <= last && atSea(n)) continue;
      if (n > sea) waves.draw(g, Math.max(0, sea * CHUNK - left), Math.min(w, n * CHUNK - left), floor - GROUND_H, floor, left, time);
      sea = n + 1;
    }
    for (let n = first; n <= last; n++) {
      const t = tileAt(n);
      if (t.whole) g.drawImage(t.strip, n * CHUNK - left, floor - STRIP_H);
      else if (!atSea(n)) soilGround(g, n, n * CHUNK - left, floor);   // (bare soil for the moment it takes to paint it)
    }
    if (cover) {
      for (let i = 0; i < ROW_FEET.length; i++) for (let n = first - 1; n <= last; n++) {
        const t = tiles.get(n);
        if (!t?.whole) continue;
        const y = floor + ROW_FEET[i] - (ROW_SHEET - 1), foot = floor + ROW_FEET[i] - SET_BACK, x = n * CHUNK - left, row = t.rows[i];
        cover.push({ foot, span: [x, x + CHUNK], rise: [y, y + ROW_SHEET], draw: (c) => c.drawImage(row, x, y), cuts: (near, add) => {
          if (!near(foot, x, x + CHUNK * 2)) return;   // (what stands on the piece's right edge reaches into the next)
          if (t.seen !== painter.ready) { t.seen = painter.ready; t.wait = t.wait.map((w) => w && 60); }   // (more of the pictures are in)
          let all = t.cuts[i];
          if (!all || t.wait[i]) {   // (until every sprite's cut-out is there)
            const got: Standing[] = [];
            const done = painter.row(row.getContext('2d')!, i, n + .5, CHUNK, n * CHUNK, CHUNK, ROW_SHEET, built, { scale: 1, cuts: (cut, cx, cy, flip) => { if (cx >= 0 && cx < CHUNK) got.push({ foot: 0, cut, x: cx, y: cy, flip }); } });   // (one that began in the piece before is that one's)
            t.wait[i] = done ? 0 : t.wait[i] - 1;
            all = t.cuts[i] = got;
          }
          for (const o of all) if (near(foot, x + o.x, x + o.x + o.cut.w)) add({ ...o, foot, x: x + o.x, y: y + o.y });
        } });
      }
    }
    perches.clear();
    const designs = settings.trees ?? DEFAULT_TREES, flowers = settings.plants ?? DEFAULT_PLANTS;
    for (let n = Math.floor((left - OAK_W / 2) / CHUNK); n <= Math.floor((left + w + OAK_W / 2) / CHUNK); n++) {
      const id = wrapChunk(n), r = Math.floor(id / REGION_PW), x = n * CHUNK - left;
      if (r < 5 || r > 9) continue;
      if (id % 2 === 1 || r === 6) {
        const k = Math.floor(id / 2) % designs.length, design = designs[k];
        let tree = trees.get(k);
        if (!tree || tree.design !== design) {
          const cv = document.createElement('canvas');
          cv.width = OAK_W;
          cv.height = OAK_H;
          tree = createPenTree(cv, design);
          trees.set(k, tree);
        }
        // (the wind's step comes to each tree at a moment of its own, so they are not all painted in one frame)
        const late = k / designs.length, t = settings.wind ? (Math.floor(time * 10 + late) - late) / 10 : 0, wind = windAt(t);
        tree.update(null, settings.wind ? wind.lean * wind.gust : 0, settings.wind ? wind.turbulence : 0, wavePhase(t, 1.3));
        const points = perchPoints(design);
        if (points?.length) {
          perches.set(
            id,
            points.slice(0, 6).map((p) => ({ x: p.x + 114 - Math.floor(OAK_W / 2), y: p.y - OAK_H - 34 })).filter((p) =>
              p.x > 12 && p.x < 244
            ),
          );
        }
        const art = tree.canvas as HTMLCanvasElement, shown = tree.version > 0, tx = x + 114 - Math.floor(OAK_W / 2);
        g.drawImage(art, tx, floor - OAK_H - 34);
        cover?.push({ foot: floor - 34, span: [tx, tx + OAK_W], rise: [floor - OAK_H - 34, floor - 34], draw: (c) => c.drawImage(art, tx, floor - OAK_H - 34), cuts: (near, add) => {   // (made once, as it first stood: the wind moves it by a pixel or two)
          const cut = near(floor - 34, tx, tx + OAK_W) && shown ? reliefOf('tree|' + nameOf(design), art, null, [0, 0, OAK_W, OAK_H]) : null;
          if (cut) add({ foot: floor - 34, cut, x: tx, y: floor - OAK_H - 34 });
        } });
      }
      const k = id % flowers.length, design = flowers[k];
      let plant = plants.get(k);
      if (!plant || plant.design !== design) {
        plant = createPenPlant(document.createElement('canvas'), design);
        plants.set(k, plant);
      }
      plant.update();
      const art = plant.canvas as HTMLCanvasElement, grown = plant.version > 0, px = x + 221 - Math.floor(art.width / 2);
      g.drawImage(art, px, floor - 24);
      cover?.push({ foot: floor - 24, span: [px, px + art.width], rise: [floor - 24, floor - 24 + art.height], draw: (c) => c.drawImage(art, px, floor - 24), cuts: (near, add) => {
        const cut = near(floor - 24, px, px + art.width) && grown ? reliefOf('plant|' + nameOf(design), art, null, [0, 0, art.width, art.height]) : null;
        if (cut) add({ foot: floor - 24, cut, x: px, y: floor - 24 });
      } });
    }
    return perches;
  };
  /** every piece in this view is painted, with all its pictures */
  const settled = (left: number, w: number) => {
    for (let n = Math.floor(left / CHUNK); n <= Math.floor((left + w - 1) / CHUNK); n++) { const t = tiles.get(n); if (!t?.whole || t.short >= 0) return false; }
    return true;
  };
  return Object.assign(surface, { settled, /** the pen is gone */ stop() { maker?.stop(); } });
}
