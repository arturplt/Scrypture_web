import { describe, expect, it } from 'vitest';
import { ease, lookStop, secondFinger, steerOf } from './penLook';

describe('the stone arrows', () => {
  it('go one stop at a time: sky, ground, soil', () => {
    expect(lookStop(0, -1, -200, 180)).toBe(-200);
    expect(lookStop(0, 1, -200, 180)).toBe(180);
    expect(lookStop(180, -1, -200, 180)).toBe(0);
    expect(lookStop(-200, 1, -200, 180)).toBe(0);
  });
  it('stop at the ends, also when the view was dragged further', () => {
    expect(lookStop(-200, -1, -200, 180)).toBeNull();
    expect(lookStop(-900, -1, -200, 180)).toBeNull();
    expect(lookStop(610, 1, -200, 180)).toBeNull();
    expect(lookStop(610, -1, -200, 180)).toBe(0);
    expect(lookStop(-50, -1, -200, 180)).toBe(-200);
  });
  it('ease from 0 to 1 without turning back', () => {
    const k = Array.from({ length: 21 }, (_, i) => ease(i / 20));
    expect([k[0], k[10], k[20]]).toEqual([0, .5, 1]);
    expect(k.every((v, i) => !i || v > k[i - 1])).toBe(true);
    expect(ease(-1)).toBe(0);
  });
});

describe('fingers', () => {
  it('steer eight ways', () => {
    expect(steerOf(40, 5, 12)).toEqual({ x: 1, y: 0 });
    expect(steerOf(60, 15, 12)).toEqual({ x: 1, y: 0 });
    expect(steerOf(-40, 40, 12)).toEqual({ x: -1, y: 1 });
    expect(steerOf(3, -50, 12)).toEqual({ x: 0, y: -1 });
    expect(steerOf(5, 5, 12)).toEqual({ x: 0, y: 0 });
  });
  it('a second finger jumps, and twice quickly runs', () => {
    const tap = secondFinger();
    expect([tap(0), tap(200), tap(400), tap(1000), tap(1300)]).toEqual(['jump', 'run', 'jump', 'jump', 'run']);
  });
});
