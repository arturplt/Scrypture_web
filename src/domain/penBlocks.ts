/**
 * What stands in Arthur's way in the Pen: the ground under trees, houses, rocks and furniture. No drawing here (see ui/penSolids.ts for where they come from).
 * Only the foot of a thing is solid, so whoever walks behind it is still hidden by it, and in front of it is still in front.
 * Positions are the ground's own (see arthur.ts): `x` along, `y` into the meadow, where a step in `y` counts double.
 */
export interface Block {
  x0: number; x1: number;
  /** its back and its front */ y0: number; y1: number;
  /** a jump clears it */ low?: boolean;
  /** open water beside a jetty: its corners are square, and he is brought back over its nearest edge */ water?: boolean;
}
interface Spot { x: number; y: number }

const { min, max, abs, hypot, floor, ceil } = Math;
const clamp = (n: number, a: number, b: number) => min(b, max(a, n));
/** half of the room somebody takes up: to the sides, and into the meadow */
export const BODY_X = 7, BODY_Y = 3;
/** how much further out than its edge a way round something keeps */
const SLACK = .5;

/** How deep in a block somebody standing here is (0: not at all), and the way straight out, as a step along the ground. The block's ends are round, so that he slides past them. */
export function inside(b: Block, x: number, y: number): { depth: number; nx: number; ny: number; /** he is at its flat front or back, not at an end */ flat: boolean } | null {
  const mx = (b.x0 + b.x1) / 2, my = b.y0 + b.y1, hx = (b.x1 - b.x0) / 2 + BODY_X, hy = b.y1 - b.y0 + BODY_Y * 2, r = min(hx, hy);
  const dx = x - mx, dy = y * 2 - my;
  if (abs(dx) >= hx || abs(dy) >= hy) return null;
  if (b.water) {
    const ox = hx - abs(dx), oy = hy - abs(dy);
    return ox < oy ? { depth: ox, nx: dx < 0 ? -1 : 1, ny: 0, flat: false } : { depth: oy, nx: 0, ny: dy < 0 ? -1 : 1, flat: true };
  }
  const vx = dx - clamp(dx, r - hx, hx - r), vy = dy - clamp(dy, r - hy, hy - r), d = hypot(vx, vy);
  if (d >= r) return null;
  const flat = abs(dx) < hx - r;
  if (d < 1e-6) return hx >= hy ? { depth: r, nx: 0, ny: dy < 0 ? -1 : 1, flat } : { depth: r, nx: dx < 0 ? -1 : 1, ny: 0, flat };
  return { depth: r - d, nx: vx / d, ny: vy / d, flat };
}

/** whether it leaves room to pass behind it, and in front of it, on ground that goes from 0 to `front` */
const room = (b: Block, front: number) => ({ behind: b.y0 - BODY_Y > 0, before: b.y1 + BODY_Y < front });
/** Something that fills the ground from back to front (the Pen is zoomed in, and there is hardly any) would shut him in: it is not solid then. */
export const passable = (b: Block, front: number) => { const { behind, before } = room(b, front); return behind || before; };

export interface Ground { blocks: readonly Block[]; front: number; minX: number; maxX: number }
const solid = (g: Ground, b: Block, up = 0) => !(b.low && up > 8) && passable(b, g.front);
/** the first thing this place is in */
export const hit = (g: Ground, x: number, y: number, slack = 0) => g.blocks.some((b) => solid(g, b) && (inside(b, x, y)?.depth ?? 0) > slack);

/** The sea from x0 to x1, on both sides of a jetty whose planks can be walked from `back` to `front`. (Each reaches as far past the ground as into it, so the way out of it is always the jetty.) */
export const seaBeside = (x0: number, x1: number, back: number, front: number): Block[] => [
  { x0, x1, y0: -back, y1: back - BODY_Y, water: true },
  { x0, x1, y0: front + BODY_Y, y1: front + BODY_Y + 200, water: true },
];
/** whether something on the jetty would leave no way past it */
export const shuts = (b: Block, back: number, front: number) => b.y0 - BODY_Y < back + 4 && b.y1 + BODY_Y > front - 4;
/** How far forward the ground goes at `x`: to its front, or to the edge of the planks at sea. */
export const brink = (g: Ground, x: number) => g.blocks.reduce((y, b) => b.water && b.y0 > 0 && x > b.x0 - BODY_X && x < b.x1 + BODY_X ? min(y, b.y0 - BODY_Y) : y, g.front);

/** The nearest place to `at` that is not in anything. */
export function clear<T extends Spot>(g: Ground, at: T): T {
  let { x, y } = at;
  for (let n = 0; n < 6; n++) {
    let moved = false;
    for (const b of g.blocks) {
      const i = solid(g, b) ? inside(b, x, y) : null;
      if (!i || i.depth < 1e-3) continue;
      const { behind, before } = room(b, g.front);
      x += i.nx * (i.depth + SLACK); y += i.ny * (i.depth + SLACK) / 2;
      if (y < 0 && !behind) y = b.y1 + BODY_Y + SLACK;
      else if (y > g.front && !before) y = b.y0 - BODY_Y - SLACK;
      x = clamp(x, g.minX, g.maxX); y = clamp(y, 0, g.front);
      moved = true;
    }
    if (!moved) break;
  }
  return { ...at, x, y };
}

/** Somebody who has just gone from `was` to where he is: keeps him out of what stands there, and slides him past it. `up`: how high his feet are off the ground. */
export function collide(g: Ground, who: Spot, was: Spot, up = 0) {
  const mx = who.x - was.x, my = (who.y - was.y) * 2, step = hypot(mx, my);
  for (let n = 0; n < 2; n++) for (const b of g.blocks) {
    const i = solid(g, b, up) ? inside(b, who.x, who.y) : null;
    if (!i) continue;
    // (never all at once: put down on top of him, or landed on, it eases him out)
    const out = min(i.depth, max(1.5, step * 1.2)), { nx, ny } = i;
    let dx = nx * out, dy = ny * out;
    if (!n && step > 0 && !i.flat && i.depth <= step * 1.5) {
      // Round the end of it: head on he would only push. The way he is going already, unless there is no ground that way.
      let tx = -ny, ty = nx;
      const { behind, before } = room(b, g.front), sideways = abs(mx) > abs(my), going = mx * tx + my * ty;
      const turn = sideways && !behind ? ty < 0 : sideways && !before ? ty > 0 : abs(going) > step * .02 ? going < 0 : sideways ? ty < 0 : tx < 0;
      if (turn) { tx = -tx; ty = -ty; }
      const more = max(0, step * .6 - (mx + dx) * tx - (my + dy) * ty);
      dx += tx * more; dy += ty * more;
    }
    who.x = clamp(who.x + dx, g.minX, g.maxX);
    who.y = clamp(who.y + dy / 2, 0, g.front);
  }
}

/** whether he can walk straight from one place to the other */
export function straight(g: Ground, a: Spot, b: Spot) {
  const x0 = min(a.x, b.x) - BODY_X, x1 = max(a.x, b.x) + BODY_X, near = g.blocks.filter((o) => o.x1 > x0 && o.x0 < x1 && solid(g, o));
  if (!near.length) return true;
  const n = ceil(hypot(b.x - a.x, (b.y - a.y) * 2) / 3) || 1;
  for (let k = 1; k <= n; k++) {
    const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
    if (near.some((o) => (inside(o, x, y)?.depth ?? 0) > .01)) return false;
  }
  return true;
}

/** the squares a way round is looked for on, and how far past both ends */
const CELL = 6, MARGIN = 150;
/** The way from one place to another round what stands between: the corners to go by, the last of them where he ends up (as near as he can get). */
export function wayRound(g: Ground, from: Spot, to: Spot): Spot[] {
  const end = clear(g, to);
  if (straight(g, from, end)) return [end];
  const left = max(g.minX, min(from.x, end.x) - MARGIN), right = min(g.maxX, max(from.x, end.x) + MARGIN);
  const W = max(1, floor((right - left) / CELL) + 1), H = floor(g.front * 2 / CELL) + 1, size = W * H;
  const at = (i: number): Spot => ({ x: left + i % W * CELL, y: floor(i / W) * CELL / 2 });
  const cell = (p: Spot) => clamp(Math.round((p.x - left) / CELL), 0, W - 1) + W * clamp(Math.round(p.y * 2 / CELL), 0, H - 1);
  const near = g.blocks.filter((b) => b.x1 > left - BODY_X && b.x0 < right + BODY_X && solid(g, b));
  const open = new Int8Array(size), cost = new Float32Array(size).fill(Infinity), back = new Int32Array(size).fill(-1);
  const free = (i: number) => { if (!open[i]) { const p = at(i); open[i] = near.some((b) => inside(b, p.x, p.y)) ? -1 : 1; } return open[i] > 0; };
  const start = cell(from), goal = cell(end), far = (i: number) => hypot(i % W - goal % W, floor(i / W) - floor(goal / W));
  // (a heap of [how long the way through it would be, square])
  const heap: [number, number][] = [];
  const push = (v: [number, number]) => {
    let i = heap.push(v) - 1;
    for (let p = (i - 1) >> 1; i > 0 && heap[p][0] > v[0]; i = p, p = (i - 1) >> 1) heap[i] = heap[p];
    heap[i] = v;
  };
  const pop = () => {
    const top = heap[0], v = heap.pop()!;
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= v[0]) break;
      heap[i] = heap[c]; i = c;
    }
    heap[i] = v;
    return top;
  };
  cost[start] = 0;
  push([far(start), start]);
  let best = start, found = false;
  while (heap.length) {
    const [, i] = pop();
    if (far(i) < far(best)) best = i;
    if (i === goal) { found = true; break; }
    const cx = i % W, cy = floor(i / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy, j = y * W + x;
      if ((!dx && !dy) || x < 0 || y < 0 || x >= W || y >= H || (j !== goal && !free(j)) || (dx && dy && !(free(cy * W + x) && free(y * W + cx)))) continue;
      const c = cost[i] + (dx && dy ? Math.SQRT2 : 1);
      if (c < cost[j] - 1e-4) { cost[j] = c; back[j] = i; push([c + far(j), j]); }
    }
  }
  const cells: Spot[] = found ? [end] : [];
  for (let i = found ? back[goal] : best; i >= 0 && i !== start; i = back[i]) cells.unshift(at(i));
  // only the corners of it
  const way: Spot[] = [];
  for (let here = from, k = 0; k < cells.length;) {
    let n = k;
    while (n + 1 < cells.length && straight(g, here, cells[n + 1])) n++;
    way.push(here = cells[n]);
    k = n + 1;
  }
  return way.length ? way : [{ x: from.x, y: from.y }];
}
