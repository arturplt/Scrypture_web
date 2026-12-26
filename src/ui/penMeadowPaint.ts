/**
 * Paints one piece of the pen's meadow, a chunk wide: its four rows of things, and the ground with those rows on it. Used by the meadow worker
 * (penMeadow.worker.ts), and by the page itself where there is no worker (penSurface.ts).
 */
import { GROUND_H, PIER, ROAD_LIFT, SEA } from '../domain/penMeadow';
import { groundRegion } from '../domain/ground';
import { CHUNK, wrapChunk } from '../domain/penWorld';
import { type Built, REGION_PW } from '../domain/valley';
import { anyCanvas } from './anyCanvas';
import type { PenLight } from './penLight';
import type { ValleyPainter } from './penValley';
import { moving, SEA_TOP, shoreOf, WAVE_STEP } from './penWaves';

/** the four rows of things standing on the ground, at these feet (from the floor line, nearest last) */
export const ROW_FEET = [-100, -72, -42, -8];
export const STRIP_H = 340, ROW_SHEET = 240;
/** the first and the last piece of the open sea */
const SEA_FIRST = 15 * REGION_PW, SEA_LAST = REGION_PW - 1;
export const atSea = (n: number) => SEA.includes(Math.floor(wrapChunk(n) / REGION_PW));
/** where the first flowers before the road have their feet, from the top of that meadow */
const FRONT_ROWS = 14;

/** cuts the still water out of a piece of the sea, so that the moving water shows (penWaves.ts): the pier and its piles stay, and at a shore so does more and more of the water */
function openSea(k: CanvasRenderingContext2D, id: number, top: number) {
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
}

/** the soil's own colour, under everything */
export function soilGround(g: CanvasRenderingContext2D, n: number, x: number, foot: number) {
  const top = foot - GROUND_H, [upper, lower] = groundRegion(n + .5).soil, soil = g.createLinearGradient(0, top, 0, foot);
  soil.addColorStop(0, upper);
  soil.addColorStop(1, lower);
  g.fillStyle = soil;
  g.fillRect(x, top, CHUNK, GROUND_H);
}

/** Both answer false if some of the pictures were not in yet. */
export function createMeadowPainter(painter: ValleyPainter) {
  const path = anyCanvas(CHUNK, 240), pg = path.getContext('2d')!;
  return {
    /** row `i` of piece `n` */
    row: (g: CanvasRenderingContext2D, n: number, i: number, built: readonly Built[], light: PenLight, selected: string | null) =>
      painter.row(g, i, n + .5, CHUNK, n * CHUNK, CHUNK, ROW_SHEET, built, { scale: 1, light, selected }),
    /** The ground, as in /build: soil colour, then repeating strips of each biome's ground, nearer ones lower; and the rows on it. `open`: the moving water is there to be seen. */
    strip(sg: CanvasRenderingContext2D, n: number, rows: readonly HTMLCanvasElement[], light: PenLight, open: boolean) {
      const origin = n * CHUNK, top = STRIP_H - GROUND_H, sea = atSea(n);
      let all = true;
      sg.clearRect(0, 0, CHUNK, STRIP_H);
      soilGround(sg, n, 0, STRIP_H);
      const ground = (y: number) => { if (!painter.ground(sg, origin, CHUNK, CHUNK, y, Math.min(3, Math.floor((y - top) * 4 / (GROUND_H + 5))), light)) all = false; };
      if (!painter.path(pg, origin, CHUNK)) all = false;
      // (open water from the horizon down: no strip of shingle in it, and no soil through the wavy edge of the pictures laid on it)
      if (sea) for (let y = top; y < STRIP_H; y += WAVE_STEP) sg.drawImage(path, 0, SEA_TOP, CHUNK, WAVE_STEP, 0, y, CHUNK, WAVE_STEP);
      else for (let y = top + 5; y <= STRIP_H - ROAD_LIFT; y += 6) ground(y);
      sg.drawImage(path, 0, STRIP_H - 61 - ROAD_LIFT);
      // before the road: the verge again (the top of the same picture), and on land the flowers over it; in the sea it is water, down to where the pier begins in it
      const verge = sea ? SEA_TOP + WAVE_STEP : ROAD_LIFT;
      sg.drawImage(path, 0, 0, CHUNK, verge, 0, STRIP_H - verge, CHUNK, verge);
      if (!sea) for (let y = STRIP_H - ROAD_LIFT + FRONT_ROWS; y <= STRIP_H + 6; y += 6) ground(y);
      if (sea) { if (open) openSea(sg, wrapChunk(n), top); else all = false; }
      rows.forEach((row, i) => sg.drawImage(row, 0, STRIP_H + ROW_FEET[i] - (ROW_SHEET - 1)));
      return all;
    },
  };
}

/** what the page asks for: one piece. `built` only when it has changed since the last job. */
export interface MeadowJob { n: number; light: PenLight; selected: string | null; open: boolean; built?: readonly Built[] }
/** the worker's word: more of its pictures are in, or a piece is painted (its rows, then the whole of it) */
export type MeadowWord = { ready: number } | { n: number; all: boolean; pictures: ImageBitmap[] } | { failed: true };
/** a painted piece; `asked`: what the page noted down when it asked */
export interface MeadowMade<T> { n: number; asked: T; all: boolean; pictures: ImageBitmap[] }

/** The page's side: a few pieces at a time, no more, so that the next one asked for is the one wanted most by then. */
export function createMeadowMaker<T>() {
  let worker: Worker | null = null, ready = 0, sent: readonly Built[] | null = null;
  /** asked for, in that order, and painted */
  let busy: T[] = [], made: MeadowMade<T>[] = [];
  const quit = () => { worker?.terminate(); worker = null; for (const m of made) m.pictures.forEach((b) => b.close()); busy = []; made = []; };
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    try {
      worker = new Worker(new URL('./penMeadow.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = quit;
      worker.onmessage = ({ data }: MessageEvent<MeadowWord>) => {
        if ('failed' in data) quit();
        else if ('ready' in data) ready = data.ready;
        else if (busy.length) made.push({ ...data, asked: busy.shift()! });
      };
    } catch { worker = null; }
  }
  return {
    /** there is a worker (it can still fail: then the page paints) */
    get live() { return !!worker; },
    /** goes up each time one of the worker's pictures arrives */
    get ready() { return ready; },
    /** whether it can take another, with `most` on their way */
    free: (most: number) => !!worker && busy.length + made.length < most,
    /** what is on its way */
    get coming(): readonly T[] { return [...busy, ...made.map((m) => m.asked)]; },
    ask(job: Omit<MeadowJob, 'built'>, built: readonly Built[], asked: T) {
      busy.push(asked);
      worker!.postMessage({ ...job, built: sent === built ? undefined : built } satisfies MeadowJob);
      sent = built;
    },
    take: () => made.shift() ?? null,
    stop: quit,
  };
}
