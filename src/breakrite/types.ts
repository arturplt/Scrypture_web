/** Breakrite: shared numbers and shapes. The field is a fixed 480×640; the screen scales it. */
import type { Rng } from '../quiz/types';

export const W = 480, H = 640;
export const DT = 1 / 120;
export const COLS = 12, BRICK_W = 40, BRICK_H = 20, BRICK_TOP = 48;
export const PADDLE_Y = 596, PADDLE_H = 14, PADDLE_W = 80, PADDLE_SPEED = 520;
export const BALL_R = 6;
export const MAX_ANGLE = (65 * Math.PI) / 180;
/** A ball never flies flatter than this (it would take forever to come down). */
export const MIN_VY = Math.sin((15 * Math.PI) / 180);
export const START_LIVES = 3, MAX_LIVES = 9;
export const MAX_BALLS = 16, MAX_DROPS = 8;
export const EFFECT_SECONDS = 20;
export const DROP_SPEED = 130;
export const NET_Y = H - 12;
/** by bricks destroyed since the last paddle touch (1st, 2nd, ... 8th and on) */
export const COMBO = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5];

export type BrickKind = 'standard' | 'reinforced' | 'armoured' | 'solid' | 'explosive' | 'treasure' | 'power' | 'regen' | 'glass' | 'moving' | 'switch' | 'locked' | 'hidden';
/** `x` and `dir` are set only on moving bricks, which live in Game.movers instead of the grid; `heal` counts down on a damaged regenerating brick. */
export interface Brick { col: number; row: number; kind: BrickKind; hp: number; x?: number; dir?: number; heal?: number }
export type PowerId = 'expand' | 'shrink' | 'multi' | 'slow' | 'fast' | 'fire' | 'pierce' | 'blaster' | 'magnet' | 'life' | 'net' | 'double' | 'death' | 'tiny' | 'reverse' | 'ghost' | 'mystery' | 'reset' | 'lightning' | 'skip';
export type Mode = 'classic' | 'endless' | 'time' | 'precision' | 'zen' | 'daily' | 'custom';
export const TINY_R = 3, REGEN_SECONDS = 5, MOVER_SPEED = 55, TIME_LIMIT = 120, MAX_ROWS = 18;
/** A board: rows of COLS characters, see BRICKS in levels.ts. */
export interface Level { name: string; rows: string[]; speed: number; dropChance: number }

/** dx,dy is a unit vector; the speed is the game's. `stuck` is the offset from the paddle centre while it sits on it. */
export interface Ball { x: number; y: number; dx: number; dy: number; stuck: number | null }
export interface Drop { x: number; y: number; id: PowerId }
export interface Shot { x: number; y: number }

export interface Timed<K extends string> { kind: K; left: number }
/** One effect per category: a new one replaces whatever its category held. */
export interface Effects {
  size: (Timed<'expand' | 'shrink'> & { steps: number }) | null;
  ball: Timed<'fire' | 'pierce' | 'tiny'> | null;
  curse: Timed<'reverse' | 'ghost'> | null;
  tool: Timed<'blaster' | 'magnet'> | null;
  speed: Timed<'slow' | 'fast'> | null;
  double: number;   // seconds of ×2 score left
  net: boolean;
}

export type GameEvent =
  | { type: 'paddle' | 'wall' | 'unlock' | 'launch' | 'shot' | 'net' | 'lost' | 'over' | 'cleared' }
  | { type: 'hit' | 'break'; x: number; y: number; kind: BrickKind; points: number; combo: number }
  | { type: 'boom'; x: number; y: number }
  | { type: 'pickup'; id: PowerId; x: number; y: number };

export interface Game {
  mode: Mode;
  layout: Level;
  movers: Brick[];
  /** Time Trial: seconds left. Precision: paddle returns left. Otherwise null. */
  time: number | null; returns: number | null;
  broken: number;   // bricks destroyed in this game
  clock: number;
  level: number;   // 1-based (campaign level, or depth in the generated modes)
  speed: number; dropChance: number;
  bricks: (Brick | null)[];   // row * COLS + col
  rows: number;
  left: number;   // destructible bricks still standing
  paddle: { x: number; w: number };
  /** Open room on each side of the brick columns, for a field wider than W (Bóbr's pen): the walls stand at -side and W + side. */
  side?: number;
  balls: Ball[]; drops: Drop[]; shots: Shot[];
  effects: Effects;
  score: number; lives: number;
  combo: number; paddleHits: number; idle: number; cooldown: number;
  status: 'playing' | 'cleared' | 'over';
  lost: boolean;   // a life was lost on this level
  /** feats, for the achievements */
  maxChain: number; maxBalls: number;
  rng: Rng;
  events: GameEvent[];
}

export interface Input {
  /** -1..1 from the keys */
  move: number;
  /** launch / release / shoot, held or pressed */
  fire: boolean;
}
