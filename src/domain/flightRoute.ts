/**
 * The flight test: one fixed flight over one fixed world, the same on every device and every run, so two versions of the game (or two devices) can be compared.
 *
 * It opens at `#/games/paperplane/play/perf-flight`. The world is made in memory and never saved. The plane is not flown by the physics: its speed, turn and altitude are
 * keyed to the clock, so a slow device flies the same path in the same time as a fast one (it only draws fewer frames of it), and no gust or stick changes the route.
 * What it passes: a take-off, a climb, the snowy summit of seed 42 crossed twice with a sharp reversal between, a fast low run on to the next planet face, a cut edge
 * (where the coordinates turn and every terrain ring has to be made again), up to orbit height and down to a landing.
 */
import { canonInto, newCanon, turnAngle, uncanon, type Canon } from './cube';
import { G, setBank, throwPlane, type Glider } from './glider';
import { newSavedWorld, type SavedWorld } from './worldsave';

export const ROUTE_ID = 'perf-flight';   // (the `perf` in it also turns the ?perf counters on: they look for it anywhere in the address)
export const ROUTE_SEED = 42;
export const isFlightTest = (id: string): boolean => id === ROUTE_ID;

let made: SavedWorld | null = null;
/** The world of the flight test: noon, a light fixed wind, nothing changed. Made once, never written to the saves. */
export function routeWorld(): SavedWorld {
  return made ??= { ...newSavedWorld(ROUTE_ID, 'Flight test', ROUTE_SEED, 0, 'terraced'), hour: 11, plane: { x: START.x, y: START.y, heading: START.psi, pitch: 0, landed: true } };
}

export const PHASES = ['takeoff', 'climb', 'ridge', 'reversal', 'dash', 'edge', 'ascent', 'orbit', 'descent', 'landing', 'rest'] as const;
export type Phase = typeof PHASES[number];
/** When each phase begins (s). */
export const PHASE_AT: Record<Phase, number> = { takeoff: 0, climb: 7, ridge: 16, reversal: 25, dash: 36, edge: 50, ascent: 62, orbit: 74, descent: 84, landing: 96, rest: 110 };
export const ROUTE_END = 113;
export const phaseAt = (t: number): Phase => { let p: Phase = 'takeoff'; for (const q of PHASES) if (t >= PHASE_AT[q]) p = q; return p; };

type Keys = readonly (readonly [number, number])[];
/** A value keyed to the clock: eased from key to key (level at each), held before the first and after the last. */
export function keyed(keys: Keys, t: number): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [t0, a] = keys[i - 1], [t1, b] = keys[i], u = (t - t0) / (t1 - t0);
    return a + (b - a) * u * u * (3 - 2 * u);
  }
  return keys[keys.length - 1][1];
}

/** Where it stands before the throw (net tiles, y south; heading in radians, 0 east, pi/2 north). */
export const START = { x: -205, y: 330, psi: 1.1 };
/** The summit of the test (seed 42): 65 layers, 163 m, snow from layer 45 or so. */
export const SUMMIT = { x: -313, y: 389 };
const TOUCHDOWN = 110;
/** Ground speed, m/s. */
const SPEED: Keys = [[1, 0], [2, 9], [7, 12], [12, 22], [18, 16], [36, 16], [42, 240], [46, 240], [52, 45], [62, 45], [70, 150], [84, 150], [94, 14], [104, 9], [TOUCHDOWN, 6], [TOUCHDOWN + 0.8, 0]];
/** Where it steers for from each moment on (in the chart of the face it is over then), and how hard it may turn (degrees a second). None: straight on. */
const STEER: readonly { t: number; to?: readonly [number, number]; max: number }[] = [
  { t: 2, to: [-150, 230], max: 20 }, { t: 8, to: [-190, 190], max: 30 }, { t: 11, to: [SUMMIT.x, SUMMIT.y], max: 40 }, { t: 23, to: [-340, 470], max: 25 },
  { t: 28, to: [-240, 250], max: 85 }, { t: 36, to: [-1500, 1000], max: 45 }, { t: 41, to: [-2650, 1500], max: 25 }, { t: 48, to: [-2650, 2400], max: 25 }, { t: 52.5, max: 0 }, { t: 63, to: [-500, 3300], max: 12 }, { t: 68.5, to: [-1470, 2560], max: 14 }, { t: 101, max: 0 },
];
/** Altitude above the sea, m. The take-off and the landing follow the ground instead (see `routeAltitude`). */
const ALT: Keys = [[1, 0], [7, 45], [18, 182], [34, 182], [44, 190], [52, 95], [62, 95], [74, 9400], [84, 9400], [97, 130], [TOUCHDOWN, 0]];

export interface RoutePose { x: number; y: number; psi: number; speed: number; climb: number; turn: number; alt: number; landed: boolean; /** how many cut edges it has crossed */ flips: number; phase: Phase }

const HZ = 60;
interface Track { x: Float64Array; y: Float64Array; psi: Float64Array; turn: Float64Array; flips: Uint8Array; /** how the coordinates turned at each crossing, by its number */ over: Map<number, Canon> }
let track: Track | null = null;
/** The path over the ground, added up step by step once (the cube planet must be the active world: its cut edges turn the path). */
function buildTrack(): Track {
  const n = Math.ceil(ROUTE_END * HZ) + 2, T: Track = { x: new Float64Array(n), y: new Float64Array(n), psi: new Float64Array(n), turn: new Float64Array(n), flips: new Uint8Array(n), over: new Map() }, c = newCanon();
  let { x, y, psi } = START, flips = 0, turn = 0;
  for (let i = 0; i < n; i++) {
    T.x[i] = x; T.y[i] = y; T.psi[i] = psi; T.turn[i] = turn; T.flips[i] = flips;
    const t = (i + 0.5) / HZ, v = keyed(SPEED, t);
    let leg = STEER[0]; for (const l of STEER) if (t >= l.t) leg = l;
    let want = 0;
    if (t >= STEER[0].t && leg.to) { const e = Math.atan2(-(leg.to[1] - y), leg.to[0] - x) - psi, m = (leg.max * Math.PI) / 180; want = Math.max(-m, Math.min(m, Math.atan2(Math.sin(e), Math.cos(e)) * 1.6)); }
    turn += (want - turn) * (4 / HZ);   // (it rolls into a turn, and out of it)
    psi += turn / HZ;
    x += (Math.cos(psi) * v) / HZ; y -= (Math.sin(psi) * v) / HZ;
    canonInto(x, y, c);
    if (c.moved) { x = c.x; y = c.y; psi += turnAngle(c); flips++; T.over.set(flips, { ...c }); }
  }
  return T;
}

/** The plane at a moment of the route. */
export function routeAt(tIn: number): RoutePose {
  const T = track ??= buildTrack(), t = Math.max(0, Math.min(ROUTE_END, tIn)), k = t * HZ, i = Math.floor(k), u = T.flips[i + 1] === T.flips[i] ? k - i : 0;   // (never between two charts)
  const h = 1 / HZ, landed = t < 1 || t >= TOUCHDOWN;
  return {
    x: T.x[i] + (T.x[i + 1] - T.x[i]) * u, y: T.y[i] + (T.y[i + 1] - T.y[i]) * u, psi: T.psi[i] + (T.psi[i + 1] - T.psi[i]) * u,
    speed: keyed(SPEED, t), climb: (keyed(ALT, t + h) - keyed(ALT, t - h)) / (2 * h), turn: T.turn[i], alt: keyed(ALT, t), landed, flips: T.flips[i], phase: phaseAt(t),
  };
}

/** The plane's height above the sea with the ground under it at `gnd` m: the first seconds and the last ones ease off and on to the ground, wherever it is; between, never lower than 2 m over it. */
export function routeAltitude(t: number, alt: number, gnd: number): number {
  const up = keyed([[1, 0], [7, 1]], t), down = keyed([[97, 0], [TOUCHDOWN - 1, 1]], t), over = (a: number, floor: number) => Math.max(gnd + floor, a);
  if (t < 1 || t >= TOUCHDOWN) return gnd;
  if (up < 1) return over(gnd + 1 + (alt - gnd - 1) * up, 1);
  if (down > 0) { const glide = 1 + 30 * keyed([[97, 1], [TOUCHDOWN, 0]], t); return over(alt + (gnd + glide - alt) * down, 0.5); }
  return over(alt, 2);
}

/** The dice of the flight test: the same throws every run (the clouds a world begins with). */
export function routeRandom(): () => number {
  let a = ROUTE_SEED;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const REF = newCanon();
/** Put the plane where the route has it at `t`, moved on from `last` (the route time of the frame before). (The cube planet must be the active world.) */
export function flyRoute(g: Glider, t: number, last: number, ground: (x: number, y: number) => number): void {
  const p = routeAt(t), gnd = ground(p.x, p.y), z = Math.max(0, routeAltitude(t, p.alt, gnd) - gnd);
  throwPlane(g, p.x, -p.y, p.psi, z, Math.max(0.01, Math.hypot(p.speed, p.climb)), Math.atan2(p.climb, Math.max(0.01, p.speed)));
  setBank(g, -Math.atan((p.speed * p.turn) / G) * 0.8);
  g.gnd = gnd; g.turnRate = p.turn; g.airspeed = Math.hypot(p.speed, p.climb); g.wet = 0; g.t += Math.max(0, t - last);
  if (p.landed) { g.landed = true; g.z = 0; g.vx = g.vy = g.vz = 0; g.airspeed = 0; g.vsi = 0; }
  // Past a cut edge since the last frame: the plane is handed over in the old face's numbers, just beyond its edge, and the game turns it (and the camera, wind and clouds with it) as in any flight.
  if (t > last && routeAt(last).flips !== p.flips) {
    const T = track!, c = T.over.get(p.flips)!;
    const [x, y] = uncanon(p.x, p.y, c); canonInto(x, y, REF);
    if (REF.moved && Math.hypot(REF.x - p.x, REF.y - p.y) < 0.01) { const back = -turnAngle(c); throwPlane(g, x, -y, p.psi + back, z, Math.hypot(p.speed, p.climb), Math.atan2(p.climb, Math.max(0.01, p.speed))); setBank(g, -Math.atan((p.speed * p.turn) / G) * 0.8); }
  }
}
