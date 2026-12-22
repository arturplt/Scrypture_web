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
import { groundRegion } from '../domain/ground';

/** How far the meadow reaches up from the floor line, as in /build: the ground band is this tall, with the four rows of things standing on it at these feet (from the floor line, nearest last). */
export { GROUND_H };
export const ROW_FEET = [-100, -72, -42, -8];
/** how much taller the pen's ground is than the path picture alone (the sky and ranges stay where they were) */
export const GROUND_EXTRA = GROUND_H - 61;
const STRIP_H = 340;

/** a short name for a design, for as long as it is around */
const names = new WeakMap<object, number>();
let named = 0;
const nameOf = (o: object) => { let n = names.get(o); if (!n) names.set(o, n = ++named); return n; };

// Cache the stationary scenery separately from the rigged Floralite specimens.
// A margin on both sides lets the camera walk without rebuilding four rows.
export function createSurface(painter: ValleyPainter) {
  const perches = new Map<number, { x: number; y: number }[]>();
  const trees = new Map<number, PenTree>(), plants = new Map<number, PenPlant>();
  const path = document.createElement('canvas'), strip = document.createElement('canvas');
  // the four rows are kept apart too, so that whoever walks among them can go behind the nearer ones
  const rows = ROW_FEET.map(() => document.createElement('canvas'));
  // and, once a torch is carried by night, the cut-outs of what stands in each of them (from the row's own left edge and foot)
  const cuts: (Standing[] | null)[] = ROW_FEET.map(() => null);
  let wait = ROW_FEET.map(() => 0);
  const pg = path.getContext('2d')!, sg = strip.getContext('2d')!;
  path.height = 240;
  for (const r of rows) r.height = 240;
  strip.height = STRIP_H;
  let origin = 0, middle = 0, revision = -1, previous: readonly Built[] | undefined, previousLight = '';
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
    const key = light.join(',') + '|' + (penView.build.selected ?? '');
    if (
      strip.width !== w + 192 || left < origin || left + w > origin + strip.width || revision !== painter.ready ||
      previous !== built || key !== previousLight
    ) {
      if (strip.width !== w + 192) { strip.width = path.width = w + 192; for (const r of rows) r.width = w + 192; }
      origin = left - 96;
      revision = painter.ready;
      previous = built;
      previousLight = key;
      middle = (left + w / 2) / CHUNK;
      cuts.fill(null);
      wait = wait.map(() => 60);
      sg.clearRect(0, 0, strip.width, strip.height);
      // the ground, as in /build: soil colour, then repeating strips of each biome's ground, nearer ones lower
      const top = STRIP_H - GROUND_H, [upper, lower] = groundRegion((left + w / 2) / CHUNK).soil, soil = sg.createLinearGradient(0, top, 0, STRIP_H);
      soil.addColorStop(0, upper);
      soil.addColorStop(1, lower);
      sg.fillStyle = soil;
      sg.fillRect(0, top, strip.width, GROUND_H);
      for (let y = top + 5; y <= STRIP_H + 6; y += 6) painter.ground(sg, origin, strip.width, CHUNK, y, Math.min(3, Math.floor((y - top) / 34)), light);
      painter.path(pg, origin, strip.width);
      sg.drawImage(path, 0, STRIP_H - 61);
      for (let i = 0; i < 4; i++) {
        const row = rows[i];
        painter.row(row.getContext('2d')!, i, (left + w / 2) / CHUNK, CHUNK, origin, strip.width, row.height, built, { scale: 1, light, selected: penView.build.selected });
        sg.drawImage(row, 0, STRIP_H + ROW_FEET[i] - (row.height - 1));
      }
    }
    g.drawImage(strip, origin - left, floor - strip.height);
    if (cover) {
      const x = origin - left;
      rows.forEach((row, i) => {
        const y = floor + ROW_FEET[i] - (row.height - 1);
        cover.push({ foot: floor + ROW_FEET[i], draw: (c) => c.drawImage(row, x, y), cuts: (near, add) => {
          let all = cuts[i];
          if (!all || wait[i]) {   // (until every sprite's cut-out is there)
            const got: Standing[] = [];
            const done = painter.row(row.getContext('2d')!, i, middle, CHUNK, origin, row.width, row.height, built, { scale: 1, cuts: (cut, cx, cy, flip) => got.push({ foot: 0, cut, x: cx, y: cy, flip }) });
            wait[i] = done ? 0 : wait[i] - 1;
            all = cuts[i] = got;
          }
          const foot = floor + ROW_FEET[i];
          for (const o of all) if (near(foot, x + o.x, x + o.x + o.cut.w)) add({ ...o, foot, x: x + o.x, y: y + o.y });
        } });
      });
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
        cover?.push({ foot: floor - 34, draw: (c) => c.drawImage(art, tx, floor - OAK_H - 34), cuts: (near, add) => {   // (made once, as it first stood: the wind moves it by a pixel or two)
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
      cover?.push({ foot: floor - 24, draw: (c) => c.drawImage(art, px, floor - 24), cuts: (near, add) => {
        const cut = near(floor - 24, px, px + art.width) && grown ? reliefOf('plant|' + nameOf(design), art, null, [0, 0, art.width, art.height]) : null;
        if (cut) add({ foot: floor - 24, cut, x: px, y: floor - 24 });
      } });
    }
    return perches;
  };
}
