import { describe, expect, it } from 'vitest';
import { generateChunk, grid, residents, roster, settleResidents, stepResidents } from './penWorld';
import { actorFrame, soleOf } from '../ui/penResidents';

describe('native Pen', () => {
  it('keeps every world pixel an integer number of device pixels', () => {
    for (const dpr of [0.8, 1, 1.25, 1.5, 2, 2.625, 3, 4]) {
      const { unit, width, height } = grid(393, 827, dpr);
      expect(unit * dpr).toBeCloseTo(Math.round(unit * dpr));
      expect(width * unit).toBeGreaterThanOrEqual(393);
      expect(height * unit).toBeGreaterThanOrEqual(827);
    }
  });
  it('joins the valley seam and preserves underground links', () => {
    for (let i = -1; i < 128; i++) {
      const c = generateChunk(i);
      expect(c).toEqual(generateChunk(i + 128));
      expect(c.cave[c.cave.length - 1].y).toBe(generateChunk(i + 1).cave[0].y);
      for (const path of c.routes) {
        expect(c.entrances).toContainEqual(path[0]);
        expect(c.chambers.some((p) => p.bed && p.x === path[path.length - 1].x && p.y === path[path.length - 1].y)).toBe(
          true,
        );
      }
    }
  });
  it('varies den layouts and deep passages independently across the Vale', () => {
    const chunks = Array.from({ length: 128 }, (_, i) => generateChunk(i));
    expect(new Set(chunks.map((c) => c.cave.length)).size).toBeGreaterThan(3);
    expect(new Set(chunks.map((c) => c.routes.length)).size).toBeGreaterThan(4);
    expect(new Set(chunks.map((c) => c.entrances.length))).toEqual(new Set([0, 1, 2]));
    expect(new Set(chunks.map((c) => c.cave[0].y)).size).toBeGreaterThan(50);
  });
  it('shelters day animals at dusk, including newly loaded residents, and wakes them at dawn', () => {
    for (let i = 0; i < 128; i++) {
      const c = generateChunk(i), animals = residents(c);
      settleResidents(animals, false);
      for (const night of [true, false]) {
        const arrivals = residents(c, 2);
        settleResidents(arrivals, night);
        expect(arrivals.every((a) => (a.state !== 'sleep') === (a.species.nocturnal === night))).toBe(true);
        for (let k = 0; k < 500; k++) stepResidents(c, animals, night, .05);
        for (const a of animals) {
          if (a.species.nocturnal !== night) {
            expect(a.state, a.species.name).toBe('sleep');
            expect(actorFrame(a, 0)).toEqual(actorFrame(a, 1.28));
            expect(Math.hypot(a.x - a.target.x, a.y - a.target.y)).toBeLessThan(.51);
          } else if (a.species.zone === 'bird' || a.species.hunter || a.species.zone === 'air') {
            expect(a.state, a.species.name).not.toBe('sleep');
          }
        }
      }
    }
  }, 15000);
  it('provides a reachable habitat and a native frame for every species', () => {
    const found = new Set<string>();
    for (let i = 0; i < 128; i++) {
      const c = generateChunk(i);
      for (let n = 0; n < 50; n++) {
        for (const a of residents(c, n)) {
          if (found.has(a.species.id)) continue;
          expect(a.species.regions).toContain(c.region);
          if (a.species.zone === 'water') expect(c.water).toBe(true);
          if (a.species.zone === 'soil') expect(c.water).toBe(false);
          const frame = actorFrame(a, 1);
          expect(frame.w).toBeGreaterThan(0);
          expect(frame.sx % 1).toBe(0);
          found.add(a.species.id);
        }
      }
    }
    expect(roster.filter((s) => !found.has(s.id)).map((s) => s.name)).toEqual([]);
    expect(found.size).toBe(roster.length);
  });
  it('moves a badger down the tunnel at dawn and returns it to the door after dark', () => {
    const c = generateChunk(44);
    const a = residents(c).find((a) => a.species.name === 'European badger')!;
    for (let i = 0; i < 600; i++) stepResidents(c, [a], false, .05);
    expect(a.state).toBe('sleep');
    expect(Math.abs(a.x - c.route[c.route.length - 1].x)).toBeLessThan(.5);
    let exited = false;
    for (let i = 0; i < 600; i++) {
      stepResidents(c, [a], true, .05);
      if (a.state === 'rest' && a.y <= .5) exited = true;
    }
    expect(exited).toBe(true);
  });
  it('spreads ground residents across the meadow and moves them between depths at walking speed', () => {
    const starts: number[] = [];
    let crossed = false;
    for (let i = 0; i < 64; i++) {
      const c = generateChunk(i);
      for (const a of residents(c)) {
        if (a.back === undefined) continue;
        const start = a.back;
        starts.push(start);
        a.remaining = 0;
        for (let tick = 0; tick < 120; tick++) {
          const before = a.back;
          stepResidents(c, [a], a.species.nocturnal, .05);
          if (Math.abs(a.back - before) > 3.61) throw new Error('Depth jump for ' + a.species.name);
          if (a.state === 'roam' && Math.abs(a.back - start) > 40) crossed = true;
        }
      }
    }
    expect(Math.max(...starts) - Math.min(...starts)).toBeGreaterThan(105);
    expect(crossed).toBe(true);
  });

  it('routes hungry animals to food and replenishes the patch after feeding', () => {
    const c = generateChunk(43), a = residents(c).find((a) => a.species.name === 'European rabbit')!;
    a.hunger = 1;
    a.remaining = 0;
    stepResidents(c, [a], false, .05);
    expect(a.state).toBe('forage');
    const p = c.food[a.patch];
    for (let i = 0; i < 200 && a.state !== 'feed'; i++) stepResidents(c, [a], false, .05);
    expect(a.state).toBe('feed');
    for (let i = 0; i < 20; i++) stepResidents(c, [a], false, .05);
    expect(Math.abs(a.back! + p.y)).toBeLessThan(.51);
    expect(p.amount).toBeLessThan(0.8);
    expect(a.hunger).toBeLessThan(0.8);
    for (let i = 0; i < 900; i++) stepResidents(c, [], false, .05);
    expect(p.amount).toBe(1);
  });
  it('reacts to nearby predators and keeps residents in their chunk', () => {
    const c = generateChunk(43), a = residents(c).find((a) => a.species.name === 'European rabbit')!;
    const fox = residents(generateChunk(42)).find((a) => a.species.name === 'Red fox')!;
    fox.x = a.x + 1;
    stepResidents(c, [a, fox], false, .05);
    expect(a.state).toBe('alert');
    for (let i = 0; i < 6; i++) stepResidents(c, [a, fox], false, .05);
    expect(a.state).toBe('flee');
    for (let i = 0; i < 128; i++) {
      const chunk = generateChunk(i), animals = residents(chunk);
      for (let j = 0; j < 800; j++) stepResidents(chunk, animals, j > 400, .05);
      expect(animals.every((a) => a.x >= 0 && a.x <= 256 && Number.isFinite(a.y))).toBe(true);
    }
  });
  it('keeps walking animals on the ground line instead of floating over food patches', () => {
    const c = generateChunk(43), animals = residents(c);
    for (const a of animals) a.hunger = .9;
    let worst = 0;
    for (let i = 0; i < 2400; i++) {
      stepResidents(c, animals, false, .05);
      for (const a of animals) {
        if (a.species.zone === 'land' && ['rest', 'roam', 'feed', 'forage'].includes(a.state)) worst = Math.min(worst, a.y);
      }
    }
    expect(worst).toBeGreaterThan(-2);
  });
});

it('finds the row a creature stands on under the empty rows of its cell', () => {
  const a = new Uint8ClampedArray(4 * 6 * 4);
  expect(soleOf(a, 4, 6)).toBe(0);
  a[(3 * 4 + 1) * 4 + 3] = 255;
  a[(4 * 4 + 1) * 4 + 3] = 40;   // (a soft edge is not a foot)
  expect(soleOf(a, 4, 6)).toBe(4);
});
