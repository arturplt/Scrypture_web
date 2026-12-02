import type { Rng } from '../types';
import { mix, pickOf, rn, type Outcome } from './core';

/* ---------------- Speed Maths ---------------- */
type MG = [number, (r: Rng) => [string, number]];
const MATHS: MG[] = [
  [1, r => { const a = rn(r, 9) + 1, b = rn(r, 9) + 1; return [`${a} + ${b}`, a + b]; }],
  [2, r => { const a = rn(r, 10) + 8, b = rn(r, 8) + 1; return [`${a} - ${b}`, a - b]; }],
  [2, r => { const a = rn(r, 12) + 5, b = rn(r, 9) + 2; return [`${a} + ${b}`, a + b]; }],
  [3, r => { const a = rn(r, 9) + 2, b = rn(r, 9) + 2; return [`${a} x ${b}`, a * b]; }],
  [4, r => { const a = rn(r, 80) + 15, b = rn(r, 8) + 2; return rn(r, 2) ? [`${a} + ${b}`, a + b] : [`${a} - ${b}`, a - b]; }],
  [5, r => { const a = rn(r, 70) + 20, b = rn(r, 60) + 11; return rn(r, 2) ? [`${a} + ${b}`, a + b] : [`${Math.max(a, b)} - ${Math.min(a, b)}`, Math.abs(a - b)]; }],
  [6, r => { const a = rn(r, 80) + 12, b = rn(r, 8) + 2; return [`${a} x ${b}`, a * b]; }],
  [6, r => { const b = rn(r, 11) + 2, q = rn(r, 11) + 2; return [`${b * q} / ${b}`, q]; }],
  [7, r => { const p = pickOf(r, [10, 20, 25, 50, 75]), n = pickOf(r, [40, 60, 80, 120, 160, 200, 240, 300, 360, 400, 480]); return [`${p}% of ${n}`, p * n / 100]; }],
  [7, r => { const a = rn(r, 11) + 5; return [`${a}^2`, a * a]; }],
  [8, r => { const a = rn(r, 800) + 150, b = rn(r, 80) + 15; return rn(r, 2) ? [`${a} + ${b}`, a + b] : [`${a} - ${b}`, a - b]; }],
  [8, r => { const a = rn(r, 80) + 12; return [`${a} x 11`, a * 11]; }],
  [9, r => { const a = rn(r, 9) + 3, b = rn(r, 9) + 3, c = rn(r, 40) + 5; return [`${a} x ${b} + ${c}`, a * b + c]; }],
  [10, r => { const a = rn(r, 9) + 11, b = rn(r, 80) + 12; return [`${a} x ${b}`, a * b]; }],
  [11, r => { const a = rn(r, 8) + 2, b = rn(r, 8) + 2, c = rn(r, 8) + 2; return [`(${a} + ${b}) x ${c}`, (a + b) * c]; }],
  [11, r => { const p = pickOf(r, [15, 35, 45, 65]), n = pickOf(r, [20, 40, 60, 80, 140, 180, 220, 260]); return [`${p}% of ${n}`, p * n / 100]; }],
  [12, r => { const a = rn(r, 8) + 4, b = rn(r, 8) + 4, c = rn(r, 6) + 2, d = rn(r, 6) + 2; return [`${a} x ${b} - ${c} x ${d}`, a * b - c * d]; }],
  [12, r => { const b = rn(r, 7) + 3, q = rn(r, 80) + 21; return [`${b * q} / ${b}`, q]; }],
];
/** Problem kinds up to this level; two thirds of the time one of the newest two levels' kinds. */
const pickKind = <T,>(list: [number, T][], level: number, r: Rng): T => {
  const e = list.filter(g => g[0] <= level), top = e.filter(g => g[0] >= level - 1);
  return (r() < .65 && top.length ? pickOf(r, top) : pickOf(r, e))[1];
};
export interface MathsPuzzle { q: string; a: number; time: number }
export function genMaths(level: number, r: Rng): MathsPuzzle {
  let p: [string, number];
  do { p = pickKind(MATHS, level, r)(r); } while (p[1] < 0 || !Number.isInteger(p[1]));
  return { q: p[0], a: p[1], time: Math.max(7, 18 - level) };
}
export const mathsOutcome = (p: MathsPuzzle, level: number, ok: boolean, left: number, ms: number): Outcome =>
  ({ ok, pts: ok ? Math.round(5 * level + left * level / 2) : 0, msg: `${p.q} = ${p.a}`, note: `${p.q} = ${p.a}`, ms: ok ? ms : null, upN: 3, down: true });

/* ---------------- Number Patterns ---------------- */
const S6 = (f: (i: number) => number) => [0, 1, 2, 3, 4, 5].map(f);
const sg = (n: number) => (n < 0 ? `-${-n}` : `+${n}`);
interface Seq { t: number[]; r: string }
const PATTERNS: [number, (r: Rng) => Seq][] = [
  [1, r => { const a = rn(r, 15) + 1, d = rn(r, 7) + 2, neg = rn(r, 3) === 0, s = neg ? -d : d, b = neg ? a + d * 6 : a; return { t: S6(i => b + s * i), r: `${sg(s)} each step` }; }],
  [2, r => { const a = rn(r, 3) + 1, q = pickOf(r, [2, 3]); return { t: S6(i => a * q ** i), r: `x${q} each step` }; }],
  [3, r => { const n = rn(r, 4) + 1, c = pickOf(r, [0, 0, 1, -1, 3]); return { t: S6(i => (n + i) ** 2 + c), r: `squares${c ? ' ' + sg(c) : ''}` }; }],
  [4, r => { const a = rn(r, 10) + 1, d = rn(r, 3) + 1, dd = rn(r, 3) + 1, t = [a]; for (let i = 1; i < 6; i++) t.push(t[i - 1] + d + dd * (i - 1)); return { t, r: `gaps grow by ${dd}` }; }],
  [5, r => { const a = rn(r, 9) + 1, da = rn(r, 4) + 2, b = rn(r, 15) + 20, db = -(rn(r, 3) + 1); return { t: S6(i => (i % 2 ? b + db * (i >> 1) : a + da * (i >> 1))), r: `two series: ${sg(da)} and ${sg(db)}` }; }],
  [6, r => { const p = rn(r, 4) + 1, t = [rn(r, 5) + 1]; for (let i = 1; i < 6; i++) t.push(i % 2 ? t[i - 1] + p : t[i - 1] * 2); return { t, r: `+${p} then x2, again` }; }],
  [7, r => { const t = [rn(r, 5) + 1, rn(r, 5) + 1]; for (let i = 2; i < 6; i++) t.push(t[i - 1] + t[i - 2]); return { t, r: 'sum of the last two' }; }],
  [8, r => { const c = pickOf(r, [1, 2, 3, -1]), t = [rn(r, 4) + 2]; for (let i = 1; i < 6; i++) t.push(t[i - 1] * 2 + c); return { t, r: `x2 then ${sg(c)}` }; }],
  [9, r => { const d = rn(r, 3) + 1, t = [rn(r, 10) + 1]; for (let i = 1; i < 6; i++) t.push(t[i - 1] + d * 2 ** (i - 1)); return { t, r: 'gaps double' }; }],
  [10, r => { const t = [rn(r, 2) + 1]; for (let i = 1; i < 6; i++) t.push(t[i - 1] * (i + 1)); return { t, r: 'x2, x3, x4, x5, x6' }; }],
  [10, r => { const P = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47], s = rn(r, 9); return { t: P.slice(s, s + 6), r: 'primes in a row' }; }],
  [11, r => { const n = rn(r, 3) + 1; return { t: S6(i => (n + i) ** 3), r: 'cubes' }; }],
  [12, r => { const t = [rn(r, 2) + 1, rn(r, 2) + 1, rn(r, 3) + 1]; for (let i = 3; i < 6; i++) t.push(t[i - 1] + t[i - 2] + t[i - 3]); return { t, r: 'sum of the last three' }; }],
];
export interface PatternPuzzle { shown: number[]; a: number; rule: string; time: number }
export function genPattern(level: number, r: Rng): PatternPuzzle {
  const g = pickKind(PATTERNS, level, r)(r);
  return { shown: g.t.slice(0, 5), a: g.t[5], rule: g.r, time: Math.max(15, 45 - level * 2.5) };
}
export const patternOutcome = (p: PatternPuzzle, level: number, ok: boolean, left: number, ms: number): Outcome =>
  ({ ok, pts: ok ? Math.round(10 * level + left * level / 2) : 0, msg: `${p.a} (${p.rule})`, note: p.rule, ms: ok ? ms : null, upN: 3, down: true });

/* ---------------- Number Target ---------------- */
export interface TargetPuzzle { nums: number[]; target: number; sol: string[]; time: number }
const targetCfg = (L: number) => L <= 3 ? { n: 4, lo: 10, hi: 99, big: L === 3 ? 1 : 0, min: 1 + (L > 1 ? 1 : 0) } : L <= 7 ? { n: 5, lo: 100, hi: 499, big: 1, min: 2 + (L > 5 ? 1 : 0) } : { n: 6, lo: 100, hi: 999, big: L >= 10 ? 2 : 1, min: 3 };
/** Build a puzzle backwards from a random chain of whole-number steps, so it can always be solved. */
export function genTarget(level: number, r: Rng): TargetPuzzle {
  const c = targetCfg(level), time = level <= 3 ? 60 : level <= 7 ? 75 : 90;
  for (let t = 0; t < 3000; t++) {
    const big = mix(r, [25, 50, 75, 100]).slice(0, c.big), small: number[] = [];
    while (small.length < c.n - c.big) { const v = rn(r, 10) + 1; if (small.filter(x => x === v).length < 2) small.push(v); }
    const nums = mix(r, [...big, ...small]), pool = nums.slice(), log: string[] = [], k = c.min + rn(r, c.n - c.min);
    let bad = false;
    for (let s = 0; s < k; s++) {
      const m = mix(r, pool); const a = m[0], b = m[1];
      pool.splice(pool.indexOf(a), 1); pool.splice(pool.indexOf(b), 1);
      let res: number | null = null, op = '';
      for (op of mix(r, ['+', '-', 'x', '/'])) {
        if (op === '+') res = a + b;
        else if (op === '-') res = a === b ? null : Math.abs(a - b);
        else if (op === 'x') res = a === 1 || b === 1 ? null : a * b;
        else { const x = Math.max(a, b), y = Math.min(a, b); res = y === 1 || x % y ? null : x / y; }
        if (res != null) break;
      }
      if (res == null) { bad = true; break; }
      const [x, y] = (op === '-' || op === '/') && b > a ? [b, a] : [a, b];
      log.push(`${x} ${op} ${y} = ${res}`); pool.push(res);
    }
    const res = pool[pool.length - 1];
    if (bad || res < c.lo || res > c.hi || nums.includes(res)) continue;
    return { nums, target: res, sol: log, time };
  }
  return { nums: [2, 3, 4, 5], target: 26, sol: ['5 x 4 = 20', '20 + 3 = 23', '23 + 2 = 25'], time };
}
/** One move: a op b, or null when it is not allowed (results stay whole and above zero). */
export function combine(a: number, b: number, op: string): number | null {
  const r = op === '+' ? a + b : op === '-' ? a - b : op === 'x' ? a * b : b && a % b === 0 ? a / b : null;
  return r != null && r > 0 && Number.isInteger(r) ? r : null;
}
/** The number reachable from `nums` that is nearest the target (stops at an exact hit). */
export function closestReach(nums: number[], target: number): number {
  let best = nums[0];
  const dist = (v: number) => Math.abs(v - target);
  const go = (a: number[]): boolean => {
    for (const v of a) if (dist(v) < dist(best)) best = v;
    if (dist(best) === 0) return true;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const rest = a.filter((_, k) => k !== i && k !== j);
      for (const [x, y] of [[a[i], a[j]], [a[j], a[i]]]) for (const op of ['+', '-', 'x', '/']) {
        const v = combine(x, y, op);
        if (v != null && go([...rest, v])) return true;
      }
    }
    return false;
  };
  go(nums);
  return best;
}
export function targetOutcome(p: TargetPuzzle, level: number, best: number, left: number, ms: number, reach?: number): Outcome {
  const d = Math.abs(best - p.target), f = d === 0 ? 1 : d <= 5 ? .7 : d <= 10 ? .5 : 0;
  return { ok: d === 0, pts: Math.round(f * (20 * level + left * (d ? 0 : 1))), msg: d === 0 ? `${p.target}` : `${best} (${d}) ${reach != null && reach !== best ? `best ${reach}` : p.sol.join(' | ')}`, note: `${p.target}: ${d ? d + ' away' : 'exact'}`, ms: d === 0 ? ms : null, upN: 2, down: d > 10 };
}

/* ---------------- Estimation ---------------- */
export type EstKind = 'dots' | 'line' | 'prod' | 'pct';
export interface EstPuzzle {
  kind: EstKind; ans: number; time: number;
  /** dots: positions [x, y, radius] on a 200 x 100 board, and how long they show (seconds) */
  dots?: [number, number, number][]; flash?: number;
  /** number line: the far end */
  max?: number;
  /** product / percentage: the question text */
  q?: string;
}
export const estTolerance = (level: number, line: boolean) => (line ? .08 - (level - 1) * .005 : .25 - (level - 1) * .015);
export function genEstimate(level: number, r: Rng): EstPuzzle {
  const kinds: EstKind[] = ['dots', 'line'];
  if (level >= 2) kinds.push('prod');
  if (level >= 5) kinds.push('pct');
  const kind = pickOf(r, kinds);
  if (kind === 'dots') {
    const lo = 8 + level * 6, hi = 20 + level * 22, n = lo + rn(r, hi - lo), pts: [number, number, number][] = [];
    for (let t = 0; pts.length < n && t < 30000; t++) {
      const x = 5 + r() * 190, y = 5 + r() * 90, rad = level >= 6 ? 1.6 + r() * 2.4 : 2.6;
      if (pts.every(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 > (p[2] + rad + 1) ** 2)) pts.push([x, y, rad]);
    }
    return { kind, ans: pts.length, dots: pts, flash: Math.max(.6, 2 - level * .12), time: 15 };
  }
  if (kind === 'line') {
    const max = level < 4 ? 100 : level < 8 ? pickOf(r, [500, 1000]) : pickOf(r, [250, 2000, 5000]);
    return { kind, ans: Math.round((.04 + r() * .92) * max), max, time: 12 };
  }
  const time = Math.max(7, 13 - level * .4);
  if (kind === 'pct') { const p = rn(r, 80) + 11, n = (rn(r, 90) + 10) * pickOf(r, [10, 25, 50]); return { kind, ans: p * n / 100, q: `${p}% of ${n}`, time }; }
  const a = rn(r, level >= 8 ? 900 : 90) + (level >= 8 ? 101 : 12), b = rn(r, 90) + 11;
  return { kind, ans: a * b, q: `${a} x ${b}`, time };
}
export function estJudge(p: EstPuzzle, level: number, guess: number | null) {
  const line = p.kind === 'line', tol = estTolerance(level, line);
  const err = guess == null ? 1 : line ? Math.abs(guess - p.ans) / p.max! : Math.abs(guess - p.ans) / Math.max(1, p.ans);
  const closeness = Math.max(0, 1 - err / (tol * 2));
  return { ok: err <= tol, err, tol, closeness, pts: Math.round(closeness * 12 * level) };
}
export function estOutcome(p: EstPuzzle, level: number, guess: number | null, ms: number): Outcome {
  const j = estJudge(p, level, guess);
  return { ok: j.ok, pts: j.pts, msg: guess == null ? `${Math.round(p.ans)}` : `${guess} / ${Math.round(p.ans)} (${(j.err * 100).toFixed(1)}%)`, note: `${p.kind} ${(j.err * 100).toFixed(0)}% off`, ms: j.ok ? ms : null, upN: 3, down: true };
}

/* ---------------- Maths sprint ---------------- */
export const SPRINT_SECONDS = 60;
/** Right answers in a minute that move you up: 7 at level 1, 18 at level 12. */
export const sprintGoal = (level: number) => 6 + level;
export function sprintOutcome(level: number, right: number, wrong: number): Outcome {
  const goal = sprintGoal(level);
  return { ok: right >= goal, pts: right * level * 2, msg: `${right} / ${goal}`, note: `${right} right, ${wrong} wrong`, ms: null, upN: 1, down: right * 2 < goal };
}
