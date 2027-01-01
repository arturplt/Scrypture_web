/**
 * The page's end of the chunk worker (workers/chunkHost.ts). The map asks for the chunks it needs every frame (`request`, nearest first is decided here, from where
 * `tick` was last told the plane is, or by `cost`); at most `maxInFlight` are with a worker at a time; finished ones come back from `tick` as pictures to store.
 *
 * The worker builds from its own copy of the ground. Every change made to the main thread's `World` (see `World.record`) is passed to `push` and goes to the worker, in
 * order, before the next build is asked for, so a chunk is never built from older ground than the page had when it asked. A change made after that (`noteDirty`, told by
 * the ecosystem's dirty chunks) marks the chunk in flight as stale, so the map builds it again: the same thing it does for a built chunk.
 *
 * There may be several workers (`workers`): each holds the whole ground and hears of every change, and a build goes to the one with the least to do.
 *
 * If a worker cannot start, errors or is silent for `startTimeoutMs`, `state` becomes 'failed' and the map goes back to building on its own thread.
 */
import { CHUNK, tileKey, type TileState, type WorldOp } from '../domain/worldgen';
import type { WorldKind } from '../domain/lakedistrict';
import type { GenParams } from '../domain/genparams';
import { decodeDecos, type Deco } from '../domain/chunkbuild';
import type { FromWorker, ToWorker } from '../workers/chunkHost';

/** What a Worker is to this file (a real one, or a test's stand-in). */
export interface WorkerLike {
  postMessage(m: ToWorker, transfer?: Transferable[]): void;
  onmessage: ((e: { data: FromWorker }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate(): void;
}
export interface BuiltChunk { key: number; cx: number; cy: number; px: Uint8ClampedArray; decos: Deco[]; cover: Uint32Array; coverZ: Float32Array; /** the hill mesh, when it was asked for (`wantMesh`) and the world has hills */ mesh?: Extract<FromWorker, { t: 'built' }>['mesh']; /** the worker's height grid for the chunk, and the page field's epoch when it was asked (see `TerraceField.adoptGrid`) */ grid?: { e: Float32Array; base?: Float32Array }; /** and its tiles (`World.adoptTiles`) */ tiles?: { t: Uint8Array; b: Uint8Array }; epoch: number; /** the ground changed under it while it was being built: build it again */ stale: boolean; ms: number }
export interface ChunkInit { seed: number; kind: WorldKind; /** the world's size, if it is a globe (see globe.ts) */ size?: number; /** the world's generation settings, if it has any */ gen?: GenParams; changes: [number, TileState][]; table: Uint8ClampedArray; ops: WorldOp[] }

export class ChunkClient {
  state: 'starting' | 'ready' | 'failed' = 'starting';
  /** Why it failed, for the readout. */
  failure = '';
  private crew: { w: WorkerLike; ready: boolean; jobs: number }[] = [];
  private pending: WorldOp[] = [];
  private queue = new Map<number, { cx: number; cy: number; seen: number }>();
  private inflight = new Map<number, { key: number; cx: number; cy: number; stale: boolean; epoch: number; sent: number; by: number }>();
  private inflightKey = new Map<number, number>();
  private done: BuiltChunk[] = [];
  private decoJobs = new Map<number, { cx: number; cy: number }>();
  private decoDone: { cx: number; cy: number; decos: Deco[] }[] = [];
  private nextId = 1;
  private frame = 0;
  private fx = 0;
  private fy = 0;
  private started: number;
  /** Also have the worker cut each chunk's hill mesh (set once the 3D view is up: the flat view does not use meshes). */
  wantMesh = false;
  /** For the ?perf readout: chunks built, and the worker's own time for the last one (ms). */
  builtN = 0; lastMs = 0;
  /** For the ?perf readout (reset by the reader): ms from posting a build to its result arriving (queueing in the worker plus the build), the worst of them, and results that came back already stale. */
  /** ms from asking the worker for a chunk to having it, eased over the last few. */
  latency = 100;
  latSum = 0; latN = 0; latMax = 0; staleN = 0;

  constructor(spawn: () => WorkerLike, init: ChunkInit, private opts: { /** how many workers share the building */ workers?: number; maxInFlight?: number; startTimeoutMs?: number; now?: () => number; /** the page's ground epoch now (a terraced world's `field.epoch`) */ epoch?: () => number } = {}) {
    this.started = this.now();
    try {
      const n = Math.max(1, opts.workers ?? 1);
      for (let i = 0; i < n; i++) {
        const w = spawn(), table = i < n - 1 ? init.table.slice() : init.table;   // (the table is handed over, not copied: each but the last gets one of its own)
        this.crew.push({ w, ready: false, jobs: 0 });
        w.onmessage = e => this.onMessage(e.data, i);
        w.onerror = e => this.fail(e instanceof Error ? e.message : 'worker error');
        w.postMessage({ t: 'init', ...init, table }, [table.buffer]);
      }
    } catch (e) {
      this.fail(e instanceof Error ? e.message : 'could not start the worker');
    }
  }
  private now() { return this.opts.now ? this.opts.now() : performance.now(); }

  /** Is the worker building chunks (the map should ask it, not build itself)? While it is still starting the map waits. */
  get active() { return this.state === 'ready'; }
  get waiting() { return this.state === 'starting'; }
  get busy() { return this.inflight.size + this.queue.size; }

  /** A change made to the main thread's world (see `World.record`). */
  push(op: WorldOp) { if (this.state !== 'failed') this.pending.push(op); }

  /** Ask for a chunk (every frame it is still wanted: asking again is free, a chunk not asked for lately is forgotten). */
  request(cx: number, cy: number) {
    if (this.state === 'failed') return;
    const key = tileKey(cx, cy), q = this.queue.get(key);
    if (this.inflightKey.has(key) || this.done.some(d => d.key === key)) return;   // (with the worker, or built and waiting to be taken by the next `tick`: asking again would build it twice)
    if (q) { q.seen = this.frame; return; }
    this.queue.set(key, { cx, cy, seen: this.frame });
  }

  /**
   * Ask for only what stands on a chunk (trees, bushes, rocks): ground too far off to be built. It gives way to the builds: false when it was not taken, because a chunk is waiting
   * or the workers already have a couple of these each; ask again in a later frame. The answers come from `takeDecos`.
   */
  requestDecos(cx: number, cy: number): boolean {
    if (this.state !== 'ready' || this.queue.size || this.pending.length || this.decoJobs.size >= 2 * this.crew.length) return false;
    let to = -1; this.crew.forEach((w, i) => { if (w.ready && (to < 0 || w.jobs < this.crew[to].jobs)) to = i; });
    if (to < 0 || this.crew[to].jobs) return false;
    const id = this.nextId++; this.decoJobs.set(id, { cx, cy });
    this.crew[to].w.postMessage({ t: 'decos', id, cx, cy });
    return true;
  }
  takeDecos() { const out = this.decoDone; if (out.length) this.decoDone = []; return out; }

  /** The ground of this chunk changed on the page: a build under way will be out of date. */
  noteDirty(key: number) {
    const id = this.inflightKey.get(key); if (id === undefined) return;
    const j = this.inflight.get(id); if (j) j.stale = true;
  }

  /** Which chunk goes to the worker first (the lowest), if not the nearest to `tick`'s point; Infinity: not worth building any more. */
  cost: ((cx: number, cy: number) => number) | null = null;

  /** Once a frame: `x, y` is where the plane is (what is nearest is built first). Sends changes and new requests; gives back what has been built since. */
  tick(x: number, y: number): BuiltChunk[] {
    this.frame++; this.fx = x; this.fy = y;
    if (this.state === 'starting' && this.now() - this.started > (this.opts.startTimeoutMs ?? 4000)) this.fail('the worker did not start in time');
    if (this.state === 'ready') this.dispatch();
    const out = this.done; this.done = [];
    return out;
  }

  private dispatch() {
    if (this.pending.length) { const ops = this.pending.splice(0); for (const c of this.crew) c.w.postMessage({ t: 'ops', ops }); }   // (to one still starting too: messages keep their order)
    const each = this.opts.maxInFlight ?? 4, room = this.crew.reduce((n, c) => n + (c.ready ? each - c.jobs : 0), 0);
    if (room <= 0 || !this.queue.size) return;
    const list: { key: number; cx: number; cy: number; d: number }[] = [], cost = this.cost ?? ((cx, cy) => Math.hypot((cx + 0.5) * CHUNK - this.fx, (cy + 0.5) * CHUNK - this.fy));
    for (const [key, q] of this.queue) {
      if (q.seen < this.frame - 2) { this.queue.delete(key); continue; }   // (not asked for lately: the plane has moved on)
      if (this.inflightKey.has(key)) continue;
      const d = cost(q.cx, q.cy); if (d < Infinity) list.push({ key, cx: q.cx, cy: q.cy, d }); else this.queue.delete(key);
    }
    list.sort((a, b) => a.d - b.d);
    for (const c of list.slice(0, room)) {
      const id = this.nextId++; let by = -1;
      this.crew.forEach((w, i) => { if (w.ready && w.jobs < each && (by < 0 || w.jobs < this.crew[by].jobs)) by = i; });
      this.queue.delete(c.key); this.crew[by].jobs++;
      this.inflight.set(id, { key: c.key, cx: c.cx, cy: c.cy, stale: false, epoch: this.opts.epoch?.() ?? 0, sent: this.now(), by }); this.inflightKey.set(c.key, id);
      this.crew[by].w.postMessage({ t: 'build', id, cx: c.cx, cy: c.cy, mesh: this.wantMesh });
    }
  }

  private onMessage(m: FromWorker, from: number) {
    if (this.state === 'failed') return;
    if (m.t === 'ready') { this.crew[from].ready = true; if (this.state === 'starting') this.state = 'ready'; return; }   // (the first one ready starts the building, the others join in)
    if (m.t === 'error') { this.fail(m.message); return; }
    if (m.t === 'decos') { const at = this.decoJobs.get(m.id); this.decoJobs.delete(m.id); if (at) this.decoDone.push({ ...at, decos: decodeDecos(m.decos) }); return; }
    if (m.t === 'far') return;   // (far levels have a client of their own)
    const j = this.inflight.get(m.id);
    if (!j) return;
    this.inflight.delete(m.id); this.inflightKey.delete(j.key); this.crew[j.by].jobs--;
    this.builtN++; this.lastMs = m.ms;
    { const lat = this.now() - j.sent; this.latency += (Math.min(2000, lat) - this.latency) * 0.2; this.latSum += lat; this.latN++; this.latMax = Math.max(this.latMax, lat); if (j.stale) this.staleN++; }
    this.done.push({ key: j.key, cx: j.cx, cy: j.cy, px: m.px, decos: decodeDecos(m.decos), cover: m.cover, coverZ: m.coverZ, mesh: m.mesh, tiles: m.tiles, grid: m.grid, epoch: j.epoch, stale: j.stale, ms: m.ms });
    if (this.state === 'ready') this.dispatch();   // (the next one goes at once: waiting for the next frame would leave the worker idle, and at a few frames a second that is most of the time)
  }

  private fail(why: string) {
    if (this.state === 'failed') return;
    this.state = 'failed'; this.failure = why;
    this.queue.clear(); this.inflight.clear(); this.inflightKey.clear(); this.decoJobs.clear(); this.pending = [];
    for (const c of this.crew) try { c.w.terminate(); } catch { /* already gone */ }
  }

  terminate() { this.fail('closed'); }
}


/**
 * The far levels of the terraced world's ground, built in a worker of their own (no world state is needed, so it is started with nothing; a level takes a while and must
 * never hold up chunk builds). One request at a time, as the map asks for them. On an error it fails and the map builds the level itself, as it always did.
 */
export type FarResult = Extract<FromWorker, { t: 'far' }>;
export class FarClient {
  state: 'ready' | 'failed' = 'ready';
  failure = '';
  private worker: WorkerLike;
  private nextId = 1;
  private waiting: number | null = null;
  private result: FarResult | null = null;
  private sent = 0;
  /** For the ?perf readout. `lastLat`: ms from asking for a level to its result arriving. */
  builtN = 0; lastMs = 0; lastLat = 0;
  constructor(spawn: () => WorkerLike) {
    try {
      this.worker = spawn();
      this.worker.onmessage = e => this.onMessage(e.data);
      this.worker.onerror = e => this.fail(e instanceof Error ? e.message : 'worker error');
    } catch (e) {
      this.worker = { postMessage() {}, onmessage: null, onerror: null, terminate() {} };
      this.fail(e instanceof Error ? e.message : 'could not start the worker');
    }
  }
  get active() { return this.state === 'ready'; }
  /** Ask for one level; only one at a time (the map waits for `take` before asking again). */
  request(seed: number, cx: number, cy: number, step: number, half: number, stepped: boolean, open = 0, size = 0, up = 1, inset = 0, gen?: GenParams) {
    if (this.state !== 'ready' || this.waiting !== null) return;
    this.waiting = this.nextId++; this.sent = performance.now();
    this.worker.postMessage({ t: 'far', id: this.waiting, seed, cx, cy, step, half, stepped, open, size, up, inset, ...(gen ? { gen } : {}) });
  }
  get busy() { return this.waiting !== null && !this.result; }
  /** The level that has been built, once. */
  take(): FarResult | null { const r = this.result; this.result = null; if (r) this.waiting = null; return r; }
  private onMessage(m: FromWorker) {
    if (m.t === 'far' && m.id === this.waiting) { this.builtN++; this.lastMs = m.ms; this.lastLat = performance.now() - this.sent; this.result = m; }
    else if (m.t === 'error') this.fail(m.message);
  }
  private fail(why: string) {
    if (this.state === 'failed') return;
    this.state = 'failed'; this.failure = why; this.waiting = null; this.result = null;
    try { this.worker.terminate(); } catch { /* already gone */ }
  }
  terminate() { this.fail('closed'); }
}
