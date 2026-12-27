/**
 * A chunk's soil, and the light and dark in its caves. Both are worked out in a worker (penSoil.worker.ts) for the chunks coming up, so that running
 * along the meadow never waits for them; the page can still paint them itself, for a stroke of the soil brush or where there is no worker.
 */
import { excavate } from '../domain/penExcavation';
import { larderWork, type WarrenWork } from '../domain/penColony';
import { CHUNK, type Chunk, generateChunk } from '../domain/penWorld';
import type { DigEdit } from '../domain/valley';
import { cutaway, extendGallery, extendWarren, hollow, restock } from './penCutaway';
import { caveLamps, caveLight } from './penLamps';
import { loadTerrain, type TerrainArt } from './penTerrain';
import { letGo } from './anyCanvas';
import { soilSheet, type SoilSheet } from './penBiomeSoil';

export const SOIL_H = 768;
/** how far a colony has dug, and what it has stored */
export interface Dug { dig: number; warren: number; works: WarrenWork[]; larder: number }

export function paintSoil(data: Chunk, dug: Dug, art: TerrainArt | undefined, edits: DigEdit[], sheet?: SoilSheet) {
  const soil = cutaway(data, !generateChunk(data.id - 1).water, !generateChunk(data.id + 1).water, art, edits, sheet);
  if (dug.dig > 0) extendGallery(soil, data, 0, dug.dig);
  if (dug.warren > 0) extendWarren(soil, dug.works, 0, dug.warren, art);
  const larder = larderWork(dug.works, dug.warren);
  if (larder && dug.larder) restock(soil, larder, dug.larder, art);
  return soil;
}
/** `ready`: false while its pictures are still to be put on canvases, which the first use of them does */
export type CavePictures = ReturnType<typeof caveLight> & { ready?: boolean; /** lets go of its pictures */ drop?(): void };
export const dropCave = (light: CavePictures | null | undefined) => { if (!light) return; if (light.drop) light.drop(); else { light.glow.forEach(letGo); letGo(light.dark); } };
export const paintCave = (data: Chunk, { works, dig, warren }: Dug): CavePictures | null =>
  data.marine ? null : caveLight(hollow(data, works, dig, warren), CHUNK, SOIL_H, caveLamps(data));

/** what the page asks for: a chunk's soil, its cave light, or both */
export interface SoilJob { n: number; id: number; edits: DigEdit[]; dug: Dug; soil: boolean; cave: boolean }
export interface SoilDone { n: number; /** the soil was painted with the terrain's own art */ art: boolean; soil?: ImageBitmap; glow?: ImageBitmap[]; dark?: ImageBitmap; failed?: boolean }

/** the worker's side */
export async function soilJob(j: SoilJob): Promise<SoilDone> {
  const data = generateChunk(j.id);
  const [art, sheet] = j.soil ? await Promise.all([loadTerrain().catch(() => undefined), soilSheet(data.region)]) : [];
  excavate(data, j.edits);
  const bitmap = (c: HTMLCanvasElement) => (c as unknown as OffscreenCanvas).transferToImageBitmap();
  const out: SoilDone = { n: j.n, art: !!art };
  if (j.soil) out.soil = bitmap(paintSoil(data, j.dug, art, j.edits, sheet));
  const cave = j.cave ? paintCave(data, j.dug) : null;
  if (cave) { out.glow = cave.glow.map(bitmap); out.dark = bitmap(cave.dark); }
  return out;
}

export interface SoilMade { art: boolean; soil?: HTMLCanvasElement; cave: CavePictures | null }
/** The page's side. `ask` answers false if there is no worker to ask; `next` hands over one finished job, for the page to take one a frame (its pictures have to go to the graphics card). */
export function createSoilMaker() {
  let worker: Worker | null = null, n = 0;
  const waiting = new Map<number, (made: SoilMade | null) => void>(), ready: SoilDone[] = [];
  const quit = () => { worker?.terminate(); worker = null; const all = [...waiting.values()]; waiting.clear(); for (const f of all) f(null); };
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    try {
      worker = new Worker(new URL('./penSoil.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<SoilDone>) => { if (e.data.failed) quit(); else ready.push(e.data); };
      worker.onerror = quit;
    } catch { worker = null; }
  }
  /** cave light that waits until it is looked at: while the view walks nobody sees it, and its three pictures have to go to the graphics card */
  const later = (glow: ImageBitmap[], dark: ImageBitmap): CavePictures => {
    let made: ReturnType<typeof caveLight> | null = null;
    const get = () => made ??= { glow: glow.map(sheet), dark: sheet(dark) };
    return { get ready() { return !!made; }, get glow() { return get().glow; }, get dark() { return get().dark; },
      drop() { if (made) { made.glow.forEach(letGo); letGo(made.dark); } else { for (const b of [...glow, dark]) b.close(); } } };
  };
  const sheet = (b: ImageBitmap) => {   // (onto a canvas of our own: the colony goes on digging in it)
    const c = document.createElement('canvas');
    c.width = b.width;
    c.height = b.height;
    c.getContext('2d')!.drawImage(b, 0, 0);
    b.close();
    return c;
  };
  return {
    /** `then` gets null if the worker has failed: the page paints it itself */
    ask(job: Omit<SoilJob, 'n'>, then: (made: SoilMade | null) => void) {
      if (!worker) return false;
      waiting.set(++n, then);
      worker.postMessage({ ...job, n } satisfies SoilJob);
      return true;
    },
    next() {
      const d = ready.shift(), then = d && waiting.get(d.n);
      if (!d || !then) return;
      waiting.delete(d.n);
      then({ art: d.art, soil: d.soil && sheet(d.soil), cave: d.glow && d.dark ? later(d.glow, d.dark) : null });
    },
    stop() { waiting.clear(); quit(); },
  };
}
