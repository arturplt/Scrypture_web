/** Reflex (go / no-go): a signal appears after a random wait; tap for "go", hold back for "stop". All environment access goes through `ReflexEnv`, so tests can drive it. */
import { BLOCK_TRIALS, GUESS_MS, POINTS, clampLevel, median, nextReflexLevel, reflexHitPoints, reflexWindowMs, sd, stopChance, waitRangeMs } from './levels';

export interface ReflexEnv {
  /** page time, ms (performance.now) */
  now(): number;
  setTimer(fn: () => void, ms: number): number;
  clearTimer(id: number): void;
  /** Show or sound the signal; `onset` is called with the page time it appeared (next frame / scheduled tone). */
  signal(kind: 'go' | 'stop', level: number, onset: (pageMs: number) => void): void;
  clearSignal(): void;
  /** feedback sounds */
  feedback(outcome: Outcome, level: number): void;
  rng(): number;
}
export type Cue = 'see' | 'hear' | 'both';
export type Outcome = 'hit' | 'hold' | 'miss' | 'tappedHold' | 'guess';
export type RPhase = 'idle' | 'wait' | 'pending' | 'signal' | 'feedback' | 'summary';
export interface ReflexBlock { mode: 'reflex'; level: number; cue: Cue; trials: number; hits: number; correctHolds: number; misses: number; tappedOnHold: number; early: number; guesses: number; medianRtMs: number; sdRtMs: number; points: number; accuracyPct: number; at: number }

export const FEEDBACK_MS = 700;
export class ReflexGame {
  phase: RPhase = 'idle';
  kind: 'go' | 'stop' = 'go';
  outcomes: Outcome[] = [];
  lastRt = 0; lastOutcome: Outcome | null = null;
  points = 0; early = 0; rts: number[] = [];
  lastBlock: ReflexBlock | null = null;
  private onset = 0; private timer = 0; private token = 0;
  onChange: () => void = () => {};
  onResult: (b: ReflexBlock) => void = () => {};
  constructor(readonly env: ReflexEnv, public level: number, public cue: Cue = 'both', private clock: () => number = Date.now) { this.level = clampLevel(level); }

  get running() { return this.phase !== 'idle' && this.phase !== 'summary'; }
  start() {
    this.cancel();
    this.outcomes = []; this.points = 0; this.early = 0; this.rts = []; this.lastOutcome = null; this.lastBlock = null;
    this.beginWait();
  }
  stop() { this.cancel(); this.phase = 'idle'; this.onChange(); }
  private cancel() { this.token++; this.env.clearTimer(this.timer); this.env.clearSignal(); }

  private beginWait() {
    this.phase = 'wait'; this.lastOutcome = null;
    this.kind = this.env.rng() < stopChance(this.level) ? 'stop' : 'go';
    const [lo, hi] = waitRangeMs(this.level), tok = ++this.token;
    this.timer = this.env.setTimer(() => this.fire(tok), lo + this.env.rng() * (hi - lo));
    this.onChange();
  }
  private fire(tok: number) {
    if (tok !== this.token || this.phase !== 'wait') return;
    this.phase = 'pending';
    this.env.signal(this.kind, this.level, at => {
      if (tok !== this.token) return;
      this.onset = at; this.phase = 'signal';
      this.timer = this.env.setTimer(() => this.expire(tok), Math.max(0, reflexWindowMs(this.level) - (this.env.now() - at)));
      this.onChange();
    });
  }
  private expire(tok: number) {
    if (tok !== this.token || this.phase !== 'signal') return;
    this.resolve(this.kind === 'go' ? 'miss' : 'hold');
  }

  tap(pageMs: number) {
    if (this.phase === 'wait' || this.phase === 'pending') {
      // before the signal: a mistake; the wait starts over
      this.early++; this.points += POINTS.early; this.cancel(); this.env.feedback('guess', this.level); this.beginWait(); return;
    }
    if (this.phase !== 'signal') return;
    if (this.kind === 'stop') { this.resolve('tappedHold'); return; }
    const rt = pageMs - this.onset;
    this.lastRt = Math.round(rt);
    if (rt < GUESS_MS) { this.resolve('guess'); return; }
    this.rts.push(rt); this.points += reflexHitPoints(rt, this.level);
    this.resolve('hit', true);
  }

  private resolve(o: Outcome, scored = false) {
    this.env.clearTimer(this.timer); this.token++; this.env.clearSignal();
    if (!scored) this.points += o === 'hold' ? POINTS.hold : o === 'tappedHold' ? POINTS.tappedOnHold : o === 'guess' ? POINTS.guess : 0;
    this.outcomes.push(o); this.lastOutcome = o; this.phase = 'feedback';
    this.env.feedback(o, this.level); this.onChange();
    const tok = this.token;
    this.timer = this.env.setTimer(() => { if (tok !== this.token) return; if (this.outcomes.length >= BLOCK_TRIALS) this.finish(); else this.beginWait(); }, FEEDBACK_MS);
  }

  private finish() {
    const n = (o: Outcome) => this.outcomes.filter(x => x === o).length, trials = this.outcomes.length;
    const hits = n('hit'), holds = n('hold'), med = Math.round(median(this.rts));
    const b: ReflexBlock = { mode: 'reflex', level: this.level, cue: this.cue, trials, hits, correctHolds: holds, misses: n('miss'), tappedOnHold: n('tappedHold'), early: this.early, guesses: n('guess'), medianRtMs: med, sdRtMs: Math.round(sd(this.rts)), points: this.points, accuracyPct: trials ? Math.round((100 * (hits + holds)) / trials) : 0, at: this.clock() };
    this.lastBlock = b; this.phase = 'summary';
    this.level = nextReflexLevel(this.level, trials ? (hits + holds) / trials : 0, med || reflexWindowMs(this.level));
    this.onResult(b); this.onChange();
  }
}
