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
import { groundRegion } from '../domain/ground';

/** How far the meadow reaches up from the floor line, as in /build: the ground band is this tall, with the four rows of things standing on it at these feet (from the floor line, nearest last). */
export { GROUND_H };
export const ROW_FEET = [-100, -72, -42, -8];
/** how much taller the pen's ground is than the path picture alone (the sky and ranges stay where they were) */
export const GROUND_EXTRA = GROUND_H - 61;
const STRIP_H = 340;

// Cache the stationary scenery separately from the rigged Floralite specimens.
// A margin on both sides lets the camera walk without rebuilding four rows.
export function createSurface(painter: ValleyPainter) {
  const perches = new Map<number, { x: number; y: number }[]>();
  const trees = new Map<number, PenTree>(), plants = new Map<number, PenPlant>();
  const path = document.createElement('canvas'), strip = document.createElement('canvas');
  // the four rows are kept apart too, so that whoever walks among them can go behind the nearer ones
  const rows = ROW_FEET.map(() => document.createElement('canvas'));
  // and, once a torch is carried by night, how each of them takes light from its left and its right
  const reliefs = ROW_FEET.map(() => [-1, 1].map(() => document.createElement('canvas'))), fresh = ROW_FEET.map(() => [false, false]);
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
      for (const f of fresh) f.fill(false);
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
        cover.push({ foot: floor + ROW_FEET[i], draw: (c) => c.drawImage(row, x, y), relief: (c, side) => {
          const k = side < 0 ? 0 : 1, r = reliefs[i][k];
          if (!fresh[i][k]) {
            r.width = row.width; r.height = row.height;
            painter.row(r.getContext('2d')!, i, middle, CHUNK, origin, r.width, r.height, built, { scale: 1, relief: side });
            fresh[i][k] = true;
          }
          c.drawImage(r, x, y);
        } });
      });
    }
    perches.clear();
    const t = settings.wind ? Math.floor(time * 10) / 10 : 0;
    const wind = windAt(t);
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
        const art = tree.canvas as HTMLCanvasElement, tx = x + 114 - Math.floor(OAK_W / 2);
        g.drawImage(art, tx, floor - OAK_H - 34);
        cover?.push({ foot: floor - 34, span: [tx, tx + OAK_W], draw: (c) => c.drawImage(art, tx, floor - OAK_H - 34), relief: (c, side) => {   // (made once, as it first stood: the wind moves it by a pixel or two)
          const pair = reliefOf('tree|' + JSON.stringify(design), art, null, [0, 0, OAK_W, OAK_H]);
          c.drawImage(pair ? pair[side < 0 ? 0 : 1] : art, tx, floor - OAK_H - 34);
        } });
      }
      const k = id % flowers.length, design = flowers[k];
      let plant = plants.get(k);
      if (!plant || plant.design !== design) {
        plant = createPenPlant(document.createElement('canvas'), design);
        plants.set(k, plant);
      }
      plant.update();
      const art = plant.canvas as HTMLCanvasElement, px = x + 221 - Math.floor(art.width / 2);
      g.drawImage(art, px, floor - 24);
      cover?.push({ foot: floor - 24, span: [px, px + art.width], draw: (c) => c.drawImage(art, px, floor - 24), relief: (c, side) => {
        const pair = reliefOf('plant|' + art.width + JSON.stringify(design), art, null, [0, 0, art.width, art.height]);
        c.drawImage(pair ? pair[side < 0 ? 0 : 1] : art, px, floor - 24);
      } });
    }
    return perches;
  };
}
