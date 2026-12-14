/** The cars of Maluchrite: the little Fiat and the five of the Polish Cars II pack, each with its own weight, power and grip. */
import art from './cars.art.json';
import * as T from './tuning';
import { AXLE_Y, PX } from './tuning';

/** The shape of a car: where its wheels and the points of its body are (chassis coordinates, x forward), and how heavy it is. */
export interface Geo { /** x of the tail */ tail: number; axle: number; wheelR: number; mass: number; inertia: number; bumpers: readonly (readonly [number, number])[]; roof: readonly (readonly [number, number])[]; head: { x: number; y: number; r: number } }
export const MALUCH_GEO: Geo = { tail: -1.45, axle: T.AXLE_X, wheelR: T.WHEEL_R, mass: T.CHASSIS_M, inertia: T.CHASSIS_I, bumpers: T.BUMPERS, roof: T.ROOF, head: T.HEAD };

export interface CarDef {
  id: string; name: string; price: number;
  /** relative to the Maluch's 1: weight, engine force (per unit weight), top speed, tyre grip, spring stiffness (per unit weight), fuel use */
  power: number; top: number; grip: number; spring: number; burn: number;
  geo: Geo;
  /** which engine of the Mototeka kit sounds for it, and which cut of the pack's sprites (none for the Maluch) */
  engine: number; art?: number;
}
type Tune = Pick<CarDef, 'power' | 'top' | 'grip' | 'spring' | 'burn'> & { mass: number };

function geoOf(i: number, mass: number): Geo {
  const a = art[i], g = a.geo, c = AXLE_Y, len = g.front - g.rear;
  const belly = Math.min(g.belly, a.tyre / PX - 0.29), y = (h: number) => Math.round((h + c) * 1000) / 1000;
  return {
    tail: g.rear, axle: a.wheelbase / 2 / PX, wheelR: a.tyre / PX, mass, inertia: 0.85 * mass * (len / 2.9) ** 2,
    bumpers: [[g.front - 0.08, y(belly - 0.12)], [g.rear + 0.08, y(belly - 0.12)], [g.front - 0.1, y(belly - 0.4)], [(g.front + g.rear) / 2 + 0.18 * len, y(belly)], [(g.front + g.rear) / 2, y(belly)], [(g.front + g.rear) / 2 - 0.18 * len, y(belly)]],
    roof: g.roof.map(([x, h]) => [x, y(h)] as const), head: { x: g.head[0], y: y(g.head[1]), r: 0.14 },
  };
}
const made = (id: string, i: number, price: number, engine: number, t: Tune): CarDef => ({ id, name: art[i].name, price, engine, art: i, power: t.power, top: t.top, grip: t.grip, spring: t.spring, burn: t.burn, geo: geoOf(i, t.mass) });

export const CARS: readonly CarDef[] = [
  { id: 'maluch', name: 'Polski Fiat 126p', price: 0, power: 1, top: 1, grip: 1, spring: 1, burn: 1, geo: MALUCH_GEO, engine: 0 },
  made('polonez', 4, 300, 7, { mass: 1.3, power: 1.1, top: 1.08, grip: 1.05, spring: 1, burn: 1 }),
  made('syrena', 3, 700, 6, { mass: 0.85, power: 1.2, top: 1.15, grip: 1.1, spring: 1.1, burn: 0.9 }),
  made('warszawa', 1, 600, 4, { mass: 1.6, power: 1.05, top: 0.92, grip: 1.2, spring: 0.8, burn: 1.15 }),
  made('zuk', 0, 500, 3, { mass: 1.8, power: 0.95, top: 0.85, grip: 1.3, spring: 0.9, burn: 1.25 }),
  made('hussarya', 2, 2000, 5, { mass: 1.2, power: 1.7, top: 1.5, grip: 1.5, spring: 1.4, burn: 1.5 }),
];
export const CAR_IDS = CARS.map(c => c.id);
export const carDef = (id: string): CarDef => CARS.find(c => c.id === id) ?? CARS[0];

/** One letter after the upgrade digits of a build code: none for the Maluch, then a, b, c… */
export const carCode = (id: string): string => { const i = CARS.findIndex(c => c.id === id); return i > 0 ? String.fromCharCode(96 + i) : ''; };
export const carOfCode = (ch: string | undefined): string => CARS[ch ? ch.charCodeAt(0) - 96 : 0]?.id ?? 'maluch';

/** Where a car's sprites sit (see the pack's script): offsets from the hub midpoint in sprite pixels, sizes, and the folder. */
export const carArt = (id: string) => { const d = carDef(id); return d.art === undefined ? undefined : { ...art[d.art], dir: `${d.art + 1}` }; };
