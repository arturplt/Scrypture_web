/**
 * Rounds and Survival. The engine never touches the DOM or Web Audio itself: it gets an `Env` (the audio clock, the page-to-heard-time map, the voices),
 * so a test can play it with a virtual clock. The screen calls `tick()` every frame and `tap(event.timeStamp)` for every tap.
 */
import { clampLevel, hitWindowMs, levelOf, nextRoundsLevel, survivalBpmBonus, survivalLevel } from './levels';
import { grooveBpm, makeBar, patternFor, type Groove } from './patterns';

/** A random bar that is not the one just played. */
function freshBar(g: Groove, level: number, rng: () => number, last: string): number[] {
  let bar = makeBar(g, level, rng);
  for (let i = 0; i < 8 && bar.join(',') === last; i++) bar = makeBar(g, level, rng);
  return bar;
}
import { Matcher, emptyCounts, mean, roundScore, type Rating } from './scoring';
import { parseBar } from './bars';

export type Voice = 'ghost' | 'kick' | 'snare' | 'hat' | 'note' | 'click' | 'accent' | 'tapPerfect' | 'tapGreat' | 'tapGood' | 'tapExtra' | 'miss' | 'go' | 'holdLow' | 'holdMid' | 'bad';
export interface Env {
  /** audio context time, seconds */
  now(): number;
  /** the audio time of what the player hears right now (latency offset applied) */
  heard(): number;
  /** a page timestamp (event.timeStamp) as the audio time the player heard */
  tapToAudio(pageMs: number): number;
  voice(v: Voice, t: number, vel?: number): void;
  stopAll(): void;
}
export type Mode = 'rounds' | 'survival' | 'practice' | 'memory' | 'script';
export type Phase = 'idle' | 'count' | 'listen' | 'play' | 'scored' | 'out';

export interface RoundResult { mode: 'rounds'; pattern: string; level: number; bpm: number; accuracyPct: number; notes: number; hits: number; extras: number; meanErrorMs: number; biasMs: number; perfects: number; at: number }
export interface SurvivalRun { mode: 'survival'; pattern: string; pairs: number; notes: number; peakLevel: number; peakBpm: number; endReason: 'miss' | 'extra'; at: number }
/** One pattern, heard once, repeated bar after bar until the first mistake. */
export interface MemoryRun { mode: 'memory'; pattern: string; repeats: number; notes: number; level: number; bpm: number; endReason: 'miss' | 'extra'; at: number }
/** A course drill: the given bars in order (each heard first when `listen`), scored as the mean accuracy of the bars. `ghost` is a second part that sounds but is never scored. */
export interface Script {
  bars: string[]; listen: boolean;
  /** one string for every bar, or one per bar */ ghost?: string | string[];
  /** false: the groove's own backing beat is left out (only the notes and the ghost part sound) */ backing?: boolean;
  /** only these parts of the groove's backing beat sound (default: all three) */ parts?: ('kick' | 'snare' | 'hat')[];
  /** inner clock: from this bar on nothing sounds and nothing is shown; you keep the beat alone */ silentFrom?: number;
  /** tempo change: BPM goes in even steps from the first value (first bar) to the second (last bar) */ ramp?: [number, number];
  /** two hands: a second part tapped on the right (`bars` is the left one); both are heard first as kick and snare */ lane2?: string[];
}
export interface ScriptResult { mode: 'script'; pct: number; bars: number[]; /** mean signed tap error per bar in ms (negative = early; 0 for a bar with no hit) */ drift: number[]; at: number }
export interface Mark { x: number; rating: Rating }

interface Pair {
  index: number; level: number; bpm: number; steps: number; notes: number[]; shown: boolean;
  stepDur: number; barLen: number; listenStart: number; playStart: number; playEnd: number;
  bar: string; ghost?: string;
  /** the second hand (two-hands drills) */ notes2?: number[]; matcherB?: Matcher; marksB: Mark[]; silent: boolean;
  matcher: Matcher; marks: Mark[]; errs: number[]; counts: ReturnType<typeof emptyCounts>; resolved: boolean;
}

export const AHEAD = 0.6, NEXT_ROUND_S = 2.6, LOCKOUT_S = 1.2;

export class RhythmGame {
  phase: Phase = 'idle';
  level: number;
  pairs: Pair[] = [];
  pairsDone = 0; notesHit = 0;
  lastRound: RoundResult | null = null; lastRun: SurvivalRun | MemoryRun | null = null;
  /** memory: the one pattern (steps), its level and tempo, fixed when the game starts */
  private fixed: { notes: number[]; level: number; bpm: number; pattern: string } | null = null;
  /** practice: the tempo and level to play at (change them any time; the next bar uses them) */
  practice: { bpm: number; level: number; pattern?: string } = { bpm: 90, level: 1, pattern: 'R' };
  /** practice: everything played since it began */
  session = { counts: emptyCounts(), notes: 0, rounds: 0 };
  onRound: (r: RoundResult) => void = () => {};
  private scheduled = 0; private lastBar = '';
  /** script mode: what to play, and the score of each bar so far */
  script: Script | null = null;
  scriptScores: number[] = []; scriptDrift: number[] = []; lastScript: ScriptResult | null = null;
  onScript: (r: ScriptResult) => void = () => {};
  private nextStart = 0; private scoredAt = 0; private lockUntil = 0; private countStart = 0; private pulse = 0;
  /** every tap error of this game (for calibration), newest last */
  errors: number[] = [];
  onChange: () => void = () => {};
  onResult: (r: RoundResult | SurvivalRun | MemoryRun) => void = () => {};

  constructor(readonly env: Env, readonly mode: Mode, readonly groove: Groove, level = 1, private rng: () => number = Math.random, private clock: () => number = Date.now) { this.level = clampLevel(level); }

  get sessionPct() { return Math.round(roundScore(this.session.counts, this.session.notes) * 100); }
  get running() { return this.phase === 'count' || this.phase === 'listen' || this.phase === 'play'; }
  canStart() { return this.env.now() >= this.lockUntil; }

  start(): boolean {
    if (this.running || !this.canStart()) return false;
    this.env.stopAll();
    this.pairs = []; this.pairsDone = 0; this.notesHit = 0; this.lastRun = null; this.scheduled = 0; this.fixed = null; this.scriptScores = []; this.scriptDrift = []; this.lastScript = null;
    if (this.mode === 'script' && !this.script) return false;
    if (this.mode === 'memory') this.fixed = { notes: [], pattern: this.practice.pattern ?? 'R', level: clampLevel(this.practice.level), bpm: Math.max(30, Math.min(220, Math.round(this.practice.bpm))) };
    if (this.mode === 'practice') this.session = { counts: emptyCounts(), notes: 0, rounds: 0 };
    const t0 = this.env.now() + 0.3;
    const bpm = this.bpmFor(0);
    this.pulse = 60 / bpm; this.countStart = t0;
    for (let i = 0; i < 4; i++) this.env.voice(i === 0 ? 'accent' : 'click', t0 + i * this.pulse, 0.8);
    this.nextStart = t0 + 4 * this.pulse;
    this.schedulePair();
    this.phase = 'count';
    this.onChange();
    return true;
  }

  stop() { this.env.stopAll(); this.phase = 'idle'; this.pairs = []; this.onChange(); }

  private levelFor(i: number) { return this.mode === 'survival' ? survivalLevel(i) : this.mode === 'practice' ? clampLevel(this.practice.level) : this.mode === 'memory' && this.fixed ? this.fixed.level : this.level; }
  private bpmFor(i: number) {
    if (this.mode === 'memory' && this.fixed) return this.fixed.bpm;
    if (this.mode === 'script') {
      const r = this.script?.ramp, n = this.script?.bars.length ?? 1;
      return Math.max(30, Math.min(220, Math.round(r ? r[0] + ((r[1] - r[0]) * i) / Math.max(1, n - 1) : this.practice.bpm)));
    }
    if (this.mode === 'practice') return Math.max(30, Math.min(220, Math.round(this.practice.bpm)));
    const lv = levelOf(this.levelFor(i));
    return this.mode === 'survival' ? grooveBpm(this.groove, lv.bpm + survivalBpmBonus(i)) : grooveBpm(this.groove, lv.bpm + Math.round((this.rng() * 2 - 1) * 6));
  }

  /** Schedule one listen + play pair at `nextStart`, in audio time, with the backing beat. */
  private schedulePair() {
    const g = this.groove, i = this.scheduled++, level = this.levelFor(i), bpm = this.bpmFor(i), lv = levelOf(level);
    const sc = this.mode === 'script' ? this.script : null, scBar = sc ? sc.bars[i] ?? '' : '';
    const ghost = sc ? (Array.isArray(sc.ghost) ? sc.ghost[i] : sc.ghost) : undefined;
    const silent = !!sc && sc.silentFrom !== undefined && i >= sc.silentFrom;
    const repeat = (this.mode === 'memory' && i > 0) || (!!sc && (!sc.listen || silent));   // the pattern is heard once; after that only your bars follow
    const barSteps = sc ? scBar.length : g.steps;
    const stepDur = 60 / bpm / g.ppulse, barLen = barSteps * stepDur, listenStart = this.nextStart, playStart = repeat ? listenStart : listenStart + barLen, playEnd = playStart + barLen;
    if (this.mode === 'memory' && this.fixed && i === 0) this.fixed.notes = patternFor(g, level, this.fixed.pattern, this.rng);
    const notes = sc ? parseBar(scBar).onsets : this.mode === 'memory' && this.fixed ? this.fixed.notes : this.mode === 'practice' && this.practice.pattern && this.practice.pattern !== 'R' ? patternFor(g, level, this.practice.pattern, this.rng) : freshBar(g, level, this.rng, this.lastBar);
    this.lastBar = notes.join(',');
    for (const [bar, t0] of [[0, listenStart], [1, playStart]] as const) {
      if (repeat && bar === 0) continue;
      if (silent || (sc && sc.backing === false)) continue;
      const on = (p: 'kick' | 'snare' | 'hat') => !sc?.parts || sc.parts.includes(p);
      for (let s = 0; s < Math.min(g.steps, barSteps); s++) {
        if (on('kick') && g.kick[s] === 'x') this.env.voice('kick', t0 + s * stepDur, 0.45);
        if (on('snare') && g.snare[s] === 'x') this.env.voice('snare', t0 + s * stepDur, 0.35);
        if (on('hat') && g.hat[s] === 'x') this.env.voice('hat', t0 + s * stepDur, 0.25);
      }
    }
    const lane2 = sc?.lane2 ? parseBar(sc.lane2[i] ?? '').onsets : undefined;
    if (!repeat) { for (const s of notes) this.env.voice(lane2 ? 'kick' : 'note', listenStart + s * stepDur, 1); for (const s of lane2 ?? []) this.env.voice('snare', listenStart + s * stepDur, 1); }
    if (ghost && !silent) for (const [t0, on] of [[listenStart, !repeat], [playStart, true]] as const) if (on) for (let s = 0; s < ghost.length; s++) if (ghost[s] === 'x') this.env.voice('ghost', t0 + s * stepDur, 0.9);
    const times = notes.map(s => playStart + s * stepDur);
    this.pairs.push({ index: i, level, bpm, steps: barSteps, bar: sc ? scBar : '', ghost, notes, shown: lv.shown && !repeat && !silent, silent, stepDur, barLen, listenStart, playStart, playEnd, notes2: lane2, matcherB: lane2 ? new Matcher(lane2.map(s => playStart + s * stepDur), hitWindowMs(lane2.map(s => s * stepDur * 1000))) : undefined, marksB: [], matcher: new Matcher(times, hitWindowMs(notes.map(s => s * stepDur * 1000))), marks: [], errs: [], counts: emptyCounts(), resolved: false });
    this.nextStart = playEnd;
  }

  /** The pair whose bars the player is in right now (listen or play), by heard time. */
  current(heard = this.env.heard()): Pair | null {
    let cur: Pair | null = null;
    for (const p of this.pairs) if (heard >= p.listenStart && heard < p.playEnd) cur = p;
    return cur;
  }
  /** Where the playhead is: phase, position 0..1 in the bar (count-in: the beat 0..3 in `pos`). */
  playhead(): { phase: Phase; pos: number } {
    if (!this.running) return { phase: this.phase, pos: 0 };
    const h = this.env.heard(), c = this.current(h);
    if (!c) return { phase: 'count', pos: Math.max(0, Math.min(3.99, (h - this.countStart) / this.pulse)) };
    return h < c.playStart ? { phase: 'listen', pos: (h - c.listenStart) / c.barLen } : { phase: 'play', pos: (h - c.playStart) / c.barLen };
  }

  tick() {
    const now = this.env.now();
    if (this.phase === 'scored') { if (this.mode === 'rounds' && now >= this.scoredAt + NEXT_ROUND_S) { this.level = nextRoundsLevel(this.level, this.lastRound?.accuracyPct ?? 0); this.phase = 'idle'; this.start(); } return; }
    if (!this.running) return;
    if (this.mode !== 'rounds') while (this.nextStart < now + AHEAD && (this.mode !== 'script' || this.scheduled < (this.script?.bars.length ?? 0))) this.schedulePair();
    const heard = this.env.heard();
    for (const p of this.pairs) {
      if (p.resolved) continue;
      const miss = [...p.matcher.newlyMissed(heard), ...(p.matcherB?.newlyMissed(heard) ?? [])];
      if (miss.length) {
        if (this.mode === 'survival' || this.mode === 'memory') { this.out('miss'); return; }
        this.env.voice('miss', this.env.now(), 0.6);
      }
      if ((this.mode === 'survival' || this.mode === 'memory') && p.matcher.decided && p.matcher.hit.every(Boolean)) { p.resolved = true; this.pairsDone++; }
      if (this.mode === 'rounds' && p.matcher.decided && heard >= p.playEnd) { this.finishRound(p); return; }
      if (this.mode === 'practice' && p.matcher.decided && heard >= p.playEnd) this.practiceRound(p);
      if (this.mode === 'script' && p.matcher.decided && (p.matcherB?.decided ?? true) && heard >= p.playEnd) { if (this.scriptBar(p)) return; }
    }
    if ((this.mode === 'practice' || this.mode === 'memory') && this.pairs.length > 4) this.pairs = this.pairs.filter((p, i, a) => !p.resolved || i >= a.length - 3);
    const ph = this.playhead().phase, key = `${ph}:${this.pairsDone}`;
    if (ph !== this.phase) this.phase = ph;
    if (key !== this.lastKey) { this.lastKey = key; this.onChange(); }
  }
  private lastKey = '';

  /** `lane` 1 is the second hand of a two-hands drill */
  tap(pageMs: number, lane = 0) {
    if (!this.running) return;
    const heard = this.env.tapToAudio(pageMs);
    let pair: Pair | null = null, idx = -1, bd = Infinity;
    for (const p of this.pairs) {
      if (p.resolved || heard < p.listenStart - 0.2 || heard > p.playEnd + 0.2) continue;
      const m = lane === 1 ? p.matcherB : p.matcher;
      if (!m) continue;
      const i = m.nearest(heard);
      if (i >= 0) { const d = Math.abs(heard - m.times[i]); if (d < bd) { bd = d; pair = p; idx = i; } }
    }
    if (pair && idx >= 0) {
      const r = (lane === 1 ? pair.matcherB! : pair.matcher).take(idx, heard);
      pair.counts[r.rating]++; pair.errs.push(r.errMs); this.errors.push(r.errMs); this.notesHit++;
      (lane === 1 ? pair.marksB : pair.marks).push({ x: (heard - pair.playStart) / pair.barLen, rating: r.rating });
      if (this.script?.lane2) this.env.voice(lane === 1 ? 'snare' : 'kick', this.env.now(), 0.9);
      else this.env.voice(r.rating === 'perfect' ? 'tapPerfect' : r.rating === 'great' ? 'tapGreat' : 'tapGood', this.env.now(), 0.9);
      this.onChange();
      return;
    }
    // no note in reach: a tap inside a play bar is an Extra; a tap in a listen bar or the count-in is ignored
    const inPlay = this.pairs.find(p => !p.resolved && heard >= p.playStart && heard < p.playEnd);
    if (!inPlay) return;
    inPlay.counts.extra++; (lane === 1 ? inPlay.marksB : inPlay.marks).push({ x: (heard - inPlay.playStart) / inPlay.barLen, rating: 'extra' });
    this.env.voice('tapExtra', this.env.now(), 0.9);
    if (this.mode === 'survival' || this.mode === 'memory') this.out('extra'); else this.onChange();
  }

  private finishRound(p: Pair) {
    const c = p.counts, notes = p.notes.length, hits = c.perfect + c.great + c.good;
    const accuracyPct = Math.round(roundScore(c, notes) * 100);
    const r: RoundResult = { mode: 'rounds', pattern: this.groove.id, level: p.level, bpm: p.bpm, accuracyPct, notes, hits, extras: c.extra, meanErrorMs: Math.round(mean(p.errs.map(Math.abs))), biasMs: Math.round(mean(p.errs)), perfects: c.perfect, at: this.clock() };
    p.resolved = true; this.lastRound = r; this.phase = 'scored'; this.scoredAt = this.env.now();
    this.onResult(r); this.onChange();
  }

  /** Script: a bar is done; when the last one is, the drill ends with the mean score. */
  private scriptBar(p: Pair): boolean {
    p.resolved = true;
    this.scriptScores.push(Math.round(roundScore(p.counts, p.notes.length + (p.notes2?.length ?? 0)) * 100));
    this.scriptDrift.push(Math.round(mean(p.errs)));
    this.onChange();
    if (this.scriptScores.length >= (this.script?.bars.length ?? 0)) {
      const r: ScriptResult = { mode: 'script', pct: Math.round(mean(this.scriptScores)), bars: [...this.scriptScores], drift: [...this.scriptDrift], at: this.clock() };
      this.lastScript = r; this.phase = 'scored'; this.scoredAt = this.env.now(); this.onScript(r); this.onChange();
      return true;
    }
    return false;
  }

  /** Practice: a bar played counts towards the session and the playing goes on. */
  private practiceRound(p: Pair) {
    const c = p.counts, notes = p.notes.length, hits = c.perfect + c.great + c.good;
    p.resolved = true;
    for (const k of ['perfect', 'great', 'good', 'extra'] as const) this.session.counts[k] += c[k];
    this.session.notes += notes; this.session.rounds++;
    const r: RoundResult = { mode: 'rounds', pattern: this.groove.id, level: p.level, bpm: p.bpm, accuracyPct: Math.round(roundScore(c, notes) * 100), notes, hits, extras: c.extra, meanErrorMs: Math.round(mean(p.errs.map(Math.abs))), biasMs: Math.round(mean(p.errs)), perfects: c.perfect, at: this.clock() };
    this.lastRound = r; this.onRound(r); this.onChange();
  }

  private out(reason: 'miss' | 'extra') {
    const heard = this.env.heard(), reached = this.pairs.filter(p => heard >= p.playStart - 0.001);
    const cur = reached[reached.length - 1] ?? this.pairs[0];
    this.env.stopAll(); this.env.voice('miss', this.env.now(), 0.7);
    if (this.mode === 'memory') {
      const m: MemoryRun = { mode: 'memory', pattern: this.groove.id, repeats: this.pairsDone, notes: this.notesHit, level: cur.level, bpm: cur.bpm, endReason: reason, at: this.clock() };
      this.lastRun = m; this.phase = 'out'; this.lockUntil = this.env.now() + LOCKOUT_S; this.onResult(m); this.onChange(); return;
    }
    const run: SurvivalRun = { mode: 'survival', pattern: this.groove.id, pairs: this.pairsDone, notes: this.notesHit, peakLevel: cur.level, peakBpm: Math.max(...reached.map(p => p.bpm), cur.bpm), endReason: reason, at: this.clock() };
    this.lastRun = run; this.phase = 'out'; this.lockUntil = this.env.now() + LOCKOUT_S;
    this.onResult(run); this.onChange();
  }
}
