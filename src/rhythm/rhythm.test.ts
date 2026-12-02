import { describe, expect, it } from 'vitest';
import { LEVELS, hitWindowMs, nextReflexLevel, nextRoundsLevel, reflexHitPoints, reflexWindowMs, survivalLevel } from './levels';
import { GROOVES, gridStep, makeBar, grooveById, patternFor, patternSet } from './patterns';
import { Matcher, calibrate, emptyCounts, roundScore } from './scoring';
import { RhythmGame, type Env, type ScriptResult, type Voice } from './engine';
import { ReflexGame, type Outcome, type ReflexEnv } from './reflex';

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('levels and windows', () => {
  it('has 12 levels with rising tempo', () => { expect(LEVELS).toHaveLength(12); expect(LEVELS.map(l => l.bpm)).toEqual([...LEVELS.map(l => l.bpm)].sort((a, b) => a - b)); });
  it('hit window is half the shortest gap, between 60 and 140 ms', () => {
    expect(hitWindowMs([0, 1000])).toBe(140);
    expect(hitWindowMs([0, 200, 600])).toBe(100);
    expect(hitWindowMs([0, 50])).toBe(60);
    expect(hitWindowMs([0])).toBe(140);
  });
  it('round and survival level rules', () => {
    expect(nextRoundsLevel(5, 80)).toBe(6); expect(nextRoundsLevel(5, 79)).toBe(5); expect(nextRoundsLevel(5, 49)).toBe(4); expect(nextRoundsLevel(12, 100)).toBe(12); expect(nextRoundsLevel(1, 0)).toBe(1);
    expect([0, 1, 2, 3, 22, 40].map(survivalLevel)).toEqual([1, 1, 2, 2, 12, 12]);
  });
  it('reflex formulas', () => {
    expect(reflexWindowMs(1)).toBe(700); expect(reflexWindowMs(12)).toBe(370);
    expect(reflexHitPoints(0, 1)).toBe(150); expect(reflexHitPoints(700, 1)).toBe(50);
    expect(nextReflexLevel(3, 0.95, 300)).toBe(4); expect(nextReflexLevel(3, 0.95, 600)).toBe(3); expect(nextReflexLevel(3, 0.7, 300)).toBe(2);
  });
});

describe('grooves', () => {
  it('has 24 well-formed grooves', () => {
    expect(GROOVES).toHaveLength(24);
    for (const g of GROOVES) for (const v of [g.kick, g.snare, g.hat]) expect(v.length, `${g.id} ${v}`).toBe(g.steps);
  });
  it('bars are sorted, unique, on the grid, with the right note count', () => {
    for (const g of GROOVES) for (let lv = 1; lv <= 12; lv++) for (const r of [0, 0.5, 0.99]) {
      const bar = makeBar(g, lv, seq(r, 0.3, 0.7, 0.1)), gs = gridStep(LEVELS[lv - 1], g.ppulse);
      expect(new Set(bar).size).toBe(bar.length);
      expect([...bar].sort((a, b) => a - b)).toEqual(bar);
      for (const s of bar) { expect(s % gs).toBe(0); expect(s).toBeLessThan(g.steps); }
      expect(bar.length).toBeGreaterThanOrEqual(Math.min(LEVELS[lv - 1].min, Math.ceil(g.steps / gs)));
      if (LEVELS[lv - 1].bias === 'start') expect(bar[0]).toBe(0);
    }
  });
});

describe('named patterns', () => {
  it('A, B, C... are fixed, all different from each other, and each has its own name', () => {
    for (const g of GROOVES) for (let lv = 1; lv <= 12; lv++) {
      const set = patternSet(g, lv);
      expect(set.length, `${g.id} L${lv}`).toBeGreaterThanOrEqual(1);
      expect(new Set(set.map(p => p.notes.join(','))).size).toBe(set.length);
      expect(new Set(set.map(p => p.name)).size).toBe(set.length);
      for (const p of set) expect(patternFor(g, lv, p.type, Math.random)).toEqual(p.notes);
    }
    expect(patternSet(grooveById('rock'), 9)).toHaveLength(6);
    expect(patternFor(grooveById('rock'), 8, 'R', seq(0.1, 0.9, 0.3)).length).toBeGreaterThan(0);
  });
  it('random bars do not repeat one after the other', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'practice', grooveById('rock'), 1, Math.random, () => 0);
    g.practice = { bpm: 90, level: 3, pattern: 'R' };
    g.start();
    for (let i = 0; i < 400 && g.pairs.length < 4; i++) { env.t += 0.1; g.tick(); }
    const keys = g.pairs.map(p => p.notes.join(','));
    expect(keys.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < keys.length; i++) expect(keys[i]).not.toBe(keys[i - 1]);
  });
});

describe('matching and scoring', () => {
  it('matches the nearest free note and never credits a note twice', () => {
    const m = new Matcher([1, 1.1], 60);
    const i = m.nearest(1.02); expect(i).toBe(0); expect(m.take(i, 1.02).rating).toBe('perfect');
    expect(m.nearest(1.03)).toBe(-1); expect(m.nearest(1.06)).toBe(1);   // note 0 is taken; note 1 is 70 ms away (outside 60) from 1.03, 40 from 1.06
  });
  it('rates by distance', () => {
    const m = new Matcher([1, 2, 3, 4], 100);
    expect(m.take(0, 1.02).rating).toBe('perfect'); expect(m.take(1, 2.05).rating).toBe('great'); expect(m.take(2, 3.09).rating).toBe('good');
    expect(m.take(3, 3.9).errMs).toBeCloseTo(-100, 0);
  });
  it('round score and calibration', () => {
    expect(roundScore({ ...emptyCounts(), perfect: 3, great: 1 }, 4)).toBeCloseTo(0.95);
    expect(roundScore({ ...emptyCounts(), extra: 5 }, 4)).toBe(0);
    expect(calibrate(0, [20, 30, 40])).toBe(30); expect(calibrate(190, [100])).toBe(200);
  });
});

/** a virtual audio clock and a scripted player */
function fake() {
  const env = { t: 0, voices: [] as Voice[], vt: [] as number[], stopped: 0 };
  const e: Env = { now: () => env.t, heard: () => env.t, tapToAudio: ms => ms / 1000, voice: (v, t) => { env.voices.push(v); env.vt.push(t); }, stopAll: () => { env.stopped++; } };
  return { env, e };
}
function play(g: RhythmGame, env: { t: number }, until: number, tapAll: boolean, strayAt?: (t: number) => boolean) {
  const done = new Set<number>();
  while (env.t < until && g.phase !== 'out' && g.phase !== 'scored') {
    env.t += 0.005; g.tick();
    for (const p of g.pairs) p.matcher.times.forEach((t, i) => { const key = p.index * 100 + i; if (tapAll && !done.has(key) && env.t >= t) { done.add(key); g.tap(t * 1000); } });
    if (strayAt?.(env.t)) g.tap(env.t * 1000);
  }
}

describe('Rhythm engine', () => {
  it('a perfect player scores 100 % in Rounds', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'rounds', grooveById('rock'), 1, seq(0.5, 0.2, 0.8), () => 0);
    let res: unknown; g.onResult = r => { res = r; };
    g.start(); play(g, env, 30, true);
    expect(g.phase).toBe('scored');
    expect(g.lastRound).toMatchObject({ mode: 'rounds', accuracyPct: 100, extras: 0 }); expect(res).toBe(g.lastRound);
    expect(g.lastRound!.hits).toBe(g.lastRound!.notes); expect(g.lastRound!.perfects).toBe(g.lastRound!.notes);
  });
  it('Rounds counts a stray tap as an Extra and a missed note as a miss', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'rounds', grooveById('rock'), 1, seq(0.5), () => 0);
    g.start(); env.t = 0.01; g.tick();
    const p = g.pairs[0]; let strayed = false;
    play(g, env, 30, false, t => { if (!strayed && t > p.playStart + 0.01 && Math.abs(t - p.matcher.times[0]) > 0.2 && p.matcher.times.every(x => Math.abs(x - t) > 0.2)) { strayed = true; return true; } return false; });
    expect(g.phase).toBe('scored'); expect(g.lastRound!.hits).toBe(0); expect(g.lastRound!.extras).toBe(1); expect(g.lastRound!.accuracyPct).toBe(0);
  });
  it('Survival keeps going for a perfect player, ends on a stray tap, and ignores taps in a listen bar', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'survival', grooveById('rock'), 1, seq(0.5, 0.2, 0.8, 0.4), () => 0);
    g.start();
    // a tap during the count-in and during the first listen bar changes nothing
    env.t = 0.1; g.tick(); g.tap(env.t * 1000);
    expect(g.phase).not.toBe('out');
    play(g, env, g.pairs[0].listenStart + 0.5, true, t => t > g.pairs[0].listenStart + 0.3 && t < g.pairs[0].listenStart + 0.305);
    expect(g.phase).not.toBe('out');
    play(g, env, 40, true);
    expect(g.phase).not.toBe('out'); expect(g.pairsDone).toBeGreaterThanOrEqual(6);
    expect(g.pairs.every(p => p.counts.great + p.counts.good + p.counts.extra === 0)).toBe(true);
    // levels climb every two pairs
    expect(g.pairs.slice(0, 6).map(p => p.level)).toEqual([1, 1, 2, 2, 3, 3]);
    // a stray tap in a play bar, away from every note, ends the run
    let strayed = false;
    play(g, env, 80, true, () => { const c = g.current(); if (strayed || !c || env.t < c.playStart + 0.02 || !c.matcher.times.every(x => Math.abs(x - env.t) > 0.25)) return false; strayed = true; return true; });
    expect(g.phase).toBe('out'); expect(g.lastRun).toMatchObject({ mode: 'survival', endReason: 'extra' }); expect(env.stopped).toBeGreaterThan(0);
    expect(g.start()).toBe(false);   // locked out for 1.2 s
    env.t += 1.3; expect(g.canStart()).toBe(true);
  });
  it('Survival ends on a missed note', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'survival', grooveById('rock'), 1, seq(0.5), () => 0);
    g.start(); play(g, env, 30, false);
    expect(g.phase).toBe('out'); expect(g.lastRun!.endReason).toBe('miss'); expect(g.pairsDone).toBe(0);
  });
});

describe('Practice', () => {
  it('plays on until stopped at the chosen tempo, keeps a session score, and a stray tap does not end it', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'practice', grooveById('rock'), 1, seq(0.5, 0.2, 0.8), () => 0);
    g.practice = { bpm: 100, level: 3 };
    let rounds = 0; g.onRound = () => { rounds++; };
    g.start();
    let strayed = false;
    play(g, env, 40, true, () => { const c = g.current(); if (strayed || !c || env.t < c.playStart + 0.02 || !c.matcher.times.every(x => Math.abs(x - env.t) > 0.25)) return false; strayed = true; return true; });
    expect(g.phase).not.toBe('out'); expect(g.phase).not.toBe('scored');
    expect(rounds).toBeGreaterThanOrEqual(3); expect(g.session.rounds).toBe(rounds);
    expect(g.pairs.every(p => p.bpm === 100 && p.level === 3)).toBe(true);
    expect(g.pairs.length).toBeLessThan(8);   // finished bars are dropped
    expect(g.session.counts.extra).toBe(1); expect(g.sessionPct).toBeLessThan(100); expect(g.sessionPct).toBeGreaterThan(90);
    // changing the tempo applies to the bars scheduled from then on
    g.practice = { bpm: 60, level: 3 };
    play(g, env, env.t + 8, true);
    expect(g.pairs[g.pairs.length - 1].bpm).toBe(60);
    g.stop(); expect(g.phase).toBe('idle');
  });
});

describe('One pattern (memory)', () => {
  it('plays the pattern once, then repeats without it until the first mistake', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'memory', grooveById('rock'), 1, seq(0.5, 0.2, 0.8), () => 0);
    g.practice = { bpm: 90, level: 4 };
    g.start();
    play(g, env, 25, true);
    expect(g.phase).not.toBe('out'); expect(g.pairsDone).toBeGreaterThanOrEqual(4);
    const first = g.pairs.find(p => p.index === 0);
    expect(g.pairs.filter(p => p.index > 0).every(p => p.listenStart === p.playStart && !p.shown)).toBe(true);
    expect(new Set(g.pairs.map(p => p.notes.join(','))).size).toBe(1);
    expect(first === undefined || first.listenStart < first.playStart).toBe(true);
    // the pattern's notes are sounded only once
    expect(env.voices.filter(v => v === 'note').length).toBe(g.pairs[0].notes.length);
    // a stray tap in a bar ends it, and the result counts the repeats
    let strayed = false;
    play(g, env, env.t + 20, true, () => { const c = g.current(); if (strayed || !c || env.t < c.playStart + 0.02 || !c.matcher.times.every(x => Math.abs(x - env.t) > 0.25)) return false; strayed = true; return true; });
    expect(g.phase).toBe('out'); expect(g.lastRun).toMatchObject({ mode: 'memory', endReason: 'extra', level: 4, bpm: 90 });
    expect((g.lastRun as { repeats: number }).repeats).toBe(g.pairsDone);
  });
});

describe('Script (course drills)', () => {
  const bars = ['x---x---x---x---', 'x-------x---x---', '....x---x---x---'];
  function run(listen: boolean, stray = false, ghost?: string) {
    const { env, e } = fake(), g = new RhythmGame(e, 'script', grooveById('rock'), 1, Math.random, () => 0);
    g.script = { bars, listen, ghost }; g.practice = { bpm: 100, level: 1 };
    let got: unknown; g.onScript = r => { got = r; };
    expect(g.start()).toBe(true);
    let strayed = false;
    play(g, env, 60, true, () => { if (!stray || strayed) return false; const c = g.current(); if (!c || c.index !== 1 || env.t < c.playStart + 0.02 || !c.matcher.times.every(x => Math.abs(x - env.t) > 0.25)) return false; strayed = true; return true; });
    return { g, env, got };
  }
  it('plays each bar and scores 100 % for a perfect player, with or without a listen bar', () => {
    for (const listen of [true, false]) {
      const { g, env, got } = run(listen);
      expect(g.phase).toBe('scored'); expect(got).toMatchObject({ mode: 'script', pct: 100, bars: [100, 100, 100] });
      expect(g.pairs.length).toBe(3);
      expect(env.voices.filter(v => v === 'note').length).toBe(listen ? 4 + 3 + 3 : 0);
    }
  });
  it('a stray tap lowers that bar only; the drill still ends', () => {
    const { g, got } = run(true, true);
    expect(g.phase).toBe('scored'); expect((got as { bars: number[] }).bars[0]).toBe(100); expect((got as { bars: number[] }).bars[1]).toBeLessThan(100); expect((got as { bars: number[] }).bars[2]).toBe(100);
  });
  it('the ghost part sounds in both bars but is never scored', () => {
    const { env, got } = run(true, false, 'x...............');
    expect(env.voices.filter(v => v === 'ghost').length).toBe(3 * 2);
    expect((got as { pct: number }).pct).toBe(100);
  });
  it('does not start without a script', () => {
    const { e } = fake(); expect(new RhythmGame(e, 'script', grooveById('rock')).start()).toBe(false);
  });
});

describe('Script extras: inner clock, tempo change, two hands', () => {
  const Q = 'x---x---x---x---';
  function drive(g: RhythmGame, env: { t: number }, tap: (g: RhythmGame, t: number, p: NonNullable<RhythmGame['pairs'][number]>, k: number, lane: number) => number | null, until = 90) {
    const done = new Set<string>();
    for (let i = 0; i < 40000 && env.t < until && g.phase !== 'scored'; i++) {
      env.t += 0.005; g.tick();
      for (const p of g.pairs) for (const lane of [0, 1]) {
        const m = lane === 1 ? p.matcherB : p.matcher;
        m?.times.forEach((t, k) => { const key = `${p.index}/${lane}/${k}`; const at = tap(g, t, p, k, lane); if (at !== null && !done.has(key) && env.t >= at) { done.add(key); g.tap(at * 1000, lane); } });
      }
    }
  }
  it('inner clock: nothing sounds or shows from the silent bar on, and a late player shows a positive drift', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'script', grooveById('rock'), 1, Math.random, () => 0);
    g.script = { bars: Array(6).fill(Q), listen: false, silentFrom: 2 }; g.practice = { bpm: 100, level: 1 };
    let res: ScriptResult | undefined; g.onScript = r => { res = r; };
    g.start(); drive(g, env, (_g, t) => t + 0.04);
    expect(g.phase).toBe('scored');
    const silentStart = g.pairs[2].playStart - 0.001;
    const loud = env.voices.map((v, i) => [v, env.vt[i]] as const).filter(([v, t]) => t >= silentStart && ['kick', 'snare', 'hat', 'note', 'ghost', 'click', 'accent'].includes(v));
    expect(loud).toEqual([]);
    expect(g.pairs.slice(2).every(p => !p.shown && p.silent)).toBe(true);
    expect(res!.drift).toHaveLength(6); for (const d of res!.drift) expect(Math.abs(d - 40)).toBeLessThan(6);
    expect(res!.pct).toBeGreaterThan(50);
  });
  it('tempo change: each bar is faster, and following it scores 100 %', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'script', grooveById('rock'), 1, Math.random, () => 0);
    g.script = { bars: Array(5).fill(Q), listen: false, ramp: [60, 100] }; g.practice = { bpm: 999, level: 1 };
    let res: ScriptResult | undefined; g.onScript = r => { res = r; };
    g.start(); drive(g, env, (_g, t) => t);
    expect(g.pairs.map(p => p.bpm)).toEqual([60, 70, 80, 90, 100]);
    expect(g.pairs[1].barLen).toBeLessThan(g.pairs[0].barLen);
    expect(res!.pct).toBe(100);
  });
  it('two hands: both parts are heard as kick and snare, each is scored on its own lane, and a missing hand costs half', () => {
    const A = 'x-------x-------', B = '....x-------x---';
    const cases: [number[], number][] = [[[0, 1], 100], [[0], 50]];
    for (const [lanes, want] of cases) {
      const { env, e } = fake(), g = new RhythmGame(e, 'script', grooveById('rock'), 1, Math.random, () => 0);
      g.script = { bars: [A, A], lane2: [B, B], listen: true, backing: false }; g.practice = { bpm: 100, level: 1 };
      let res: ScriptResult | undefined; g.onScript = r => { res = r; };
      g.start(); drive(g, env, (_g, t, _p, _k, lane) => (lanes.includes(lane) ? t : null));
      expect(res!.pct, `lanes ${lanes}`).toBe(want);
      expect(env.voices.filter(v => v === 'kick').length).toBeGreaterThanOrEqual(2 * 2); expect(env.voices.filter(v => v === 'snare').length).toBeGreaterThanOrEqual(2 * 2);
    }
  });
  it('a tap on the wrong hand is not credited to the other lane', () => {
    const { env, e } = fake(), g = new RhythmGame(e, 'script', grooveById('rock'), 1, Math.random, () => 0);
    g.script = { bars: ['x---------------'], lane2: ['....x-----------'], listen: false, backing: false }; g.practice = { bpm: 100, level: 1 };
    let res: ScriptResult | undefined; g.onScript = r => { res = r; };
    g.start();
    // tap lane 0 at the time of lane 1's note, and lane 1 at the time of lane 0's note: nothing is in reach of the right lane
    drive(g, env, (_g, t, _p, _k, lane) => (lane === 0 ? t + 0.3 : t - 0.3), 20);
    expect(res!.pct).toBeLessThan(100);
  });
});

describe('Reflex engine', () => {
  function reflex(rngs: number[], level = 1) {
    const q: { at: number; fn: () => void; id: number }[] = []; let now = 0, id = 0; const log: Outcome[] = []; const r = seq(...rngs);
    const env: ReflexEnv = { now: () => now, setTimer: (fn, ms) => { q.push({ at: now + ms, fn, id: ++id }); return id; }, clearTimer: i => { const k = q.findIndex(x => x.id === i); if (k >= 0) q.splice(k, 1); }, signal: (_k, _l, cb) => cb(now), clearSignal: () => {}, feedback: o => log.push(o), rng: r };
    const g = new ReflexGame(env, level, 'see', () => 0);
    const run = (ms: number) => { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); if (!q.length || q[0].at > end) break; const n = q.shift()!; now = n.at; n.fn(); } now = end; };
    return { g, run, log, at: () => now };
  }
  it('scores a hit, a miss, a correct hold and a tap on stop; early taps restart the wait', () => {
    // rng: first value picks stop-or-go (>= chance -> go), second the wait
    const { g, run, log, at } = reflex([0.9, 0.0, 0.9, 0.0, 0.0, 0.0, 0.9, 0.0]);
    g.start(); run(800);                                    // go signal shown after 0.8 s
    expect(g.phase).toBe('signal'); run(250); g.tap(at()); // 250 ms reaction
    expect(g.lastOutcome).toBe('hit'); expect(g.points).toBe(50 + Math.round(100 * (1 - 250 / 700)));
    run(700);                                               // feedback ends, next trial waits (rng 0.9 -> go)
    run(800); expect(g.phase).toBe('signal'); run(700);     // no tap: miss
    expect(g.lastOutcome).toBe('miss');
    run(700);                                               // next: rng 0.0 -> stop signal
    run(800); expect(g.kind).toBe('stop'); run(700);
    expect(g.lastOutcome).toBe('hold'); expect(log.slice(0, 3)).toEqual(['hit', 'miss', 'hold']);
    run(700); g.tap(at());                                  // next trial is waiting: tap too early
    expect(g.early).toBe(1); expect(g.phase).toBe('wait');
  });
  it('a reaction under 100 ms is a guess', () => {
    const { g, run, at } = reflex([0.9, 0.0]); g.start(); run(800); run(50); g.tap(at()); expect(g.lastOutcome).toBe('guess');
  });
  it('finishes a block of 20 and reports every field', () => {
    const { g, run, at } = reflex([0.9, 0.0]); let b: unknown; g.onResult = x => { b = x; };
    g.start();
    for (let i = 0; i < 20; i++) { run(800); run(300); g.tap(at()); run(700); }
    expect(g.phase).toBe('summary');
    expect(b).toMatchObject({ mode: 'reflex', level: 1, cue: 'see', trials: 20, hits: 20, correctHolds: 0, misses: 0, tappedOnHold: 0, early: 0, guesses: 0, medianRtMs: 300, sdRtMs: 0, accuracyPct: 100 });
    expect(g.level).toBe(2);
  });
});
