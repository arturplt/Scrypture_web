/** The levels. Each ground is one line drawn left to right between two end walls. Metres; the builder takes heights as "up is positive", the data has y down. */
import type { Segment } from './physics';
import type { PieceId } from './trackParts';

export type Point = readonly [number, number];
export interface Level { name: string; ground: readonly Point[]; /** wooden track pieces laid in the ground: the piece, which ground point it starts at, and how many points it spans */ wood?: readonly { id: PieceId; flip: boolean; x: number; y: number; from: number; n: number }[]; /** the floor under each stretch of track: it carries the beams, and is what a car falls onto in a gap */ floors?: readonly { x1: number; x2: number; y: number }[]; loops?: readonly Loop[]; /** floating shapes (drawn maps) */ platforms?: readonly (readonly Point[])[]; segments: readonly Segment[]; apples: readonly Point[]; spikes: readonly Point[]; flower: Point; start: Point }

/** A loop: its ring is cut in pieces, some of which only exist while the car is on the way up (`when` 0) or the way down (1): see `phaseOf` in game.ts. 2: always. */
export interface Loop { x: number; y: number; cx: number; cy: number; r: number; x1: number; x2: number; segs: readonly { s: Segment; when: 0 | 1 | 2 }[] }
export const ITEM_R = 0.28, SPIKE_R = 0.24;
const WALL = 8;

class Road {
  private x = 0; private y = 0;
  private points: Point[] = [[-8, -WALL], [-8, 0], [0, 0]];
  private apples: Point[] = []; private spikes: Point[] = []; private flower: Point = [0, 0]; private start: Point = [0, -0.6];

  /** Straight on: `dx` along, `up` higher. */
  to(dx: number, up = 0) { this.x += dx; this.y -= up; this.points.push([this.x, this.y]); return this; }
  /** A round bump (or a dip, with a negative height) `dx` long. */
  hill(dx: number, up: number) {
    for (let i = 1; i <= 16; i++) this.points.push([this.x + dx * i / 16, this.y - up * Math.sin(Math.PI * i / 16) ** 2]);
    this.x += dx; return this;
  }
  bumps(n: number, up = 0.18) { for (let i = 0; i < n; i++) this.to(0.8, up).to(0.8, -up); return this; }
  /** An apple over the point reached so far. */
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
  level(name: string): Level {
    const ground = [...this.points, [this.x, this.y - WALL] as const];
    const segments = ground.slice(1).map((b, i) => [ground[i][0], ground[i][1], b[0], b[1]] as const);
    return { name, ground, segments, apples: this.apples, spikes: this.spikes, flower: this.flower, start: this.start };
  }
}

export const LEVELS: readonly Level[] = [
  new Road().to(3).apple().to(5).begin().to(7).hill(6, 1).apple().to(5).hill(7, -1.2).apple().to(6).kicker().apple(1.2).to(0.1, -0.9).to(10).climb(2, 30).to(5).apple().to(3).to(0.05, -2).to(8).goal().to(5).level('First drive'),
  new Road().to(8).bumps(4, 0.28).apple(0.9).bumps(3, 0.34).to(7).kicker(0.8).to(0.1, -0.8).to(1.4).spike().apple(1.8).to(12).bumps(5, 0.34).apple(0.9).to(10).pit(2.4).to(8).bumps(3, 0.3).apple(0.9).to(6).goal().to(5).level('Washboard'),
  new Road().to(5).hill(9, 2.2).apple().to(3).hill(8, -1.8).apple().to(3).hill(11, 3).to(-5.5).apple(3.7).to(5.5).to(4).hill(7, -1.5).to(2).hill(9, 2.4).apple().to(10).kicker().pit(3, -0.7).to(8).apple().to(5).goal().to(5).level('Round hills'),
  new Road().to(15).apple().climb(4.5, 38).to(3).apple().to(5).to(0.05, -2.5).to(16).climb(4.5, 40).to(5).apple().to(0.05, -4).to(12).apple().to(4).kicker().pit(3, -0.8).to(8).goal().to(5).level('The climb'),
  new Road().to(2).apple().to(9).kicker().pit(2.6).to(2.5, -0.9).to(8).bumps(3, 0.3).to(3).hill(8, 1.8).to(5).apple().to(5).begin().to(10).climb(3, 34).to(4).apple().to(5).to(7, -3).to(8).hill(8, -1.5).apple().to(6).goal().to(5).level('Left behind'),
  new Road().to(10).climb(3.5, 34).to(6).apple().to(0.05, -3.5).to(9).apple().to(8).climb(4, 36).to(5).apple().to(0.05, -4.5).to(11).apple().to(8).climb(3, 34).to(4).to(0.05, -3).to(3).spike().to(10).apple().to(6).goal().to(5).level('Long drops'),
  new Road().to(8).to(4, -2.4).to(1.5).apple().to(1.5).to(4, 2.4).to(6).to(4.5, -2.8).to(2.5).apple().to(1).to(4.5, 2.8).to(10).to(4.5, -3).to(2).apple().to(2).to(4.5, 3).to(8).hill(9, -2.2).apple().to(6).goal().to(5).level('The hollows'),
  new Road().to(14).kicker().apple(1).pit(3.8, -0.6).to(14).apple().to(6).kicker().pit(4.2, -0.8).to(14).kicker().apple(1).pit(4, -0.9).to(12).bumps(3, 0.25).to(10).kicker(1).pit(4.5, -1).apple().to(10).goal().to(5).level('Mind the gap'),
  new Road().to(10).apple().to(5).kicker(0.8).to(0.1, -0.8).to(1.2).spike().to(0.5).spike().apple(1.9).to(14).kicker(0.8).to(0.1, -0.8).to(1.1).spike().to(0.6).spike().to(0.6).spike().to(10).apple().to(8).hill(9, 2).apple().to(8).kicker().to(0.1, -0.9).to(1.4).spike().to(0.6).spike().apple(1.8).to(12).kicker().pit(3.6, -0.8).apple().to(8).goal().to(5).level('Sharp things'),
  new Road().to(3).apple().to(4).bumps(3, 0.3).to(8).begin().to(6).bumps(5, 0.32).to(10).climb(4.5, 40).to(4).apple().to(4).to(0.05, -4).to(10).hill(7, -2).apple().to(10).kicker().apple(1.1).pit(4.2, -0.9).to(14).hill(9, 2.8).apple().to(10).kicker(0.8).to(0.1, -0.8).to(1.2).spike().to(0.6).spike().to(12).climb(3.5, 38).to(4).apple().to(0.05, -3.5).to(10).kicker().pit(4, -0.8).to(8).goal().to(5).level('Grand tour'),
];
