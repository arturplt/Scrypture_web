import { describe, expect, it } from 'vitest';
import { envAt, seasonOf, statusOf, warmthOf } from './penSeason';
import { breedingRate, createColony, growColony } from './penColony';
import { generateChunk, residents, settleResidents, stepResidents } from './penWorld';
import { showersOn } from './penWeather';

const DAY = 86400000;
const day = (n: number) => new Date(2027, 0, 1).getTime() + n * DAY + 12 * 3600000;

describe('seasons', () => {
  it('turn through the year and are warmest in summer', () => {
    expect([0, 3, 6, 9].map(seasonOf)).toEqual(['winter', 'spring', 'summer', 'autumn']);
    expect(warmthOf(6)).toBeGreaterThan(warmthOf(3));
    expect(warmthOf(0)).toBeLessThan(.15);
    expect(warmthOf(6)).toBeGreaterThan(.9);
  });

  it('grow plants fastest in summer and autumn and slowest in winter', () => {
    const rate = (m: number) => envAt(new Date(2027, m, 15, 3).getTime(), m).foodRate;
    expect(rate(6)).toBeGreaterThan(rate(0) * 3);
    expect(rate(8)).toBeGreaterThan(rate(1));
  });

  it('send summer visitors away for the winter and winter visitors away for the summer', () => {
    const swallow = { name: 'Barn Swallow', zone: 'bird' as const }, redwing = { name: 'Redwing', zone: 'bird' as const }, robin = { name: 'Robin', zone: 'bird' as const };
    expect(statusOf(swallow, 6)).toBe('active');
    expect(statusOf(swallow, 0)).toBe('away');
    expect(statusOf(redwing, 0)).toBe('active');
    expect(statusOf(redwing, 6)).toBe('away');
    for (let m = 0; m < 12; m++) expect(statusOf(robin, m)).toBe('active');
  });

  it('put hedgehogs, badgers, frogs and insects to sleep in the cold months only', () => {
    const hedgehog = { name: 'European hedgehog', zone: 'land' as const }, badger = { name: 'European badger', zone: 'land' as const };
    const frog = { name: 'Common frog', zone: 'shore' as const }, bee = { name: 'Buff-tailed bumblebee', zone: 'air' as const }, fox = { name: 'Red fox', zone: 'land' as const };
    expect([0, 6].map((m) => statusOf(hedgehog, m))).toEqual(['torpid', 'active']);
    expect([0, 3, 11].map((m) => statusOf(badger, m))).toEqual(['torpid', 'active', 'torpid']);
    expect([1, 7].map((m) => statusOf(frog, m))).toEqual(['torpid', 'active']);
    expect([0, 6].map((m) => statusOf(bee, m))).toEqual(['torpid', 'active']);
    for (let m = 0; m < 12; m++) expect(statusOf(fox, m)).toBe('active');
  });

  it('makes snow only when it is cold, and floods only on very wet days', () => {
    let snow = 0, rainy = 0, flood = 0;
    for (let d = 0; d < 365; d++) {
      const t = day(d), m = new Date(t).getMonth();
      for (const s of showersOn(t)) {
        const e = envAt(s.start + 5 * 60000 + 2 * 60000, m);
        if (e.precip > 0) rainy++;
        if (e.snowing) { snow++; expect(e.warmth).toBeLessThan(.22); }
        if (e.flood) flood++;
      }
    }
    expect(rainy).toBeGreaterThan(100);
    expect(snow).toBeGreaterThan(0);
    expect(flood).toBeGreaterThan(0);
    expect(flood).toBeLessThan(rainy / 2);
  });

  it('dry spells only come in summer and early autumn', () => {
    let droughts = 0;
    for (let d = 0; d < 365; d++) {
      const t = day(d), m = new Date(t).getMonth(), e = envAt(t, m);
      if (e.drought) { droughts++; expect([5, 6, 7, 8]).toContain(m); expect(e.thirstRate).toBeGreaterThan(1); }
    }
    expect(droughts).toBeGreaterThan(0);
  });

  it('skips animals that are away and keeps sleepers asleep in winter', () => {
    const c = generateChunk(40), animals = residents(c), winter = envAt(day(10), 0);
    settleResidents(animals, false);
    const before = animals.map((a) => `${a.x},${a.y},${a.state}`);
    for (let i = 0; i < 400; i++) stepResidents(c, animals, false, .2, winter);
    animals.forEach((a, i) => {
      const st = statusOf(a.species, 0);
      if (st === 'away') expect(`${a.x},${a.y},${a.state}`).toBe(before[i]);
      if (st === 'torpid') expect(['sleep', 'return', 'enter', 'rest', 'fly', 'stretch', 'groom', 'exit']).toContain(a.state);
      expect(Number.isFinite(a.x + a.y)).toBe(true);
    });
  });

  it('slows food regrowth in winter and in a drought', () => {
    const grow = (rate: number) => {
      const c = generateChunk(40);
      c.food.forEach((f) => f.amount = 0);
      stepResidents(c, [], false, 10, { ...envAt(day(10), 6), foodRate: rate });
      return c.food[0].amount;
    };
    expect(grow(1.2)).toBeGreaterThan(grow(.25) * 3);
  });

  it('breeds in spring and summer, not in winter, and less when food is short or a hunter is about', () => {
    const c = generateChunk(40), p = createColony(c);
    const spring = envAt(day(100), 3), winter = envAt(day(10), 0);
    c.food.forEach((f) => f.amount = 1);
    const good = breedingRate(c, p, spring);
    expect(good).toBeGreaterThan(.9);
    expect(breedingRate(c, p, winter)).toBe(0);
    c.food.forEach((f) => f.amount = 0);
    expect(breedingRate(c, p, spring)).toBeLessThan(good * .5);
    expect(breedingRate(c, p)).toBe(1);
    // the young do not grow through a winter
    const q = createColony(generateChunk(40), { at: 1, visit: 0, food: [], hunger: [], dig: 0, family: { parent: p.parent!.species.id, age: 40 } });
    growColony(generateChunk(40), q, 5, winter);
    expect(q.age).toBe(40);
  });
});
