/**
 * The chunk worker's brain, free of anything a page or a worker scope provides, so it can be run in-process by the tests: `chunk.worker.ts` only wires it to `self`.
 * It holds its own copy of the world's ground (the same seed and kind, with the main thread's later changes replayed on it in the order they happened) and builds chunk
 * pictures on request, one at a time, between messages. See chunkclient.ts for the other end.
 */
import { CHUNK, World, type TileState, type WorldOp } from '../domain/worldgen';
import { setCubeSize, cubeSize } from '../domain/cube';
import type { WorldKind } from '../domain/lakedistrict';
import { blocksFromTable, meshSig, buildChunk, chunkDecos, encodeDecos, type BlockOf } from '../domain/chunkbuild';
import { sanitizeGen, type GenParams } from '../domain/genparams';
import { terraceChunkMesh, terraceFarMesh, setGenParams, genParams } from '../domain/terrace';
import { chunkBuffers, farBuffers, type ChunkBuffers, type FarBuffers } from '../domain/terrainBuffers';

export type ToWorker =
  | { t: 'init'; seed: number; kind: WorldKind; size?: number; gen?: GenParams; changes: [number, TileState][]; table: Uint8ClampedArray; ops: WorldOp[] }
  | { t: 'ops'; ops: WorldOp[] }
  /** `mesh`: also cut the chunk's hill mesh (a terraced world: the work `WorldGL` would otherwise do on the page). */
  | { t: 'build'; id: number; cx: number; cy: number; mesh?: boolean }
  /** Only what stands on a chunk (trees, bushes, rocks), for ground too far off to be built. */
  | { t: 'decos'; id: number; cx: number; cy: number }
  /** A far level of the terraced world's ground (a pure function of these numbers: no `init` needed, so a worker can be used for nothing else). */
  | { t: 'far'; id: number; seed: number; cx: number; cy: number; step: number; half: number; stepped: boolean; open: number; size?: number; up?: number; inset?: number; gen?: GenParams };
export type FromWorker =
  | { t: 'ready' }
  | { t: 'built'; id: number; cx: number; cy: number; px: Uint8ClampedArray; decos: Float64Array; cover: Uint32Array; /** the ground's height under each cover word */ coverZ: Float32Array; mesh?: ChunkBuffers & { sig: number }; /** the chunk's height grid (a terraced world), for the page to adopt */ tiles?: { t: Uint8Array; b: Uint8Array }; grid?: { e: Float32Array; base?: Float32Array }; ms: number }
  | { t: 'decos'; id: number; decos: Float64Array }
  | { t: 'far'; id: number; cols: number; rows: number; step: number; cx: number; cy: number; buffers: FarBuffers; ms: number }
  | { t: 'error'; message: string; id?: number };

export class ChunkHost {
  private world: World | null = null;
  private blocks: BlockOf | null = null;
  private queue: (({ kind: 'build'; mesh: boolean } | { kind: 'decos' } | { kind: 'far'; seed: number; step: number; half: number; stepped: boolean; open: number; size: number; up: number; inset: number; gen?: GenParams }) & { id: number; cx: number; cy: number })[] = [];
  private pumping = false;

  /** `post` sends a message to the page (with what to transfer); `schedule` runs a function in a later turn (so messages that arrive meanwhile are handled first). */
  constructor(private post: (m: FromWorker, transfer: Transferable[]) => void, private schedule: (fn: () => void) => void = fn => { setTimeout(fn, 0); }) {}

  message(m: ToWorker) {
    try {
      if (m.t === 'init') {
        this.world = new World(m.seed, m.changes, m.kind, null, m.size ?? 0, m.gen);
        this.blocks = blocksFromTable(m.table);
        for (const op of m.ops) this.world.apply(op);
        this.post({ t: 'ready' }, []);
      } else if (m.t === 'ops') {
        if (!this.world) throw new Error('changes before init');
        for (const op of m.ops) this.world.apply(op);
      } else if (m.t === 'far') {
        this.queue.push({ kind: 'far', id: m.id, seed: m.seed, cx: m.cx, cy: m.cy, step: m.step, half: m.half, stepped: m.stepped, open: m.open, size: m.size ?? 0, up: m.up ?? 1, inset: m.inset ?? 0, gen: m.gen });
        this.pump();
      } else if (m.t === 'decos') {
        this.queue.push({ kind: 'decos', id: m.id, cx: m.cx, cy: m.cy });
        this.pump();
      } else {
        this.queue.push({ kind: 'build', mesh: !!m.mesh, id: m.id, cx: m.cx, cy: m.cy });
        this.pump();
      }
    } catch (e) { this.post({ t: 'error', message: e instanceof Error ? e.message : String(e) }, []); }
  }

  private pump() {
    if (this.pumping) return;
    this.pumping = true;
    this.schedule(() => {
      this.pumping = false;
      const job = this.queue.shift();
      if (!job) return;
      try {
        const t0 = performance.now();
        if (job.kind === 'far') {
          const was = cubeSize(), wasGen = genParams(); setCubeSize(job.size); setGenParams(job.gen ? sanitizeGen(job.gen) : null);   // (a planet's far ground is its own field; the world this worker may hold keeps its size)
          try {
            const g = terraceFarMesh(job.seed, job.cx, job.cy, job.step, job.half, job.stepped, job.open, job.up, job.inset);
            let r = g.next(); while (!r.done) r = g.next();
            const { cols, rows, step, cx, cy } = r.value;
            const buffers = farBuffers(r.value, job.size, job.size > 0 && job.half === job.size / 2);
            const transfer: Transferable[] = [buffers.vertices.buffer, buffers.heights.buffer];
            if (buffers.caps) transfer.push(buffers.caps.buffer);
            if (buffers.bounds) transfer.push(buffers.bounds.buffer);
            this.post({ t: 'far', id: job.id, cols, rows, step, cx, cy, buffers, ms: performance.now() - t0 }, transfer);
          } finally { setCubeSize(was); setGenParams(wasGen); }
        } else if (job.kind === 'decos') {
          if (!this.world) throw new Error('decos before init');
          const decos = encodeDecos(chunkDecos(this.world, job.cx, job.cy));
          this.post({ t: 'decos', id: job.id, decos }, [decos.buffer]);
        } else {
          if (!this.world || !this.blocks) throw new Error('build before init');
          const { px, decos, cover, coverZ } = buildChunk(this.world, this.blocks, null, job.cx, job.cy), fld = this.world.field;
          // the hill mesh, from this worker's own copy of the field (the same grids, relief and water as the page's)
          const raw = job.mesh && fld ? terraceChunkMesh(fld.grid(job.cx, job.cy).e, job.cx, job.cy, (x, y) => fld.waterSheetAt(x, y), (x, y) => fld.heightAt(x, y)) : undefined;
          const mesh = raw ? { ...chunkBuffers(raw, job.cx, job.cy, CHUNK), sig: meshSig(raw) } : undefined;
          const g = fld ? fld.grid(job.cx, job.cy) : undefined, grid = g ? { e: g.e.slice(), base: g.base?.slice() } : undefined;   // (copies: the worker keeps its own)
          const tiles = fld ? this.world.ownTiles(job.cx, job.cy) : undefined;
          const encoded = encodeDecos(decos);
          const transfer: Transferable[] = [px.buffer, encoded.buffer, cover.buffer, coverZ.buffer];
          if (tiles) transfer.push(tiles.t.buffer, tiles.b.buffer);
          if (grid) { transfer.push(grid.e.buffer); if (grid.base) transfer.push(grid.base.buffer); }
          if (mesh) transfer.push(mesh.vertices.buffer, mesh.water.buffer, mesh.idx.buffer, mesh.widx.buffer);
          this.post({ t: 'built', id: job.id, cx: job.cx, cy: job.cy, px, decos: encoded, cover, coverZ, mesh, tiles, grid, ms: performance.now() - t0 }, transfer);
        }
      } catch (e) { this.post({ t: 'error', message: e instanceof Error ? e.message : String(e), id: job.id }, []); }
      if (this.queue.length) this.pump();
    });
  }
}
