import { GROUND_H, PIER, ROAD_LIFT, SEA } from '../domain/penMeadow';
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
import { groundRegion } from '../domain/ground';
import { letGo } from './anyCanvas';
import { createWaves, moving, SEA_TOP, shoreOf, WAVE_STEP } from './penWaves';

/** How far the meadow reaches up from the floor line, as in /build: the ground band is this tall, with the four rows of things standing on it at these feet (from the floor line, nearest last). */
export { GROUND_H };
export const ROW_FEET = [-100, -72, -42, -8];
/** how much taller the pen's ground is than the path picture alone (the sky and ranges stay where they were) */
export const GROUND_EXTRA = GROUND_H - 61;
/** the first and the last piece of the open sea */
const SEA_FIRST = 15 * REGION_PW, SEA_LAST = REGION_PW - 1;
/** where the first flowers before the road have their feet, from the top of that meadow */
const FRONT_ROWS = 14;
const STRIP_H = 340, ROW_SHEET = 240;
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
}
const PARTS = ROW_FEET.length + 1;
/** how many pieces are kept ready beyond each edge of the view */
const AHEAD = 1;

// The stationary scenery is kept apart from the rigged Floralite specimens, in pieces a chunk wide. As the view moves on, the next piece is
// painted before it comes into sight, a part at a time, so no single frame pays for a whole meadow.
export function createSurface(painter: ValleyPainter) {
  const perches = new Map<number, { x: number; y: number }[]>();
  const trees = new Map<number, PenTree>(), plants = new Map<number, PenPlant>();
  const tiles = new Map<number, Tile>(), spare: Tile[] = [];
  const path = document.createElement('canvas'), pg = path.getContext('2d')!;
  path.width = CHUNK;
  path.height = 240;
  const sheet = (h: number) => { const c = document.createElement('canvas'); c.width = CHUNK; c.height = h; return c; };
  const tileAt = (n: number) => {
    let t = tiles.get(n);
    if (!t) {
      t = spare.pop() ?? { n, strip: sheet(STRIP_H), rows: ROW_FEET.map(() => sheet(ROW_SHEET)), cuts: [], wait: [], part: 0, whole: false, look: '', short: -1 };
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
  /** cuts the still water out of a piece of the sea, so that the moving water shows (`waves`): the pier and its piles stay, and at a shore so does more and more of the water */
  const openSea = (k: CanvasRenderingContext2D, id: number, top: number) => {
    const shore = shoreOf(id, SEA_FIRST, SEA_LAST), pier = STRIP_H - 61 - ROAD_LIFT, art = k.getImageData(0, top, CHUNK, GROUND_H), d = art.data;
    for (let y = 0; y < GROUND_H; y++) {
      const row = y + top - pier;
      if (row >= PIER[0] && row < PIER[1]) continue;
      for (let x = 0; x < CHUNK; x++) {
        const i = (y * CHUNK + x) * 4;
        if (row >= PIER[1] && row < 61 && d[i + 1] <= d[i] + 5 && d[i] < 150) continue;   // (a pile: brown and its dark side, never as green as the water, nor as pale as the foam)
        if (!shore || moving(shore > 0 ? x / CHUNK : 1 - x / CHUNK, x, y)) d[i + 3] = 0;
      }
    }
    k.putImageData(art, 0, top);
  };
  let edited = '', previous: readonly Built[] | undefined, lastLeft = 0;
  /** paints the next part of a piece */
  const paint = (t: Tile, look: string, built: readonly Built[], light: PenLight) => {
    const origin = t.n * CHUNK, middle = t.n + .5;
    if (t.part >= PARTS) t.part = 0;
    if (t.part === 0) { t.look = look; t.short = -1; }
    const missing = () => { if (t.short < 0) t.short = painter.ready; };
    if (t.part < ROW_FEET.length) {
      const i = t.part, row = t.rows[i];
      const all = painter.row(row.getContext('2d')!, i, middle, CHUNK, origin, CHUNK, ROW_SHEET, built, { scale: 1, light, selected: penView.build.selected });
      if (!all) missing();
      t.cuts[i] = null;
      t.wait[i] = 60;
    } else {
      // the ground, as in /build: soil colour, then repeating strips of each biome's ground, nearer ones lower
      const sg = t.strip.getContext('2d')!, top = STRIP_H - GROUND_H, [upper, lower] = groundRegion(middle).soil, soil = sg.createLinearGradient(0, top, 0, STRIP_H);
      sg.clearRect(0, 0, CHUNK, STRIP_H);
      soil.addColorStop(0, upper);
      soil.addColorStop(1, lower);
      sg.fillStyle = soil;
      sg.fillRect(0, top, CHUNK, GROUND_H);
      const ground = (y: number) => { if (!painter.ground(sg, origin, CHUNK, CHUNK, y, Math.min(3, Math.floor((y - top) * 4 / (GROUND_H + 5))), light)) missing(); };
      const sea = SEA.includes(Math.floor(wrapChunk(t.n) / REGION_PW));
      if (!painter.path(pg, origin, CHUNK)) missing();
      // (open water from the horizon down: no strip of shingle in it, and no soil through the wavy edge of the pictures laid on it)
      if (sea) for (let y = top; y < STRIP_H; y += WAVE_STEP) sg.drawImage(path, 0, SEA_TOP, CHUNK, WAVE_STEP, 0, y, CHUNK, WAVE_STEP);
      else for (let y = top + 5; y <= STRIP_H - ROAD_LIFT; y += 6) ground(y);
      sg.drawImage(path, 0, STRIP_H - 61 - ROAD_LIFT);
      // before the road: the verge again (the top of the same picture), and on land the flowers over it; in the sea it is water, down to where the pier begins in it
      const verge = sea ? SEA_TOP + WAVE_STEP : ROAD_LIFT;
      sg.drawImage(path, 0, 0, CHUNK, verge, 0, STRIP_H - verge, CHUNK, verge);
      if (!sea) for (let y = STRIP_H - ROAD_LIFT + FRONT_ROWS; y <= STRIP_H + 6; y += 6) ground(y);
      if (sea) { if (waves.ready) openSea(sg, wrapChunk(t.n), top); else missing(); }
      t.rows.forEach((row, i) => sg.drawImage(row, 0, STRIP_H + ROW_FEET[i] - (ROW_SHEET - 1)));
      t.whole = true;
    }
    t.part++;
  };
  return (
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
      for (const t of tiles.values()) { t.part = 0; if (t.n >= first && t.n <= last) t.whole = false; }
    }
    for (let n = first; n <= last; n++) { const t = tileAt(n); while (!t.whole) paint(t, look, built, light); }
    // Then a little work on what is coming: the pieces beyond the edges, the way the view is going first, and then those painted for another light or before all their pictures were in.
    const ahead = left < lastLeft ? [first - AHEAD, last + AHEAD] : [last + AHEAD, first - AHEAD], budget = left === lastLeft ? 3 : 1;
    lastLeft = left;
    do {
      let next = ahead.map(tileAt).find((t) => !t.whole);
      if (!next) for (const t of tiles.values()) if (t.part < PARTS || old(t)) { next = t; if (t.part < PARTS) break; }
      if (!next) break;
      paint(next, look, built, light);
    } while (performance.now() - began < budget);
    let sea = first;
    for (let n = first; n <= last + 1; n++) {   // (one stretch of sea at a time)
      if (n <= last && SEA.includes(Math.floor(wrapChunk(n) / REGION_PW))) continue;
      if (n > sea) waves.draw(g, Math.max(0, sea * CHUNK - left), Math.min(w, n * CHUNK - left), floor - GROUND_H, floor, left, time);
      sea = n + 1;
    }
    for (let n = first; n <= last; n++) g.drawImage(tileAt(n).strip, n * CHUNK - left, floor - STRIP_H);
    if (cover) {
      for (let i = 0; i < ROW_FEET.length; i++) for (let n = first - 1; n <= last; n++) {
        const t = tiles.get(n);
        if (!t?.whole) continue;
        const y = floor + ROW_FEET[i] - (ROW_SHEET - 1), foot = floor + ROW_FEET[i] - SET_BACK, x = n * CHUNK - left, row = t.rows[i];
        cover.push({ foot, span: [x, x + CHUNK], rise: [y, y + ROW_SHEET], draw: (c) => c.drawImage(row, x, y), cuts: (near, add) => {
          if (!near(foot, x, x + CHUNK * 2)) return;   // (what stands on the piece's right edge reaches into the next)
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
}
