import { describe, expect, it } from 'vitest';
import { colonySave, createColony, digTip, growColony, nursery, warrenWorks, WARREN_STAGES } from './penColony';
import { generateChunk, settleResidents, stepResidents } from './penWorld';
import { emptyValley, mergeValley, sanitizeValley, type Furnishing } from './valley';
import { createStore } from '../data/store';
import { normalize } from '../data/storage';

describe('persistent Pen colonies', () => {
  it('keeps a single litter through growth and a save round trip', () => {
    const c = generateChunk(43), p = createColony(c);
    expect(p.parent?.species.name).toBe('European rabbit');
    const n = p.animals.length;
    settleResidents(p.animals, false);
    for (const a of [p.parent!, p.partner!]) {
      a.x = 80;
      a.y = 0;
      a.hunger = .1;
    }
    growColony(c, p, 1);
    expect(nursery(p, c)?.clip.id).toBe('YOUNG-012');
    growColony(c, p, 90);
    expect(nursery(p, c)?.frame).toBe(2);
    const save = colonySave(c, p, 100);
    const store = createStore(null);
    store.actions.savePenColonies({ 43: save });
    const saved = normalize(JSON.parse(JSON.stringify(store.getState()))).valley.colonies![43];
    const restored = createColony(generateChunk(43), saved, 74);
    expect(restored.age).toBe(91);
    expect(restored.animals.map((a) => a.species.id)).toEqual(p.animals.map((a) => a.species.id));
    growColony(c, restored, 90);
    growColony(c, restored, 500);
    expect(restored.animals.length).toBe(n + 1);
    expect(nursery(restored, c)).toBeUndefined();
    expect(createColony(generateChunk(43), colonySave(c, restored, 200)).animals.length).toBe(n + 1);
  });
  it('extends a gallery while the mole digs and stops at bedtime', () => {
    const c = generateChunk(45), p = createColony(c);
    settleResidents(p.animals, false);
    for (let i = 0; i < 500; i++) {
      stepResidents(c, p.animals, false, .05);
      growColony(c, p, .05);
    }
    expect(p.dig).toBeGreaterThan(.35);
    const length = p.dig;
    for (let i = 0; i < 500; i++) {
      stepResidents(c, p.animals, true, .05);
      growColony(c, p, .05);
    }
    expect(p.dig).toBe(length);
    expect(p.mole?.state).toBe('sleep');
    const restored = createColony(generateChunk(45), colonySave(c, p, 100));
    expect(restored.mole?.path[0]).toEqual(digTip(c, length));
  });
  it('lets a rabbit pair dig a warren in order and remembers it', () => {
    const c = generateChunk(43), p = createColony(c);
    settleResidents(p.animals, false);
    const calm = () => {
      for (const a of [p.parent!, p.partner!]) {
        a.state = 'rest';
        a.hunger = .1;
        a.x = 80;
        a.y = 0;
      }
    };
    calm();
    growColony(c, p, 1);
    expect(p.warren).toBe(0);
    growColony(c, p, 1);
    expect(p.warren).toBeGreaterThan(0);
    const works = warrenWorks(c);
    expect(works).toHaveLength(WARREN_STAGES);
    expect(warrenWorks(generateChunk(43))).toEqual(works);
    for (let i = 0; i < 400 && p.warren < WARREN_STAGES; i++) {
      calm();
      growColony(c, p, 1);
    }
    expect(p.warren).toBe(WARREN_STAGES);
    expect(p.animals.find((a) => a.slot === 15)?.path.slice(-1)[0]).toEqual(works[0].points.slice(-1)[0]);
    const hungry = createColony(c);
    hungry.parent!.hunger = .9;
    growColony(c, hungry, 30);
    expect(hungry.warren).toBe(0);
    const restored = createColony(generateChunk(43), colonySave(c, p, 5));
    expect(restored.warren).toBe(WARREN_STAGES);
    expect(restored.animals.find((a) => a.slot === 15)?.path.slice(-1)[0]).toEqual(works[0].points.slice(-1)[0]);
    expect(sanitizeValley({ colonies: { 43: { ...colonySave(c, p, 5), warren: 99 } } }).colonies![43].warren).toBe(3);
  });
  it('retains the newest record per chunk and bounds data on import', () => {
    const c = generateChunk(43), save = colonySave(c, createColony(c), 100);
    const left = { ...emptyValley(), colonies: { 43: save } };
    const right = sanitizeValley({ colonies: { 43: { ...save, at: 200, dig: 9 }, 44: save, 128: save } });
    const merged = mergeValley(left, right, new Set());
    expect(merged.colonies?.[43].dig).toBe(1);
    expect(Object.keys(merged.colonies!)).toEqual(['43', '44']);
    expect(sanitizeValley(emptyValley())).toEqual(emptyValley());
  });
  it('keeps room furnishings bounded, valid and merged by id', () => {
    const f = (id: string, at: number, extra: object = {}): Furnishing => ({ id, entry: 'w-HOM-163', x: 10, y: 4, at, ...extra });
    const clean = sanitizeValley({ rooms: { 8: [f('a', 1), { ...f('b', 2), entry: '../x' }, { ...f('c', 3), x: 9999 }], 999: [f('z', 1)] } });
    expect(Object.keys(clean.rooms!)).toEqual(['8']);
    expect(clean.rooms![8].map((r) => r.id)).toEqual(['a', 'c']);
    expect(clean.rooms![8][1].x).toBe(400);
    const merged = mergeValley({ ...emptyValley(), rooms: { 8: [f('a', 5, { x: 20 })] } }, { ...emptyValley(), rooms: { 8: [f('a', 1), f('d', 2)] } }, new Set());
    expect(merged.rooms![8].map((r) => [r.id, r.x])).toEqual([['d', 10], ['a', 20]]);
  });
});
