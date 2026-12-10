/** The levels. Each ground is one line drawn left to right between two end walls. Metres; the builder takes heights as "up is positive", the data has y down. */
import type { Segment } from './physics';
import { groundY, layTokens, makeLevel, snap, type Deck, type Draft, type Piece } from './editor';
import { GAPS, isGap, type GapId, type PieceId } from './trackParts';

export type Point = readonly [number, number];
/** A wooden track piece laid in a road: the piece, which point of the road it starts at, and how many points it spans */
export interface Wood { id: PieceId; flip: boolean; x: number; y: number; from: number; n: number }
/** A road of wooden track of its own, standing over (or beside) the main one on beams: its points, and the pieces laid in them. A fall off its end or through a gap lands on whatever is below. */
export interface DeckRoad { points: readonly Point[]; wood: readonly Wood[] }
export interface Level { name: string; ground: readonly Point[]; wood?: readonly Wood[]; /** more roads, above the main one: the layers of a level */ decks?: readonly DeckRoad[]; /** the floor under each stretch of track: it carries the beams, and is what a car falls onto in a gap */ floors?: readonly { x1: number; x2: number; y: number }[]; loops?: readonly Loop[]; /** floating shapes (drawn maps) */ platforms?: readonly (readonly Point[])[]; segments: readonly Segment[]; apples: readonly Point[]; spikes: readonly Point[]; flower: Point; start: Point }

/** A loop: its ring is cut in pieces, some of which only exist while the car is on the way up (`when` 0) or the way down (1): see `phaseOf` in game.ts. 2: always. */
export interface Loop { x: number; y: number; cx: number; cy: number; r: number; x1: number; x2: number; segs: readonly { s: Segment; when: 0 | 1 | 2 }[] }
export const ITEM_R = 0.28, SPIKE_R = 0.24;

/** Builds a level a piece at a time from the left. Heights in the builder are "up is positive"; the data has y down. Wooden track (`wood`) lays on after the earth; `deck` starts another wooden road over it, a layer of its own. */
export class Road {
  private x = 0; private y = 0;
  private points: Point[] = [[-8, 0], [0, 0]];
  private pieces: Piece[] = []; private decks: Deck[] = [];
  private apples: Point[] = []; private spikes: Point[] = []; private flower: Point = [0, 0]; private start: Point = [0, -0.6];

  /** Straight on: `dx` along, `up` higher. */
  to(dx: number, up = 0) { this.x += dx; this.y -= up; this.points.push([this.x, this.y]); return this; }
  /** A round bump (or a dip, with a negative height) `dx` long. */
  hill(dx: number, up: number) {
    for (let i = 1; i <= 16; i++) this.points.push([this.x + dx * i / 16, this.y - up * Math.sin(Math.PI * i / 16) ** 2]);
    this.x += dx; return this;
  }
  bumps(n: number, up = 0.18) { for (let i = 0; i < n; i++) this.to(0.8, up).to(0.8, -up); return this; }
  /** A cone over the point reached so far. */
  apple(up = 0.5) { this.apples.push([this.x, this.y - up]); return this; }
  /** A pit with spikes along its floor; the road goes on at the height it left, plus `rise`. */
  pit(width: number, rise = 0) {
    this.to(0.1, -2).to(width - 0.2);
    for (let x = this.x - width + 0.5; x < this.x; x += 0.5) this.spikes.push([x, this.y - 0.2]);
    return this.to(0.1, 2 + rise);
  }
  /** A spike lying on the road here. */
  spike() { this.spikes.push([this.x, this.y - 0.15]); return this; }
  begin() { this.start = [this.x, this.y - 0.6]; return this; }
  /** A ramp that throws the car: 2.5 m long, ending in a lip. */
  kicker(up = 0.9) { return this.to(2.5, up); }
  /** A steep climb from a flat run-up: `rise` metres at `deg` degrees. */
  climb(rise: number, deg: number) { return this.to(1, 0.3).to((rise - 0.6) / Math.tan(deg * Math.PI / 180), rise - 0.6).to(1, 0.3); }
  goal() { this.flower = [this.x, this.y - 0.5]; return this; }

  /** Where the road has got to: along, and how high. */
  here(): Point { return [round(this.x), round(-this.y)]; }
  private draft(ground: Point[], pieces: Piece[]): Draft { return { ground, platforms: [], cones: [], spikes: [], target: [0, 0], start: [0, 0], pieces }; }
  /** Wooden track laid on after the earth (see layTokens for the pieces; `*` puts a cone over the middle of one). */
  wood(tokens: string) {
    const d = layTokens(this.draft(this.points, this.pieces), tokens, 'road', true);
    this.points = d.ground; this.pieces = d.pieces ?? []; this.apples.push(...d.cones);
    [this.x, this.y] = this.points[this.points.length - 1];
    return this;
  }
  /** A deck: wooden track starting at (`x`, `up`), rising at `angle` degrees as it starts (so it can carry on from a slope). Its index is the order they were made in. */
  deck(x: number, up: number, tokens: string, angle = 0) {
    const a = angle * Math.PI / 180, start: Point = [x, -up], d = layTokens(this.draft([[round(x - 8 * Math.cos(a)), round(-up + 8 * Math.sin(a))], start], []), tokens, `deck ${this.decks.length}`, true);
    this.decks.push({ points: d.ground.slice(1), pieces: d.pieces ?? [] }); this.apples.push(...d.cones);
    return this;
  }
  /** The end of deck `k`, as (along, up). */
  endOf(k: number): Point { const [x, y] = this.decks[k].points.slice(-1)[0]; return [x, round(-y)]; }
  /** A cone over deck `k` (-1: the main road) at `x`, `up` above its surface. */
  coneOn(k: number, x: number, up = 0.75) {
    const y = groundY(k < 0 ? this.points : this.decks[k].points, x);
    if (y === null) throw new Error(`no road at x=${x}`);
    this.apples.push(snap([x, y - up])); return this;
  }
  /** The finish over deck `k` (-1: the main road) at `x`. */
  goalOn(k: number, x: number) {
    const y = groundY(k < 0 ? this.points : this.decks[k].points, x);
    if (y === null) throw new Error(`no road at x=${x}`);
    this.flower = snap([x, y - 0.5]); return this;
  }
  /** A deck over the road from here: a ramp up `rise` metres (`top`: the steepest slope it may use), then `tokens`, ending in a cliff the car drops off. The road under it is `under(road, length)` or flat. Returns the deck's index. */
  over(rise: number, tokens: string, top = 4, under?: (r: Road, length: number) => void): number {
    const [x0, up0] = this.here(), k = this.decks.length;
    this.deck(x0, up0, [rise > 0 ? ramp(rise, top) : '', tokens].join(' '));
    const length = this.endOf(k)[0] - x0;
    if (under) under(this, length); else this.to(length);
    return k;
  }
  /** Spikes on the road under each gap of deck `k`, so a fall through it ends the run. */
  spikesUnder(k: number, gap = 0.7) {
    for (const p of this.decks[k].pieces) if (isGap(p.id)) {
      const len = GAPS[p.id as GapId];
      for (let x = p.x + 0.4; x < p.x + len - 0.3; x += gap) { const y = groundY(this.points, x); if (y !== null) this.spikes.push([round(x), round(y - 0.2)]); }
    }
    return this;
  }
  /** Where deck `k`'s pieces are: (id, from, to) along. */
  gapsOf(k: number): [number, number][] { return this.decks[k].pieces.filter(p => isGap(p.id)).map(p => [p.x, round(p.x + GAPS[p.id as GapId])]); }
  /** Where the car starts: over the main road at `x`. */
  startAt(x: number) { const y = groundY(this.points, x); this.start = [x, (y ?? 0) - 0.6]; return this; }
  level(name: string): Level {
    const d: Draft = { ...this.draft(this.points, this.pieces), cones: this.apples, spikes: this.spikes, target: this.flower, start: this.start, ...(this.decks.length ? { decks: this.decks } : {}) };
    return { ...makeLevel(d), name };
  }
}
const round = (v: number) => Math.round(v * 100) / 100;

/** Rise and length of the slope pieces, steepest last. */
const SLOPE = [[1.86, 0.2], [1.82, 0.34], [1.77, 0.48], [1.84, 0.68], [1.95, 0.93], [2.0, 1.27], [1.91, 1.39]] as const;
const slope = (n: number, down: boolean) => `slope_0${n}${down ? '~' : ''}`;
/** Pieces for a ramp that climbs (or, `down`, falls) about `rise` metres: up the ladder to slope `top` (never steeper than it needs), along it, and back to flat. */
export function ramp(rise: number, top = 4, down = false): string {
  const fixed = (t: number) => SLOPE.slice(0, t).reduce((n, [, r]) => n + r, 0) + SLOPE.slice(0, t - 1).reduce((n, [, r]) => n + r, 0);
  let t = Math.min(top, 7);
  while (t > 1 && fixed(t) > rise + 0.3) t--;
  const more = Math.max(0, Math.round((rise - fixed(t)) / SLOPE[t - 1][1]));
  const up = Array.from({ length: t }, (_, k) => slope(k + 1, down)), back = Array.from({ length: t - 1 }, (_, k) => slope(t - 1 - k, down));
  return [...up, ...(more ? [`${slope(t, down)}x${more}`] : []), ...back].join(' ');
}
/** Flat pieces, about `len` metres of them. */
export function flat(len: number): string {
  const l = Math.floor(len / 4.34), m = Math.round((len - l * 4.34) / 2.68);
  return [...(l ? [`straight_l${l > 1 ? `x${l}` : ''}`] : []), ...(m > 0 ? ['straight_m'] : [])].join(' ');
}

/** A deck `drop` metres under the one that ends at `after` (along), reaching `reach` metres past it, so a car that goes off the end lands on it. */
function below(r: Road, k: number, drop: number, reach: number, tokens = ''): number {
  const [ex, eUp] = r.endOf(k), x0 = ex - 8, len = ex + reach - x0;
  r.deck(x0, eUp - drop, tokens || flat(len));
  return k + 1;
}

export const LEVELS: readonly Level[] = [
  // 1: a low bridge. Over it first, off its end, then back under it for the cones in its shade.
  (() => {
    const r = new Road().to(3).apple().to(5).begin().to(7).hill(6, 1).apple().to(5);
    const k = r.over(3.5, 'straight_l straight_l* straight_l straight_l*', 3), e = r.endOf(k)[0];
    return r.to(10).apple().coneOn(-1, e - 3).coneOn(-1, e - 8).to(6).hill(7, -1.2).apple().to(6).kicker().apple(1.2).to(0.1, -0.9).to(8).goal().to(5).level('First drive');
  })(),
  // 2: a bridge with a gap in it, over a road that is all spikes under the gap
  (() => {
    const r = new Road().to(8).bumps(4, 0.28).apple(0.9).bumps(3, 0.34).to(6);
    const k = r.over(3.5, 'straight_m slope_01 slope_02 slope_03* gap_s slope_03 slope_02 slope_01 straight_l straight_l* straight_m*', 3), e = r.endOf(k)[0];
    r.spikesUnder(k);
    return r.to(12).apple().coneOn(-1, e - 3).coneOn(-1, e - 7).to(6).bumps(3, 0.3).apple(0.9).to(6).pit(2.4).to(8).goal().to(5).level('Washboard');
  })(),
  // 3: a high deck over a hill, with a cone on the hill
  (() => {
    const r = new Road().to(5).hill(9, 2.2).apple().to(3).hill(8, -1.8).apple().to(6);
    const k = r.over(6, 'straight_l straight_l* straight_l straight_l*', 4, (road, len) => road.to(3).hill(len - 6, 2.4).to(3)), e = r.endOf(k)[0];
    return r.to(12).apple().coneOn(-1, e - 6).coneOn(-1, e - 12).to(6).hill(7, -1.5).to(2).hill(9, 2.4).apple().to(8).kicker().pit(3, -0.7).to(8).apple().to(5).goal().to(5).level('Round hills');
  })(),
  // 4: up a steep climb, over a ravine on a bridge with a gap in it, then down under a second, low bridge
  (() => {
    const r = new Road().to(15).apple().climb(4.5, 38).to(3).apple().to(5);
    const b = r.over(0, 'straight_l slope_01 slope_02 slope_03* gap_m slope_03 slope_02 slope_01 straight_l*', 0, (road, len) => road.to(0.1, -5).to(len - 0.2).to(0.1, 5));
    r.spikesUnder(b).to(6).apple().to(0.05, -2.5).to(10);
    const k = r.over(3.5, 'straight_l straight_l* straight_m*', 3), e = r.endOf(k)[0];
    return r.to(12).apple().coneOn(-1, e - 3).coneOn(-1, e - 8).to(5).kicker().pit(3, -0.8).to(8).goal().to(5).level('The climb');
  })(),
  // 5: three layers: a high deck, a lower one it drops onto, and the road under both
  (() => {
    const r = new Road().to(4).apple().to(6).begin().to(8).hill(7, 1.4).to(6);
    const t = r.over(9, 'straight_l* straight_l straight_l* straight_l', 5), e = r.endOf(t)[0];
    const m = below(r, t, 4.5, 30);
    r.coneOn(m, e + 14).coneOn(m, e + 19).coneOn(m, e + 24);
    return r.to(40).apple().coneOn(-1, e + 24).coneOn(-1, e + 16).to(8).bumps(3, 0.3).apple(0.9).to(6).hill(8, 1.8).apple().to(6).goal().to(5).level('Left behind');
  })(),
  // 6: down a staircase of decks, to a road that ends in spikes
  (() => {
    const r = new Road().to(6).apple().to(5).begin().to(8).hill(8, 1.8).to(5);
    const t = r.over(11, 'straight_l* straight_l straight_l* straight_l', 5), e = r.endOf(t)[0];
    const m = below(r, t, 4.2, 30), e1 = r.endOf(m)[0];
    r.coneOn(m, e + 14).coneOn(m, e + 21);
    const n = below(r, m, 4.2, 30), e2 = r.endOf(n)[0];
    r.coneOn(n, e1 + 14).coneOn(n, e1 + 21);
    return r.to(e2 + 30 - r.here()[0]).apple().coneOn(-1, e2 + 22).coneOn(-1, e2 + 12).to(10).kicker().apple(1).pit(3.5, -0.8).to(8).apple().to(5).goal().to(5).level('Long drops');
  })(),
  // 7: a loop on a high deck, over a hollow with cones in it
  (() => {
    const r = new Road().to(8).hill(9, -2.2).apple().to(6);
    const k = r.over(5, 'straight_l straight_l loop straight_m straight_l*', 4, (road, len) => road.to(3).hill(len - 6, -2.4).to(3)), e = r.endOf(k)[0];
    return r.to(10).apple().to(14).coneOn(-1, e - 6).coneOn(-1, e - 12).to(4).hill(9, -2.2).apple().to(8).kicker().pit(3.5, -0.9).to(8).apple().to(5).goal().to(5).level('The hollows');
  })(),
  // 8: a deck with three gaps, each wider than the last, over a road of spikes
  (() => {
    const r = new Road().to(14).kicker().apple(1).pit(3.8, -0.6).to(10);
    const k = r.over(4, ['straight_m slope_01 slope_02 slope_03* gap_s slope_03 slope_02 slope_01 straight_m', ramp(1.56, 3, true), 'straight_m* slope_01 slope_02 slope_03 slope_04* gap_m slope_04 slope_03 slope_02 slope_01 straight_m', ramp(3.4, 4, true), 'straight_m* slope_01 slope_02 slope_03 slope_04 slope_05* gap_l slope_05 slope_04 slope_03 slope_02 slope_01 straight_m', ramp(5.2, 5, true), 'straight_l*'].join(' '), 3);
    r.spikesUnder(k);
    return r.to(14).apple().kicker().apple(1).pit(4.2, -0.8).to(10).kicker().pit(4.5, -1).apple().to(10).goal().to(5).level('Mind the gap');
  })(),
  // 9: stepping stones: a deck of short planks over spikes, then a drop onto a second deck
  (() => {
    const r = new Road().to(10).apple().to(5).kicker(0.8).to(0.1, -0.8).to(1.2).spike().apple(1.9).to(8);
    const t = r.over(4.5, 'straight_m slope_01 slope_02 slope_03* gap_s slope_03 slope_02 slope_01 straight_s slope_01 slope_02 slope_03 slope_04* gap_s slope_04 slope_03 slope_02 slope_01 straight_m* slope_01 slope_02 slope_03 slope_04* gap_m slope_04 slope_03 slope_02 slope_01 straight_l*', 3), e = r.endOf(t)[0];
    r.spikesUnder(t);
    const m = below(r, t, 4, 30);
    r.coneOn(m, e + 14).coneOn(m, e + 20);
    return r.to(36).apple().to(10).kicker(0.8).to(0.1, -0.8).to(1.2).spike().to(0.6).spike().to(8).kicker().pit(3.6, -0.8).apple().to(8).goal().to(5).level('Sharp things');
  })(),
  // 10: everything: a loop on the ground, a long deck with gaps and a loop, three layers down, and a spiked finish
  (() => {
    const r = new Road().to(3).apple().to(4).begin().wood('straight_l straight_l loop straight_l straight_m*').to(4);
    const t = r.over(8, 'straight_l* slope_01 slope_02 slope_03 slope_04* gap_m slope_04 slope_03 slope_02 slope_01 straight_l loop straight_m*', 5), e = r.endOf(t)[0];
    r.spikesUnder(t);
    const m = below(r, t, 4.5, 30), e1 = r.endOf(m)[0];
    r.coneOn(m, e + 14).coneOn(m, e + 20);
    const n = below(r, m, 4.5, 30);
    r.coneOn(n, e1 + 14).coneOn(n, e1 + 20);
    return r.to(60).apple().to(10).kicker().apple(1).pit(3.6, -0.8).to(14).hill(9, 2.8).apple().to(10).kicker(0.8).to(0.1, -0.8).to(1.2).spike().to(0.6).spike().to(10).kicker().pit(4, -0.8).to(8).goal().to(5).level('Grand tour');
  })(),
];
