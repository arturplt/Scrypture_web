import { cleanCount } from './progress';

/** Breakrite save: how far the campaign is open, bests, the feats the achievements ask for and one interrupted game. Small: it rides along in the synced profile. */
export const BREAKRITE_LEVELS = 10;

export interface BreakriteRun { level: number; score: number; lives: number; lost: boolean; board: string }
export interface BreakriteSave {
  played: number;
  /** highest level that can be started, and highest cleared (0 = none) */
  unlocked: number; cleared: number;
  highScore: number;
  /** most bricks in one chain, most balls in the air */
  maxChain: number; maxBalls: number;
  /** levels cleared without losing a life, and on the last life */
  perfect: number; lastLife: number;
  /** touch drag: paddle travel per finger travel */
  sensitivity: number;
  /** the interrupted game; `runAt` is when this slot last changed, also when it was emptied */
  run: BreakriteRun | null; runAt: number;
}
export const emptyBreakriteSave = (): BreakriteSave => ({ played: 0, unlocked: 1, cleared: 0, highScore: 0, maxChain: 0, maxBalls: 0, perfect: 0, lastLife: 0, sensitivity: 1.4, run: null, runAt: 0 });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const upTo = (v: unknown, max: number) => Math.min(max, cleanCount(v));
export const cleanSensitivity = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0.6, Math.min(3, v)) : 1.4);

function cleanRun(r: unknown): BreakriteRun | null {
  if (!isObj(r) || typeof r.board !== 'string' || !/^[0-9]{1,200}$/.test(r.board)) return null;
  const level = upTo(r.level, BREAKRITE_LEVELS), lives = upTo(r.lives, 9);
  return level && lives ? { level, lives, score: upTo(r.score, 1e9), lost: r.lost === true, board: r.board } : null;
}

export function sanitizeBreakriteSave(raw: unknown): BreakriteSave {
  if (!isObj(raw)) return emptyBreakriteSave();
  return {
    played: upTo(raw.played, 1e9), unlocked: Math.max(1, upTo(raw.unlocked, BREAKRITE_LEVELS)), cleared: upTo(raw.cleared, BREAKRITE_LEVELS), highScore: upTo(raw.highScore, 1e9),
    maxChain: upTo(raw.maxChain, 200), maxBalls: upTo(raw.maxBalls, 16), perfect: upTo(raw.perfect, 1e9), lastLife: upTo(raw.lastLife, 1e9),
    sensitivity: cleanSensitivity(raw.sensitivity), run: cleanRun(raw.run), runAt: cleanCount(raw.runAt),
  };
}

/** Two devices: bests are the larger; the interrupted game is whichever changed last. */
export function mergeBreakriteSave(a: BreakriteSave, b: BreakriteSave): BreakriteSave {
  const slot = a.runAt >= b.runAt ? a : b, out = { ...(a.played >= b.played ? a : b), run: slot.run, runAt: slot.runAt };
  for (const k of ['played', 'unlocked', 'cleared', 'highScore', 'maxChain', 'maxBalls', 'perfect', 'lastLife'] as const) out[k] = Math.max(a[k], b[k]);
  return out;
}

/** What a game reports when a level is cleared, the lives run out or the player leaves. */
export interface BreakriteReport { level: number; score: number; end: 'cleared' | 'over' | 'left'; lives: number; lost: boolean; maxChain: number; maxBalls: number }

export function applyBreakrite(s: BreakriteSave, r: BreakriteReport): BreakriteSave {
  const won = r.end === 'cleared';
  return {
    ...s,
    played: s.played + (r.end === 'left' ? 0 : 1),
    highScore: Math.max(s.highScore, upTo(r.score, 1e9)),
    maxChain: Math.max(s.maxChain, upTo(r.maxChain, 200)), maxBalls: Math.max(s.maxBalls, upTo(r.maxBalls, 16)),
    cleared: won ? Math.max(s.cleared, upTo(r.level, BREAKRITE_LEVELS)) : s.cleared,
    unlocked: won ? Math.max(s.unlocked, upTo(r.level + 1, BREAKRITE_LEVELS)) : s.unlocked,
    perfect: s.perfect + (won && !r.lost ? 1 : 0),
    lastLife: s.lastLife + (won && r.lost && r.lives === 1 ? 1 : 0),
  };
}
