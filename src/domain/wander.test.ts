import { describe, expect, it } from 'vitest';
import { ACT_TIME, newWalker, REACH, REST_ACTS, restAfterWalk, stepWalker, type Act } from './wander';
import { ACTIVE_EMOTIONS } from './emoticons';

describe('Bóbr wandering', () => {
  it('walks to an item lying on the ground and picks it up', () => {
    const w = newWalker(), items = [0.4];
    let got = -1;
    for (let i = 0; i < 20 * 60 && got < 0; i++) got = stepWalker(w, 0.05, items, () => 0.1);   // rnd 0.1: always heads for the nearest item
    expect(got).toBe(0);
    expect(Math.abs(items[0] - w.pos)).toBeLessThanOrEqual(REACH + 0.01);
    expect(w.act).toBe('pick');
  });
  it('stops and looks around when nothing calls him', () => {
    const w = newWalker(), seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) { stepWalker(w, 1 / 60, []); seen.add(w.act); }
    expect(seen.has('walk') && seen.has('idle') && seen.has('look')).toBe(true);
  });
  it('celebrates after picking something up', () => {
    const w = newWalker(); w.act = 'pick'; w.t = 0.01;
    stepWalker(w, 0.05, [], () => 0.5);
    expect(w.act).toBe('celebrate');
  });
  it('can reach every rest act, and each has a time', () => {
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const seen = new Set<Act>();
    for (const mood of [undefined, ...ACTIVE_EMOTIONS]) for (let i = 0; i < 400; i++) seen.add(restAfterWalk(mood, rnd));
    for (const a of REST_ACTS) { expect(seen.has(a)).toBe(true); expect(ACT_TIME[a][0]).toBeGreaterThan(0); }
  });
  it('lets his mood sway what he does', () => {
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = (mood: Parameters<typeof restAfterWalk>[0], act: Act) => Array.from({ length: 600 }, () => restAfterWalk(mood, rnd)).filter(a => a === act).length;
    expect(count('EXCITED', 'hop')).toBeGreaterThan(count('NEUTRAL', 'hop') * 2);
    expect(count('SAD', 'sulk')).toBeGreaterThan(count('HAPPY', 'sulk'));
    expect(count('NEUTRAL', 'shiver')).toBe(0);
  });
  it('walks through every act in a long time', () => {
    let seed = 9;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w = newWalker(), seen = new Set<string>();
    for (let i = 0; i < 60 * 600; i++) { stepWalker(w, 1 / 60, [], rnd, i % 2 ? 'SAD' : 'EXCITED'); seen.add(w.act); }
    for (const a of REST_ACTS) expect(seen.has(a)).toBe(true);
  });
});
