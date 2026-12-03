import { describe, expect, it } from 'vitest';
import { ACT_TIME, BEG_DEPTH, PICK_DEPTH, newWalker, REACH, REST_ACTS, restAfterWalk, stepWalker, type Act } from './wander';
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
    let a = 21;
    const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // (seeded, so it never depends on luck)
    const w = newWalker(), seen = new Set<string>();
    for (let i = 0; i < 60 * 120; i++) { stepWalker(w, 1 / 60, [], rnd); seen.add(w.act); }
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
  it('a hungry Bóbr comes to the front of the meadow and stays there asking until he is fed', () => {
    let seed = 17;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w = newWalker(), seen = new Set<string>();
    for (let i = 0; i < 60 * 30; i++) { stepWalker(w, 1 / 60, [], rnd, 'HUNGRY'); seen.add(w.act); }
    expect(w.depth).toBeGreaterThanOrEqual(BEG_DEPTH);
    expect(w.act).toBe('beg');
    const pos = w.pos;
    for (let i = 0; i < 60 * 10; i++) stepWalker(w, 1 / 60, [], rnd, 'HUNGRY');
    expect(w.pos).toBe(pos);   // he stands and asks: he does not wander off
    for (let i = 0; i < 60 * 30; i++) stepWalker(w, 1 / 60, [], rnd, 'HAPPY');   // fed: he wanders again
    expect(w.act === 'beg').toBe(false);
  });
  it('a Bóbr who is not hungry never begs', () => {
    let seed = 4;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w = newWalker();
    for (let i = 0; i < 60 * 120; i++) { stepWalker(w, 1 / 60, [], rnd, i % 2 ? 'SAD' : 'EXCITED'); expect(w.act).not.toBe('beg'); }
  });
  it('only picks an item up on its own layer: walking across it on another layer does nothing', () => {
    const w = newWalker(); w.act = 'walk'; w.dir = 1; w.t = 5; w.pos = 0.3; w.depth = 0.9; w.depthTo = 0.9;
    let got = -1;
    for (let i = 0; i < 60 * 2 && got < 0; i++) got = stepWalker(w, 1 / 60, [{ x: 0.4, depth: 0.5 }], () => 0.99);
    expect(got).toBe(-1);
  });
  it('goes to the item\'s layer and picks it up there, and only there', () => {
    const w = newWalker(); w.act = 'idle'; w.t = 0; w.depth = 0.9; w.depthTo = 0.9;
    let got = -1;
    for (let i = 0; i < 60 * 20 && got < 0; i++) got = stepWalker(w, 1 / 60, [{ x: 0.4, depth: 0.5 }], () => 0.1);   // rnd 0.1: he goes for it
    expect(got).toBe(0);
    expect(Math.abs(w.depth - 0.5)).toBeLessThanOrEqual(PICK_DEPTH);
    expect(Math.abs(w.pos - 0.4)).toBeLessThanOrEqual(REACH + 0.01);
  });
  it('waits above the item he is going to until he is on its layer, instead of walking past it', () => {
    const w = newWalker(); w.act = 'walk'; w.dir = 1; w.t = 9; w.pos = 0.4; w.depth = 0.9; w.depthTo = 0.5; w.goal = { x: 0.4, depth: 0.5 };
    const x0 = w.pos;
    for (let i = 0; i < 30; i++) stepWalker(w, 1 / 60, [{ x: 0.4, depth: 0.5 }], () => 0.99);
    expect(w.pos).toBe(x0);
  });
  it('a hungry Bóbr with nothing to be fed does not beg: he goes about the meadow and collects what lies there', () => {
    const w = newWalker(); w.act = 'idle'; w.t = 0;
    let got = -1;
    for (let i = 0; i < 60 * 30 && got < 0; i++) got = stepWalker(w, 1 / 60, [{ x: 0.4, depth: 0.3 }], () => 0.1, 'HUNGRY', false);
    expect(got).toBe(0);
    const v = newWalker();
    for (let i = 0; i < 60 * 30; i++) stepWalker(v, 1 / 60, [], () => 0.5, 'HUNGRY', false);
    expect(v.act).not.toBe('beg');
  });
});
