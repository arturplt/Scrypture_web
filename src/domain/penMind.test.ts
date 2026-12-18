import { describe, expect, it } from 'vitest';
import { mindOf, tickNeeds, wanderX } from './penMind';
import { createColony, growColony, larderWork, warrenWorks } from './penColony';
import { generateChunk, residents, settleResidents, stepResidents } from './penWorld';

const chunkWith = (pred: (c: ReturnType<typeof generateChunk>) => boolean) => {
  const id = Array.from({ length: 200 }, (_, i) => i).find((n) => pred(generateChunk(n)))!;
  return generateChunk(id);
};

describe('animal minds', () => {
  it('give every animal a stable personality and territory', () => {
    const c = generateChunk(40), a = residents(c)[3], b = residents(c)[3];
    const m = mindOf(a);
    expect(mindOf(a)).toBe(m);
    expect(m.bold).toBeGreaterThan(0);
    expect(m.bold).toBeLessThanOrEqual(1);
    expect(mindOf(b).bold).toBe(m.bold);
    expect(mindOf(b).range).toBe(m.range);
    const all = residents(c).map((r) => mindOf(r).bold);
    expect(new Set(all).size).toBeGreaterThan(2);
  });

  it('tire, thirst and calm down; sleep restores energy', () => {
    const c = generateChunk(40), [a] = residents(c).filter((r) => r.species.zone === 'land'), m = mindOf(a);
    a.state = 'roam';
    m.energy = .8;
    m.thirst = 0;
    m.fear = 1;
    tickNeeds(m, a, [a], 10);
    expect(m.energy).toBeLessThan(.8);
    expect(m.thirst).toBeGreaterThan(0);
    expect(m.fear).toBeLessThan(1);
    a.state = 'sleep';
    const tired = m.energy;
    tickNeeds(m, a, [a], 10);
    expect(m.energy).toBeGreaterThan(tired);
  });

  it('spreads alarm through a herd', () => {
    const c = chunkWith((k) => residents(k).some((r) => /deer|boar|hare/i.test(r.species.name)));
    const [a] = residents(c).filter((r) => /deer|boar|hare/i.test(r.species.name));
    const b = { ...a, slot: 99, x: a.x + 20, state: 'flee' as const };
    mindOf(a).fear = 0;
    tickNeeds(mindOf(a), a, [a, b], .1);
    expect(mindOf(a).fear).toBeGreaterThan(.5);
  });

  it('keeps roamers in their territory unless they are lonely', () => {
    const c = generateChunk(40), a = residents(c).find((r) => r.species.zone === 'land')!, m = mindOf(a);
    m.gregarious = false;
    for (let i = 0; i < 50; i++) {
      const x = wanderX(m, a, [a], Math.random);
      expect(Math.abs(x - m.home)).toBeLessThanOrEqual(m.range + 1);
    }
  });

  it('shows grooming and stretching, and stretches on waking, in a day of simulation', () => {
    const seen = new Set<string>();
    for (const id of [40, 41, 42, 43, 44, 45]) {
      const c = generateChunk(id), animals = residents(c);
      settleResidents(animals, false);
      for (let t = 0; t < 1500; t++) {
        stepResidents(c, animals, false, .2);
        for (const a of animals) {
          seen.add(a.state);
          expect(Number.isFinite(a.x + a.y)).toBe(true);
          if (a.species.zone === 'land') expect(a.y).toBeLessThanOrEqual(.001 + (['enter', 'exit', 'sleep', 'return', 'dig'].includes(a.state) || a.shelter === 'burrow' ? 1e9 : 0));
        }
      }
    }
    expect(seen.has('groom')).toBe(true);
    expect(seen.has('stretch')).toBe(true);
  });

  it('stores food in a dug larder, and a hungry parent eats from it', () => {
    const c = chunkWith((k) => !k.water && k.home === 'den' && !!createColony(k).parent && /fox/i.test(createColony(k).parent!.species.name));
    const p = createColony(c, { at: 1, visit: 0, food: [], hunger: [], dig: 0, warren: 3 });
    expect(larderWork(p.works, p.warren)).toBeTruthy();
    for (const a of [p.parent!, p.partner!]) {
      a.hunger = .1;
      a.state = 'rest';
    }
    for (let i = 0; i < 100; i++) growColony(c, p, 1);
    expect(p.larder).toBeGreaterThan(0);
    const stored = p.larder;
    p.parent!.hunger = .9;
    growColony(c, p, 1);
    expect(p.larder).toBe(stored - 1);
    expect(p.parent!.hunger).toBeLessThan(.5);
    expect(warrenWorks(c)).toHaveLength(3);
  });

  it('keeps parents near the nursery while the young are in it', () => {
    const c = chunkWith((k) => !k.water && !!createColony(k).parent && createColony(k).works.length > 0);
    const p = createColony(c, { at: 1, visit: 0, food: [], hunger: [], dig: 0, warren: 1, family: { parent: createColony(c).parent!.species.id, age: 20 } });
    growColony(c, p, 1);
    const bed = p.parent!.path[p.parent!.path.length - 1];
    expect(mindOf(p.parent!).home).toBe(bed.x);
    expect(mindOf(p.parent!).range).toBeLessThanOrEqual(46);
  });
});
