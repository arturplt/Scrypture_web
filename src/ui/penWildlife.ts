/** Wildlife on texture pages: the compiled manifest (scripts/build-wildlife-pages.py), and the pure maths that turns a wanderer into one quad. No DOM here, so it is testable and the worker can share it. */
import type { Pose } from '../domain/birds';

export interface WFrame { page: number; x: number; y: number; w: number; h: number; ox: number; oy: number }
export interface WLevel { group: string; unit: number; cell: [number, number]; pivot: [number, number]; frames: WFrame[] }
export interface WClip { source: 'gait' | 'strip'; /** canvas pixels are this many level-0 art pixels (the idle clip says: 3 for every compiled species so far) */ canvasUnit?: number; /** a clip made from another clip's frame (`walk:0`: an animal's idle): same rectangles, no pixels of its own */ alias?: string; /** gait clips: the scale that matches their body to the strip's (the unit of each level already includes it) */ fit?: number; fps: number; loop: boolean; facing: 'right' | 'left'; strideL0?: number; levels: WLevel[] }
export interface WPage { id: number; group: string; file: string; w: number; h: number }
export interface WManifest { version: number; hash: string; gutter: number; pages: WPage[]; ids: Record<string, string>; art: Record<string, Record<string, WClip>> }

/** one quad: a rectangle on a page (pixels), and where it goes (world pixels, y down) */
export interface Quad { page: number; sx: number; sy: number; sw: number; sh: number; x: number; y: number; w: number; h: number; flip: boolean }

/** the art a gameplay id (b02, B01-05) draws with; never guessed from a name */
export const artOf = (m: WManifest, id: string): string | undefined => m.ids[id];

/** projected body height (device px) → level 0 near, 1 middle, 2 distant. 15% hysteresis around 24 and 64; `prev` is the level it had. */
export const LOD_EDGES = [64, 24] as const;
export function pickLevel(px: number, prev: number | null, band = 0.15): 0 | 1 | 2 {
  const raw = px >= LOD_EDGES[0] ? 0 : px >= LOD_EDGES[1] ? 1 : 2;
  if (prev === null || prev === raw) return raw;
  // only leave the old level once past its edge by the band
  const lo = prev === 0 ? LOD_EDGES[0] * (1 - band) : prev === 1 ? LOD_EDGES[1] * (1 - band) : 0;
  const hi = prev === 1 ? LOD_EDGES[0] * (1 + band) : prev === 2 ? LOD_EDGES[1] * (1 + band) : Infinity;
  if (px >= lo && px < hi) return prev as 0 | 1 | 2;
  return raw;
}

/** the gait levels are 0..2 (a level's `unit` is its cell's world size in level-0 pixels, times `fit`); a strip clip has the one native level */
export const levelOf = (clip: WClip, lod: number): WLevel => clip.levels[Math.min(lod, clip.levels.length - 1)];

/** walking phase advances by distance / stride (stride in level-0 pixels), so the feet follow the ground. Returns the new phase in cycles. */
export function advancePhase(phase: number, distanceL0: number, strideL0: number): number {
  const p = phase + Math.abs(distanceL0) / strideL0;
  return p - Math.floor(p);
}
/** a phase (cycles) → frame index; the same phase picks the same pose at every level, so a level switch keeps the step */
export const frameAt = (phase: number, count: number) => Math.min(count - 1, Math.floor((phase - Math.floor(phase)) * count));

/** the strip frame stepWanderer uses → the clip and frame to draw. Flight frame numbers 2,3,4 → flight[0..2]. */
export function clipFor(pose: Pose, frame: number, moving: boolean): { clip: string; frame: number } {
  if (pose === 'fly') return { clip: 'flight', frame: Math.max(0, Math.min(2, frame - 2)) };
  if (pose === 'eat') return { clip: frame === 1 ? 'peck' : 'idle', frame: 0 };
  return moving ? { clip: 'walk', frame: -1 } : { clip: 'idle', frame: 0 };
}

/**
 * The quad for a frame. `ax, ay` is the world anchor (the pivot lands there, rounded to a whole pixel),
 * `scale` the world scale of a level-0 pixel, `flip` mirrors around the same anchor.
 * Drawn at the anchor minus the scaled (pivot - trim origin), as the roadmap says.
 */
export function quadFor(clip: WClip, lod: number, frame: number, ax: number, ay: number, scale: number, flip: boolean): Quad {
  const lv = levelOf(clip, lod), f = lv.frames[Math.max(0, Math.min(lv.frames.length - 1, frame))];
  const k = lv.unit * scale, rx = Math.round(ax), ry = Math.round(ay);
  const dx = (f.ox - lv.pivot[0]) * k, dy = (f.oy - lv.pivot[1]) * k, w = f.w * k, h = f.h * k;
  // mirrored: the frame's trimmed rect reflects about the anchor
  const x = flip ? rx - dx - w : rx + dx;
  return { page: f.page, sx: f.x, sy: f.y, sw: f.w, sh: f.h, x, y: ry + dy, w, h, flip };
}

/** a ground box (world px) for taps, from the pivot and the species' level-0 body: stable across frames, levels and flips */
export function hitBox(clip: WClip, ax: number, ay: number, scale: number): { x: number; y: number; w: number; h: number } {
  const lv = clip.levels[0], k = lv.unit * scale;
  const bw = lv.cell[0] * 0.6 * k, bh = lv.pivot[1] * 0.75 * k;
  return { x: ax - bw / 2, y: ay - bh, w: bw, h: bh };
}

export async function loadManifest(base: string, fetcher: typeof fetch = fetch): Promise<WManifest> {
  const cur = await (await fetcher(`${base}assets/wildlife/current.json`)).json() as { dir: string };
  const m = await (await fetcher(`${base}assets/wildlife/${cur.dir}/manifest.json`)).json() as WManifest;
  if (m.version !== 1) throw new Error('wildlife manifest version');
  return m;
}
export const pageUrl = (base: string, m: WManifest, p: WPage) => `${base}assets/wildlife/${m.hash}/${p.file}`;

/** moving faster than this (canvas px a second) plays the hop (fast) clip instead of the walk */
export const HOP_FAST = 24;

export interface WildState { x: number; h: number; dir: 1 | -1; pose: Pose; frame: number }

/**
 * Drives one bird's actor: which clip, which frame, which level, and the numbers to send (penSprites.ts ACTOR order).
 * It keeps the walking phase, so the feet follow the ground (distance over stride) and a level switch keeps the step.
 */
export class WildDriver {
  private phase = 0; private lod: number | null = null; private lastX: number | null = null; private key = '';
  /** canvas pixels to one level-0 pixel of the art: a species' strip frame is 32/48/64 px and the gait cells 96 (the strip clips' `unit` says how many) */
  private scale: number;
  constructor(private clips: Record<string, WClip>, readonly gen: number) { this.scale = 1 / (clips.idle.canvasUnit ?? clips.idle.levels[0].unit); }

  /** `px`: device pixels in one canvas pixel; the result is `undefined` when nothing changed since the last call (a hidden bird is an actor on page -1) */
  step(s: WildState, dt: number, cw: number, ch: number, px: number, away: boolean, still: boolean): Float32Array | undefined {
    if (away) { this.lastX = null; return this.send('away', new Float32Array([this.gen, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0])); }   // (page -1: the actor draws nothing, and the layer's old picture does not show through)
    const walk = this.clips.walk;
    const dx = this.lastX === null ? 0 : s.x - this.lastX;
    this.lastX = s.x;
    const speed = dt > 0 ? Math.abs(dx) / dt : 0;
    const moving = !still && s.pose === 'idle' && Math.abs(dx) > 1e-4;
    const pick = still ? { clip: 'idle', frame: 0 } : clipFor(s.pose, s.frame, moving);
    let name = pick.clip, frame = pick.frame;
    if (name === 'walk') {
      if (speed > HOP_FAST && this.clips.run) name = 'run';
      const clip = this.clips[name];
      this.phase = advancePhase(this.phase, Math.abs(dx) / this.scale, clip.strideL0 ?? 33.6);
      frame = frameAt(this.phase, clip.levels[0].frames.length);
    } else if (s.pose !== 'idle' || still) this.phase = 0;   // (a bird that has stopped starts its next walk on the same foot)
    const clip = this.clips[name] ?? walk;
    // the visible body at the standing pose decides the level, so a bob cannot switch it
    const body = this.clips.idle.levels[0].frames[0].h * this.clips.idle.levels[0].unit * this.scale * px;
    this.lod = pickLevel(body, this.lod);
    const lift = name === 'flight' ? s.h : 0;   // (a baked ground clip has its own hop)
    const q = quadFor(clip, this.lod, frame, s.x, ch - lift, this.scale, !still && s.dir < 0);
    const key = `${q.page} ${q.sx} ${q.sy} ${q.x} ${q.y} ${q.flip}`;
    return this.send(key, new Float32Array([this.gen, q.page, q.sx, q.sy, q.sw, q.sh, q.x / cw, q.y / ch, q.w / cw, q.h / ch, q.flip ? 1 : 0]));
  }
  private send(key: string, a: Float32Array) { if (key === this.key) return undefined; this.key = key; return a; }
  level() { return this.lod; }
}

/**
 * Which pages are resident, under a byte budget (the roadmap starts at 16 MiB for mobile). A page used within `pinMs` is in use and never dropped;
 * otherwise the least recently used goes first. Pure bookkeeping: penWildStore.ts does the loading and the worker the freeing.
 */
export class PageResidency {
  private pages = new Map<number, { bytes: number; used: number }>();
  constructor(readonly budget: number, private pinMs = 1000) {}
  get bytes() { let n = 0; for (const p of this.pages.values()) n += p.bytes; return n; }
  has(id: number) { return this.pages.has(id); }
  ids() { return [...this.pages.keys()]; }
  touch(id: number, now: number) { const p = this.pages.get(id); if (p) p.used = now; }
  /** the pages to drop so `bytes` more fit at time `now` ([] if they already do), or null when even dropping everything not in use is not enough */
  plan(bytes: number, now: number): number[] | null {
    let total = this.bytes + bytes;
    if (total <= this.budget) return [];
    const out: number[] = [];
    for (const [id, p] of [...this.pages].sort((a, b) => a[1].used - b[1].used)) {
      if (now - p.used < this.pinMs) continue;
      out.push(id); total -= p.bytes;
      if (total <= this.budget) return out;
    }
    return null;
  }
  add(id: number, bytes: number, now: number) { this.pages.set(id, { bytes, used: now }); }
  remove(id: number) { this.pages.delete(id); }
  clear() { this.pages.clear(); }
}
