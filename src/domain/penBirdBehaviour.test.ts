import { expect, it } from 'vitest';
import { generateChunk, residents, roster, setBed, stepResidents, type Resident } from './penWorld';
import { actorFrame } from '../ui/penResidents';
import { createFlyby } from './birdFlocks';
import { BIRDS } from './birds';

function scene(id: string, index = 44) {
  const c = generateChunk(index), a = residents(c)[0];
  a.species = roster.find(s => s.id === id)!;
  a.hunger = .1;
  setBed(a, { x: 80, y: -42 });
  const tick = (others: Resident[] = []) => stepResidents(c, [a, ...others], a.species.nocturnal, .05);
  return { c, a, tick };
}

it('lands at a food patch, eats from it and hops with folded wings', () => {
  const { c, a, tick } = scene('b01');
  a.hunger = .7;
  for (let i = 0; i < 400; i++) {
    tick();
    if (a.state === 'feed' && a.patch >= 0) expect(a.y).toBe(c.food[a.patch].y);
    if (a.state === 'roam') {
      tick(); // Advance from take-off into the hop.
      expect(actorFrame(a, i / 20).sx).toBe(0);
      expect(a.y).toBeLessThan(a.target.y);
      expect(c.food.some(p => p.amount < 1)).toBe(true);
      return;
    }
  }
  throw Error('No hop');
});

it('keeps swifts airborne, ducks on the water and kestrels diving for meals', () => {
  for (const [id, expected] of [['b56', 'fly'], ['b63', 'swim'], ['b83', 'chase']]) {
    const { a, tick } = scene(id, id === 'b63' ? 56 : 44);
    a.hunger = .8;
    let seen = false;
    for (let i = 0; i < 600; i++) {
      tick();
      if (id === 'b56') expect(a.y).toBeLessThan(-15);
      if (a.state !== expected) continue;
      seen = true;
      if (id === 'b63') {
        expect(Math.abs(a.y)).toBeLessThanOrEqual(1);
        expect(actorFrame(a, i / 20).sx).toBe(0);
      }
    }
    expect(seen, id).toBe(true);
    expect(a.hunger).toBeLessThan(.8);
  }
});

it('breaks off feeding to escape a hunter and follows a relocated roost at dusk', () => {
  const { c, a, tick } = scene('b01');
  Object.assign(a, { x: 100, y: -10, state: 'feed', remaining: 2 });
  const fox = { ...a, species: roster.find(s => s.hunter)!, x: 90, y: 0, state: 'rest' } as Resident;
  tick([fox]);
  expect(a.state).toBe('flee');
  expect(a.target.x).toBeGreaterThan(a.x);
  stepResidents(c, [a], true, .05);
  setBed(a, { x: 212, y: -61 });
  for (let i = 0; i < 80; i++) stepResidents(c, [a], true, .05);
  expect(a).toMatchObject({ state: 'sleep', x: 212, y: -61 });
});

it('gives trailing geese valid wing poses before their first beat', () => {
  const flock = createFlyby(BIRDS.filter(b => b.id === 'b72'), () => 0)!;
  for (const p of flock.positions(360)) expect([2, 3, 4]).toContain(p.frame);
});

it.each(['b13', 'b31', 'b36', 'b61', 'b63', 'b83', 'b88', 'b101', 'b114'])('walks %s by distance with a fixed ground anchor', id => {
  const { a, tick } = scene(id);
  Object.assign(a, { x: 100, y: -10, state: 'feed', remaining: 0, random: () => ['b83', 'b88'].includes(id) ? .2 : .4 });
  tick();
  expect(a.state).toBe('roam');
  const frames = new Set<number>();
  for (let i = 0; i < 60 && a.state === 'roam'; i++) {
    const frame = actorFrame(a, i);
    expect(frame.url).toContain('/birds/' + id + '.png');
    expect(frame.sx).toBe(0);
    expect(actorFrame(a, i + 10)).toEqual(frame);
    expect(a.y).toBe(-10);
    if (!frame.walk) throw Error('Missing gait');
    frames.add(frame.walk.phase);
    tick();
  }
  expect([...frames]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
});
