/** Swept circle against an axis-aligned box, so a fast ball cannot pass through anything. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Hit { t: number; nx: number; ny: number }

const EPS = 1e-9;

/** First moment (t in 0..1 of the move dx,dy) a circle at px,py of radius r touches the box, moving into it. */
export function sweep(px: number, py: number, dx: number, dy: number, r: number, b: Box): Hit | null {
  let best: Hit | null = null;
  const take = (t: number, nx: number, ny: number) => { if (t >= -1e-6 && t <= 1 && (!best || t < best.t)) best = { t: Math.max(0, t), nx, ny }; };
  const x1 = b.x + b.w, y1 = b.y + b.h;
  // the four faces, each pushed out by the radius
  const faceX = (at: number, nx: number) => { const t = (at - px) / dx, y = py + dy * t; if (y >= b.y && y <= y1) take(t, nx, 0); };
  const faceY = (at: number, ny: number) => { const t = (at - py) / dy, x = px + dx * t; if (x >= b.x && x <= x1) take(t, 0, ny); };
  if (dx > EPS) faceX(b.x - r, -1); else if (dx < -EPS) faceX(x1 + r, 1);
  if (dy > EPS) faceY(b.y - r, -1); else if (dy < -EPS) faceY(y1 + r, 1);
  // the four rounded corners
  const A = dx * dx + dy * dy;
  if (A > EPS) for (const [cx, cy, sx, sy] of [[b.x, b.y, -1, -1], [x1, b.y, 1, -1], [b.x, y1, -1, 1], [x1, y1, 1, 1]]) {
    const ox = px - cx, oy = py - cy, B = ox * dx + oy * dy, C = ox * ox + oy * oy - r * r, D = B * B - A * C;
    if (D < 0 || B >= 0) continue;   // misses, or moving away
    const t = (-B - Math.sqrt(D)) / A, hx = ox + dx * t, hy = oy + dy * t;
    if (hx * sx >= 0 && hy * sy >= 0) take(t, hx / r, hy / r);
  }
  return best;
}
