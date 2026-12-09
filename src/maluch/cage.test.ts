import { describe, expect, it } from 'vitest';
import { newCar, ON_BACK, step, type Segment } from './physics';
import { buildCode, buildFrom, specOf } from './spec';
import { DT } from './tuning';

const flat: Segment[] = [[-50, 0, 50, 0]];
const idle = { gas: false, brake: false, tilt: 0 as const };
/** A car dropped on its roof. */
function upturned(cage: number) {
  const c = newCar(0, -1.2, 1, specOf({ cage }));
  for (const b of [c.chassis, ...c.wheels]) b.y = 2 * c.chassis.y - b.y;
  c.chassis.a = Math.PI;
  const [l, r] = c.wheels; [l.x, r.x] = [r.x, l.x];
  return c;
}
const run = (c: ReturnType<typeof newCar>, secs: number) => { for (let t = 0; t < secs; t += DT) step(c, idle, flat); };

describe('maluch roll cage', () => {
  it('without it, a roof landing crashes at once', () => {
    const c = upturned(0); run(c, 1);
    expect(c.crashed).toBe(true);
  });
  it('with it, only lying on its back for a while ends it', () => {
    const c = upturned(1); run(c, ON_BACK - 0.5);
    expect(c.crashed).toBe(false);
    expect(c.down).toBeGreaterThan(1);
    run(c, 1.5);
    expect(c.crashed).toBe(true);
  });
  it('saves once a run for each tier', () => {
    for (const tier of [1, 3]) {
      const c = upturned(tier);
      let hits = 0;
      while (!c.crashed && hits < 5) {
        run(c, 0.8); hits++;
        if (c.crashed) break;
        Object.assign(c, { ...upturned(0), spec: c.spec, cages: c.cages, saving: false });   // back up, then over again
      }
      expect(hits).toBe(tier + 1);
    }
  });
  it('is part of a recorded build, and old builds have none', () => {
    expect(buildFrom(buildCode({ cage: 1 })).cage).toBe(1);
    expect(buildFrom('33333').cage).toBe(0);
  });
});
