/** The falling power-ups: what each looks like, how often it drops, and what catching it does (except the ones that need the engine: multiball, death). */
import { EFFECT_SECONDS, MAX_LIVES, PADDLE_W, type Game, type PowerId } from './types';
import type { Rng } from '../quiz/types';

export const POWERS: Record<PowerId, { symbol: string; color: string; good: boolean; weight: number }> = {
  expand: { symbol: '<>', color: '#5fbf4a', good: true, weight: 12 },
  multi: { symbol: '3', color: '#4aa8e0', good: true, weight: 10 },
  slow: { symbol: 'S', color: '#2f8a82', good: true, weight: 9 },
  fire: { symbol: '*', color: '#f08a2c', good: true, weight: 6 },
  pierce: { symbol: '^', color: '#c77bf0', good: true, weight: 6 },
  blaster: { symbol: '!', color: '#a8841a', good: true, weight: 7 },
  magnet: { symbol: 'U', color: '#6f8cf0', good: true, weight: 7 },
  life: { symbol: '+1', color: '#f06a9a', good: true, weight: 3 },
  net: { symbol: '_', color: '#3f86a8', good: true, weight: 5 },
  double: { symbol: 'x2', color: '#9c7e14', good: true, weight: 5 },
  shrink: { symbol: '><', color: '#d9482f', good: false, weight: 12 },
  fast: { symbol: '>>', color: '#d9482f', good: false, weight: 12 },
  death: { symbol: 'X', color: '#7a1f1f', good: false, weight: 3 },
};
const IDS = Object.keys(POWERS) as PowerId[];

export function rollPower(rng: Rng, goodOnly = false): PowerId {
  const pool = IDS.filter(id => !goodOnly || POWERS[id].good);
  let n = rng() * pool.reduce((s, id) => s + POWERS[id].weight, 0);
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
    case 'fire': case 'pierce': e.ball = { kind: id, left }; break;
    case 'blaster': case 'magnet': e.tool = { kind: id, left }; break;
    case 'slow': case 'fast': e.speed = { kind: id, left }; break;
    case 'double': e.double = left; break;
    case 'net': e.net = true; break;
    case 'life': g.lives = Math.min(MAX_LIVES, g.lives + 1); break;
  }
  g.paddle.w = paddleWidth(g);
}

export const noEffects = () => ({ size: null, ball: null, tool: null, speed: null, double: 0, net: false });

export function tickEffects(g: Game, dt: number): void {
  const e = g.effects;
  for (const k of ['size', 'ball', 'tool', 'speed'] as const) {
    const v = e[k];
    if (v && (v.left -= dt) <= 0) e[k] = null;
  }
  e.double = Math.max(0, e.double - dt);
  g.paddle.w = paddleWidth(g);
}
