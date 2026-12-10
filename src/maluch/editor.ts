/** The map editor's work, without a screen: what a drawn map is, the edits, the checks, and making a playable level of it. */
import type { DeckRoad, Level, Loop, Point, Wood } from './levels';
import type { Segment } from './physics';
import { FLOOR_DROP, GAPS, LOOP, TRACK, isGap, type GapId, type PieceId, type TrackId } from './trackParts';
import { PX } from './tuning';

/** `ground` runs left to right (the end walls are added when it is played); platforms are closed shapes. Metres, y down. */
export interface Draft { ground: Point[]; platforms: Point[][]; cones: Point[]; spikes: Point[]; target: Point; start: Point; /** more wooden roads over the main one (built-in levels only; the editor neither draws nor keeps them) */ decks?: Deck[]; /** wooden track pieces laid along the ground (their top edge is in `ground`); `x`, `y`: where the piece's left end is, metres */ pieces?: Piece[] }
export interface Deck { points: Point[]; pieces: Piece[] }
export interface Piece { id: PieceId; flip: boolean; x: number; y: number }
export type Tool = 'ground' | 'platform' | 'cone' | 'spike' | 'target' | 'start' | 'erase';
/** Something that can be taken hold of. For a platform, `j` is the corner, or -1 for the whole of it. */
export type Grip = { kind: 'ground' | 'cone' | 'spike'; i: number } | { kind: 'platform'; i: number; j: number } | { kind: 'target' | 'start' };

export const SNAP = 0.25, WALL = 20;
export const LIMITS = { ground: 500, platforms: 40, items: 60, reach: 400 };

export const emptyDraft = (): Draft => ({ ground: [[-8, 0], [30, 0]], platforms: [], cones: [[10, -0.5]], spikes: [], target: [24, -0.5], start: [0, -0.75] });

const clamp = (v: number) => Math.max(-LIMITS.reach, Math.min(LIMITS.reach, Math.round(v / SNAP) * SNAP));
export const snap = (p: Point): Point => [clamp(p[0]), clamp(p[1])];

export function makeLevel(d: Draft): Level {
  const first = d.ground[0], last = d.ground[d.ground.length - 1];
  const ground: Point[] = [[first[0], first[1] - WALL], ...d.ground, [last[0], last[1] - WALL]];
  const edges = (line: readonly Point[]): Segment[] => line.slice(1).map((b, i) => [line[i][0], line[i][1], b[0], b[1]] as const);
  const live = livePieces(d), wood = woodOf(ground, live);
  // gaps and loops have no ground of their own to drive on (a loop has its own pieces, below)
  const bare = new Set(wood.filter(p => isBare(p.id)).map(p => p.from));
  const spikes: Point[] = [...d.spikes];
  // the floor under each unbroken stretch of track, shut in by walls at its ends
  const floors: { x1: number; x2: number; y: number }[] = [], shut: Segment[] = [];
  for (let i = 0; i < live.length;) {
    let k = i;
    const end = (p: Piece) => piecePoints(p.id, p.flip, [p.x, p.y]).slice(-1)[0];
    while (k + 1 < live.length && end(live[k])[0] === live[k + 1].x && end(live[k])[1] === live[k + 1].y) k++;
    const run = live.slice(i, k + 1), all = run.flatMap(p => piecePoints(p.id, p.flip, [p.x, p.y])), y = round2(Math.max(...all.map(q => q[1])) + FLOOR_DROP);
    const a = all[0], b = all[all.length - 1];
    floors.push({ x1: a[0], x2: b[0], y });
    shut.push([a[0], a[1], a[0], y], [a[0], y, b[0], y], [b[0], b[1], b[0], y]);
    // a plank is thick: a gap's two edges have a face and an underside, so a wheel that sinks into the gap hits wood and does not slip under the track
    for (const p of run) if (isGap(p.id)) { const x2 = round2(p.x + GAPS[p.id]); shut.push([p.x, p.y, p.x, p.y + 0.5], [p.x - 1.5, p.y + 0.5, p.x, p.y + 0.5], [x2, p.y, x2, p.y + 0.5], [x2, p.y + 0.5, x2 + 1.5, p.y + 0.5]); }
    for (const p of run) if (isGap(p.id)) for (let x = p.x + 0.4; x < p.x + GAPS[p.id] - 0.3; x += 0.6) spikes.push([round2(x), y - 0.2]);
    i = k + 1;
  }
  const roads: DeckRoad[] = (d.decks ?? []).map(k => ({ points: k.points, wood: woodOf(k.points, livePieces({ ground: k.points, pieces: k.pieces })) }));
  const loops: Loop[] = [...live, ...roads.flatMap(k => k.wood)].filter(p => p.id === 'loop').map(p => loopAt(p.x, p.y));
  return { name: '', ground, wood, ...(roads.length ? { decks: roads } : {}), floors, loops, platforms: d.platforms, segments: [...edges(ground).filter((_, i) => !bare.has(i)), ...shut, ...roads.flatMap(deckSegments), ...d.platforms.flatMap(p => edges([...p, p[0]]))], apples: d.cones, spikes, flower: d.target, start: d.start };
}

const isBare = (id: PieceId) => id === 'loop' || isGap(id);
const woodOf = (pts: readonly Point[], live: readonly Piece[]): Wood[] => live.map(p => ({ ...p, from: pts.findIndex(q => q[0] === p.x && q[1] === p.y), n: piecePoints(p.id, p.flip, [p.x, p.y]).length }));
/** How thick a plank is under its top edge, metres. */
export const PLANK = 0.5;
/** What a deck stops a car with: its top edge, its underside (so nothing slips up through it from below), and a face at each end and at each gap. */
function deckSegments({ points, wood }: DeckRoad): Segment[] {
  const bare = new Set(wood.filter(p => isBare(p.id)).map(p => p.from)), out: Segment[] = [];
  points.slice(1).forEach(([bx, by], i) => {
    const [ax, ay] = points[i];
    if (!bare.has(i)) out.push([ax, ay, bx, by], [ax, ay + PLANK, bx, by + PLANK]);
  });
  const ends: Point[] = [points[0], points[points.length - 1], ...wood.filter(p => isGap(p.id)).flatMap(p => [[p.x, p.y], [round2(p.x + GAPS[p.id as GapId]), p.y]] as Point[])];
  for (const [x, y] of ends) out.push([x, y, x, y + PLANK]);
  return out;
}

/** The loop that starts at (x, y): flat runs either side of its bottom, a ring over it. The ring's low arcs only exist for the car going up one side or coming down the other. */
export function loopAt(x: number, y: number): Loop {
  const { r, run } = LOOP, cx = x + run, cy = y - r, segs: { s: Segment; when: 0 | 1 | 2 }[] = [];
  segs.push({ s: [x, y, cx, y], when: 0 }, { s: [cx, y, x + 2 * run, y], when: 1 });
  const at = (deg: number): Point => [cx + r * Math.sin(deg * Math.PI / 180), cy + r * Math.cos(deg * Math.PI / 180)];
  for (let deg = 0; deg < 360; deg += 10) {
    const a = at(deg), b = at(deg + 10);
    segs.push({ s: [a[0], a[1], b[0], b[1]], when: deg < 100 ? 0 : deg >= 260 ? 1 : 2 });
  }
  return { x, y, cx, cy, r, x1: x, x2: x + 2 * run, segs };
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
export const drag = (d: Draft, g: Grip, from: Point, to: Point): Draft => tidy(dragRaw(d, g, from, to));
function dragRaw(d: Draft, g: Grip, from: Point, to: Point): Draft {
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
export const tap = (d: Draft, tool: Tool, at: Point, r: number): Draft => tidy(tapRaw(d, tool, at, r));
function tapRaw(d: Draft, tool: Tool, at: Point, r: number): Draft {
  const p = snap(at);
  if (tool === 'erase') {
    const g = gripAt(d, at, r);
    const drop = <T,>(list: T[], i: number) => list.filter((_, k) => k !== i);
    if (!g || !('i' in g)) return d;
    if (g.kind === 'cone') return { ...d, cones: drop(d.cones, g.i) };
    if (g.kind === 'spike') return { ...d, spikes: drop(d.spikes, g.i) };
    if (g.kind === 'platform') return { ...d, platforms: drop(d.platforms, g.i) };
    // a point of a wooden piece takes the whole piece out (the road runs straight from where it began to where it ended)
    const piece = livePieces(d).find(q => { const i0 = d.ground.findIndex(r => r[0] === q.x && r[1] === q.y), n = piecePoints(q.id, q.flip, [q.x, q.y]).length; return g.i > i0 && g.i <= i0 + n - 1; });
    if (piece) {
      const i0 = d.ground.findIndex(r => r[0] === piece.x && r[1] === piece.y), n = piecePoints(piece.id, piece.flip, [piece.x, piece.y]).length;
      return { ...d, ground: d.ground.filter((_, k) => k <= i0 || k >= i0 + n - 1), pieces: (d.pieces ?? []).filter(q => q !== piece) };
    }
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
  const ground = (Array.isArray(d?.ground) ? d.ground.filter(point).slice(0, LIMITS.ground).map(([x, y]) => [round2(x), round2(y)] as const) : []).sort((a, b) => a[0] - b[0]);
  if (!d || ground.length < 2 || !point(d.target) || !point(d.start)) return null;
  const platforms = (Array.isArray(d.platforms) ? d.platforms : []).slice(0, LIMITS.platforms).map(p => points(p, 8)).filter(p => p.length >= 3);
  const pieces = (Array.isArray(d.pieces) ? d.pieces : []).slice(0, LIMITS.ground).filter((p): p is Piece => !!p && typeof p === 'object' && (p.id in TRACK || p.id in GAPS || p.id === 'loop') && typeof p.flip === 'boolean' && typeof p.x === 'number' && typeof p.y === 'number');
  return tidy({ ...(pieces.length ? { pieces } : {}), ground, platforms, cones: points(d.cones, LIMITS.items), spikes: points(d.spikes, LIMITS.items), target: snap(d.target), start: snap(d.start) });
}

/** A stored draft, or a fresh one if it cannot be read. */
export function readDraft(text: string | null): Draft {
  try { return cleanDraft(JSON.parse(text ?? 'null')) ?? emptyDraft(); } catch { return emptyDraft(); }
}

// ---- wooden track: pieces that go on one after another, steeper ones only after gentler ones

const round2 = (v: number) => Math.round(v * 100) / 100;
/** A plank piece as laid (mirrored for downhill): its top edge in sprite pixels from the left, and its angles. */
export function shapeOf(id: TrackId, flip: boolean) {
  const t = TRACK[id];
  const pts = flip ? t.pts.map(([x, y]) => [t.w - 1 - x, y] as const).reverse() : t.pts;
  return { w: t.w, h: t.h, pts, entry: flip ? -t.exit : t.entry, exit: flip ? -t.entry : t.exit, rung: t.rung };
}
/** The points of a piece whose left end is at `at`, in metres. A gap and a loop are just flat from one end to the other. */
export function piecePoints(id: PieceId, flip: boolean, at: Point): Point[] {
  if (id === 'loop') return [at, [round2(at[0] + 2 * LOOP.run), at[1]]];
  if (isGap(id)) return [at, [round2(at[0] + GAPS[id]), at[1]]];
  const { pts } = shapeOf(id, flip), [x0, y0] = pts[0];
  return pts.map(([x, y]) => [round2(at[0] + (x - x0) / PX), round2(at[1] + (y - y0) / PX)] as const);
}
/** The angle the road ends at, in degrees (up to the right is positive). After a gap it is what it was before the gap. */
export function endAngle(d: Draft): number {
  const pieces = livePieces(d), end = d.ground[d.ground.length - 1], top = pieces[pieces.length - 1];
  if (top) {
    const [tx, ty] = piecePoints(top.id, top.flip, [top.x, top.y]).slice(-1)[0];
    if (tx === end[0] && ty === end[1]) {
      let k = pieces.length - 1;
      while (k >= 0 && isGap(pieces[k].id)) k--;
      const last = pieces[k];
      return !last || last.id === 'loop' || isGap(last.id) ? 0 : shapeOf(last.id as TrackId, last.flip).exit;
    }
  }
  const g = d.ground, a = g[g.length - 2], b = g[g.length - 1];
  return Math.round(-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
}
/** How steep the steepest piece laid so far is, on the ladder (see TRACK). */
export const grade = (d: Draft) => Math.max(0, ...(d.pieces ?? []).map(p => (p.id in TRACK ? TRACK[p.id as TrackId].rung : 0)));
export const JOIN = 8;   // degrees a join may bend
/** May this piece go on next? (`free`: whatever the ladder says, for the built-in levels.) It must meet the road's angle without a kink, and be no more than one rung steeper than anything laid so far. A gap needs a piece of track before it (and not another gap), a loop flat road to ride into it. */
export function fits(d: Draft, id: PieceId, flip: boolean, free = false): boolean {
  const last = livePieces(d).slice(-1)[0];
  if (isGap(id)) return !!last && !isGap(last.id) && last.id !== 'loop';
  if (id === 'loop') return Math.abs(endAngle(d)) <= JOIN && !(last && last.id === 'loop');
  const s = shapeOf(id, flip);
  return Math.abs(s.entry - endAngle(d)) <= JOIN && (free || s.rung <= grade(d) + 1);
}
/** The pieces whose points all still lie in the ground in a row, unchanged. */
export function livePieces(d: Pick<Draft, 'ground' | 'pieces'>): Piece[] {
  return (d.pieces ?? []).filter(p => {
    const pts = piecePoints(p.id, p.flip, [p.x, p.y]), i = d.ground.findIndex(q => q[0] === p.x && q[1] === p.y);
    return i >= 0 && pts.every((q, k) => d.ground[i + k]?.[0] === q[0] && d.ground[i + k]?.[1] === q[1]);
  });
}
const tidy = (d: Draft): Draft => { const live = livePieces(d); return live.length === (d.pieces ?? []).length ? d : { ...d, pieces: live }; };
export { tidy as dropBrokenPieces };

/** Lay a piece after the last ground point; the same draft if it does not fit or there is no room. A target near the end goes along. */
export function addTrack(d: Draft, id: PieceId, flip = false, free = false): Draft {
  if (!fits(d, id, flip, free)) return d;
  const [x, y] = d.ground[d.ground.length - 1], pts = piecePoints(id, flip, [x, y]), add = pts.slice(1);
  const [ex, ey] = add[add.length - 1];
  if (ex > LIMITS.reach || Math.abs(ey) > LIMITS.reach || d.ground.length + add.length > LIMITS.ground) return d;
  const along = x - d.target[0] >= 0 && x - d.target[0] <= 8;
  return { ...d, ground: [...d.ground, ...add], pieces: [...(d.pieces ?? []), { id, flip, x, y }], target: along ? snap([ex - 3, ey + d.target[1] - y]) : d.target };
}

/** Ready-made tracks: a piece is `id`, with `~` after it for the mirrored (downhill) one; `*` after it puts a cone over its middle. */
export const EXAMPLES = {
  rolling: { before: 6, pieces: 'straight_m slope_01 slope_02* slope_03 slope_04 slope_03 slope_02 slope_01 straight_m* slope_01~ slope_02~ slope_03~* slope_02~ slope_01~ straight_l curve_gentle_up* slope_04 slope_05 slope_04 slope_03 slope_02 slope_01 straight_m* slope_01~ slope_02~ slope_03~ slope_04~* slope_03~ slope_02~ slope_01~ straight_l*' },
  summit: { before: 6, pieces: 'straight_m slope_01 slope_02 slope_03* slope_04 slope_05* slope_06 slope_07* slope_06 slope_05 curve_crest* slope_05~ slope_06~ slope_07~* slope_06~ slope_05~ curve_dip~* slope_05 slope_04* slope_03 slope_02 slope_01 straight_m* slope_01~ slope_02~ slope_03~* slope_02~ slope_01~ straight_l*' },
  stunts: { before: 6, pieces: 'straight_l straight_l loop straight_m slope_01 slope_02 slope_03* gap_s slope_03 slope_02 slope_01 straight_m* slope_01 slope_02 slope_03 slope_04* gap_s slope_04 curve_crest* slope_05~ slope_04~ slope_03~ slope_02~ slope_01~ straight_m* slope_01 slope_02 slope_03* gap_m slope_03 slope_02 slope_01 straight_l* loop straight_m* straight_l*' },
} as const;
export type Example = keyof typeof EXAMPLES;

/** Lay the pieces of a token string after the end of the road, in order (see EXAMPLES; `xN` after an id repeats the piece N times, and the cone goes over the middle of the whole run). */
export function layTokens(d: Draft, pieces: string, label = 'track', free = false): Draft {
  for (const token of pieces.split(/\s+/).filter(Boolean)) {
    const m = /^([a-z0-9_]+?)(~?)(?:x(\d+))?(\*?)$/.exec(token);
    if (!m) throw new Error(`${label}: cannot read ${token}`);
    const [, id, flip, times, cone] = m, from = d.ground[d.ground.length - 1];
    for (let k = Number(times ?? 1); k > 0; k--) {
      const next = addTrack(d, id as PieceId, flip === '~', free);
      if (next === d) throw new Error(`${label}: ${token} does not fit`);
      d = next;
    }
    const mid = (from[0] + d.ground[d.ground.length - 1][0]) / 2, top = groundY(d.ground, mid);
    if (cone && top !== null) d = { ...d, cones: [...d.cones, snap([mid, top - 0.75])] };
  }
  return d;
}

/** A map made of a track (see EXAMPLES), with the start before it and the target at its end. */
export function exampleMap(name: Example): Draft {
  const { before, pieces } = EXAMPLES[name];
  const d = layTokens({ ground: [[-8, 0], [before, 0]], platforms: [], cones: [], spikes: [], target: [before, -0.5], start: [0, -0.75], pieces: [] }, pieces, name);
  const [x, y] = d.ground[d.ground.length - 1];
  return { ...d, ground: [...d.ground, [round2(x + 8), y]], target: snap([x + 3, y - 0.5]) };
}
