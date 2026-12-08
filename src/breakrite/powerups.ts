/** The falling power-ups: what each looks like, how often it drops, and what catching it does (except the ones that need the engine: multiball, death). */
import { EFFECT_SECONDS, MAX_LIVES, PADDLE_W, type Game, type PowerId } from './types';
import type { Rng } from '../quiz/types';

type Group = 'good' | 'bad' | 'special';
const P = (symbol: string, color: string, group: Group, weight: number) => ({ symbol, color, group, good: group !== 'bad', weight });
export const POWERS: Record<PowerId, { symbol: string; color: string; group: Group; good: boolean; weight: number }> = {
  expand: P('<>', '#5fbf4a', 'good', 12), multi: P('3', '#4aa8e0', 'good', 10), slow: P('S', '#2f8a82', 'good', 9), fire: P('*', '#f08a2c', 'good', 6),
  pierce: P('^', '#c77bf0', 'good', 6), blaster: P('!', '#a8841a', 'good', 7), magnet: P('U', '#6f8cf0', 'good', 7), life: P('+1', '#f06a9a', 'good', 3),
  net: P('_', '#3f86a8', 'good', 5), double: P('x2', '#9c7e14', 'good', 5),
  shrink: P('><', '#d9482f', 'bad', 10), fast: P('>>', '#d9482f', 'bad', 10), tiny: P('.', '#b03a28', 'bad', 7), reverse: P('<-', '#a83a60', 'bad', 6),
  ghost: P('~', '#7a4a70', 'bad', 6), death: P('X', '#7a1f1f', 'bad', 3),
  mystery: P('?', '#7050b0', 'special', 10), reset: P('0', '#607080', 'special', 6), lightning: P('Z', '#3058c0', 'special', 6), skip: P('>|', '#208050', 'special', 1),
};
const IDS = Object.keys(POWERS) as PowerId[];
const GROUP_ODDS: [Group, number][] = [['good', 65], ['bad', 25], ['special', 10]];

/** Which capsule falls: first the group (65 good / 25 bad / 10 special), then one of it. `goodOnly` is for power bricks, `noBad` for Zen. */
export function rollPower(rng: Rng, goodOnly = false, noBad = false): PowerId {
  const groups = GROUP_ODDS.filter(([g]) => (goodOnly ? g === 'good' : !noBad || g !== 'bad'));
  let n = rng() * groups.reduce((s, g) => s + g[1], 0), group: Group = 'good';
  for (const [g, w] of groups) { n -= w; if (n < 0) { group = g; break; } }
  const pool = IDS.filter(id => POWERS[id].group === group);
  n = rng() * pool.reduce((s, id) => s + POWERS[id].weight, 0);
  for (const id of pool) { n -= POWERS[id].weight; if (n < 0) return id; }
  return pool[pool.length - 1];
}

export const paddleWidth = (g: Game): number => {
  const s = g.effects.size;
  return !s ? PADDLE_W : s.kind === 'shrink' ? PADDLE_W * 0.65 : PADDLE_W * Math.min(2, 1 + 0.5 * s.steps);
};

export function applyEffect(g: Game, id: PowerId): void {
  const e = g.effects, left = EFFECT_SECONDS;
  switch (id) {
    case 'expand': e.size = { kind: 'expand', left, steps: e.size?.kind === 'expand' ? Math.min(2, e.size.steps + 1) : 1 }; break;
    case 'shrink': e.size = { kind: 'shrink', left, steps: 1 }; break;
    case 'fire': case 'pierce': case 'tiny': e.ball = { kind: id, left }; break;
    case 'blaster': case 'magnet': e.tool = { kind: id, left }; break;
    case 'slow': case 'fast': e.speed = { kind: id, left }; break;
    case 'reverse': case 'ghost': e.curse = { kind: id, left }; break;
    case 'reset': Object.assign(e, noEffects()); break;
    case 'double': e.double = left; break;
    case 'net': e.net = true; break;
    case 'life': g.lives = Math.min(MAX_LIVES, g.lives + 1); break;
  }
  g.paddle.w = paddleWidth(g);
}

export const noEffects = (): Game['effects'] => ({ size: null, ball: null, curse: null, tool: null, speed: null, double: 0, net: false });

export function tickEffects(g: Game, dt: number): void {
  const e = g.effects;
  for (const k of ['size', 'ball', 'curse', 'tool', 'speed'] as const) {
    const v = e[k];
    if (v && (v.left -= dt) <= 0) e[k] = null;
  }
  e.double = Math.max(0, e.double - dt);
  g.paddle.w = paddleWidth(g);
}
