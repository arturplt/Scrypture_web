import { describe, expect, it } from 'vitest';
import { newCar, step, turn, type Input, type Segment } from './physics';
import { newTrickWatch, watchTricks, type Trick } from './tricks';
import { DT } from './tuning';

const flat: Segment[] = [[-200, 0, 200, 0]];
const idle: Input = { gas: false, brake: false, tilt: 0 };
/** Drop a car from `height`, spinning at `spin` until it has gone once round. */
function drop(height: number, spin = 0): { tricks: Trick[]; crashed: boolean } {
  const c = newCar(0, -height), w = newTrickWatch(c), tricks: Trick[] = [];
  for (const b of [c.chassis, ...c.wheels]) { b.vx = -spin * (b.y - c.chassis.y); b.vy = spin * (b.x - c.chassis.x); }
  c.chassis.w = spin;
  let stopped = false;
  for (let t = 0; t < 5; t += DT) {
    if (spin && !stopped && Math.abs(c.chassis.a) >= 2 * Math.PI - 0.15) {
      stopped = true;
      for (const b of [c.chassis, ...c.wheels]) { b.vx += spin * (b.y - c.chassis.y); b.vy -= spin * (b.x - c.chassis.x); }
      c.chassis.w = 0;
    }
    step(c, idle, flat);
    tricks.push(...watchTricks(w, c));
  }
  return { tricks, crashed: c.crashed };
}

describe('maluch tricks', () => {
  it('pays air time only for long falls', () => {
    expect(drop(1.5).tricks).toEqual([]);
    const high = drop(7);
    expect(high.crashed).toBe(false);
    expect(high.tricks.map(t => t.kind)).toEqual(['air']);
  });
  it('pays a flip that is landed', () => {
    const { tricks, crashed } = drop(9, -7);
    expect(crashed).toBe(false);
    expect(tricks.find(t => t.kind === 'backflip')).toMatchObject({ n: 1, coins: 20 });
  });
  it('pays a turn in mid-air and builds a combo that lapses', () => {
    const c = newCar(0, -7), w = newTrickWatch(c), tricks: Trick[] = [];
    for (let t = 0; t < 4; t += DT) { if (tricks.length === 0 && Math.abs(t - 0.2) < DT / 2) turn(c); step(c, idle, flat); tricks.push(...watchTricks(w, c)); }
    expect(tricks).toMatchObject([{ kind: 'air' }, { kind: 'turn', n: 1, coins: 20, combo: 2 }]);
    expect(w.combo).toBe(2);
    for (let t = 0; t < 5; t += DT) { step(c, idle, flat); watchTricks(w, c); }
    expect(w.combo).toBe(0);
  });
  it('pays nothing for a landing on the roof', () => {
    const c = newCar(0, -7), w = newTrickWatch(c), tricks: Trick[] = [];
    for (let t = 0; t < 4; t += DT) { step(c, { ...idle, tilt: t < 0.3 ? 1 : 0 }, flat); tricks.push(...watchTricks(w, c)); }
    expect(c.crashed).toBe(true);
    expect(tricks).toEqual([]);
  });
});
