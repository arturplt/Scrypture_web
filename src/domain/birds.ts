/** The ten garden birds of Faunarite: 5-frame strips in public/assets/birds (idle, eat, three flight poses; facing right). */
export interface BirdSpecies { id: string; name: string; latin: string; /** frame side in px */ frame: number; /** the row just under the feet */ ground: number }

const mk = (id: string, name: string, latin: string, frame = 32, ground = 27): BirdSpecies => ({ id, name, latin, frame, ground });

export const BIRDS: readonly BirdSpecies[] = [
  mk('b01', 'European robin', 'Erithacus rubecula'),
  mk('b02', 'Blue tit', 'Cyanistes caeruleus'),
  mk('b03', 'Great tit', 'Parus major'),
  mk('b04', 'Coal tit', 'Periparus ater'),
  mk('b05', 'Long-tailed tit', 'Aegithalos caudatus'),
  mk('b06', 'House sparrow', 'Passer domesticus'),
  mk('b07', 'Tree sparrow', 'Passer montanus'),
  mk('b08', 'Dunnock', 'Prunella modularis'),
  mk('b09', 'Eurasian wren', 'Troglodytes troglodytes'),
  mk('b10', 'Common blackbird', 'Turdus merula', 48, 43),
];

export type Pose = 'idle' | 'eat' | 'fly';
/** strip frame numbers */
export const FRAME = { idle: 0, eat: 1 } as const;
/** wings down, stretched, up, stretched */
export const FLIGHT_CYCLE = [2, 3, 4, 3] as const;
export const birdUrl = (b: BirdSpecies) => `${import.meta.env.BASE_URL}assets/birds/${b.id}.png`.replace(/^\/\//, '/');

/** A wandering bird: rests, pecks, hops, and now and then flies to another spot. Pure (the caller owns the clock). */
export interface Wanderer { x: number; /** height above the ground */ h: number; dir: 1 | -1; pose: Pose; frame: number; t: number; until: number; tx: number; fromX: number; flyStart: number }

export function newWanderer(x: number, rnd: () => number): Wanderer {
  return { x, h: 0, dir: rnd() < 0.5 ? 1 : -1, pose: 'idle', frame: 0, t: 0, until: 0.5 + rnd() * 2, tx: x, fromX: x, flyStart: 0 };
}

const FLY_SPEED = 60, HOP_SPEED = 14;
/** Moves the bird `dt` seconds on in a stage `width` px wide. */
export function stepWanderer(w: Wanderer, dt: number, width: number, rnd: () => number, forced?: Pose): void {
  w.t += dt;
  if (w.pose === 'fly') {
    const dur = Math.max(0.6, Math.abs(w.tx - w.fromX) / FLY_SPEED), k = Math.min(1, (w.t - w.flyStart) / dur);
    w.x = w.fromX + (w.tx - w.fromX) * k;
    w.h = Math.sin(k * Math.PI) * 26;
    w.frame = FLIGHT_CYCLE[Math.floor(w.t * 10) % 4];
    if (k >= 1) { w.pose = 'idle'; w.h = 0; w.until = w.t + 0.6 + rnd() * 2; w.frame = FRAME.idle; }
    return;
  }
  if (forced === 'fly' || w.t >= w.until) {
    const r = rnd();
    if (forced === 'fly' || r < 0.25) {
      const to = 14 + rnd() * (width - 28);
      w.pose = 'fly'; w.fromX = w.x; w.tx = to; w.flyStart = w.t; w.dir = to >= w.x ? 1 : -1;
      return;
    }
    if (forced === 'eat' || (forced !== 'idle' && r < 0.6)) { w.pose = 'eat'; w.until = w.t + 1 + rnd() * 1.5; w.tx = w.x; }
    else { w.pose = 'idle'; w.until = w.t + 0.8 + rnd() * 1.6; w.tx = Math.min(width - 12, Math.max(12, w.x + (rnd() - 0.5) * 50)); w.dir = w.tx >= w.x ? 1 : -1; }
  }
  if (w.pose === 'eat') { w.frame = Math.floor(w.t * 3) % 2 ? FRAME.idle : FRAME.eat; return; }
  // idle: hop towards the chosen spot, a little bounce while moving
  const d = w.tx - w.x;
  if (Math.abs(d) > 1) { w.x += Math.sign(d) * Math.min(Math.abs(d), HOP_SPEED * dt); w.h = Math.abs(Math.sin(w.t * 12)) * 2; } else w.h = 0;
  w.frame = FRAME.idle;
}
