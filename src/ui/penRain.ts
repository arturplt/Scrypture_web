/**
 * What falls on the pen: rain in three depths (far drops small, dim and slow, near ones long and quick) that end in a small splash on the
 * meadow, or snow. All of it is a function of the clock, nothing is stored from frame to frame. Every drop has its own place, speed and
 * moment, and falls somewhere else each time, so they never drift into rows. (They used to be numbered along a line, `i * 53` down and
 * `i * 89` across: every few minutes their heights met, and the whole shower fell as one line.) Whole canvas pixels, no smoothing.
 */
import { GROUND_H } from '../domain/penMeadow';

export interface Weather {
  /** the picture's size, and where the ground line is in it */ W: number; H: number; floor: number;
  /** the world's x at the left edge: what falls stays with the world as the view moves */ left: number;
  /** seconds */ clock: number;
  /** how high over the ground line the clouds reach: nothing falls from above them */ top: number;
  /** 0..1 */ strength: number; snowing: boolean;
  /** there is wind: the rain slants */ wind: boolean;
}

interface Depth {
  /** how many at full strength for each 100 x 100 pixels of air */ many: number;
  /** pixels a second, and how much that differs */ speed: number; spread: number;
  /** how long a streak is, and how much that differs */ long: number; more: number;
  /** how far up the meadow from the ground line they land */ back: readonly [number, number];
  colour: string; /** what the splash is drawn with */ splash: string;
  /** how many of the splash's steps it goes through */ steps: number;
}
const RAIN: readonly Depth[] = [
  { many: 9, speed: 210, spread: 50, long: 3, more: 2, back: [58, GROUND_H - 10], colour: 'rgba(150,184,214,.55)', splash: 'rgba(190,216,232,.55)', steps: 1 },
  { many: 6, speed: 300, spread: 60, long: 6, more: 3, back: [22, 66], colour: 'rgba(178,208,232,.65)', splash: 'rgba(206,228,240,.75)', steps: 2 },
  { many: 2.5, speed: 410, spread: 70, long: 10, more: 4, back: [2, 28], colour: 'rgba(208,230,244,.8)', splash: 'rgba(226,240,246,.9)', steps: 3 },
];
const SNOW: readonly Depth[] = [
  { many: 4, speed: 15, spread: 6, long: 1, more: 0, back: [50, GROUND_H - 10], colour: '#d3e0ec', splash: '', steps: 0 },
  { many: 3, speed: 22, spread: 8, long: 1, more: 0, back: [2, 55], colour: '#f4f9fc', splash: '', steps: 0 },
  { many: 1, speed: 30, spread: 8, long: 2, more: 0, back: [0, 30], colour: '#f4f9fc', splash: '', steps: 0 },
];
/** how long one step of a splash is seen, in seconds */
const STEP = .07;
/** the three steps of a splash: pixels from where the drop landed */
const SPLASH: readonly (readonly [number, number])[][] = [[[0, 0], [-1, -1], [1, -1]], [[-2, -2], [2, -2], [0, -1]], [[-3, 0], [3, 0], [-2, 0], [2, 0]]];
/** beyond the edges, so that nothing pops up in sight */
const EDGE = 12;

/** five numbers 0..1 for each drop: across, moment, speed, length, depth */
const seeds: number[] = [];
const seed = (n: number) => {
  while (seeds.length < n) { let v = Math.imul(seeds.length + 1, 0x9e3779b1); v = Math.imul(v ^ v >>> 15, 0x85ebca6b); v = Math.imul(v ^ v >>> 13, 0xc2b2ae35); seeds.push(((v ^ v >>> 16) >>> 0) / 4294967296); }
};
const part = (v: number) => v - Math.floor(v);

/** The rain's slant now: pixels across for each one down. It swings slowly with the wind. */
export const slant = (clock: number, wind: boolean) => wind ? .17 + .06 * Math.sin(clock * .11) : .04;

/**
 * Goes through all that falls: `fall(depth, x, y, long)` for what is in the air (its lower end), `land(depth, x, y, step)` for a splash.
 * Both only for what can be seen.
 */
export function eachDrop(w: Weather, fall: (depth: Depth, x: number, y: number, long: number, size: number) => void, land: (depth: Depth, x: number, y: number, step: number) => void) {
  const { W, H, floor, clock, snowing } = w, lean = slant(clock, w.wind), span = W + EDGE * 2;
  let first = 0;
  for (const d of snowing ? SNOW : RAIN) {
    const all = Math.ceil(d.many * span * w.top / 1e4), n = Math.round(all * Math.min(1, w.strength) ** .6);   // (light rain is still seen to be rain)
    seed((first + all) * 5);
    for (let i = 0; i < n; i++) {
      const at = (first + i) * 5, speed = d.speed + d.spread * seeds[at + 2];
      // They start at different heights in the upper third of the clouds' band, so the shower has no edge above.
      const way = w.top * (.66 + .34 * seeds[at + 4]), falling = way / speed, turn = clock / (falling + d.steps * STEP) + seeds[at + 1], round = Math.floor(turn);
      const gone = (turn - round) * (falling + d.steps * STEP);
      // Another place each time round (steps of irrational size: never the same row twice).
      const ground = floor - Math.round(d.back[0] + (d.back[1] - d.back[0]) * part(seeds[at + 4] * 7 + round * .7548777));
      const over = gone - falling, y = over >= 0 ? ground : Math.round(ground - way + gone * speed), long = d.long + Math.round(d.more * seeds[at + 3]);
      if (y < 0 || y - long > H) continue;
      const sway = snowing ? 6 * Math.sin(clock * .7 + seeds[at + 3] * 40) : 0;
      const across = part(seeds[at] + round * .6180339) * span - w.left - (ground - y) * lean + sway, x = Math.round(across - Math.floor(across / span) * span) - EDGE;
      if (over < 0) fall(d, x, y, long, lean);
      else land(d, x, y, Math.min(d.steps - 1, Math.floor(over / STEP)));
    }
    first += all;
  }
}

/** Paints one frame of it. */
export function paintWeather(g: CanvasRenderingContext2D, w: Weather, still: boolean) {
  if (w.strength <= 0 || w.floor <= 0) return;
  // The air is greyer while it falls, which also lets pale drops show before a pale sky. Up to the clouds only, thinning out in steps.
  const from = w.floor - w.top, soft = Math.round(w.top * .34 / 8), grey = (w.snowing ? .1 : .24) * w.strength;
  for (let k = 0; k <= 8; k++) {
    const y0 = Math.max(0, from + k * soft), y1 = Math.min(w.floor, k < 8 ? from + (k + 1) * soft : w.floor);
    if (y1 <= y0) continue;
    g.fillStyle = 'rgba(52,68,98,' + (grey * (k + 1) / 9).toFixed(3) + ')';
    g.fillRect(0, y0, w.W, y1 - y0);
  }
  if (still) return;
  let colour = '';
  const ink = (c: string) => { if (c !== colour) g.fillStyle = colour = c; };
  eachDrop(w, (d, x, y, long, lean) => {
    ink(d.colour);
    if (w.snowing) { g.fillRect(x, y, long, long); return; }
    // A slanted streak: upright pieces, each a pixel further over.
    const pieces = Math.round(long * lean) + 1;
    for (let k = 0, top = y; k < pieces; k++) { const h = Math.round(long * (k + 1) / pieces) - Math.round(long * k / pieces); top -= h; g.fillRect(x - k, top, 1, h); }
  }, (d, x, y, step) => {
    ink(d.splash);
    for (const [px, py] of SPLASH[step]) g.fillRect(x + px, y + py, 1, 1);
  });
}
