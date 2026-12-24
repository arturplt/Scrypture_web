import { FISHING } from './fishingBook';

/**
 * Fishing in the Pen, without any drawing (ui/penFishing.ts) or DOM: Arthur casts from the lip of the meadow, a fish that lives there comes to the hook, nibbles, and takes it;
 * he strikes, and wears it out by pulling while it rests and letting it go while it runs. It is shown, written in the book and put back.
 * `x` is along the valley in native world pixels, `y` below the surface of the water.
 */
/** what can be caught: the fish of the Fishing Bank */
export const FISH = FISHING.filter((f) => f.id.startsWith('FISH-'));
/** The length of each when caught, smallest and largest, in cm (rounded, from what anglers meet; in the order of the Bank). */
const CM: readonly (readonly [number, number])[] = [
  [25, 75], [18, 50], [25, 60], [12, 28], [10, 25], [35, 65], [25, 50], [22, 45], [20, 60], [12, 28], [30, 90], [8, 18], [8, 18], [15, 35], [12, 40], [45, 110],
  [35, 95], [8, 20], [70, 200], [7, 14], [6, 12], [4, 7], [4, 9], [30, 80], [40, 120], [30, 75], [35, 95], [35, 105], [22, 50], [24, 48], [18, 38], [8, 15],
  [35, 85], [30, 65], [22, 48], [25, 60], [25, 55], [17, 35], [12, 25], [25, 65], [25, 60], [20, 45], [24, 50], [35, 80], [45, 95], [45, 80], [14, 28], [45, 80],
];
const SIZES = new Map(FISH.map((f, i) => [f.id, CM[i]]));
export const sizeRange = (id: string) => SIZES.get(id) ?? [10, 30] as const;
/** a length for one of them: mostly on the small side */
export const sizeOf = (id: string, r: number) => { const [a, b] = sizeRange(id); return Math.round(a + (b - a) * r ** 1.6); };
/** how hard it pulls, 0..1 */
export const weightOf = (cm: number) => Math.min(1, Math.max(0, Math.log(cm / 8) / Math.log(18)));
/** those that feed in the dark: ruffe, zander, catfish, burbot, cod, whiting, bass, sole, ray and catshark */
export const NIGHT_FEEDERS: ReadonlySet<string> = new Set(['FISH-017', 'FISH-018', 'FISH-019', 'FISH-024', 'FISH-025', 'FISH-029', 'FISH-033', 'FISH-043', 'FISH-045', 'FISH-046']);

// The book of what was caught: how many of each, and the longest.
export interface FishRecord { n: number; cm: number }
export type FishBook = Record<string, FishRecord>;
const CAP = 9999;
export const fishCaught = (book: FishBook | undefined) => FISH.filter((f) => book?.[f.id]).length;
export function landFish(book: FishBook, id: string, cm: number): FishBook {
  if (!SIZES.has(id) || !Number.isFinite(cm)) return book;
  const old = book[id];
  return { ...book, [id]: { n: Math.min(CAP, (old?.n ?? 0) + 1), cm: Math.max(old?.cm ?? 0, Math.round(cm)) } };
}
export function sanitizeFish(raw: unknown): FishBook {
  const out: FishBook = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [id, [, most]] of SIZES) {
    const v = (raw as Record<string, unknown>)[id] as Partial<FishRecord> | null | undefined;
    if (typeof v !== 'object' || v === null || typeof v.n !== 'number' || !(v.n >= 1)) continue;
    out[id] = { n: Math.min(CAP, Math.floor(v.n)), cm: typeof v.cm === 'number' && v.cm > 0 ? Math.min(most, Math.round(v.cm)) : 0 };
  }
  return out;
}
/** Two devices' books: the higher count and the longest of each. */
export function mergeFish(a: FishBook | undefined, b: FishBook | undefined): FishBook {
  const out: FishBook = {};
  for (const { id } of FISH) {
    const p = a?.[id], q = b?.[id];
    if (p || q) out[id] = { n: Math.max(p?.n ?? 0, q?.n ?? 0), cm: Math.max(p?.cm ?? 0, q?.cm ?? 0) };
  }
  return out;
}
/** Which of `ids` comes: those not caught yet sooner, and by night the ones that feed then. */
export function pickFish(book: FishBook, ids: readonly string[], night: boolean, r: number): string | null {
  const w = ids.map((id) => (night && !NIGHT_FEEDERS.has(id) ? .15 : 1) / (1 + 2 * Math.min(4, book[id]?.n ?? 0)));
  let at = r * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ids.length; i++) { at -= w[i]; if (at < 0) return ids[i]; }
  return ids[ids.length - 1] ?? null;
}

/** A fish at the line. `free` gives it back to the water where it is now. */
export interface Hooked { id: string; name: string; cm: number; x: number; y: number; dir: number; /** how far to the left and right its middle may go: not into a bank */ room?: readonly [number, number]; free(): void }
export type Stage = 'walk' | 'cast' | 'wait' | 'come' | 'nibble' | 'bite' | 'fight' | 'lift' | 'show' | 'back';
export type FishEvent = 'plop' | 'nibble' | 'bite' | 'hooked' | 'run' | 'early' | 'missed' | 'snapped' | 'slipped' | 'landed' | 'caught' | 'home';
export interface Fishing {
  stage: Stage; /** seconds into it, and how long it lasts */ t: number; last: number;
  /** where he stands to cast, which way (1: to the right), and where the float lies */ stand: number; side: 1 | -1; spot: number;
  fish: Hooked | null; /** nibbles still to come before it takes the bait, and whether it has begun */ nibbles: number; nibbled: boolean;
  /** the fight: line still out 1..0, how near the line is to breaking 0..1, whether it runs, the lean of the last pull, and seconds since */ out: number; strain: number; running: boolean; tug: number; slack: number; spell: number;
  /** taps are not listened to for so many seconds */ deaf: number;
  events: FishEvent[];
  /** the next fish to come, or none for now */ lure(spot: number): Hooked | null;
  rnd: () => number;
}
/** how far out he casts, and how deep the hook hangs */
export const CAST = 60, HOOK = 34;
/** what is so for how long */
export const CAST_TIME = 1.1, PLOP = .75, BITE_TIME = 1.15, LIFT_TIME = .7, SHOW_TIME = 2.6, BACK_TIME = .6;
/** how far from where he stands a catch goes back in */
export const SPLASH = 34;
/** how far through its fall it meets the water */
const MEETS = .8;
const inRoom = (fish: Hooked | null, x: number) => fish?.room ? Math.min(fish.room[1], Math.max(fish.room[0], x)) : x;
/** where a catch goes back in: beside him, or out where the water is deep enough */
export const backAt = (f: Fishing) => inRoom(f.fish, f.stand + f.side * SPLASH);
const COMES = 62, TIRES = 7;

/** Where to stand and cast from, for somebody at `x`: towards `aim` if that is given, else ahead of him, else behind him. Null: no open water there. */
export function castFrom(x: number, facing: number, open: (x: number) => boolean, aim?: number): { stand: number; side: 1 | -1; spot: number } | null {
  if (aim !== undefined) {
    if (!open(aim)) return null;
    const side = aim >= x ? 1 : -1, d = Math.abs(aim - x);
    return { side, spot: aim, stand: d >= 40 && d <= 84 ? x : aim - side * CAST };
  }
  const first = facing >= 0 ? 1 : -1;
  for (const side of [first, -first] as (1 | -1)[]) if (open(x + side * CAST)) return { stand: x, side, spot: x + side * CAST };
  return null;
}
export const newFishing = (from: { stand: number; side: 1 | -1; spot: number }, lure: Fishing['lure'], rnd: () => number = Math.random): Fishing =>
  ({ ...from, stage: 'walk', t: 0, last: Infinity, fish: null, nibbles: 0, nibbled: false, out: 1, strain: 0, running: false, tug: 0, slack: 0, spell: 0, deaf: 0, events: [], lure, rnd });

const to = (f: Fishing, stage: Stage, last = Infinity) => { f.stage = stage; f.t = 0; f.last = last; };
export const startCast = (f: Fishing) => to(f, 'cast', CAST_TIME);
/** the fish is off: he waits for another */
function lose(f: Fishing, why: FishEvent) {
  f.fish?.free(); f.fish = null;
  f.deaf = .9; f.events.push(why);
  to(f, 'wait', 2 + f.rnd() * 3);
}
/** Leave off: whatever was on the line goes back to the water. */
export function stopFishing(f: Fishing) { f.fish?.free(); f.fish = null; }

/** The one thing he does with the rod, by tap or key: strike or pull. With nothing on it a tap does nothing: he puts the rod away only when told to (stopFishing). */
export function useRod(f: Fishing) {
  if (f.deaf > 0) return;
  if (f.stage === 'nibble') lose(f, 'early');
  else if (f.stage === 'bite') {
    f.out = 1; f.strain = 0; f.running = false; f.slack = 0; f.tug = 1; f.spell = .9 + f.rnd() * .6; f.deaf = .25;
    f.events.push('hooked');
    to(f, 'fight');
  } else if (f.stage === 'fight') {
    const w = weightOf(f.fish!.cm);
    f.tug = 1; f.slack = 0; f.deaf = .16;
    if (f.running) f.strain += .3 + .12 * w;
    else { f.strain += .09; f.out -= .2 / (.6 + 1.1 * w); }
  }
}

/** On by `dt` seconds (small steps). True: he is done fishing. */
export function stepFishing(f: Fishing, dt: number): boolean {
  const was = f.t;
  f.t += dt; f.deaf = Math.max(0, f.deaf - dt); f.tug = Math.max(0, f.tug - dt * 4);
  const { fish } = f, over = f.t >= f.last;
  switch (f.stage) {
    case 'cast':
      if (was < PLOP && f.t >= PLOP) f.events.push('plop');
      if (over) to(f, 'wait', 1.5 + f.rnd() * 3.5);
      break;
    case 'wait':
      if (!over) break;
      f.fish = f.lure(f.spot);
      if (f.fish) to(f, 'come'); else to(f, 'wait', 2 + f.rnd() * 2);
      break;
    case 'come': {
      const near = fish!.x <= f.spot ? -1 : 1, at = f.spot + near * 24, side = inRoom(fish, at) === at ? near : -near, dx = f.spot + side * 24 - fish!.x, dy = HOOK - fish!.y, d = Math.hypot(dx, dy), step = COMES * dt * Math.min(1, .35 + d / 60);
      fish!.dir = Math.abs(dx) > 2 ? Math.sign(dx) : -side;   // (24: half a fish, so its mouth is at the hook)
      if (d > step) { fish!.x += dx * step / d; fish!.y += dy * step / d; break; }
      fish!.dir = -side;
      f.nibbles = Math.floor(f.rnd() * 3); f.nibbled = false;
      to(f, 'nibble', .5 + f.rnd() * .6);
      break;
    }
    case 'nibble':
      if (!over) break;
      if (f.nibbles-- > 0) { f.nibbled = true; f.events.push('nibble'); to(f, 'nibble', .7 + f.rnd() * .7); }
      else { f.events.push('bite'); to(f, 'bite', BITE_TIME); }
      break;
    case 'bite': if (over) lose(f, 'missed'); break;
    case 'fight': {
      const w = weightOf(fish!.cm);
      if ((f.spell -= dt) <= 0) {
        f.running = !f.running;
        f.spell = f.running ? .7 + .6 * w * f.rnd() + .2 : 1.1 + f.rnd() * 1.1;
        if (f.running) f.events.push('run');
      }
      f.slack += dt;
      f.out = Math.min(1, f.out + (f.running ? .05 + .16 * w : 0) * dt);
      f.strain = Math.max(0, f.strain - .24 * dt);
      if (f.strain >= 1) { lose(f, 'snapped'); break; }
      if (f.slack > TIRES) { lose(f, 'slipped'); break; }
      // It is drawn in along the line, and swims from side to side against it.
      const home = f.spot - f.side * 30 * (1 - f.out), sway = Math.sin(f.t * (f.running ? 5 : 2)) * (f.running ? 20 : 9), x = inRoom(fish, home + sway), y = 9 + 32 * Math.max(0, f.out) + (f.running ? 8 : 0), k = Math.min(1, dt * 7);
      const dx = (x - fish!.x) * k;
      fish!.x += dx; fish!.y += (y - fish!.y) * k;
      if (Math.abs(dx) > dt * 12) fish!.dir = Math.sign(dx);
      if (f.out <= 0) { f.events.push('landed'); to(f, 'lift', LIFT_TIME); }
      break;
    }
    case 'lift': if (over) { f.events.push('caught'); to(f, 'show', SHOW_TIME); } break;
    case 'show': if (over) to(f, 'back', BACK_TIME); break;
    case 'back':
      if (was < BACK_TIME * MEETS && f.t >= BACK_TIME * MEETS) f.events.push('home');   // (as it meets the water, not once it is under)
      if (!over) break;
      fish!.x = backAt(f); fish!.y = 16; fish!.dir = f.side;
      return true;   // (whoever ends the fishing sets it free: stopFishing)
  }
  return false;
}
/** Where a fish out of the water is, from the water to over his head and back: `k` 0..1 (`y` below the surface, so mostly less than 0). */
export const arc = (x0: number, y0: number, x1: number, y1: number, k: number) => ({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k - 46 * k * (1 - k) });

/** How far through his fishing movement (domain/arthur.ts TICKS.Fish) he is seen. */
export function rodPhase(f: Fishing): number {
  if (f.stage === 'cast') return .3 * Math.min(1, f.t / CAST_TIME);
  if (f.stage === 'fight' || f.stage === 'lift') return .76 + .1 * Math.max(f.tug, f.stage === 'lift' ? Math.min(1, f.t * 5) : 0);
  return .3 + (f.t / 4) % (1 / 6);   // (the rod sways six times in the movement: one sway over and over)
}
