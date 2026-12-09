/** The map editor's work, without a screen: what a drawn map is, the edits, the checks, and making a playable level of it. */
import type { Level, Point } from './levels';
import type { Segment } from './physics';

/** `ground` runs left to right (the end walls are added when it is played); platforms are closed shapes. Metres, y down. */
export interface Draft { ground: Point[]; platforms: Point[][]; cones: Point[]; spikes: Point[]; target: Point; start: Point }
export type Tool = 'ground' | 'platform' | 'cone' | 'spike' | 'target' | 'start' | 'erase';
/** Something that can be taken hold of. For a platform, `j` is the corner, or -1 for the whole of it. */
export type Grip = { kind: 'ground' | 'cone' | 'spike'; i: number } | { kind: 'platform'; i: number; j: number } | { kind: 'target' | 'start' };

export const SNAP = 0.25, WALL = 20;
export const LIMITS = { ground: 300, platforms: 40, items: 60, reach: 400 };

export const emptyDraft = (): Draft => ({ ground: [[-8, 0], [30, 0]], platforms: [], cones: [[10, -0.5]], spikes: [], target: [24, -0.5], start: [0, -0.75] });

const clamp = (v: number) => Math.max(-LIMITS.reach, Math.min(LIMITS.reach, Math.round(v / SNAP) * SNAP));
export const snap = (p: Point): Point => [clamp(p[0]), clamp(p[1])];

export function makeLevel(d: Draft): Level {
  const first = d.ground[0], last = d.ground[d.ground.length - 1];
  const ground: Point[] = [[first[0], first[1] - WALL], ...d.ground, [last[0], last[1] - WALL]];
  const edges = (line: readonly Point[]): Segment[] => line.slice(1).map((b, i) => [line[i][0], line[i][1], b[0], b[1]] as const);
  return { name: '', ground, platforms: d.platforms, segments: [...edges(ground), ...d.platforms.flatMap(p => edges([...p, p[0]]))], apples: d.cones, spikes: d.spikes, flower: d.target, start: d.start };
}

export function inside(poly: readonly Point[], [x, y]: Point): boolean {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) in_ = !in_;
  }
  return in_;
}

/** The thing under `p`, within `r` metres. Items lie over corners, corners over whole platforms. */
export function gripAt(d: Draft, p: Point, r: number): Grip | null {
  let best: Grip | null = null, near = r;
  const offer = (q: Point, g: Grip) => { const far = Math.hypot(q[0] - p[0], q[1] - p[1]); if (far < near) { near = far; best = g; } };
  d.cones.forEach((q, i) => offer(q, { kind: 'cone', i }));
  d.spikes.forEach((q, i) => offer(q, { kind: 'spike', i }));
  offer(d.target, { kind: 'target' });
  offer(d.start, { kind: 'start' });
  if (best) return best;
  d.ground.forEach((q, i) => offer(q, { kind: 'ground', i }));
  d.platforms.forEach((poly, i) => poly.forEach((q, j) => offer(q, { kind: 'platform', i, j })));
  if (best) return best;
  const i = d.platforms.findIndex(poly => inside(poly, p));
  return i < 0 ? null : { kind: 'platform', i, j: -1 };
}

/** Drag what is held from `from` to `to`. A ground point cannot pass its neighbours. */
export function drag(d: Draft, g: Grip, from: Point, to: Point): Draft {
  const p = snap(to);
  const set = <T,>(list: T[], i: number, v: T) => list.map((x, k) => (k === i ? v : x));
  switch (g.kind) {
    case 'target': return { ...d, target: p };
    case 'start': return { ...d, start: p };
    case 'cone': return { ...d, cones: set(d.cones, g.i, p) };
    case 'spike': return { ...d, spikes: set(d.spikes, g.i, p) };
    case 'ground': {
      const lo = d.ground[g.i - 1]?.[0] ?? -LIMITS.reach, hi = d.ground[g.i + 1]?.[0] ?? LIMITS.reach;
      return { ...d, ground: set(d.ground, g.i, [Math.max(lo, Math.min(hi, p[0])), p[1]]) };
    }
    case 'platform': {
      if (g.j >= 0) return { ...d, platforms: set(d.platforms, g.i, set(d.platforms[g.i], g.j, p)) };
      const [dx, dy] = snap([to[0] - from[0], to[1] - from[1]]);
      return { ...d, platforms: set(d.platforms, g.i, d.platforms[g.i].map(([x, y]) => [clamp(x + dx), clamp(y + dy)] as const)) };
    }
  }
}

/** A tap with a tool on empty space (or with the eraser, on anything). Returns the same draft when there is nothing to do. */
export function tap(d: Draft, tool: Tool, at: Point, r: number): Draft {
  const p = snap(at);
  if (tool === 'erase') {
    const g = gripAt(d, at, r);
    const drop = <T,>(list: T[], i: number) => list.filter((_, k) => k !== i);
    if (!g || !('i' in g)) return d;
    if (g.kind === 'cone') return { ...d, cones: drop(d.cones, g.i) };
    if (g.kind === 'spike') return { ...d, spikes: drop(d.spikes, g.i) };
    if (g.kind === 'platform') return { ...d, platforms: drop(d.platforms, g.i) };
    return d.ground.length > 2 ? { ...d, ground: drop(d.ground, g.i) } : d;
  }
  if (tool === 'target') return { ...d, target: p };
  if (tool === 'start') return { ...d, start: p };
  if (tool === 'cone') return d.cones.length < LIMITS.items ? { ...d, cones: [...d.cones, p] } : d;
  if (tool === 'spike') return d.spikes.length < LIMITS.items ? { ...d, spikes: [...d.spikes, p] } : d;
  if (tool === 'platform') {
    const [x, y] = p;
    return d.platforms.length < LIMITS.platforms ? { ...d, platforms: [...d.platforms, [[x - 1.5, y - 0.25], [x + 1.5, y - 0.25], [x + 1.5, y + 0.25], [x - 1.5, y + 0.25]]] } : d;
  }
  if (d.ground.length >= LIMITS.ground) return d;
  const i = d.ground.findIndex(q => q[0] > p[0]), at_ = i < 0 ? d.ground.length : i;
  return { ...d, ground: [...d.ground.slice(0, at_), p, ...d.ground.slice(at_)] };
}

/** Ready-made pieces, each measured from the end of the road. A spike keeps a fall into the pit from just leaving you stuck. */
export const STAMPS = {
  hill: { ground: [[3, 0], [6, -1], [8, -2], [10, -2.5], [12, -2], [14, -1], [17, 0], [26, 0]], spikes: [] },
  ramp: { ground: [[3, 0], [5, -0.5], [7, -1.5], [7, 0], [20, 0]], spikes: [] },
  pit: { ground: [[4, 0], [6, -0.75], [6, 3], [9, 3], [9, 0], [22, 0]], spikes: [[7.5, 2.75]] },
  bumps: { ground: [[2, 0], [3, -0.5], [4, 0], [5, -0.5], [6, 0], [7, -0.5], [8, 0], [9, -0.5], [10, 0], [19, 0]], spikes: [] },
  wall: { ground: [[1.25, -0.25], [2.5, -0.75], [3.5, -1.5], [4.25, -2.5], [4.75, -3.75], [9, -3.75]], spikes: [] },
  // the Solarpunk terrain pack's twelve modules, 6 m each; the heights are read from the pictures' top edges
  meadow: { ground: [[6, 0]],  spikes: [] },
  gentle: { ground: [[1.5, -0.25],  [3, -0.5],  [4.5, -1],  [6, -1]],  spikes: [] },
  steepSlope: { ground: [[1, -0.4],  [2.5, -0.75],  [5, -1.75],  [6, -1.5]],  spikes: [] },
  knoll: { ground: [[1, -0.5],  [2.5, -1.5],  [3.5, -1.75],  [4.5, -1.1],  [5.5, -0.4],  [6, 0]],  spikes: [] },
  rolling: { ground: [[1, -0.75],  [2, -0.5],  [3, -0.25],  [4.5, -1],  [5.5, -0.5],  [6, 0]],  spikes: [] },
  valley: { ground: [[1, 0],  [2, 0.75],  [3.5, 1],  [4.5, 0.4],  [5.25, -0.2],  [5.75, 0]],  spikes: [] },
  terraces: { ground: [[1.5, -0.25],  [2, -0.75],  [3.5, -0.75],  [4, -1.25],  [6, -1.25]],  spikes: [] },
  crest: { ground: [[1, -0.5],  [1.5, -1],  [3, -1.75],  [4, -1.25],  [4.5, -0.75],  [5.5, -0.5],  [6, 0]],  spikes: [] },
  rough: { ground: [[1, -0.5],  [1.5, -0.25],  [2.5, -0.75],  [3, -0.25],  [4, -0.5],  [5, -0.5],  [5.5, -0.75],  [6, -0.25]],  spikes: [] },
  lopsided: { ground: [[1, -0.5],  [2.5, -1.25],  [3.5, -1.25],  [4, -1.5],  [5, -1],  [6, 0]],  spikes: [] },
  stairs: { ground: [[1, -0.25],  [2.5, -0.25],  [3, -1],  [4, -1],  [4.5, -1.5],  [6, -1.5]],  spikes: [] },
  bowl: { ground: [[1, 0],  [2.5, 0.75],  [3.5, 0.6],  [4.5, 0.25],  [5, 0],  [6, 0]],  spikes: [] },
} as const satisfies Record<string, { ground: readonly Point[]; spikes: readonly Point[] }>;
export type Stamp = keyof typeof STAMPS;

/** Add a piece after the last ground point. A target that stood near the end goes along. The same draft if there is no room. */
export function stamp(d: Draft, kind: Stamp): Draft {
  const [x, y] = d.ground[d.ground.length - 1], piece = STAMPS[kind];
  const move = ([dx, dy]: Point): Point => [x + dx, y + dy];
  const ground = piece.ground.map(move), spikes = piece.spikes.map(move);
  const [ex, ey] = ground[ground.length - 1];
  if (ex > LIMITS.reach || Math.abs(ey) > LIMITS.reach || d.ground.length + ground.length > LIMITS.ground || d.spikes.length + spikes.length > LIMITS.items) return d;
  const along = x - d.target[0] >= 0 && x - d.target[0] <= 8;
  return { ...d, ground: [...d.ground, ...ground], spikes: [...d.spikes, ...spikes], target: along ? snap([ex - 3, ey + d.target[1] - y]) : d.target };
}

/** How high the ground is at `x` (y down; the highest of a vertical step), or null beyond its ends. */
export function groundY(ground: readonly Point[], x: number): number | null {
  let y: number | null = null;
  for (let i = 1; i < ground.length; i++) {
    const [ax, ay] = ground[i - 1], [bx, by] = ground[i];
    if (x < ax || x > bx) continue;
    const here = bx === ax ? Math.min(ay, by) : ay + (by - ay) * (x - ax) / (bx - ax);
    y = y === null ? here : Math.min(y, here);
  }
  return y;
}

/** What stops it being played. */
export type Problem = 'cones' | 'buried';
export function problems(d: Draft): Problem[] {
  const out: Problem[] = [];
  if (!d.cones.length) out.push('cones');
  const buried = (p: Point) => { const y = groundY(d.ground, p[0]); return y === null || p[1] >= y || d.platforms.some(q => inside(q, p)); };
  if ([d.start, d.target, ...d.cones].some(buried)) out.push('buried');
  return out;
}

/** A map read from outside (storage, another device), held to the limits; null if it is no map. */
export function cleanDraft(raw: unknown): Draft | null {
  const point = (v: unknown): v is Point => Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Number.isFinite(n));
  const points = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(point).slice(0, max).map(snap) : []);
  const d = raw as Partial<Draft> | null | undefined;
  const ground = points(d?.ground, LIMITS.ground).sort((a, b) => a[0] - b[0]);
  if (!d || ground.length < 2 || !point(d.target) || !point(d.start)) return null;
  const platforms = (Array.isArray(d.platforms) ? d.platforms : []).slice(0, LIMITS.platforms).map(p => points(p, 8)).filter(p => p.length >= 3);
  return { ground, platforms, cones: points(d.cones, LIMITS.items), spikes: points(d.spikes, LIMITS.items), target: snap(d.target), start: snap(d.start) };
}

/** A stored draft, or a fresh one if it cannot be read. */
export function readDraft(text: string | null): Draft {
  try { return cleanDraft(JSON.parse(text ?? 'null')) ?? emptyDraft(); } catch { return emptyDraft(); }
}
