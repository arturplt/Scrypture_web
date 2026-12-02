import { describe, expect, it } from 'vitest';
import { RHYTHM_COURSE, RHYTHM_UNITS, PASS_PCT, checkOpen, lessonsRead, rhythmUnitById, unitOpen, unitPassed, type Drill } from './course';
import { barProblem } from './bars';
import { grooveById, GROOVES } from './patterns';
import { layoutBar, coveredSteps } from './notation';
import { RhythmGame, type Env, type Voice } from './engine';
import { PASS_PCT as LEARN_PASS } from '../quiz/lore/curriculum';
import { mathUnitsPassed, unitsPassed, rhythmUnitsPassed } from '../domain/quizsave';

function drillBars(u: (typeof RHYTHM_COURSE)[number]) {
  const out: { where: string; bar: string; groove: string }[] = [];
  u.check.bars.forEach((b, i) => out.push({ where: `${u.id} check ${i}`, bar: b, groove: u.groove }));
  u.cards.forEach(c => {
    if (c.hear) out.push({ where: `${u.id} ${c.name} hear`, bar: c.hear, groove: c.groove ?? u.groove });
    c.try?.bars.forEach((b, i) => out.push({ where: `${u.id} ${c.name} try ${i}`, bar: b, groove: c.groove ?? u.groove }));
  });
  return out;
}

/** a scripted player that taps every note at its exact time */
function perfect(groove: string, bpm: number, d: Drill): number {
  const st = { t: 0 }; const voices: Voice[] = [];
  const env: Env = { now: () => st.t, heard: () => st.t, tapToAudio: ms => ms / 1000, voice: v => { voices.push(v); }, stopAll: () => {} };
  const g = new RhythmGame(env, 'script', grooveById(groove), 1, Math.random, () => 0);
  g.script = { bars: d.bars, listen: d.listen, ghost: d.ghost, backing: d.backing }; g.practice = { bpm, level: 1 };
  let pct = -1; g.onScript = r => { pct = r.pct; };
  g.start();
  const done = new Set<number>();
  for (let i = 0; i < 40000 && g.phase !== 'scored'; i++) {
    st.t += 0.005; g.tick();
    for (const p of g.pairs) p.matcher.times.forEach((t, k) => { const key = p.index * 1000 + k; if (!done.has(key) && st.t >= t) { done.add(key); g.tap(t * 1000); } });
  }
  return pct;
}

describe('rhythm course', () => {
  it('has 12 units with unique rh- ids, a real groove each, and sensible text', () => {
    expect(RHYTHM_COURSE).toHaveLength(RHYTHM_UNITS);
    expect(new Set(RHYTHM_COURSE.map(u => u.id)).size).toBe(RHYTHM_UNITS);
    expect(PASS_PCT).toBe(LEARN_PASS);
    for (const u of RHYTHM_COURSE) {
      expect(u.id).toMatch(/^rh-[a-z]+$/); expect(rhythmUnitById(u.id)).toBe(u);
      expect(GROOVES.some(g => g.id === u.groove), u.id).toBe(true);
      expect(u.intro.length).toBeGreaterThan(80); expect(u.cards.length).toBeGreaterThanOrEqual(3);
      expect(u.lessons.flat()).toEqual(u.cards); for (const l of u.lessons) { expect(l.length).toBeGreaterThanOrEqual(1); expect(l.length).toBeLessThanOrEqual(4); }
      for (const c of u.cards) {
        for (const s of [c.name, c.def, c.ex ?? '', c.tip ?? '']) expect(s, `${u.id} ${c.name}`).toMatch(/^[\x20-\x7e]*$/);
        expect(c.def.length).toBeLessThanOrEqual(260); expect((c.ex ?? '').length).toBeLessThanOrEqual(160); expect((c.tip ?? '').length).toBeLessThanOrEqual(160);
        if (c.groove) expect(GROOVES.some(g => g.id === c.groove)).toBe(true);
      }
      expect(u.check.bars.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('every bar is well formed for its groove', () => {
    for (const u of RHYTHM_COURSE) for (const b of drillBars(u)) expect(barProblem(b.bar, grooveById(b.groove).steps), b.where).toBe('');
    for (const u of RHYTHM_COURSE) for (const d of [u.check, ...u.cards.flatMap(c => (c.try ? [c.try] : []))]) {
      const steps = u.check.bars[0].length;
      if (Array.isArray(d.ghost)) expect(d.ghost.length).toBe(d.bars.length);
      void steps;
    }
  });
  it('every bar that can be written out is covered end to end', () => {
    for (const u of RHYTHM_COURSE) for (const b of drillBars(u)) {
      const g = grooveById(b.groove), nb = layoutBar(b.bar, g);
      if (g.sig === 'shared cycle' || g.steps === 14) expect(nb, b.where).toBeNull();
      else { expect(nb, b.where).not.toBeNull(); expect(coveredSteps(nb!), b.where).toBe(g.steps); }
    }
  });
  it('a perfect player passes every Check and every try drill with 100 %', () => {
    for (const u of RHYTHM_COURSE) {
      expect(perfect(u.groove, u.bpm, u.check), `${u.id} check`).toBe(100);
      for (const c of u.cards) if (c.try) expect(perfect(c.groove ?? u.groove, u.bpm, c.try), `${u.id} ${c.name}`).toBe(100);
    }
  });
  it('units unlock in order and the Check opens after the lessons', () => {
    const [a, b] = RHYTHM_COURSE;
    expect(unitOpen({}, 0)).toBe(true); expect(unitOpen({}, 1)).toBe(false);
    expect(unitOpen({ [a.id]: [a.lessons.length, PASS_PCT - 1] }, 1)).toBe(false);
    expect(unitOpen({ [a.id]: [a.lessons.length, PASS_PCT] }, 1)).toBe(true);
    expect(unitPassed({ [b.id]: [0, 100] }, b.id)).toBe(true);
    expect(checkOpen({}, a)).toBe(false); expect(checkOpen({ [a.id]: [a.lessons.length, 0] }, a)).toBe(true);
    expect(lessonsRead({ [a.id]: [99, 0] }, a)).toBe(a.lessons.length);
  });
  it('rhythm units are not counted as Thinking or Math units', () => {
    const course = { 'rh-beat': [2, 100] as [number, number], 'rh-values': [2, 90] as [number, number], 'ma-add': [2, 100] as [number, number], 'fallacy-a': [2, 100] as [number, number] };
    expect(unitsPassed({ course })).toBe(1); expect(mathUnitsPassed({ course })).toBe(1); expect(rhythmUnitsPassed({ course })).toBe(2);
  });
});
