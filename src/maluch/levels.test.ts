import { describe, expect, it } from 'vitest';
import { applesLeft, millis, newGame, tick, type Controls, type Game } from './game';
import { LEVELS, type Level } from './levels';
import { pack, newGhost, tickGhost, unpack } from './replay';
import { specOf, type Spec } from './spec';
import { groundY } from './editor';
import { DT } from './tuning';

/** A simple driver: go for the next cone in the order the level lists them (the route; then the flower) at up to `cap` m/s, turning round when it is behind, leaning to stay level (but not in a loop, where leaning only upsets the car). */
function drive(level: Level, cap: number, seconds = 90, spec?: Spec): Game {
  const g = newGame(level, spec);
  for (let t = 0; t < seconds && g.status === 'riding'; t += DT) {
    const c = g.car, x = c.chassis.x;
    const left = level.apples.filter((_, i) => !g.taken[i]);
    const want = (left[0] ?? level.flower)[0], dir = want > x ? 1 : -1;
    let brake = false, turn = false;
    if (dir !== c.dir && Math.abs(want - x) > 1.5) { if (Math.abs(c.chassis.vx) < 1) turn = true; else brake = true; }
    const upright = ((c.chassis.a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, lead = upright + c.chassis.w * 0.25, inLoop = (level.loops ?? []).some(l => x > l.x1 - 1 && x < l.x2 + 1);
    const input: Controls = { turn, gas: !brake && c.chassis.vx * (turn ? -c.dir : c.dir) < cap, brake, tilt: inLoop ? 0 : lead < -0.6 ? 1 : lead > 0.6 ? -1 : 0 };
    tick(g, input);
  }
  return g;
}

describe('maluch levels', () => {
  it('there are ten, each with cones clear of the spikes', () => {
    expect(LEVELS).toHaveLength(10);
    for (const l of LEVELS) {
      expect(l.apples.length, l.name).toBeGreaterThan(0);
      for (const a of [...l.apples, l.flower, l.start]) for (const s of l.spikes) expect(Math.hypot(a[0] - s[0], a[1] - s[1]), l.name).toBeGreaterThan(0.8);
    }
  });
  it('every level has layers: a deck over the road, with cones on it and under it', () => {
    for (const l of LEVELS) {
      expect(l.decks?.length, l.name).toBeGreaterThan(0);
      const surface = (pts: readonly (readonly [number, number])[], x: number) => groundY(pts, x);
      const onDeck = l.apples.filter(a => l.decks!.some(d => { const y = surface(d.points, a[0]); return y !== null && Math.abs(a[1] - (y - 0.75)) < 0.3; }));
      const onRoad = l.apples.filter(a => { const y = surface(l.ground, a[0]); return y !== null && l.decks!.some(d => { const dy = surface(d.points, a[0]); return dy !== null && dy < y - 2; }); });
      expect(onDeck.length, `${l.name}: cones on a deck`).toBeGreaterThan(0);
      expect(onRoad.length + l.apples.length, l.name).toBeGreaterThan(onDeck.length);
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
