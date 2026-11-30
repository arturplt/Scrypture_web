import { describe, expect, it } from 'vitest';
import { canon, isRight } from './check';
import { checkTapAnswer } from './testutil';
import { FACTS, SET_FACTS } from './facts';
import { generate, GENERAL, SCIENCE } from './generate';
import { ELEMENTS, PLANETS, UNITS } from './science';
import { next, startSession, submit } from './session';

describe('curated facts', () => {
  it('are well formed: distinct options, the right one never among the wrong ones', () => {
    const prompts = new Set<string>();
    for (const f of FACTS) {
      expect(prompts.has(f.q), f.q).toBe(false); prompts.add(f.q);
      expect(f.why.length).toBeGreaterThan(5); expect(f.lvl).toBeGreaterThanOrEqual(0); expect(f.lvl).toBeLessThanOrEqual(9);
      const w = f.wrong ?? [];
      expect(new Set(w.map(canon)).size, f.q).toBe(w.length);
      expect(w.map(canon), f.q).not.toContain(canon(f.a));
      for (const x of f.alt ?? []) expect(w.map(canon), `${f.q} / ${x}`).not.toContain(canon(x));
      if (/^\d+$/.test(f.a)) for (const x of w) expect(x, f.q).toMatch(/^\d+$/);
    }
  });
  it('sets have at least two answers and no alias pointing nowhere', () => {
    for (const f of SET_FACTS) {
      expect(f.valid.length, f.q).toBeGreaterThanOrEqual(2);
      expect(new Set(f.valid.map(canon)).size).toBe(f.valid.length);
      for (const d of Object.values(f.alt ?? {})) expect(f.valid, f.q).toContain(d);
    }
  });
  it('the periodic table rows are unique and look like symbols', () => {
    expect(new Set(ELEMENTS.map(e => e[0])).size).toBe(ELEMENTS.length); expect(new Set(ELEMENTS.map(e => e[1])).size).toBe(ELEMENTS.length); expect(new Set(ELEMENTS.map(e => e[2])).size).toBe(ELEMENTS.length);
    for (const [, sym] of ELEMENTS) expect(sym).toMatch(/^[A-Z][a-z]?$/);
    expect(ELEMENTS.find(e => e[2] === 'Gold')).toMatchObject({ 0: 79, 1: 'Au' }); expect(ELEMENTS.find(e => e[2] === 'Iron')![1]).toBe('Fe'); expect(PLANETS[2]).toBe('Earth'); expect(PLANETS).toHaveLength(8);
    expect(new Set(UNITS.map(u => u[1])).size).toBe(UNITS.length);
  });
  it('science and general questions are fair over many seeds', () => {
    for (const list of [SCIENCE, GENERAL]) for (let i = 0; i < 600; i++) {
      const q = generate(`f${i}`, i % 10, { templates: list }), a = q.answer;
      if (a.kind === 'choice') { expect(new Set(a.options).size).toBe(a.options.length); expect(a.options).toHaveLength(4); expect(isRight(a, String(a.correct))).toBe(true); }
      else if (a.kind === 'multi' || a.kind === 'order' || a.kind === 'match') checkTapAnswer(a);
      else if (a.kind === 'set') for (const v of a.valid) expect(isRight(a, a.show?.[v] ?? v), q.prompt).toBe(true);
      else if (a.kind === "number") expect(isRight(a, String(a.value))).toBe(true);
    }
  });
  it('typed answers take the usual spellings', () => {
    const q = { kind: 'set', valid: [canon('J. R. R. Tolkien')], alias: { [canon('Tolkien')]: canon('J. R. R. Tolkien') } } as const;
    expect(isRight({ ...q, valid: [...q.valid] }, 'j r r tolkien')).toBe(true); expect(isRight({ ...q, valid: [...q.valid], alias: { ...q.alias } }, 'TOLKIEN')).toBe(true);
  });
  it("Don't Match Bóbr can use the sets", () => {
    for (let i = 0; i < 60; i++) {
      const s = startSession('dont', `sc${i}`, 4, [...SCIENCE, ...GENERAL]), a = s.q!.answer;
      if (a.kind !== 'set') throw new Error('expected a set');
      expect(submit(s, a.show?.[s.bobrPick!] ?? s.bobrPick!).verdict).toBe('matched');
      let t = next(s); expect(t.q).toBeTruthy(); t = next(t);
    }
  });
});
