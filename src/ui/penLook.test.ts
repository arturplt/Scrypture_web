import { describe, expect, it } from 'vitest';
import { ease, LOOK_MS, lookMs, lookStop, nameSpot, secondFinger, steerOf } from './penLook';

describe('the stone arrows', () => {
  const stops = [-200, 0, 180, 700, 6000];
  it('go one stop at a time: sky, ground, soil, and the layers under it', () => {
    expect(lookStop(0, -1, stops)).toBe(-200);
    expect(lookStop(0, 1, stops)).toBe(180);
    expect(lookStop(180, -1, stops)).toBe(0);
    expect(lookStop(180, 1, stops)).toBe(700);
    expect(lookStop(-200, 1, stops)).toBe(0);
  });
  it('stop at the ends, also when the view was dragged further', () => {
    expect(lookStop(-200, -1, stops)).toBeNull();
    expect(lookStop(-900, -1, stops)).toBeNull();
    expect(lookStop(6000, 1, stops)).toBeNull();
    expect(lookStop(610, -1, stops)).toBe(180);
    expect(lookStop(-50, -1, stops)).toBe(-200);
  });
  it('ease from 0 to 1 without turning back', () => {
    const k = Array.from({ length: 21 }, (_, i) => ease(i / 20));
    expect([k[0], k[10], k[20]]).toEqual([0, .5, 1]);
    expect(k.every((v, i) => !i || v > k[i - 1])).toBe(true);
    expect(ease(-1)).toBe(0);
  });
});

describe('the name of a tapped constellation', () => {
  it('stands above the finger, inside the picture', () => {
    expect(nameSpot(180, 200, 60, 12, 44, 360)).toEqual({ x: 150, y: 144 });
    expect(nameSpot(5, 200, 60, 12, 44, 360)).toEqual({ x: 1, y: 144 });
    expect(nameSpot(355, 200, 60, 12, 44, 360)).toEqual({ x: 299, y: 144 });
  });
  it('goes beside a finger at the very top', () => {
    expect(nameSpot(100, 20, 60, 12, 44, 360)).toEqual({ x: 144, y: 1 });
    expect(nameSpot(300, 20, 60, 12, 44, 360)).toEqual({ x: 196, y: 1 });
  });
  it('the way up to the stars takes longer, but not in proportion', () => {
    expect(lookMs(.4)).toBe(LOOK_MS);
    expect(lookMs(1.7)).toBeGreaterThan(LOOK_MS * 1.5);
    expect(lookMs(1.7)).toBeLessThan(LOOK_MS * 2);
    expect(lookMs(30)).toBe(4000);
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
