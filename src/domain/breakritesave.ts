import { cleanCount } from './progress';

/** Breakrite save: how far the campaign is open, bests per mode, the feats behind achievements and skins, options, custom levels and one interrupted game. Small: it rides along in the synced profile. */
export const BREAKRITE_LEVELS = 70, BIOME_SIZE = 10, MAX_CUSTOM = 20;
export type BreakriteMode = 'classic' | 'endless' | 'time' | 'precision' | 'zen' | 'daily' | 'custom';
/** The modes that count for "all modes won". */
export const BREAKRITE_MODES = ['classic', 'endless', 'time', 'precision', 'zen', 'daily'] as const;

export interface BreakriteRun { mode: 'classic' | 'endless'; level: number; score: number; lives: number; lost: boolean; board: string; seed: string }
export interface BreakriteCustom { id: string; name: string; rows: string[]; at: number }
export interface BreakriteSave {
  played: number;
  /** highest campaign level that can be started, and highest cleared (0 = none) */
  unlocked: number; cleared: number;
  /** best score of any scored mode, and per mode */
  highScore: number; best: Partial<Record<BreakriteMode, number>>;
  /** most bricks in one chain, most balls in the air, bricks destroyed in all */
  maxChain: number; maxBalls: number; bricks: number;
  /** levels cleared without losing a life, and on the last life */
  perfect: number; lastLife: number;
  /** precision boards and daily challenges beaten */
  precision: number; daily: number; dailyDay: string;
  won: BreakriteMode[];
  /** options: touch drag ratio, game speed, screen shake, fewer effects */
  sensitivity: number; speed: number; shake: boolean; lessFx: boolean;
  paddle: string; ball: string;
  custom: BreakriteCustom[]; removed: string[];
  /** the interrupted game; `runAt` is when this slot last changed, also when it was emptied */
  run: BreakriteRun | null; runAt: number;
}
export const emptyBreakriteSave = (): BreakriteSave => ({
  played: 0, unlocked: 1, cleared: 0, highScore: 0, best: {}, maxChain: 0, maxBalls: 0, bricks: 0, perfect: 0, lastLife: 0, precision: 0, daily: 0, dailyDay: '', won: [],
  sensitivity: 1.4, speed: 1, shake: true, lessFx: false, paddle: 'wood', ball: 'pearl', custom: [], removed: [], run: null, runAt: 0,
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const upTo = (v: unknown, max: number) => Math.min(max, cleanCount(v));
const clampNum = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
export const cleanSensitivity = (v: unknown) => clampNum(v, 0.6, 3, 1.4);
export const cleanGameSpeed = (v: unknown) => clampNum(v, 0.7, 1.3, 1);
const ID_RE = /^[a-z0-9-]{1,30}$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/, ROW_RE = /^[0123XEGPRTMSLH]{12}$/;

export function cleanCustom(raw: unknown): BreakriteCustom | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !ID_RE.test(raw.id) || !Array.isArray(raw.rows)) return null;
  const rows = raw.rows.filter((r): r is string => typeof r === 'string' && ROW_RE.test(r));
  if (!rows.length || rows.length !== raw.rows.length || rows.length > 18) return null;
  return { id: raw.id, name: (typeof raw.name === 'string' ? raw.name : '').slice(0, 24), rows, at: cleanCount(raw.at) };
}

function cleanRun(r: unknown): BreakriteRun | null {
  if (!isObj(r) || typeof r.board !== 'string' || !/^[0-9]{1,216}$/.test(r.board)) return null;
  const mode = r.mode === 'endless' ? 'endless' : 'classic';
  const level = upTo(r.level, mode === 'classic' ? BREAKRITE_LEVELS : 100000), lives = upTo(r.lives, 9);
  return level && lives ? { mode, level, lives, score: upTo(r.score, 1e9), lost: r.lost === true, board: r.board, seed: typeof r.seed === 'string' ? r.seed.slice(0, 30) : '' } : null;
}

const isMode = (m: unknown): m is BreakriteMode => (BREAKRITE_MODES as readonly unknown[]).includes(m);

export function sanitizeBreakriteSave(raw: unknown): BreakriteSave {
  const s = emptyBreakriteSave();
  if (!isObj(raw)) return s;
  const best: BreakriteSave['best'] = {};
  if (isObj(raw.best)) for (const [k, v] of Object.entries(raw.best)) if (isMode(k)) best[k] = upTo(v, 1e9);
  return {
    played: upTo(raw.played, 1e9), unlocked: Math.max(1, upTo(raw.unlocked, BREAKRITE_LEVELS)), cleared: upTo(raw.cleared, BREAKRITE_LEVELS), highScore: upTo(raw.highScore, 1e9), best,
    maxChain: upTo(raw.maxChain, 220), maxBalls: upTo(raw.maxBalls, 16), bricks: upTo(raw.bricks, 1e9), perfect: upTo(raw.perfect, 1e9), lastLife: upTo(raw.lastLife, 1e9),
    precision: upTo(raw.precision, 1e9), daily: upTo(raw.daily, 1e9), dailyDay: typeof raw.dailyDay === 'string' && DAY_RE.test(raw.dailyDay) ? raw.dailyDay : '',
    won: Array.isArray(raw.won) ? [...new Set(raw.won.filter(isMode))] : [],
    sensitivity: cleanSensitivity(raw.sensitivity), speed: cleanGameSpeed(raw.speed), shake: raw.shake !== false, lessFx: raw.lessFx === true,
    paddle: typeof raw.paddle === 'string' && ID_RE.test(raw.paddle) ? raw.paddle : s.paddle, ball: typeof raw.ball === 'string' && ID_RE.test(raw.ball) ? raw.ball : s.ball,
    custom: Array.isArray(raw.custom) ? raw.custom.map(cleanCustom).filter((c): c is BreakriteCustom => !!c).slice(0, MAX_CUSTOM) : [],
    removed: Array.isArray(raw.removed) ? raw.removed.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)).slice(-100) : [],
    run: cleanRun(raw.run), runAt: cleanCount(raw.runAt),
  };
}

/** Two devices: bests are the larger; custom levels are joined (newest edit wins, removals stick); the interrupted game is whichever changed last. */
export function mergeBreakriteSave(a: BreakriteSave, b: BreakriteSave): BreakriteSave {
  const slot = a.runAt >= b.runAt ? a : b, out: BreakriteSave = { ...(a.played >= b.played ? a : b), run: slot.run, runAt: slot.runAt };
  for (const k of ['played', 'unlocked', 'cleared', 'highScore', 'maxChain', 'maxBalls', 'bricks', 'perfect', 'lastLife', 'precision', 'daily'] as const) out[k] = Math.max(a[k], b[k]);
  out.dailyDay = a.dailyDay >= b.dailyDay ? a.dailyDay : b.dailyDay;
  out.best = { ...a.best };
  for (const m of BREAKRITE_MODES) if (b.best[m] !== undefined) out.best[m] = Math.max(out.best[m] ?? 0, b.best[m]!);
  out.won = [...new Set([...a.won, ...b.won])];
  out.removed = [...new Set([...a.removed, ...b.removed])].slice(-100);
  const byId = new Map<string, BreakriteCustom>();
  for (const c of [...a.custom, ...b.custom]) if (!out.removed.includes(c.id) && (byId.get(c.id)?.at ?? -1) < c.at) byId.set(c.id, c);
  out.custom = [...byId.values()].slice(0, MAX_CUSTOM);
  return out;
}

/** What a game reports when a board is cleared, the game ends or the player leaves. `broken` is the bricks destroyed since the last report. */
export interface BreakriteReport { mode: BreakriteMode; level: number; score: number; end: 'cleared' | 'over' | 'left'; lives: number; lost: boolean; maxChain: number; maxBalls: number; broken: number; day?: string }

export function applyBreakrite(s: BreakriteSave, r: BreakriteReport): BreakriteSave {
  if (r.mode === 'custom') return s;   // a board you drew yourself earns nothing
  const won = r.end === 'cleared';
  // Time Trial is won by playing the clock out
  const beaten = won || (r.mode === 'time' && r.end === 'over');
  const next: BreakriteSave = { ...s, played: s.played + (r.end === 'left' ? 0 : 1), won: beaten && !s.won.includes(r.mode) ? [...s.won, r.mode] : s.won };
  if (r.mode === 'zen') return next;   // endless balls: no records, no feats
  const score = upTo(r.score, 1e9);
  next.highScore = Math.max(s.highScore, score);
  next.best = { ...s.best, [r.mode]: Math.max(s.best[r.mode] ?? 0, score) };
  next.maxChain = Math.max(s.maxChain, upTo(r.maxChain, 220));
  next.maxBalls = Math.max(s.maxBalls, upTo(r.maxBalls, 16));
  next.bricks = s.bricks + upTo(r.broken, 100000);
  if (!won) return next;
  if (r.mode === 'classic') { next.cleared = Math.max(s.cleared, upTo(r.level, BREAKRITE_LEVELS)); next.unlocked = Math.max(s.unlocked, upTo(r.level + 1, BREAKRITE_LEVELS)); }
  if (r.mode === 'precision') next.precision = s.precision + 1;
  if (r.mode === 'daily' && r.day && r.day !== s.dailyDay) { next.daily = s.daily + 1; next.dailyDay = r.day; }
  if (r.mode !== 'time') {
    next.perfect = s.perfect + (!r.lost ? 1 : 0);
    next.lastLife = s.lastLife + (r.lost && r.lives === 1 ? 1 : 0);
  }
  return next;
}

/** Skins are earned, never bought: each is open once its condition holds. */
export const BREAKRITE_PADDLES: { id: string; unlocked: (s: BreakriteSave) => boolean; colors: [string, string, string] }[] = [
  { id: 'wood', unlocked: () => true, colors: ['#b0713a', '#e0a265', '#7d8794'] },
  { id: 'oak', unlocked: s => s.cleared >= 10, colors: ['#7a4a22', '#b07a40', '#c9a227'] },
  { id: 'copper', unlocked: s => s.cleared >= 20, colors: ['#b8603a', '#f0a070', '#5a8a78'] },
  { id: 'stone', unlocked: s => s.cleared >= 30, colors: ['#70747c', '#a8acb4', '#44464c'] },
  { id: 'iron', unlocked: s => s.cleared >= 40, colors: ['#8c98a8', '#dce6f0', '#3a4250'] },
  { id: 'obsidian', unlocked: s => s.cleared >= 50, colors: ['#2a2038', '#7a5aa8', '#e0503a'] },
  { id: 'crystal', unlocked: s => s.cleared >= 60, colors: ['#58b8d8', '#d8f8ff', '#a878e0'] },
  { id: 'bobr', unlocked: s => s.cleared >= BREAKRITE_LEVELS, colors: ['#6a4428', '#9a6a44', '#3a2416'] },
  { id: 'runestone', unlocked: s => BREAKRITE_MODES.every(m => s.won.includes(m)), colors: ['#3c4a5c', '#70e0c0', '#c9a227'] },
];
export const BREAKRITE_BALLS: { id: string; unlocked: (s: BreakriteSave) => boolean; color: string }[] = [
  { id: 'pearl', unlocked: () => true, color: '#f4f4ec' },
  { id: 'moss', unlocked: s => s.perfect >= 1, color: '#a8e070' },
  { id: 'berry', unlocked: s => s.daily >= 1, color: '#ff6aa0' },
  { id: 'gold', unlocked: s => s.highScore >= 50000, color: '#ffd040' },
  { id: 'star', unlocked: s => s.lastLife >= 1, color: '#80e8ff' },
];
export type BreakriteSkinId = 'wood' | 'oak' | 'copper' | 'stone' | 'iron' | 'obsidian' | 'crystal' | 'bobr' | 'runestone' | 'pearl' | 'moss' | 'berry' | 'gold' | 'star';
