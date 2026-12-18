import type { PenLight } from './penLight';
/**
 * The page's end of the pen's worker (penWorker.ts): it hands the three scenes' canvases over (transferControlToOffscreen), and then only sends numbers.
 * Opt-in for now (`?worker`): a worker draws a frame later than the page moves Bóbr and the sign, which the main-thread drawing never does.
 * `start` resolves to null when anything is missing (no OffscreenCanvas, no WebGL in a worker, no answer in a few seconds): the caller then draws on the page as before, with fresh canvases.
 */
import type { LifeFrame, LifeSpec } from './penLife';
import type { PenPerf } from './penGl';
import type { TreeDesign } from '../domain/trees/design';
import type { FromWorker, ToWorker, TreeCmd, WLayer } from './penWorkerProto';

export interface PenWorkerClient {
  canvases: HTMLCanvasElement[];
  resize(k: number, w: number, h: number, dpr: number): void;
  /** send what to draw: `mask` the scenes (bit k), `stages[k]` their packed layers, and the oaks to paint */
  frame(mask: number, stages: (Float64Array | null)[], night: number, windOn: boolean, life: LifeFrame | null, trees: TreeCmd[], light: PenLight): void;
  bitmap(i: number, version: number, bitmap: ImageBitmap): void;
  /** a compiled wildlife page, once per generation (transferred) */
  page(gen: number, id: number, bitmap: ImageBitmap): void;
  /** frees a page (the budget made room for another) */
  dropPage(gen: number, id: number): void;
  /** the actor that draws in place of layer `i` (null: back to its own picture); a Float32Array of penSprites.ts ACTOR numbers */
  actor(i: number, a: Float32Array | null): void;
  destroy(): void;
}

export const workerSupported = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

export function startPenWorker(o: { hosts: (HTMLElement | null)[]; before: Element | null; layers: WLayer[]; life: LifeSpec; designs: TreeDesign[]; noupload: boolean; onLost: () => void }): Promise<PenWorkerClient | null> {
  if (!workerSupported() || o.hosts.some(h => !h)) return Promise.resolve(null);
  const canvases = o.hosts.map((h, k) => { const c = document.createElement('canvas'); c.className = 'scene-gl'; c.setAttribute('aria-hidden', 'true'); h!.insertBefore(c, k === 0 ? o.before : null); return c; });
  const worker = new Worker(new URL('./pen.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  const cleanup = () => { worker.terminate(); canvases.forEach(c => c.remove()); };
  return new Promise(resolve => {
    let done = false, client: PenWorkerClient | null = null;
    const finish = (c: PenWorkerClient | null) => { if (done) return; done = true; clearTimeout(timer); if (!c) cleanup(); resolve(c); };
    const timer = setTimeout(() => finish(null), 5000);
    worker.onerror = () => { if (!done) finish(null); else o.onLost(); };
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.t === 'ready') {
        client = {
          canvases,
          resize: (k, w, h, dpr) => send({ t: 'resize', k, w, h, dpr }),
          frame: (mask, stages, night, windOn, life, trees, light) => send({ t: 'frame', mask, stages, night, windOn, life, trees, light }),
          bitmap: (i, version, bitmap) => send({ t: 'bmp', i, version, bitmap }, [bitmap]),
          page: (gen, id, bitmap) => send({ t: 'page', gen, id, bitmap }, [bitmap]),
          dropPage: (gen, id) => send({ t: 'dropPage', gen, id }),
          actor: (i, a) => send({ t: 'actor', i, a }),
          destroy: () => { send({ t: 'stop' }); setTimeout(cleanup, 50); const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) pf.contexts -= 3; },
        };
        const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) pf.contexts += 3;
        finish(client);
      } else if (m.t === 'fail') { console.warn(`[pen] worker drawing not used: ${m.why}`); finish(null); }
      else if (m.t === 'lost') o.onLost();
      else if (m.t === 'stats') { const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) { pf.stageDraws += m.stageDraws; pf.layerDraws += m.layerDraws; pf.uploads = (pf.uploads ?? 0) + m.uploads; const w = pf as PenPerf & { workerPaints?: number; workerPaintMs?: number }; w.workerPaints = (w.workerPaints ?? 0) + m.paints; w.workerPaintMs = (w.workerPaintMs ?? 0) + m.paintMs; pf.animalDraws = (pf.animalDraws ?? 0) + (m.animalDraws ?? 0); pf.pageUploads = (pf.pageUploads ?? 0) + (m.pageUploads ?? 0); pf.uploadedBytes = (pf.uploadedBytes ?? 0) + (m.pageBytes ?? 0); pf.evictions = (pf.evictions ?? 0) + (m.pageDrops ?? 0); } }
    };
    const offs = canvases.map(c => c.transferControlToOffscreen());
    send({ t: 'init', canvases: offs, layers: o.layers, life: o.life, designs: o.designs, noupload: o.noupload }, offs);
  });
}
