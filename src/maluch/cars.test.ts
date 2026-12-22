import { describe, expect, it } from 'vitest';
import { applesLeft, newGame, tick, type Controls, type Game } from './game';
import { newHill, tickHill } from './hill';
import { CARS, carCode, carDef, carOfCode, carPicture } from './cars';
import { LEVELS, type Level } from './levels';
import { buildCode, buildFrom, carFrom, specOf } from './spec';
import { DT, PX } from './tuning';

function drive(level: Level, cap: number, car: string, seconds = 90): Game {
  const g = newGame(level, specOf({}, car));
  for (let t = 0; t < seconds && g.status === 'riding'; t += DT) {
    const c = g.car, x = c.chassis.x, left = level.apples.filter((_, i) => !g.taken[i]);
    const want = (left[0] ?? level.flower)[0], dir = want > x ? 1 : -1;
    let brake = false, turn = false;
    if (dir !== c.dir && Math.abs(want - x) > 1.5) { if (Math.abs(c.chassis.vx) < 1) turn = true; else brake = true; }
    const upright = ((c.chassis.a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, lead = upright + c.chassis.w * 0.25, inLoop = (level.loops ?? []).some(l => x > l.x1 - 1 && x < l.x2 + 1);
    const input: Controls = { turn, gas: !brake && c.chassis.vx * (turn ? -c.dir : c.dir) < cap, brake, tilt: inLoop ? 0 : lead < -0.6 ? 1 : lead > 0.6 ? -1 : 0 };
    tick(g, input);
  }
  return g;
}

const FILES = Object.keys(import.meta.glob('/public/assets/maluch/**/*.png'));

describe('maluch cars', () => {
  it('the garage shows every car on two wheels, as far apart as when it drives', () => {
    for (const c of CARS) {
      const p = carPicture(c.id, 'gold_multispoke'), [[rear, y], [front]] = p.wheels, car = newGame(LEVELS[0], specOf({}, c.id)).car;
      for (const f of [p.body, p.wheel]) expect(FILES).toContain(`/public/assets/maluch/${f}.png`);
      expect(Math.abs(front - rear - (car.wheels[1].x - car.wheels[0].x) * PX), c.id).toBeLessThanOrEqual(1);
      expect(rear, c.id).toBeGreaterThan(0);
      expect(front + p.wheelSize, c.id).toBeLessThan(p.width);
      expect(y + p.wheelSize, c.id).toBeLessThanOrEqual(p.height);
    }
  });
  it('a build code carries the car; old codes mean the Maluch', () => {
    for (const c of CARS) expect(carOfCode(carCode(c.id)[0])).toBe(c.id);
    expect(carFrom(buildCode({ engine: 2 }, 'zuk'))).toBe('zuk');
    expect(carFrom('120000')).toBe('maluch');
    expect(buildFrom(buildCode({ engine: 2, cage: 1 }, 'syrena')).engine).toBe(2);
    expect(carDef('nope').id).toBe('maluch');
  });
  it('the Maluch keeps the tuned car', () => {
    const s = specOf({}, 'maluch');
    expect(s.torque).toBe(3.2); expect(s.geo.axle).toBeCloseTo(0.923);
  });
  it.each(CARS.filter(c => c.id !== 'maluch').map(c => [c.id] as const))('%s sits on its wheels and can be driven through level 1 and a hill', car => {
    const g = newGame(LEVELS[0], specOf({}, car));
    for (let i = 0; i < 240; i++) tick(g, { gas: false, brake: false, tilt: 0 });
    expect(g.status).toBe('riding');
    const tries: string[] = [];
    let ok = false;
    for (let cap = 14; cap >= 5 && !ok; cap -= 0.5) { const r = drive(LEVELS[0], cap, car); ok = r.status === 'won'; if (!ok) tries.push(`${cap}: ${r.status} ${applesLeft(r)}`); }
    expect(ok, tries.join('\n')).toBe(true);
    const h = newHill('a', specOf({}, car));
    for (let t = 0; t < 120 && h.status === 'riding' && h.far < 200; t += DT) { const c = h.car, lead = c.chassis.a + c.chassis.w * 0.25; tickHill(h, { gas: c.chassis.vx < 12, brake: false, tilt: lead < -0.6 ? 1 : lead > 0.6 ? -1 : 0 }); }
    expect(h.far).toBeGreaterThan(100);
  });
});
