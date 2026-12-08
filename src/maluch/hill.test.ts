import { describe, expect, it } from 'vitest';
import type { Controls } from './game';
import { newHill, steepness, tickHill, type Hill } from './hill';
import { DT } from './tuning';

function drive(seed: string, cap: number, metres: number): Hill {
  const g = newHill(seed);
  for (let t = 0; t < 300 && g.status === 'riding' && g.far < metres; t += DT) {
    const c = g.car, lead = c.chassis.a + c.chassis.w * 0.25;
    const input: Controls = { gas: c.chassis.vx < cap, brake: false, tilt: lead < -0.6 ? 1 : lead > 0.6 ? -1 : 0 };
    tickHill(g, input);
  }
  return g;
}
const idle: Controls = { gas: false, brake: false, tilt: 0 };

describe('maluch hill mode', () => {
  it('makes the same road from the same seed', () => {
    const a = drive('x', 10, 200), b = drive('x', 10, 200);
    expect(a.level.ground).toEqual(b.level.ground);
    expect(newHill('y').level.ground).not.toEqual(newHill('x').level.ground);
  });
  it('gets steeper the further it goes', () => {
    expect([0, 300, 600, 2000].map(steepness)).toEqual([18, 27, 36, 44]);
  });
  it('runs out of fuel standing still', () => {
    const g = newHill('idle');
    for (let t = 0; t < 100; t += DT) { g.slide = -1000; tickHill(g, idle); }
    expect(g.status).toBe('empty');
  });
  it('is caught by the snow when it dawdles', () => {
    const g = newHill('idle');
    for (let t = 0; t < 30; t += DT) tickHill(g, idle);
    expect(g.status).toBe('caught');
    expect(g.ticks * DT).toBeGreaterThan(10);
  });
  it.each(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'])('seed %s can be driven 600 m on its cans', seed => {
    const tries: string[] = [];
    for (let cap = 14; cap >= 7; cap -= 0.5) {
      const g = drive(seed, cap, 600);
      if (g.far >= 600) return;
      tries.push(`${cap}: ${g.status} at ${g.far.toFixed(1)} m, fuel ${g.fuel.toFixed(2)}`);
    }
    throw new Error(tries.join('\n'));
  });
});
