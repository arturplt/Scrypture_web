import { describe, expect, it } from 'vitest';
import { nextPose, poseKey, standsIn, type PoseAsk } from './poseMaker';

const ask = (kind: PoseAsk['kind'], f: number, frames = 4): PoseAsk => ({ kind, act: 'Walk', rot: 3, f, frames });
describe('poses drawn ahead', () => {
  it('takes what is wanted now first, then what comes next of either of them, and stops when all is there', () => {
    const there = new Set<string>(), want = new Map([['bobr', ask('bobr', 2)]]), ahead = new Map([['arthur', ask('arthur', 3)], ['bobr', ask('bobr', 2)]]), order: string[] = [];
    for (let i = 0; i < 20; i++) {
      const a = nextPose(want, ahead, (k) => there.has(k));
      if (!a) break;
      order.push(a.kind[0] + a.f);
      there.add(poseKey(a.kind, a.act, a.rot, a.f));
    }
    expect(order).toEqual(['b2', 'a0', 'b3', 'a1', 'b0', 'a2', 'b1']);   // (a3 is the one on show)
  });
  it('never shows a pose with two in it, or with the crate, for one without', () => {
    expect(standsIn('Walk', 'Run')).toBe(true);
    expect(standsIn('Carry', 'Carry')).toBe(true);
    for (const [a, b] of [['Idle', 'Lift'], ['Hold', 'Idle'], ['Idle', 'Hug Bóbr'], ['Walk', 'Fish']]) expect(standsIn(a, b)).toBe(false);
  });
});
