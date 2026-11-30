import { describe, expect, it } from 'vitest';
import { canon, isRight } from './check';
import { FALLACIES, FALLACY_TEMPLATES } from './fallacies';
import { generate } from './generate';
import { checkTapAnswer } from './testutil';

describe('fallacies', () => {
  it('are well formed: distinct names, definitions and examples; no example names its fallacy', () => {
    expect(FALLACIES.length).toBeGreaterThanOrEqual(25);
    const names = new Set<string>(), defs = new Set<string>(), exs = new Set<string>(), keys = new Set<string>();
    for (const f of FALLACIES) {
      expect(names.has(f.name), f.name).toBe(false); names.add(f.name); expect(defs.has(f.def)).toBe(false); defs.add(f.def); expect(exs.has(f.ex)).toBe(false); exs.add(f.ex);
      expect(f.def.length).toBeGreaterThan(20); expect(f.def.length).toBeLessThanOrEqual(90); expect(f.ex.length).toBeGreaterThan(20); expect(f.lvl).toBeGreaterThanOrEqual(0); expect(f.lvl).toBeLessThanOrEqual(9);
      for (const n of [f.name, ...(f.alt ?? [])]) { const k = canon(n); expect(keys.has(k), `${n} is used twice`).toBe(false); keys.add(k); }
      for (const n of [f.name, ...(f.alt ?? [])]) if (n.length > 6) expect(canon(f.ex).includes(canon(n)), `${f.name}: the example contains "${n}"`).toBe(false);
    }
  });
  it('questions are fair: one right answer, distinct options, aliases accepted', () => {
    for (const t of FALLACY_TEMPLATES) {
      let made = 0;
      for (let i = 0; i < 400; i++) {
        const m = t.make((() => { let s = i * 104729 + 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(), i % 10);
        if (!m) continue;
        made++; const a = m.answer;
        if (a.kind === 'choice') { expect(new Set(a.options).size).toBe(4); expect(isRight(a, String(a.correct))).toBe(true); }
        else if (a.kind === 'set') { expect(a.valid).toHaveLength(1); expect(isRight(a, a.show![a.valid[0]])).toBe(true); for (const k of Object.keys(a.alias ?? {})) expect(isRight(a, k)).toBe(true); expect(isRight(a, 'zzz')).toBe(false); }
        else checkTapAnswer(a);
      }
      expect(made, t.id).toBeGreaterThan(200);
    }
  });
  it('the typed ones take the usual other names', () => {
    const q = generate('alias', 6, { templates: FALLACY_TEMPLATES.filter(t => t.id === 'fal.example') });
    expect(q.answer.kind).toBe('set');
    const fal = FALLACIES.find(f => f.name === 'False dilemma')!, a = { kind: 'set' as const, valid: [canon(fal.name)], alias: Object.fromEntries((fal.alt ?? []).map(x => [canon(x), canon(fal.name)])) };
    for (const n of ['false dichotomy', 'False Dilemma', 'either or fallacy']) expect(isRight(a, n)).toBe(true);
  });
  it('the example answer matches the example (checked by hand for a few)', () => {
    const by = (n: string) => FALLACIES.find(f => f.name === n)!;
    expect(by('Gambler\'s fallacy').ex).toContain('coin'); expect(by('Sunk cost').def).toContain('already spent'); expect(by('Fallacy of composition').def).toContain('parts');
  });
});
