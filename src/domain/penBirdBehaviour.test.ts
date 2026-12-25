import { expect, it } from 'vitest';
import { generateChunk, residents, roster, setBed, stepResidents, type Resident } from './penWorld';
import { actorFrame } from '../ui/penResidents';
import { createFlyby } from './birdFlocks';
import { BIRDS, PEN_BIRD, penBirdUrl } from './birds';
import { birdDepth, birdLevel, birdScale, resetBird } from './penBirdBehaviour';
import { BACK, FRONT, MID } from './penMeadow';
import sharp from 'sharp';

function scene(id: string, index = 44) {
  const c = generateChunk(index), a = residents(c)[0];
  a.species = roster.find(s => s.id === id)!;
  a.hunger = .1;
  setBed(a, { x: 80, y: -42 });
  const tick = (others: Resident[] = []) => stepResidents(c, [a, ...others], a.species.nocturnal, .05);
  return { c, a, tick };
}

it('lands at a food patch, eats from it and walks with folded wings', () => {
  const { c, a, tick } = scene('b01');
  a.hunger = .7;
  for (let i = 0; i < 400; i++) {
    tick();
    if (a.state === 'feed' && a.patch >= 0) expect(a.y).toBe(c.food[a.patch].y);
    if (a.state === 'roam') {
      tick(); // Advance from standing into the walk.
      expect(actorFrame(a, i / 20).url).toMatch(/\/birds\/pen\/b01-[12]\.png$/);
      expect(actorFrame(a, i / 20).sx / actorFrame(a, i / 20).w).toBeGreaterThanOrEqual(5);
      expect(c.food.some(p => p.amount < 1)).toBe(true);
      return;
    }
  }
  throw Error('No walk');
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

it.each(['b01', 'b14', 'b43', 'b13', 'b31', 'b36', 'b61', 'b63', 'b83', 'b88', 'b101', 'b114'])('walks %s by distance with a fixed ground anchor', id => {
  const { a, tick } = scene(id);
  Object.assign(a, { x: 100, y: -10, state: 'feed', remaining: 0, random: () => ['b83', 'b88'].includes(id) ? .2 : .4 });
  tick();
  expect(a.state).toBe('roam');
  const frames = new Set<number>();
  for (let i = 0; i < 60 && a.state === 'roam'; i++) {
    const frame = actorFrame(a, i);
    expect(frame.url).toContain('/birds/pen/' + id + '-1.png');
    expect(actorFrame(a, i + 10)).toEqual(frame);
    expect(-a.y).toBeGreaterThanOrEqual(FRONT);
    expect(-a.y).toBeLessThan(MID);
    frames.add(frame.sx / frame.w - 5);
    tick();
  }
  expect([...frames]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
});

it('uses the whole depth of the floor: large in the front half, small in the back half, never a jump between', () => {
  const depths: number[] = [];
  for (const id of ['b01', 'b10', 'b36', 'b83', 'b101']) {
    const { a, tick } = scene(id);
    let size = 0;
    for (let i = 0; i < 12000; i++) {
      tick();
      const level = birdLevel(a), now = PEN_BIRD[level].side * birdScale(a);
      if (size && Math.abs(now - size) > 9) throw Error(`${id} jumps from ${size} to ${now}`);
      size = now;
      if (!['feed', 'roam', 'rest'].includes(a.state) || a.y > 0) continue;
      depths.push(-a.y);
      expect(level, id).toBe(-a.y < MID ? 1 : 2);
      expect(birdScale(a), id).toBe(1);
      expect(-a.y).toBeLessThanOrEqual(BACK);
    }
  }
  const share = (from: number, to: number) => depths.filter((d) => d >= from && d < to).length / depths.length;
  expect(Math.min(...depths)).toBeLessThan(FRONT + 6);
  expect(Math.max(...depths)).toBeGreaterThan(BACK - 6);
  for (let k = 0; k < 4; k++) expect(share(FRONT + k * 22, FRONT + (k + 1) * 22), 'quarter ' + k).toBeGreaterThan(.1);
});

it('has both sheets for every species, thirteen pictures each, standing on the same line', async () => {
  for (const b of BIRDS) for (const level of [1, 2] as const) {
    const { side, ground } = PEN_BIRD[level];
    const { data, info } = await sharp('public' + penBirdUrl(b, level)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height], b.id).toEqual([side * 13, side]);
    const row = (y: number, x0: number, x1: number) => { for (let x = x0; x < x1; x++) if (data[(y * info.width + x) * 4 + 3]) return true; return false; };
    for (const k of [0, 5, 6, 7, 8, 9, 10, 11, 12]) {
      expect(row(ground - 1, k * side, (k + 1) * side), b.id).toBe(true);
    }
  }
}, 60000);

it('knows how far into the floor a bird is: where it stands, in front of its tree, or over the back while it soars', () => {
  const { a, tick } = scene('b01');
  let last = birdDepth(a), perched = 0;
  for (let i = 0; i < 6000; i++) {
    tick();
    const depth = birdDepth(a);
    if (['feed', 'roam', 'rest'].includes(a.state)) expect(depth).toBeCloseTo(-a.y);
    if (a.state === 'perch') { perched++; expect(depth).toBe(42 - 15); }
    expect(depth).toBeLessThanOrEqual(BACK);
    expect(Math.abs(depth - last)).toBeLessThan(30);   // (no leap from the back of the floor to the front)
    last = depth;
  }
  expect(perched).toBeGreaterThan(0);
  a.state = 'perch';
  resetBird(a);
  a.perch = { x: 80, y: -200 };
  expect(birdDepth(a)).toBeLessThan(34);   // (the trees stand 34 up the floor)
});
