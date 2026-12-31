/**
 * Looking ahead for the ground (the plan's "smoother streaming"): what is asked for now reaches the screen a moment later, so it is chosen by where the plane will be
 * then, along the turn it is flying, not by where it is. Map coordinates throughout (x east, y south, tiles = metres of the chart); `course` is the glider's, anticlockwise from east.
 */
import { CHUNK } from '../domain/worldgen';

export interface Heading { /** tiles a second over the ground */ speed: number; course: number; /** radians a second, anticlockwise */ turn: number }

/** Follows the plane's course and turn rate, eased over about a third of a second (a gust or one odd frame is not a turn). */
export class CourseTracker {
  readonly now: Heading = { speed: 0, course: 0, turn: 0 };
  private last = NaN;
  /** `vx, vy`: the glider's velocity (y north). */
  step(vx: number, vy: number, dt: number): Heading {
    const h = this.now, speed = Math.hypot(vx, vy);
    h.speed = speed;
    if (speed < 0.5 || !(dt > 0)) { h.turn = 0; this.last = NaN; return h; }
    const c = Math.atan2(vy, vx), d = Math.atan2(Math.sin(c - this.last), Math.cos(c - this.last));
    h.course = c; this.last = c;
    if (!Number.isFinite(d) || Math.abs(d) > 0.8) return h;   // (the first frame, or the chart turned at a cut edge, or a throw: not a turn; the rate it had goes on)
    h.turn += (Math.max(-2.5, Math.min(2.5, d / dt)) - h.turn) * (1 - Math.exp(-dt * 3));
    return h;
  }
}

/** Where the plane will be in `secs`, going on along its present turn. At most half a circle of it: nobody knows more than that. */
export function aheadPoint(x: number, y: number, h: Heading, secs: number): { x: number; y: number } {
  if (!(h.speed > 0) || !(secs > 0)) return { x, y };
  const a = Math.max(-Math.PI, Math.min(Math.PI, h.turn * secs)), d = h.speed * secs;
  // the chord of the arc: as long as sin(a/2)/(a/2) of it, turned by half the angle
  const k = Math.abs(a) < 1e-4 ? 1 : Math.sin(a / 2) / (a / 2), c = h.course + a / 2;
  return { x: x + Math.cos(c) * d * k, y: y - Math.sin(c) * d * k };
}

/** Kept wanted behind the plane however it flies, tiles: enough for a sharp turn back. */
export const KEEP_BEHIND = 2.5 * CHUNK;
/**
 * How soon a chunk is worth having: its distance from the point ahead, nearest first. What will lie more than KEEP_BEHIND behind the plane by the time it could be drawn is not
 * worth asking for (Infinity); it stays if it is already there, so a turn back finds it.
 */
export function chunkCost(cx: number, cy: number, at: { x: number; y: number }, h: Heading, moved: number): number {
  const dx = (cx + 0.5) * CHUNK - at.x, dy = (cy + 0.5) * CHUNK - at.y, d = Math.hypot(dx, dy);
  if (moved < CHUNK / 2) return d;   // (slow, or tight in a turn: all sides alike)
  const along = dx * Math.cos(h.course) - dy * Math.sin(h.course);
  return along < -KEEP_BEHIND ? Infinity : d;
}

/** Where to centre a far ring: ahead by the time it takes to come and half the way until the next one, never so far that the plane leaves its middle (`half` is the ring's reach). */
export function ringLead(x: number, y: number, h: Heading, latency: number, moveBy: number, half: number): { x: number; y: number } {
  if (h.speed < 2) return { x, y };
  const p = aheadPoint(x, y, h, Math.min(4, latency + moveBy / 2 / h.speed)), dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), max = half * 0.35;
  return d > max ? { x: x + (dx / d) * max, y: y + (dy / d) * max } : p;
}
