import { describe, expect, it } from 'vitest';
import { generateChunk } from '../domain/penWorld';
import { caveLamps, shaded, sight, sourceOf, type Blocker, type Lamp } from './penLamps';
import { fixtures, pieces, roomKinds } from './penRooms';

const lamp = (x: number, z: number, d: number): Lamp => ({ x, z, d, reach: 200, power: 1, cool: false });
const post: Blocker = { x: 95, top: 39, d: 40, w: 10, h: 40, mask: new Uint8Array(400).fill(1) };

describe('lantern and torch light', () => {
  it('gives every room, attic and cellar a lantern or a torch', () => {
    for (const kind of roomKinds) for (const level of [0, 1, 2]) for (let chunk = 0; chunk < 12; chunk++)
      expect(pieces(kind, { chunk, level }, 360).some(([id]) => id === 'w-HOM-186' || id === 'w-HOM-188'), kind + level).toBe(true);
    expect(fixtures('keep', 0, 1200).length).toBeGreaterThan(fixtures('keep', 0, 360).length);
  });

  it('knows lamps by id or name, and nothing else', () => {
    expect(sourceOf('w-HOM-188')?.cool).toBeFalsy();
    expect(sourceOf('w-HOM-196')?.cool).toBe(true);
    expect(sourceOf('s-x', 'Hanging lanterns · glass')).toBeTruthy();
    expect(sourceOf('w-HOM-095', 'Wooden barrel')).toBeUndefined();
    expect(sourceOf('w-FUN-051', 'Candlesnuff fungus')).toBeUndefined();
  });

  it('throws shadows away from the lamp only', () => {
    // a lamp on the back wall: the floor in front of the post is dark, the floor beside and behind it is not
    expect(shaded(lamp(100, 80, 5), 100, 0, 60, [post])).toBe(true);
    expect(shaded(lamp(100, 80, 5), 160, 0, 60, [post])).toBe(false);
    expect(shaded(lamp(100, 80, 5), 100, 0, 20, [post])).toBe(false);
    // a lamp in front of it: its shadow is on the wall
    expect(shaded(lamp(100, 60, 90), 100, 10, 0, [post])).toBe(true);
    expect(shaded(lamp(100, 60, 90), 100, 120, 0, [post])).toBe(false);
    // and from the left it falls to the right
    expect(shaded(lamp(40, 80, 30), 125, 0, 45, [post])).toBe(true);
    expect(shaded(lamp(40, 80, 30), 80, 0, 45, [post])).toBe(false);
  });

  it('stops at the earth underground', () => {
    const open = new Uint8Array(100 * 40);
    for (let y = 10; y < 30; y++) for (let x = 0; x < 60; x++) open[y * 100 + x] = 1;
    const far = sight(open, 100, 40, 30, 20, 50);
    expect(far[0]).toBeGreaterThan(29);   // (along the tunnel to its end, and a little into the wall)
    expect(far[0]).toBeLessThan(40);
    expect(far[128]).toBeLessThan(18);
  });

  it('puts torches along the caves, the same ones every time, and no lamp in a burrow', () => {
    let n = 0;
    for (let i = 0; i < 128; i++) {
      const c = generateChunk(i), lamps = caveLamps(c);
      expect(caveLamps(generateChunk(i))).toEqual(lamps);
      if (c.marine) expect(lamps).toEqual([]);
      n += lamps.length;
      for (const l of lamps) {
        expect(l.x - l.reach).toBeGreaterThanOrEqual(-7);
        expect(l.x + l.reach).toBeLessThanOrEqual(263);
        expect(c.cave.some((p) => Math.hypot(p.x - l.x, p.y - l.y) < 12)).toBe(true);
        expect(c.chambers.some((p) => p.bed && Math.hypot(p.x - l.x, p.y - l.y) < p.rx)).toBe(false);
      }
    }
    expect(n).toBeGreaterThan(80);
  });
});
