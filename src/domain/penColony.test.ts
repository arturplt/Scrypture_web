import { describe, expect, it } from 'vitest';
import { colonySave, createColony, digTip, growColony, nursery, warrenWorks, WARREN_STAGES } from './penColony';
import { generateChunk, settleResidents, stepResidents } from './penWorld';
import { soilFeatures } from './penSoil';
import { departed } from './penMind';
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
  it('digs sett and den works that join the existing routes and reach the surface', () => {
    for (const home of ['sett', 'den'] as const) {
      const id = Array.from({ length: 128 }, (_, i) => i).find((n) => {
        const c = generateChunk(n);
        return c.home === home && !c.water && createColony(c).parent && /badger|fox/i.test(createColony(c).parent!.species.name);
      });
      expect(id, home).toBeDefined();
      const c = generateChunk(id!), p = createColony(c), works = warrenWorks(c);
      expect(works).toHaveLength(WARREN_STAGES);
      expect(works[0].chamber).toBeTruthy();
      expect(works.filter((w) => w.surface).length).toBe(1);
      const out = works.find((w) => w.surface)!;
      expect(out.points.slice(-1)[0]).toEqual(out.surface);
      expect(out.surface!.y).toBe(0);
      for (const w of works) {
        for (const q of w.points) {
          expect(q.x).toBeGreaterThanOrEqual(0);
          expect(q.x).toBeLessThanOrEqual(256);
        }
        expect(c.route.some((q) => q.x === w.points[0].x && q.y === w.points[0].y) || works.some((o) => o !== w && o.points.some((q) => q.x === w.points[0].x))).toBe(true);
      }
      expect(p.works).toHaveLength(WARREN_STAGES);
    }
  });
  it('digs lake lodges from the bank with a second door on the lake floor', () => {
    const id = Array.from({ length: 160 }, (_, i) => i).find((n) => {
      const c = generateChunk(n), p = c.water && c.home === 'lodge' ? createColony(c) : undefined;
      return !!p?.parent && /beaver|otter/i.test(p.parent.species.name);
    });
    expect(id).toBeDefined();
    const c = generateChunk(id!), works = warrenWorks(c);
    expect(works).toHaveLength(WARREN_STAGES);
    const door = works.find((w) => w.surface)!;
    expect(door.surface!.y).toBeGreaterThanOrEqual(128);
    expect(door.surface!.y).toBeLessThanOrEqual(136);
    expect(works.filter((w) => w.chamber).every((w) => w.points.slice(-1)[0].y > 146)).toBe(true);
  });

  it('digs round stones, and stones and roots slow the digging', () => {
    let slower = 0, checked = 0;
    for (let n = 0; n < 60; n++) {
      const c = generateChunk(n), f = soilFeatures(c);
      if (c.home === 'reef') continue;
      const works = warrenWorks(c);
      for (const w of works) {
        expect(w.effort).toBeGreaterThanOrEqual(1);
        if (w.effort > 1.3) slower++;
        for (const q of w.points.slice(1, w.surface ? -1 : undefined)) {
          for (const k of f.rocks) expect(Math.hypot(q.x - k.x, q.y - k.y) + 1.5).toBeGreaterThanOrEqual(k.r);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(slower).toBeGreaterThan(0);
  });

  it('gives an abandoned burrow to another family and keeps the rooms already dug', () => {
    const week = 1000 + 7 * 24 * 3600 * 1000;
    const id = Array.from({ length: 200 }, (_, i) => i).find((n) => {
      const c = generateChunk(n), p = createColony(c);
      return !c.water && p.works.length > 0 && createColony(generateChunk(n), colonySave(c, { ...p, warren: 2 }, 1000), 0, week).takenOver;
    })!;
    expect(id).toBeDefined();
    const c = generateChunk(id), first = createColony(c);
    const saved = colonySave(c, { ...first, warren: 2, age: 90 }, 1000);
    expect(createColony(generateChunk(id), saved, 0, 2000).takenOver).toBe(false);
    const later = createColony(generateChunk(id), saved, 0, week);
    expect(later.takenOver).toBe(true);
    expect(later.parent!.species.id).not.toBe(saved.family!.parent);
    expect(later.age).toBe(0);
    expect(later.warren).toBe(2);
    expect(colonySave(c, later, week).moved).toBe(1);
    // the old owner is gone, now and after the takeover is saved and the chunk is loaded again
    const owner = later.animals.find((a) => a.species.id === saved.family!.parent)!;
    expect(departed.has(owner)).toBe(true);
    const again = createColony(generateChunk(id), colonySave(c, later, week), 0, week + 1000);
    expect(again.takenOver).toBe(false);
    expect(again.parent!.species.id).toBe(later.parent!.species.id);
    expect(departed.has(again.animals.find((a) => a.species.id === saved.family!.parent)!)).toBe(true);
    expect(again.idle).toBeLessThan(.001);
    expect(createColony(generateChunk(id), saved, 0, 1000 + 2 * 24 * 3600 * 1000).idle).toBeCloseTo(2, 1);
  });
});
