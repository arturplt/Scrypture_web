import type { Scene } from './draw';
import type { Car, Segment } from './physics';
import type { Point } from './levels';
import { visibleRange } from './trackCache';
import { AXLE_Y, PX } from './tuning';

export interface Hit { x: number; y: number; slope: number; fraction: number }
export type RoadKind = 'asphalt' | 'gravel' | 'timber';

/** Reuse the physical edges. These omit the imaginary line across a gap and
 * include decks, platform sides and the lower floor. Hill tracks grow over
 * time, so only walk their local section. */
export function nearby(level: Scene['level'], x: number, radius = 6, phase?: readonly number[]): Segment[] {
  const { ground, segments } = level;
  const left = x - radius, right = x + radius;
  if (segments && (level.wood?.length || level.decks?.length || level.platforms?.length || level.loops?.length)) {
    const visible = ([a, , b]: Segment) => Math.min(a, b) <= right && Math.max(a, b) >= left;
    const edges = segments.filter(visible);
    level.loops?.forEach((loop, i) => {
      if (loop.x2 < left || loop.x1 > right) return;
      for (const { s, when } of loop.segs) {
        if ((when === 2 || when === (phase?.[i] ?? 0)) && visible(s)) edges.push(s);
      }
    });
    return edges;
  }
  const [a, b] = visibleRange(ground, 0, ground.length - 1, left, right);
  if (segments) return segments.slice(a, b);
  const edges: Segment[] = [];
  for (let i = a; i < b; i++) edges.push([...ground[i], ...ground[i + 1]]);
  return edges;
}

/** First intersection along the finite ray (x,y) + fraction * (dx,dy). */
export function trace(edges: readonly Segment[], x: number, y: number, dx: number, dy: number): Hit | undefined {
  let best = Infinity, slope = 0;
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i], ax = edge[0], bx = edge[2];
    if (dx === 0 && (x < Math.min(ax, bx) || x > Math.max(ax, bx))) continue;
    const ay = edge[1], by = edge[3];
    const u = bx - ax, v = by - ay, det = dx * v - dy * u;
    if (Math.abs(det) < 1e-9) continue;
    const t = ((ax - x) * v - (ay - y) * u) / det;
    if (t < 0 || t > 1 || t >= best) continue;
    const along = ((ax - x) * dy - (ay - y) * dx) / det;
    if (along < -1e-8 || along > 1.00000001) continue;
    best = t; slope = v / u;
  }
  return best > 1 ? undefined : { x: x + best * dx, y: y + best * dy, fraction: best, slope };
}

export function lightPool(ctx: CanvasRenderingContext2D, ox: number, oy: number, hit: Hit | undefined,
  radius: number, strength: number, colour = '255,214,120') {
  if (!hit || Math.abs(hit.slope) > 1.6 || strength < 0.02) return;
  ctx.save();
  ctx.setTransform(1, hit.slope, 0, 0.15, Math.round(ox + hit.x * PX), Math.round(oy + hit.y * PX) + 2);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  pool.addColorStop(0, `rgba(${colour},${strength})`);
  pool.addColorStop(1, `rgba(${colour},0)`);
  ctx.fillStyle = pool;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

/** The fan is in chassis pixels. Each ray ends at its first obstruction.
 * Return the lower ray's contact so only the road the beam reaches glows. */
export function headlight(ctx: CanvasRenderingContext2D, edges: Segment[], car: Car,
  fx: number, fy: number, dir: number, power: number): Hit | undefined {
  const { a, x, y } = car.chassis, c = Math.cos(a), s = Math.sin(a);
  const x0 = x + (fx * c - fy * s) / PX, y0 = y + (fx * s + fy * c) / PX;
  const dx = dir * 112;
  const beam = ctx.createLinearGradient(fx, 0, fx + dx, 0);
  beam.addColorStop(0, `rgba(255,240,170,${0.48 * power})`);
  beam.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(fx, fy);
  let contact;
  for (let dy = -10; dy <= 38; dy += 6) {
    const hit = trace(edges, x0, y0, (dx * c - dy * s) / PX, (dx * s + dy * c) / PX);
    const t = hit?.fraction ?? 1;
    ctx.lineTo(fx + dx * t, fy + dy * t);
    if (hit && Math.abs(hit.slope) <= 1.6 && dy >= 0) contact = hit;
  }
  ctx.closePath(); ctx.fill();
  return contact;
}

/** Use a weighted light position where pools overlap. A second full shading
 * pass is unnecessary. Input positions and the returned offsets are pixels. */
export function localLight(bulbs: Point[], x: number, y: number, lamps: number) {
  let best = 0, dx = 0, dy = 0, sum = 0;
  for (const [bx, by] of bulbs) {
    const u = bx - x, v = by - y, d = Math.hypot(u, v) / PX;
    const k = lamps * Math.min(1, Math.max(0, (7 - d) / 4));
    const weight = k * k / (1 + d * d);
    best = Math.max(best, k); sum += weight; dx += u * weight; dy += v * weight;
  }
  return { k: best, dx: dx / (sum || 1), dy: dy / (sum || 1) };
}

export function shadow(ctx: CanvasRenderingContext2D, edges: Segment[], ox: number, oy: number, v: Car,
  lx: number, ly: number, intensity: number, alpha: number) {
  const { x, y } = v.chassis, g = v.spec.geo;
  const shift = Math.max(-1.5, Math.min(1.5, -lx / Math.max(ly, 0.15) * 0.5));
  const half = (g.bumpers[0][0] - g.tail) * 0.5 * (1 + Math.min(1.2, Math.abs(shift)));
  const mid = x + shift * 0.52;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const centre = trace(edges, x, y - 0.15, 0, 4.8);
  if (centre) {
    const gap = Math.max(0, centre.y - y - g.wheelR - AXLE_Y);
    const strength = intensity * alpha * Math.max(0, 1 - gap / 4);
    // Split the contour across holes and drops, even when the next layer
    // is directly underneath a bridge.
    let last = Infinity;
    const bottom: Point[] = [];
    ctx.fillStyle = `rgba(0,0,0,${strength})`;
    const flush = () => {
      if (bottom.length > 1) {
        for (let j = bottom.length - 1; j >= 0; j--) ctx.lineTo(...bottom[j]);
        ctx.closePath(); ctx.fill();
      }
      bottom.length = 0;
    };
    for (let i = 0; i <= 16; i++) {
      const t = i / 8 - 1, sx = mid + t * half;
      const pt = trace(edges, sx, y - 0.4, 0, 5);
      if (!pt || Math.abs(pt.y - last) > 0.65) flush();
      if (!pt) continue;
      last = pt.y;
      const px = ox + sx * PX, py = oy + pt.y * PX;
      if (!bottom.length) { ctx.beginPath(); ctx.moveTo(px, py - 1); }
      else ctx.lineTo(px, py - 1);
      bottom.push([px, py + Math.max(1, (5 + gap) * (1 - t * t))]);
    }
    flush();
  }
  ctx.fillStyle = `rgba(0,0,0,${0.48 * alpha})`;
  for (let i = 0; i < 2; i++) {
    if (!v.touching[i]) continue;
    const wheel = v.wheels[i], pt = trace(edges, wheel.x, wheel.y, 0, g.wheelR + 0.18);
    if (!pt || Math.abs(pt.slope) > 1.5) continue;
    ctx.setTransform(1, pt.slope, 0, 1, Math.round(ox + pt.x * PX), Math.round(oy + pt.y * PX));
    ctx.fillRect(-7, -1, 14, 3);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
