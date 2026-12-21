import { describe, expect, it } from 'vitest';
import { MEADOW_SPAN } from './penMeadow';
import { heightOf, HOP, jump, newParty, partyAt, RUN, stepParty, useCrate, WALK, walkTo, type Party } from './arthur';

const STILL = { dx: 0, dz: 0, run: false };
const run = (p: Party, seconds: number, steer = STILL, front = MEADOW_SPAN, stay = false) => { for (let i = 0; i < seconds * 60; i++) stepParty(p, 1 / 60, steer, front, stay); };
const at = () => newParty(1000, 60);

describe('Arthur in the pen', () => {
  it('walks to where he is sent, at his own pace, and stops there', () => {
    const p = at();
    walkTo(p, { x: 1000 + WALK, y: 60 });
    run(p, .5);
    expect(p.arthur.act).toBe('Walk');
    run(p, 1);
    expect(p.arthur).toMatchObject({ act: 'Idle', y: 60 });
    expect(p.arthur.x).toBeCloseTo(1000 + WALK, 1);
  });

  it('steers without an edge along the valley, but stays on the grass', () => {
    const p = at();
    run(p, 10, { dx: -1, dz: 0, run: true });
    expect(p.arthur.x).toBeLessThan(1000 - RUN * 9.5);
    run(p, 10, { dx: 0, dz: 1, run: true });
    expect(p.arthur.y).toBe(MEADOW_SPAN);
    run(p, 10, { dx: 0, dz: -1, run: true });
    expect(p.arthur.y).toBe(0);
  });

  it('steering takes over from where he was sent', () => {
    const p = at();
    walkTo(p, { x: 1300, y: 60 });
    run(p, .2, { dx: -1, dz: 0, run: false });
    expect(p.target).toBeNull();
  });

  it('fetches the crate, carries it and sets it down where he is told', () => {
    const p = at();
    useCrate(p);
    run(p, 6);
    expect(p.holding).toBe(true);
    expect(p.arthur.act).toBe('Hold');
    useCrate(p, { x: 900, y: 30 });
    run(p, .5);
    expect(p.arthur.act).toBe('Carry');
    run(p, 10);
    expect(p.holding).toBe(false);
    expect(Math.abs(p.crate.x - 900)).toBeLessThan(1);
    expect(Math.abs(p.crate.y - 30)).toBeLessThan(1);
  });

  it('can always reach the crate, at either edge of the grass and when the ground is cut short by the zoom', () => {
    for (const front of [0, 20, MEADOW_SPAN]) for (const y of [0, front]) {
      const p = newParty(1000, y, front);
      p.crate.y = y;
      useCrate(p);
      run(p, 6, STILL, front);
      expect(p.holding, `front ${front}, y ${y}`).toBe(true);
      useCrate(p);
      run(p, 6, STILL, front);
      expect(p.holding).toBe(false);
      expect(p.crate.y).toBeGreaterThanOrEqual(0);
      expect(p.crate.y).toBeLessThanOrEqual(front);
    }
  });

  it('brings everyone back onto the ground when it is cut short', () => {
    const p = newParty(1000, MEADOW_SPAN);
    walkTo(p, { x: 1200, y: MEADOW_SPAN });
    stepParty(p, 1 / 60, STILL, 25);
    for (const q of [p.arthur, p.bobr, p.crate, p.target!]) expect(q.y).toBeLessThanOrEqual(25);
  });

  it('jumps on the spot, bends his knees and is still where he was', () => {
    const p = at();
    let top = 0;
    const acts = new Set<string>();
    expect(jump(p)).toBe(true);
    expect(jump(p)).toBe(false);   // (not again in the air)
    for (let i = 0; i < 60; i++) { stepParty(p, 1 / 60, STILL); top = Math.max(top, heightOf(p)); acts.add(p.arthur.act); }
    expect(top).toBeGreaterThan(HOP * .95);
    expect([...acts]).toEqual(['Jump', 'Land', 'Idle']);
    expect(p.arthur).toMatchObject({ x: 1000, y: 60 });
    expect(heightOf(p)).toBe(0);
  });

  it('a running jump loses no ground, and he runs straight on', () => {
    const a = at(), b = at(), right = { dx: 1, dz: 0, run: true };
    run(a, .5, right); run(b, .5, right);
    jump(a);
    run(a, .7, right); run(b, .7, right);
    expect(a.arthur.x).toBeCloseTo(b.arthur.x, 6);
    expect(a.arthur.act).toBe('Run');
    expect(Math.abs(a.bobr.x - b.bobr.x)).toBeLessThan(1);   // (Bóbr does not fall behind for it)
  });

  it('does not jump with the crate, and lands before he bends for it', () => {
    const p = at();
    useCrate(p);
    while (Math.hypot(p.arthur.x - p.target!.x, p.arthur.y - p.target!.y) > 4) stepParty(p, 1 / 60, STILL);
    jump(p);
    for (let i = 0; i < 30; i++) { stepParty(p, 1 / 60, STILL); expect(p.busy && p.hop !== null).toBeFalsy(); }
    run(p, 2);
    expect(p.holding).toBe(true);
    expect(jump(p)).toBe(false);
  });

  it('Bóbr keeps up, stays while he talks, and catches up after', () => {
    const p = at(), gap = () => Math.hypot(p.arthur.x - p.bobr.x, 2 * (p.arthur.y - p.bobr.y));
    run(p, 6, { dx: 1, dz: 0, run: true });
    expect(gap()).toBeLessThan(140);
    const was = p.bobr.x;
    run(p, 3, { dx: 1, dz: 0, run: false }, MEADOW_SPAN, true);
    expect(p.bobr.x).toBe(was);
    run(p, 6);
    expect(gap()).toBeLessThan(80);
    expect(gap()).toBeGreaterThan(20);   // (beside him, not inside him)
  });

  it('knows who was tapped', () => {
    const p = at();
    expect(partyAt(p, { x: p.arthur.x, y: p.arthur.y - 24 })).toBe('arthur');
    expect(partyAt(p, { x: p.bobr.x, y: p.bobr.y - 10 })).toBe('bobr');
    expect(partyAt(p, { x: p.crate.x, y: p.crate.y - 7 })).toBe('crate');
    expect(partyAt(p, { x: p.arthur.x - 60, y: p.arthur.y })).toBeNull();
  });
});
