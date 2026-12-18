import { describe, expect, it } from 'vitest';
import { eaves, lodgers, mouseHole } from './penLodgers';
import { layout, ROOMS } from './penRooms';
import { generateChunk } from '../domain/penWorld';
import { roomChunk, roomKey, roomLevel, sanitizeRooms, VALLEY_PW } from '../domain/valley';

describe('houses with levels and lodgers', () => {
  it('lays each kind of room out differently in different chunks, but the same way every time', () => {
    const a = layout('cottage', 4), b = layout('cottage', 8), again = layout('cottage', 4);
    expect(a).toEqual(again);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    for (const kind of Object.keys(ROOMS)) {
      for (const level of [0, 1, 2]) {
        const props = layout(kind, 12, level);
        expect(props.length).toBeGreaterThan(2);
        for (const [pid, dx, dy] of props) {
          expect(pid).toMatch(/^w-HOM-\d{3}$/);
          expect(Math.abs(dx)).toBeLessThan(160);
          expect(dy).toBeGreaterThan(-135);
          expect(dy).toBeLessThan(80);
        }
        // nothing stands on top of its twin
        for (const p of props) expect(props.filter((q) => q[0] === p[0] && Math.abs(q[1] - p[1]) < 20 && q[2] === p[2]).length).toBe(1);
      }
    }
  });

  it('keeps wall hangings off the attic and cellar floors', () => {
    for (const level of [1, 2]) for (let n = 0; n < 20; n++) for (const [, , dy] of layout('lodge', n, level)) expect(dy).toBeGreaterThanOrEqual(-40);
  });

  it('keys every level of a house apart and saves furnishings on all of them', () => {
    expect(roomKey(7, 0)).toBe(7);
    expect(roomKey(7, 2)).toBe(7 + 2 * VALLEY_PW);
    expect([roomChunk(roomKey(9, 1)), roomLevel(roomKey(9, 1))]).toEqual([9, 1]);
    const f = [{ id: 'a', entry: 'w-HOM-097', x: 1, y: 2, at: 1 }];
    const saved = sanitizeRooms({ [roomKey(3, 0)]: f, [roomKey(3, 1)]: f, [roomKey(3, 2)]: f, [roomKey(3, 3)]: f });
    expect(Object.keys(saved).map(Number).sort((x, y) => x - y)).toEqual([3, roomKey(3, 1), roomKey(3, 2)]);
  });

  it('has barns and sheds as well as cottages', () => {
    const kinds = new Set(Array.from({ length: VALLEY_PW }, (_, i) => generateChunk(i).building));
    expect(kinds.has('barn')).toBe(true);
    expect(kinds.has('shed')).toBe(true);
    expect(ROOMS.barn).toBeTruthy();
    expect(ROOMS.shed).toBeTruthy();
  });

  it('sends a mouse out of its hole along the floor and back again', () => {
    const hole = mouseHole(5);
    const seen = Array.from({ length: 200 }, (_, i) => lodgers(5, 0, 'cottage', i * .1, 0, 6)).flat().filter((l) => /mouse/i.test(l.species.name));
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.some((l) => l.state === 'feed')).toBe(true);
    expect(Math.abs(seen[0].x - hole)).toBeLessThan(15);
    for (const l of seen) { expect(l.y).toBeGreaterThanOrEqual(0); expect(l.y).toBeLessThanOrEqual(40); }
    expect(lodgers(5, 0, 'cottage', 1, 0, 6).length).toBe(0);
  });

  it('puts an owl in the attic rafters in some houses, asleep by day', () => {
    const owls = Array.from({ length: 12 }, (_, n) => lodgers(n, 1, 'cottage', 3, 0, 6).filter((l) => /owl/i.test(l.species.name))).flat();
    expect(owls.length).toBeGreaterThan(3);
    expect(owls.length).toBeLessThan(12);
    expect(owls.every((l) => l.state === 'sleep' && l.y === -96)).toBe(true);
    expect(lodgers(3, 1, 'cottage', 3, 1, 6).find((l) => /owl/i.test(l.species.name))?.state).toBe('rest');
    expect(lodgers(0, 2, 'cottage', 3, 0, 6).some((l) => /owl/i.test(l.species.name))).toBe(false);
  });

  it('has swallows nest under barn roofs in summer only', () => {
    const swallows = (m: number) => lodgers(2, 1, 'barn', 3, 0, m).filter((l) => /swallow/i.test(l.species.name));
    expect(swallows(6).length).toBe(2);
    expect(swallows(6).every((l) => l.nest)).toBe(true);
    expect(swallows(0).length).toBe(0);
    expect(eaves(2, 6).home).toBe(true);
    expect(eaves(2, 0).home).toBe(false);
  });
});
