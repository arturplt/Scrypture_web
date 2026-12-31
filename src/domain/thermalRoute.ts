/**
 * Thermal routes: an optional flight challenge. A throw from the start, two or three columns of rising air on the way, and a landing ring further off than the throw alone can reach. The route's own lift is
 * steady (the world's thermals come and go every minute or two), so the same route can be flown again and against its best flight. Map coordinates: x east, y SOUTH, tiles; heights in glider metres.
 */
import { thermalProfile } from './glider';
import { hash01 } from './worldgen';

export interface RouteLift { x: number; y: number; r: number; w: number }
export interface ThermalRoute { n: number; start: { x: number; y: number }; /** launch heading, anticlockwise from east */ psi: number; lifts: RouteLift[]; target: { x: number; y: number; r: number } }
export interface RouteGround { layer: (x: number, y: number) => number; water: (x: number, y: number) => boolean; /** may the route go here (not over a cut edge of the planet)? */ open?: (x: number, y: number) => boolean }

/** How far off the landing ring is, and how far apart the lift is, tiles. */
export const ROUTE_LEG = 190, TARGET_R = 14;

/** Route `n` of a world, from where the plane stands. Null where there is no room for one (a small island, the edge of the map). */
export function makeRoute(seed: number, n: number, x: number, y: number, g: RouteGround): ThermalRoute | null {
  const open = g.open ?? (() => true), s = seed & 0xffff, first = hash01(n, 11, s, 1) * Math.PI * 2;
  let best: ThermalRoute | null = null, bestCost = Infinity;
  for (let k = 0; k < 16; k++) {   // sixteen ways out: the one with the least climbing and the levelest ring
    const psi = first + (k * Math.PI) / 8, lifts: RouteLift[] = []; let px = x, py = y, a = psi, ok = true, high = g.layer(x, y);
    const count = 2 + (hash01(n, 12, s, 2) > 0.6 ? 1 : 0);
    for (let i = 0; i <= count && ok; i++) {
      a += (hash01(n * 8 + i, k, s, 3) - 0.5) * 1.1;
      const d = ROUTE_LEG * (0.85 + 0.3 * hash01(n * 8 + i, k, s, 4)) * (i ? 1 : 0.6);   // (the first lift is near: the throw finds it easily)
      for (let q = 0.25; q <= 1; q += 0.25) { const mx = px + Math.cos(a) * d * q, my = py - Math.sin(a) * d * q; if (!open(mx, my)) ok = false; else high = Math.max(high, g.layer(mx, my)); }
      px += Math.cos(a) * d; py -= Math.sin(a) * d;
      if (i < count) lifts.push({ x: px, y: py, r: 18 + 5 * hash01(n * 8 + i, k, s, 5), w: 7 + 2 * hash01(n * 8 + i, k, s, 6) });
    }
    if (!ok) continue;
    const spot = levelSpot(px, py, g); if (!spot) continue;
    const from = g.layer(x, y), cost = Math.max(0, high - from - 4) * 3 + Math.max(0, g.layer(spot.x, spot.y) - from) + k * 0.05;
    if (cost < bestCost) { bestCost = cost; best = { n, start: { x, y }, psi: Math.atan2(-(lifts[0].y - y), lifts[0].x - x), lifts, target: { ...spot, r: TARGET_R } }; }
  }
  return best && bestCost < 60 ? best : null;
}
/** Dry ground on one shelf, big enough to roll out on, near a point. */
function levelSpot(x: number, y: number, g: RouteGround): { x: number; y: number } | null {
  for (let r = 0; r <= 60; r += 12) for (let k = 0; k < (r ? 8 : 1); k++) {
    const cx = Math.round(x + Math.cos(k * Math.PI / 4) * r), cy = Math.round(y + Math.sin(k * Math.PI / 4) * r), l = g.layer(cx, cy);
    if (l < 0 || g.water(cx, cy) || (g.open && !g.open(cx, cy))) continue;
    let ok = true;
    for (let q = 0; q < 8 && ok; q++) for (const d of [4, 7]) { const qx = cx + Math.cos(q * Math.PI / 4) * d, qy = cy + Math.sin(q * Math.PI / 4) * d; if (Math.abs(g.layer(qx, qy) - l) > 1 || g.water(qx, qy)) { ok = false; break; } }
    if (ok) return { x: cx, y: cy };
  }
  return null;
}
/** The air the route adds at a point, m/s up. */
export function routeLift(rt: ThermalRoute, x: number, y: number, t: number): number {
  let w = 0;
  for (const l of rt.lifts) { const d = Math.hypot(x - l.x, y - l.y); if (d < l.r * 4) w += l.w * thermalProfile(d, l.r, t, l.x); }
  return w;
}

/** A flight kept for the replay: x, y (south), height above the sea in m, heading, bank; five a second. */
export const GHOST_HZ = 5, GHOST_MAX = 5 * 60 * 8;
export interface Best { ms: number; off: number; ghost: number[] }
export interface RouteRun { route: ThermalRoute; t: number; state: 'flying' | 'home' | 'short'; /** the lift being made for, then the ring */ leg: number; rec: number[]; /** a boost or the rocket was used: the flight counts, the record does not */ assisted: boolean; /** tiles from the ring's middle at the end */ off: number; newBest: boolean }
export const startRun = (route: ThermalRoute): RouteRun => ({ route, t: 0, state: 'flying', leg: 0, rec: [], assisted: false, off: 0, newBest: false });

/** What the arrow points at: the next lift, or the ring once they are behind (or passed by: a lift not needed may be left out). */
export function routeAim(r: RouteRun): { x: number; y: number; lift: boolean } { const l = r.route.lifts[r.leg]; return l ? { x: l.x, y: l.y, lift: true } : { ...r.route.target, lift: false }; }

/** One frame. `z`: height above the sea, m. Returns 'home' or 'short' on the frame the plane comes down. */
export function stepRun(r: RouteRun, p: { x: number; y: number; z: number; psi: number; phi: number; landed: boolean; hard: boolean }, dt: number): 'home' | 'short' | null {
  if (r.state !== 'flying') return null;
  r.t += dt;
  if (r.rec.length / 5 < Math.min(GHOST_MAX, Math.floor(r.t * GHOST_HZ) + 1)) r.rec.push(+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.psi.toFixed(3), +p.phi.toFixed(3));
  const T = r.route.target, home = Math.hypot(T.x - p.x, T.y - p.y);
  while (r.leg < r.route.lifts.length) {
    const l = r.route.lifts[r.leg], in0 = Math.hypot(l.x - p.x, l.y - p.y) < l.r * 0.8, passed = home < Math.hypot(T.x - l.x, T.y - l.y) - l.r;   // (circled in, or already nearer the ring than it is)
    if (in0 && !passed) break;   // (stay on it while climbing)
    if (!passed) break;
    r.leg++;
  }
  if (!p.landed) return null;
  r.off = home; r.state = home <= T.r && !p.hard ? 'home' : 'short';
  return r.state;
}
/** The better of two flights home: the quicker. */
export const beats = (r: RouteRun, best: Best | null): boolean => r.state === 'home' && !r.assisted && (!best || Math.round(r.t * 1000) < best.ms);

/** Where the best flight was at time t (eased between the kept points), or null once it is down. */
export function ghostAt(g: readonly number[], t: number): { x: number; y: number; z: number; psi: number; phi: number } | null {
  const n = Math.floor(g.length / 5), f = t * GHOST_HZ, i = Math.floor(f); if (n < 2 || i >= n - 1 || t < 0) return null;
  const k = f - i, a = i * 5, m = (o: number) => g[a + o] + (g[a + 5 + o] - g[a + o]) * k, turn = Math.atan2(Math.sin(g[a + 8] - g[a + 3]), Math.cos(g[a + 8] - g[a + 3]));
  return { x: m(0), y: m(1), z: m(2), psi: g[a + 3] + turn * k, phi: m(4) };
}

// ---- kept in this browser: the best flight of each route, the last twenty ------------------------------------------------------------
const KEY = 'scrypture.thermalRoutes', KEEP = 20;
type Store = Record<string, Best & { at: number }>;
const okBest = (b: unknown): b is Best => { const v = b as Best; return !!v && Number.isFinite(v.ms) && v.ms > 0 && Number.isFinite(v.off) && Array.isArray(v.ghost) && v.ghost.length % 5 === 0 && v.ghost.length <= GHOST_MAX * 5 && v.ghost.every(Number.isFinite); };
const read = (s: Pick<Storage, 'getItem'>): Store => { try { const v = JSON.parse(s.getItem(KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v as Store : {}; } catch { return {}; } };
/** A route is known by its world, its number and where it starts: a new start is another route. */
export const routeKey = (world: string, r: ThermalRoute) => `${world}:${r.n}:${Math.round(r.start.x)},${Math.round(r.start.y)}`;
export function loadBest(key: string, s: Pick<Storage, 'getItem'> = localStorage): Best | null { const b = read(s)[key]; return okBest(b) ? { ms: b.ms, off: b.off, ghost: b.ghost } : null; }
export function saveBest(key: string, b: Best, at: number, s: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  const all = read(s); all[key] = { ...b, at };
  const keys = Object.keys(all).sort((a, c) => (all[c].at || 0) - (all[a].at || 0)); for (const k of keys.slice(KEEP)) delete all[k];
  try { s.setItem(KEY, JSON.stringify(all)); } catch { /* full or private: the best lasts until the page is left */ }
}
