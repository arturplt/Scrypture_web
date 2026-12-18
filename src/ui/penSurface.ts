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
import { penView } from './penView';

// Cache the stationary scenery separately from the rigged Floralite specimens.
// A margin on both sides lets the camera walk without rebuilding four rows.
export function createSurface(painter: ValleyPainter) {
  const perches = new Map<number, { x: number; y: number }[]>();
  const trees = new Map<number, PenTree>(), plants = new Map<number, PenPlant>();
  const row = document.createElement('canvas'), strip = document.createElement('canvas');
  const rg = row.getContext('2d')!, sg = strip.getContext('2d')!;
  row.height = 240;
  strip.height = 272;
  let origin = 0, revision = -1, previous: readonly Built[] | undefined, previousLight = '';
  return (
    g: CanvasRenderingContext2D,
    left: number,
    floor: number,
    w: number,
    built: readonly Built[],
    settings: PenSettings,
    light: PenLight,
    time: number,
  ) => {
    const key = light.join(',') + '|' + (penView.build.selected ?? '');
    if (
      strip.width !== w + 192 || left < origin || left + w > origin + strip.width || revision !== painter.ready ||
      previous !== built || key !== previousLight
    ) {
      if (strip.width !== w + 192) strip.width = row.width = w + 192;
      origin = left - 96;
      revision = painter.ready;
      previous = built;
      previousLight = key;
      sg.clearRect(0, 0, strip.width, strip.height);
      painter.path(rg, origin, strip.width);
      sg.drawImage(row, 0, strip.height - 61);
      for (let i = 0; i < 4; i++) {
        painter.row(rg, i, (left + w / 2) / CHUNK, CHUNK, origin, strip.width, row.height, built, { scale: 1, light, selected: penView.build.selected });
        sg.drawImage(row, 0, 2 + i * 8);
      }
    }
    g.drawImage(strip, origin - left, floor - strip.height);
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
        g.drawImage(tree.canvas as HTMLCanvasElement, x + 114 - Math.floor(OAK_W / 2), floor - OAK_H - 34);
      }
      const k = id % flowers.length, design = flowers[k];
      let plant = plants.get(k);
      if (!plant || plant.design !== design) {
        plant = createPenPlant(document.createElement('canvas'), design);
        plants.set(k, plant);
      }
      plant.update();
      g.drawImage(plant.canvas, x + 221 - Math.floor(plant.canvas.width / 2), floor - 24);
    }
    return perches;
  };
}
