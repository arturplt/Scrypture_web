/**
 * Going through a door, up or down a ladder, through a trapdoor: a short scene that Arthur plays by himself, with Bóbr behind him. No drawing here (see ui/arthurLayer.ts).
 * He first walks to the spot (`approach`, done in arthur.ts, and any steering calls it off); from then on the scene runs to its end.
 * Positions are the ground's own (see arthur.ts); `h` is how high the feet are above it, below 0 down in a hole.
 */
import type { ArthurAct, Body } from './arthur';

export interface Place { x: number; y: number; h: number }
/** One step of the scene. With `to` he goes there; without, he stays for `secs`. */
export interface Leg {
  act: ArthurAct;
  to?: Place; speed?: number; secs?: number;
  /** which way he faces (else the way he goes) */ a?: number;
  /** the door or the lid goes to this (0 shut, 1 open), once he is `from` of the way through a leg that lasts `secs` */ open?: number; from?: number;
  /** nobody sees him yet */ hidden?: boolean;
  /** the picture goes dark as this one ends */ dark?: boolean;
}
export interface Pass {
  /** what is gone through, for the one who draws it */ key: string;
  /** where he starts from, until he is there */ approach: { x: number; y: number } | null;
  /** seconds since it began */ age: number;
  arthur: Leg[]; bobr: Leg[];
  /** seconds into the present leg of each */ t: { arthur: number; bobr: number };
  h: { arthur: number; bobr: number };
  hidden: { arthur: boolean; bobr: boolean };
  /** the door or the lid: how far open it is, and is to be */ open: number; opening: number;
  /** how dark the picture is, 0..1 */ veil: number;
  /** it begins in the dark */ arriving: boolean;
  over: boolean;
}
/** a way through, on the ground of the place he is in */
export interface Portal {
  key: string;
  /** a door or a cave's mouth; a ladder up to a hatch; a trapdoor down */ kind: 'door' | 'up' | 'down';
  x: number;
  /** the line it stands on: the doorstep, the ladder's foot, the middle of the hole */ y: number;
  /** a ladder: how high it goes */ top?: number;
  /** a door that has to be opened, a lid that lies shut */ shut?: boolean;
  /** a lid that is pushed up from below, and then stays open */ pushed?: boolean;
  /** no opening to go into: he stops before it */ blank?: boolean;
}

const { PI, abs, hypot, max, min, sign } = Math;
export const CLIMB = 62;
/** how far up a ladder he is followed before the picture goes dark: a tall room would take too long */
export const CLIMBED = 128;
/** how deep he has to be to be out of sight */
export const DEEP = 54;
/** how far into the doorway he walks, and how far before it he stops (ground pixels) */
export const INTO = 9, BEFORE = 5;
const DARK = .22, LID = 3.4, AMBLE = 40, SCURRY = 70;
/** one turn of the ladder clip carries him this far up */
export const RUNGS = 20;
const AWAY = PI, US = 0;

const pass = (key: string, more: Partial<Pass>): Pass => ({ key, approach: null, age: 0, arthur: [], bobr: [], t: { arthur: 0, bobr: 0 }, h: { arthur: 0, bobr: 0 }, hidden: { arthur: false, bobr: false }, open: 0, opening: 0, veil: 0, arriving: false, over: false, ...more });
/** beside the hole, on the side with more floor (the middle of a room is 0) */
const beside = (p: Portal) => p.x > 0 ? -1 : 1;

/** Out of here through `p`. `carrying`: the crate is in his arms; `torch`: that is in his hand, and he need not put it away to open a door. */
export function leaving(p: Portal, carrying = false, torch = false): Pass {
  const { x, y } = p, walk: ArthurAct = carrying ? 'Carry' : 'Walk', at = (h: number, dx = 0, dy = 0): Place => ({ x: x + dx, y: y + dy, h });
  if (p.kind === 'door') {
    const arthur: Leg[] = p.shut && !carrying && !torch ? [{ act: 'Open door', secs: 1.15, a: AWAY, open: 1, from: .4 }] : [{ act: carrying ? 'Hold' : 'Idle', secs: p.shut ? .4 : .12, a: AWAY, open: 1 }];
    arthur.push(p.blank ? { act: carrying ? 'Hold' : 'Idle', secs: .3, a: AWAY, dark: true } : { act: walk, to: at(0, 0, -INTO), speed: AMBLE, a: AWAY, dark: true });
    return pass(p.key, { approach: { x, y: y + BEFORE }, open: p.shut ? 0 : 1, opening: p.shut ? 0 : 1, arthur });
  }
  if (p.kind === 'up') {
    const h = min(p.top ?? CLIMBED, CLIMBED);
    return pass(p.key, { approach: { x: x + beside(p) * 6, y: y + 5 }, open: 1, opening: 1,
      arthur: [{ act: walk, to: at(0), speed: AMBLE, a: AWAY }, { act: 'Ladder up', to: at(h), speed: CLIMB, a: AWAY, dark: true }],
      bobr: [{ act: 'Walk', to: at(0, 0, 4), speed: SCURRY }, { act: 'Idle', secs: .5, a: AWAY }, { act: 'Walk', to: at(h - 40), speed: CLIMB, a: AWAY }] });
  }
  const side = beside(p), arthur: Leg[] = [];
  if (p.shut) arthur.push({ act: carrying ? 'Hold' : 'Pick low', secs: 1, a: -side * PI / 2, open: 1, from: .35 });
  arthur.push({ act: walk, to: at(0), speed: AMBLE + 14 }, { act: 'Ladder down', to: at(-DEEP), speed: CLIMB, a: AWAY, dark: true });
  return pass(p.key, { approach: { x: x + side * 32, y }, open: p.shut ? 0 : 1, opening: p.shut ? 0 : 1, arthur });
}

/** Into the picture through `p`. `shuts`: the door or lid is closed behind them. */
export function arriving(p: Portal, carrying = false): Pass {
  const { x, y } = p, walk: ArthurAct = carrying ? 'Carry' : 'Walk', at = (h: number, dx = 0, dy = 0): Place => ({ x: x + dx, y: y + dy, h }), side = beside(p);
  const more: Partial<Pass> = { arriving: true, veil: 1, open: 1, opening: 1 }, rest: ArthurAct = carrying ? 'Hold' : 'Idle';
  if (p.kind === 'door') {
    const from = at(0, 0, p.blank ? BEFORE : -INTO);
    return pass(p.key, { ...more,
      arthur: [{ act: walk, to: from, speed: 1e6, a: US }, { act: walk, to: at(0, 0, BEFORE + 9), speed: AMBLE, a: US }, { act: walk, to: at(0, -14, BEFORE + 13), speed: AMBLE }, { act: rest, secs: .25, a: US }],
      bobr: [{ act: 'Idle', to: from, speed: 1e6, a: US, hidden: true }, { act: 'Idle', secs: .5, hidden: true }, { act: 'Walk', to: at(0, 3, BEFORE + 6), speed: SCURRY, a: US }, { act: 'Walk', to: at(0, 26, BEFORE + 12), speed: SCURRY }, { act: 'Idle', secs: .3, open: p.shut ? 0 : 1 }] });
  }
  if (p.kind === 'up') {   // (down that ladder)
    const h = min(p.top ?? CLIMBED, CLIMBED);
    return pass(p.key, { ...more,
      arthur: [{ act: 'Ladder down', to: at(h), speed: 1e6, a: AWAY }, { act: 'Ladder down', to: at(0), speed: CLIMB, a: AWAY }, { act: walk, to: at(0, side * 42, 18), speed: AMBLE + 14 }],
      bobr: [{ act: 'Walk', to: at(h), speed: 1e6, a: AWAY, hidden: true }, { act: 'Idle', secs: 1.25, hidden: true }, { act: 'Walk', to: at(0), speed: CLIMB + 14, a: AWAY }, { act: 'Walk', to: at(0, side * 14, 14), speed: SCURRY }] });
  }
  const lid = p.shut || p.pushed ? { open: 0, opening: 0 } : {};
  return pass(p.key, { ...more, ...lid,   // (up out of the hole)
    arthur: [{ act: 'Ladder up', to: at(-DEEP), speed: 1e6, a: AWAY, open: 1 }, { act: 'Idle', secs: .3, a: AWAY, open: 1 }, { act: 'Ladder up', to: at(0), speed: CLIMB, a: AWAY }, { act: walk, to: at(0, side * 58, 6), speed: AMBLE + 14 }],
    bobr: [{ act: 'Walk', to: at(-DEEP), speed: 1e6, a: AWAY, hidden: true }, { act: 'Idle', secs: 1, hidden: true }, { act: 'Walk', to: at(0), speed: CLIMB, a: AWAY }, { act: 'Walk', to: at(0, side * 32, 2), speed: SCURRY }, { act: 'Idle', secs: .3, open: p.shut ? 0 : 1 }] });
}

/** Out of the room by its front, towards us, where the way out is; and in by it. */
export function frontWay(inward: boolean, front: number, carrying = false): Pass {
  const walk: ArthurAct = carrying ? 'Carry' : 'Walk', y = front + 16;
  if (!inward) return pass('front', { open: 1, opening: 1, approach: null, arthur: [{ act: walk, to: { x: NaN, y, h: 0 }, speed: 74, dark: true, a: US }] });
  return pass('front', { arriving: true, veil: 1, open: 1, opening: 1,
    arthur: [{ act: walk, to: { x: -30, y, h: 0 }, speed: 1e6, a: AWAY }, { act: walk, to: { x: -30, y: front / 2, h: 0 }, speed: 58, a: AWAY }, { act: carrying ? 'Hold' : 'Idle', secs: .2, a: .3 }],
    bobr: [{ act: 'Walk', to: { x: 26, y: front + 24, h: 0 }, speed: 1e6, a: AWAY }, { act: 'Walk', to: { x: 26, y: front / 2 + 4, h: 0 }, speed: 58, a: AWAY }] });
}

const turned = (from: number, to: number, by: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + sign(d) * min(abs(d), by); };
const stride = (act: ArthurAct, who: 'arthur' | 'bobr', pace: number) => who === 'bobr' ? 15 * pace : act === 'Carry' ? 24 : 32;
/** Moves one of them on by `dt`; false once his part is over. */
function play(s: Pass, who: 'arthur' | 'bobr', b: Body, dt: number, pace: number): boolean {
  for (let guard = 0; guard < 8; guard++) {
    const leg = s[who][0];
    if (!leg) return false;
    s.hidden[who] = !!leg.hidden;
    if (leg.open !== undefined && (!leg.from || s.t[who] >= leg.from * (leg.secs ?? 0))) s.opening = leg.open;
    const next = () => { s[who].shift(); s.t[who] = 0; };
    if (!leg.to) {
      s.t[who] += dt;
      const secs = leg.secs ?? 0, idle = leg.act === 'Idle' || leg.act === 'Hold';
      if (leg.a !== undefined) b.a = turned(b.a, leg.a, dt * 14);
      if (b.act !== leg.act) b.phase = 0;
      b.act = leg.act;
      b.phase = idle ? (b.phase + dt * .4) % 1 : min(1, s.t[who] / secs);
      if (leg.dark) s.veil = max(s.veil, 1 - max(0, secs - s.t[who]) / DARK);
      if (s.t[who] < secs) return true;
      next(); dt = 0;
      continue;
    }
    const x = Number.isNaN(leg.to.x) ? b.x : leg.to.x, dx = x - b.x, dy = leg.to.y - b.y, dh = leg.to.h - s.h[who], d = hypot(dx, dy * 2, dh), v = leg.speed ?? AMBLE;
    if (v > 1e5) { b.x = x; b.y = leg.to.y; s.h[who] = leg.to.h; if (leg.a !== undefined) b.a = leg.a; b.act = leg.act; b.phase = 0; next(); continue; }
    if (d < .05) { next(); continue; }
    const step = min(d, v * dt), k = step / d;
    b.a = turned(b.a, leg.a ?? Math.atan2(dx, dy * 2), dt * 14);
    b.x += dx * k; b.y += dy * k; s.h[who] += dh * k;
    b.act = leg.act;
    // (on a ladder the hands keep to the rungs, on the ground the feet to the ground: the clip goes by the way covered)
    if (leg.act === 'Ladder up' || leg.act === 'Ladder down') { const u = (((s.h[who] / RUNGS) % 1) + 1) % 1; b.phase = leg.act === 'Ladder up' ? u : 1 - u; }
    else b.phase = (b.phase + step / stride(leg.act, who, pace)) % 1;
    if (leg.dark) s.veil = max(s.veil, 1 - (d - step) / v / DARK);
    if (step >= d) next();
    return true;
  }
  return true;
}

/** Runs the scene (once he is at its start) for `dt` seconds. */
export function stepPass(s: Pass, arthur: Body, bobr: Body, dt: number, pace: number) {
  s.age += dt;
  const a = play(s, 'arthur', arthur, dt, pace), b = play(s, 'bobr', bobr, dt, pace);
  s.open += sign(s.opening - s.open) * min(abs(s.opening - s.open), dt * LID);
  if (s.arriving) s.veil = max(0, 1 - s.age / .3);
  s.over = !a && (!s.arriving || !b) && (!s.arriving || s.open === s.opening);
}
