/** What the garage's upgrades do to the car. Level 0 everywhere is the car as tuned. */
import { carCode, carDef, carOfCode, type Geo } from './cars';
import * as T from './tuning';

export type { Geo } from './cars';
export interface Spec { geo: Geo; torque: number; spin: number; grip: number; spring: number; damping: number; travel: number; burn: number; boost: number; /** roll cage: how many times a run the roof may hit the ground */ cage: number }
/** The upgrades in the order a build code lists them. */
export const PARTS = ['engine', 'tyres', 'suspension', 'tank', 'boost', 'cage'] as const;
export type Part = (typeof PARTS)[number];
export type Build = Record<Part, number>;

export const BOOST_PUSH = 7, BOOST_REFILL = 0.15;   // m/s² while it burns; seconds of boost regained per second
const BOOST_SECONDS = [0, 1, 1.6, 2.4];

export function specOf(b: Partial<Build> = {}, car: string = 'maluch'): Spec {
  const d = carDef(car), m = d.geo.mass;
  const at = (p: Part) => Math.max(0, Math.min(3, Math.floor(b[p] ?? 0)));
  return {
    geo: d.geo,
    torque: T.ENGINE_TORQUE * m * d.power * d.geo.wheelR / T.WHEEL_R * (1 + 0.08 * at('engine')), spin: T.MAX_SPIN * T.WHEEL_R / d.geo.wheelR * d.top * (1 + 0.07 * at('engine')),
    grip: T.GRIP * d.grip * (1 + 0.15 * at('tyres')),
    spring: T.SPRING * m * d.spring * (1 + 0.07 * at('suspension')), damping: T.DAMPING * m * d.spring * (1 + 0.2 * at('suspension')), travel: T.TRAVEL + 0.02 * at('suspension'),
    burn: d.burn * (1 - 0.13 * at('tank')),
    boost: BOOST_SECONDS[at('boost')],
    cage: at('cage'),
  };
}
/** Six digits of upgrades, then a letter for the car (none for the Maluch). */
export const buildCode = (b: Partial<Build>, car = 'maluch') => PARTS.map(p => b[p] ?? 0).join('') + (carCode(car));
export const carFrom = (code = ''): string => carOfCode(code[6]);
export const buildFrom = (code = ''): Build => Object.fromEntries(PARTS.map((p, i) => [p, Number(code[i]) || 0])) as Build;
