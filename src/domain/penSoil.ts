import { type Chunk, type Point, randomStream } from './penWorld';

// What the ground holds that a burrow has to deal with. Pure in the chunk seed, so the picture
// of the soil and the digging plan always agree.
export interface Rock { x: number; y: number; r: number }
export interface Root { x: number; len: number; lean: number }
export interface SoilFeatures {
  rocks: Rock[];
  /** tree roots hanging into the soil from the surface (dry chunks only) */
  roots: Root[];
  /** a band of groundwater seeping through the soil, if there is one */
  seam?: { y: number; h: number };
}

const cache = new WeakMap<Chunk, SoilFeatures>();

function distToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
const nearLine = (points: Point[], p: Point, d: number) => points.some((q, i) => (i ? distToSegment(p, points[i - 1], q) : Math.hypot(p.x - q.x, p.y - q.y)) < d);

export function soilFeatures(c: Chunk): SoilFeatures {
  const hit = cache.get(c);
  if (hit) return hit;
  const r = randomStream(c.seed ^ 0x5011f3), pick = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  // Stones are never inside a burrow the world already has.
  const open = (x: number, y: number, rad: number) =>
    !c.chambers.some((p) => ((x - p.x) / (p.rx + rad + 3)) ** 2 + ((y - p.y) / (p.ry + rad + 3)) ** 2 < 1) &&
    !c.passages.some((t) => nearLine(t.points, { x, y }, t.radius + rad + 4));
  const rocks: Rock[] = [], count = pick(3, 6);
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < 24; tries++) {
      const rad = pick(6, 14), x = pick(16, 240), y = pick(c.water ? 165 : 64, 262);
      if (open(x, y, rad) && rocks.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + rad + 6)) {
        rocks.push({ x, y, r: rad });
        break;
      }
    }
  }
  const roots: Root[] = [];
  if (!c.water) for (let i = pick(2, 4); i > 0; i--) roots.push({ x: pick(20, 236), len: pick(40, 110), lean: pick(-1, 1) });
  const seam = !c.water && r() < .42 ? { y: pick(176, 232), h: pick(9, 15) } : undefined;
  const found = { rocks, roots, ...(seam ? { seam } : {}) };
  cache.set(c, found);
  return found;
}

/** Move a point out of any stone, so a passage goes round it. */
export function clearOf(c: Chunk, p: Point, pad: number): Point {
  let { x, y } = p;
  for (const k of soilFeatures(c).rocks) {
    const d = Math.hypot(x - k.x, y - k.y), need = k.r + pad;
    if (d >= need) continue;
    const ux = d ? (x - k.x) / d : 0, uy = d ? (y - k.y) / d : 1;
    x = k.x + ux * need;
    y = k.y + uy * need;
  }
  return { x: Math.round(Math.max(30, Math.min(226, x))), y: Math.round(y) };
}

/** How hard a passage is to dig: 1 is plain soil. Stones and roots slow it, wet seams and deep layers a little. */
export function effort(c: Chunk, points: Point[], radius: number) {
  const f = soilFeatures(c);
  let n = 1;
  for (const k of f.rocks) if (nearLine(points, k, k.r + radius)) n += .35;
  for (const o of f.roots) if (points.some((q) => q.y < o.len && Math.abs(q.x - o.x) < radius + 5)) n += .2;
  if (f.seam && points.some((q, i) => i && (q.y - f.seam!.y) * (points[i - 1].y - f.seam!.y) <= 0)) n += .25;
  n += Math.max(0, (points[points.length - 1].y - 120) / 600);
  return Math.round(n * 100) / 100;
}
