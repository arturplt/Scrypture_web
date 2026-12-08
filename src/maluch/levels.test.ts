import { describe, expect, it } from 'vitest';
import { applesLeft, millis, newGame, tick, type Controls, type Game } from './game';
import { LEVELS, type Level } from './levels';
import { pack, newGhost, tickGhost, unpack } from './replay';
import { specOf, type Spec } from './spec';
import { DT } from './tuning';

/** A simple driver: go for the nearest apple (then the flower) at up to `cap` m/s, turning round when it is behind, leaning to stay level. */
function drive(level: Level, cap: number, seconds = 90, spec?: Spec): Game {
  const g = newGame(level, spec);
  for (let t = 0; t < seconds && g.status === 'riding'; t += DT) {
    const c = g.car, x = c.chassis.x;
    const left = level.apples.filter((_, i) => !g.taken[i]).sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x));
    const want = (left[0] ?? level.flower)[0], dir = want > x ? 1 : -1;
    let brake = false, turn = false;
    if (dir !== c.dir && Math.abs(want - x) > 1.5) { if (Math.abs(c.chassis.vx) < 1) turn = true; else brake = true; }
    const lead = c.chassis.a + c.chassis.w * 0.25;
    const input: Controls = { turn, gas: !brake && c.chassis.vx * (turn ? -c.dir : c.dir) < cap, brake, tilt: lead < -0.6 ? 1 : lead > 0.6 ? -1 : 0 };
    tick(g, input);
  }
  return g;
}

describe('maluch levels', () => {
  it('there are ten, each with apples clear of the spikes', () => {
    expect(LEVELS).toHaveLength(10);
    for (const l of LEVELS) {
      expect(l.apples.length, l.name).toBeGreaterThan(0);
      for (const a of [...l.apples, l.flower, l.start]) for (const s of l.spikes) expect(Math.hypot(a[0] - s[0], a[1] - s[1]), l.name).toBeGreaterThan(0.8);
    }
  });
  it.each(LEVELS.map((l, i) => [i + 1, l.name, l] as const))('level %i, %s, can be finished', (_, __, level) => {
    const tries: string[] = [];
    for (let cap = 14; cap >= 5; cap -= 0.5) {
      const g = drive(level, cap);
      if (g.status === 'won') return;
      tries.push(`${cap}: ${g.status} at x=${g.car.chassis.x.toFixed(1)}, ${applesLeft(g)} apples left`);
    }
    throw new Error(tries.join('\n'));
  });
  it('a recorded run replays to the same finish, turns and all', () => {
    const level = LEVELS[4];
    let won: Game | undefined;
    for (let cap = 14; !won && cap >= 5; cap -= 0.5) { const g = drive(level, cap); if (g.status === 'won') won = g; }
    expect(won!.log.some(c => c.turn)).toBe(true);
    const saved = { ms: millis(won!), run: pack(won!.log) };
    expect(unpack(saved.run)).toHaveLength(won!.ticks);
    const ghost = newGhost(level, saved)!;
    for (let i = 0; i < won!.ticks + 10; i++) tickGhost(ghost);
    expect(ghost.game.status).toBe('won');
    expect(ghost.game.car).toEqual(won!.car);
    expect(newGhost(LEVELS[0], saved)).toBeNull();
    expect(unpack('zz,!!')).toEqual([]);
  });
  it.each(LEVELS.map((l, i) => [i + 1, l] as const))('level %i can still be finished with every upgrade', (_, level) => {
    const spec = specOf({ engine: 3, tyres: 3, suspension: 3, tank: 3, boost: 3 });
    for (let cap = 14; cap >= 5; cap -= 0.5) if (drive(level, cap, 90, spec).status === 'won') return;
    throw new Error(level.name);
  });
  it('boost pushes harder and is recorded', () => {
    const spec = specOf({ boost: 1 }), a = newGame(LEVELS[0], spec), b = newGame(LEVELS[0], spec);
    for (let i = 0; i < 120; i++) { tick(a, { gas: true, brake: false, tilt: 0 }); tick(b, { gas: true, brake: false, tilt: 0, boost: true }); }
    expect(b.car.chassis.x).toBeGreaterThan(a.car.chassis.x + 1);
    expect(b.car.charge).toBeLessThan(0.1);
    expect(unpack(pack(b.log)).map(c => !!c.boost)).toEqual(b.log.map(c => !!c.boost));
  });
});
