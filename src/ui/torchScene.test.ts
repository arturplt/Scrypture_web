import { describe, expect, it } from 'vitest';
import { fall, ray, REACH, shine, SIZE, standsOn, type Standing } from './torchScene';
import { type Cut, guess, taken } from './torchRelief';

describe('the torch on the meadow', () => {
  it('fades to nothing at its reach', () => {
    expect(fall(0)).toBe(1);
    expect(fall(REACH * REACH)).toBe(0);
    expect(fall(40 * 40)).toBeGreaterThan(fall(70 * 70));
  });
  it('throws shadows away from the flame only', () => {
    expect(ray(110, 120, 100, 40)).toBeNull();   // (between the flame and the thing)
    expect(ray(90, 120, 100, 40)).toBeNull();    // (on the other side of the flame)
    expect(ray(140, 120, 100, 40)).toEqual({ s: 2, z: 20 });
    expect(ray(60, 80, 100, 40)).toEqual({ s: 2, z: 20 });   // (behind him it falls away from the viewer)
    expect(ray(140, 100.5, 100, 40)).toBeNull();
  });
  it('lights the side turned to it', () => {
    expect(taken(.8, .6, 1)).toBeGreaterThan(taken(-.8, .6, 1));
    expect(taken(-.8, .6, -1)).toBe(taken(.8, .6, 1));
  });
  it('guesses the shape from the shading: a ridge falls away on both sides', () => {
    const w = 21, h = 9, a = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const v = 220 - 18 * Math.abs(i % w - 10); a.set([v, v, v, 255], i * 4); }
    const n = guess(a, w, h), at = (x: number) => n[(4 * w + x) * 2];
    expect(at(5)).toBeLessThan(-.2);
    expect(at(15)).toBeGreaterThan(.2);
    expect(Math.abs(at(10))).toBeLessThan(.05);
  });
});

describe('the light worked out', () => {
  const [W, H] = SIZE, block = (w: number, h: number): Cut => ({ w, h, left: new Uint8Array(w * h).fill(255), right: new Uint8Array(w * h).fill(255) });
  const fire = { x: 200, y: 160, foot: 200 };
  const at = (things: Standing[]) => {
    const out = new Uint8Array(W * H);
    shine(fire, things, 110, 240, [0, 0], out);
    return (x: number, y: number) => out[(y - (fire.foot - (H - REACH / 2 - 2))) * W + x - (fire.x - REACH)];
  };
  const stands = (foot: number, x = 190, w = 20, h = 60): Standing => ({ foot, cut: block(w, h), x, y: foot - h });
  it('lights the ground, and nothing above it', () => {
    const v = at([]);
    expect(v(200, 205)).toBeGreaterThan(4);
    expect(v(200, 100)).toBe(0);
  });
  it('keeps the front of a tree dark when he is behind it, and lights it when he is before it', () => {
    expect(at([stands(215)])(200, 190)).toBe(0);
    expect(at([stands(185)])(200, 160)).toBeGreaterThan(3);
  });
  it('throws its shadow towards the viewer from behind it, and away from him from before it', () => {
    const open = at([]);
    expect(at([stands(210)])(200, 220)).toBeLessThan(open(200, 220) / 2);
    expect(at([stands(190, 190, 20, 30)])(200, 215)).toBe(open(200, 215));
    expect(at([stands(190, 150, 20, 30)])(130, 184)).toBeLessThan(open(130, 184));
  });
  it('starts a shadow right under the picture, whatever empty rows are below it', () => {
    const o = stands(212, 190, 20, 20);
    o.y -= 5;   // (its lowest pixel is on row 206, its line on 212)
    const v = at([o]), open = at([]);
    expect(standsOn(o)).toBe(207);
    for (let y = 207; y < 212; y++) expect(v(200, y)).toBeLessThan(open(200, y) / 2);
    expect(standsOn({ ...o, y: o.y - 30 })).toBe(212);   // (it hangs in the air: it keeps its line)
    const beside = at([{ ...o, foot: 204, y: 180 }]);   // (it ends level with the torch: no stripe of shadow further down)
    for (let y = 202; y < 230; y++) expect(beside(200, y)).toBe(open(200, y));
  });
  it('joins it to the rounded ends of a drift', () => {
    const o = stands(212, 180, 40, 12);
    for (let x = 0; x < 6; x++) for (let y = 7 + x; y < 12; y++) o.cut.left[y * 40 + x] = o.cut.right[y * 40 + x] = 0;
    const v = at([o]), open = at([]);
    for (let y = 209; y < 214; y++) expect(v(183, y)).toBeLessThan(open(183, y) / 2);
  });
  it('throws a shadow on what stands further back', () => {
    const back = stands(165, 180, 40, 80);
    expect(at([back, stands(185)])(215, 140)).toBeLessThan(at([back])(215, 140) / 2);
  });
  it('lets Bóbr throw one without lighting him here', () => {
    const v = at([{ ...stands(210), only: true }]);
    expect(v(200, 205)).toBe(at([])(200, 205));
    expect(v(200, 220)).toBeLessThan(3);
  });
});
