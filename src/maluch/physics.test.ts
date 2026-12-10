import { describe, expect, it } from 'vitest';
import { newCar, step, turn, type Car, type Input, type Segment } from './physics';
import { LEVELS } from './levels';
import { AXLE_Y, DT, WHEEL_R } from './tuning';

const idle: Input = { gas: false, brake: false, tilt: 0 };
const gas: Input = { ...idle, gas: true };
const flat: Segment[] = [[-100, 0, 400, 0]];
const REST = -(AXLE_Y + WHEEL_R);
const run = (c: Car, seconds: number, input: Input, ground: readonly Segment[], each?: () => void) => { for (let t = 0; t < seconds; t += DT) { step(c, input, ground); each?.(); } };
const upright = (c: Car) => Math.cos(c.chassis.a) > 0.7;

describe('maluch physics', () => {
  it('settles and stays still', () => {
    const c = newCar(0, REST - 0.1);
    run(c, 3, idle, flat);
    expect(c.crashed).toBe(false);
    expect(c.chassis.y).toBeCloseTo(REST, 1);
    expect(Math.hypot(c.chassis.vx, c.chassis.vy)).toBeLessThan(0.02);
  });
  it('drives the way it faces, without flipping on the flat', () => {
    const c = newCar(0, REST);
    run(c, 4, gas, flat, () => expect(upright(c)).toBe(true));
    expect(c.chassis.x).toBeGreaterThan(20);
    turn(c); run(c, 10, gas, flat);
    expect(c.chassis.vx).toBeLessThan(-5);
    expect(c.crashed).toBe(false);
  });
  it('brakes to a stop', () => {
    const c = newCar(0, REST);
    run(c, 2, gas, flat); run(c, 3, { ...idle, brake: true }, flat);
    expect(Math.abs(c.chassis.vx)).toBeLessThan(0.1);
    expect(c.crashed).toBe(false);
  });
  it('climbs 35 degrees with a run-up', () => {
    const rise = 6 * Math.tan(35 * Math.PI / 180);
    const hill: Segment[] = [[-20, 0, 12, 0], [12, 0, 18, -rise], [18, -rise, 80, -rise]];
    const c = newCar(0, REST);
    for (let t = 0; t < 8 && c.chassis.x < 20; t += DT) step(c, gas, hill);
    expect(c.chassis.x).toBeGreaterThanOrEqual(20);
    expect(c.crashed).toBe(false);
  });
  it('lands a 3 m drop on its wheels', () => {
    const c = newCar(0, REST - 3);
    let bounce = 0, landed = false;
    run(c, 3, idle, flat, () => { if (c.chassis.y > REST - 0.1) landed = true; if (landed) bounce = Math.max(bounce, REST - c.chassis.y); });
    expect(c.crashed).toBe(false);
    expect(upright(c)).toBe(true);
    expect(bounce).toBeLessThan(0.5);
  });
  it('can be turned in the air by leaning', () => {
    const c = newCar(0, -100);
    run(c, 1, { ...idle, tilt: -1 }, flat);
    expect(c.chassis.a).toBeLessThan(-2);
    expect(c.wheels[0].x).toBeCloseTo(c.chassis.x - 0.92 * Math.cos(c.chassis.a) - 0.32 * Math.sin(c.chassis.a), 0);
  });
  it('crashes on its roof', () => {
    const c = newCar(0, -2);
    c.chassis.a = Math.PI;
    for (const w of c.wheels) w.y = -2.32;
    c.wheels[0].x = 0.92; c.wheels[1].x = -0.92;
    run(c, 2, idle, flat);
    expect(c.crashed).toBe(true);
  });
  it('stays above the ground at full speed on every level', () => {
    for (const level of LEVELS) {
      const c = newCar(level.start[0], level.start[1]), floor = Math.max(...level.ground.map(p => p[1]));
      let lowest = -Infinity;
      run(c, 20, gas, [...level.segments, ...(level.loops ?? []).flatMap(l => l.segs.map(q => q.s))], () => { for (const w of c.wheels) lowest = Math.max(lowest, w.y); });
      expect(lowest, level.name).toBeLessThan(floor);
    }
  });
});
