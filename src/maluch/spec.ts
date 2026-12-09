/** What the garage's upgrades do to the car. Level 0 everywhere is the car as tuned. */
import * as T from './tuning';

export interface Spec { torque: number; spin: number; grip: number; spring: number; damping: number; travel: number; burn: number; boost: number; /** roll cage: how many times a run the roof may hit the ground */ cage: number }
/** The upgrades in the order a build code lists them. */
export const PARTS = ['engine', 'tyres', 'suspension', 'tank', 'boost', 'cage'] as const;
export type Part = (typeof PARTS)[number];
export type Build = Record<Part, number>;

export const BOOST_PUSH = 7, BOOST_REFILL = 0.15;   // m/s² while it burns; seconds of boost regained per second
const BOOST_SECONDS = [0, 1, 1.6, 2.4];

export function specOf(b: Partial<Build> = {}): Spec {
  const at = (p: Part) => Math.max(0, Math.min(3, Math.floor(b[p] ?? 0)));
  return {
    torque: T.ENGINE_TORQUE * (1 + 0.08 * at('engine')), spin: T.MAX_SPIN * (1 + 0.07 * at('engine')),
    grip: T.GRIP * (1 + 0.15 * at('tyres')),
    spring: T.SPRING * (1 + 0.07 * at('suspension')), damping: T.DAMPING * (1 + 0.2 * at('suspension')), travel: T.TRAVEL + 0.02 * at('suspension'),
    burn: 1 - 0.13 * at('tank'),
    boost: BOOST_SECONDS[at('boost')],
    cage: at('cage'),
  };
}
export const buildCode = (b: Partial<Build>) => PARTS.map(p => b[p] ?? 0).join('');
export const buildFrom = (code = ''): Build => Object.fromEntries(PARTS.map((p, i) => [p, Number(code[i]) || 0])) as Build;
