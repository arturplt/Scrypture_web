import { describe, expect, it } from 'vitest';
import { goThrough, newParty, passing, perform, stepParty, useCrate, walkTo, type Party } from './arthur';
import { arriving, BEFORE, DEEP, frontWay, INTO, leaving, type Portal } from './penPassage';

const STILL = { dx: 0, dz: 0, run: false };
const step = (p: Party, seconds: number, each?: () => void, steer = STILL) => { for (let i = 0; i < seconds * 60 && !p.pass?.over; i++) { stepParty(p, 1 / 60, steer, 56); each?.(); } };
const room = () => Object.assign(newParty(0, 28, 56), { minX: -150, maxX: 150 });
const door: Portal = { key: 'door1', kind: 'door', x: 60, y: 20, shut: true };
const ladder: Portal = { key: 'go1', kind: 'up', x: -153, y: 0, top: 300 };
const hatch: Portal = { key: 'go2', kind: 'down', x: 133, y: 24, shut: true };

describe('going through doors, ladders and trapdoors', () => {
  it('walks to a door, opens it, and only then goes in', () => {
    const p = room(), seen: string[] = [];
    expect(goThrough(p, leaving(door))).toBe(true);
    step(p, 10, () => {
      if (seen[seen.length - 1] !== p.arthur.act) seen.push(p.arthur.act);
      if (p.arthur.y < door.y - 1) expect(p.pass!.open).toBeGreaterThan(.9);
    });
    expect(p.pass!.over).toBe(true);
    expect(seen.slice(-3)).toEqual(['Walk', 'Open door', 'Walk']);
    expect(p.arthur).toMatchObject({ x: door.x, y: expect.closeTo(door.y - INTO, 5) });
    expect(p.pass!.veil).toBeCloseTo(1, 1);
  });

  it('is called off by steering on the way there, and by nothing once it has begun', () => {
    const p = room();
    goThrough(p, leaving(door));
    step(p, .2);
    stepParty(p, 1 / 60, { dx: -1, dz: 0, run: false }, 56);
    expect(p.pass).toBeNull();
    goThrough(p, leaving(door));
    for (let i = 0; i < 600 && !passing(p); i++) stepParty(p, 1 / 60, STILL, 56);
    walkTo(p, { x: 0, y: 0 });
    useCrate(p);
    expect(perform(p, 'Wave')).toBe(false);
    stepParty(p, 1 / 60, { dx: -1, dz: 0, run: false }, 56);
    expect(passing(p)).toBe(true);
    expect(p.target).toBeNull();
  });

  it('climbs a ladder that stands past where he can walk, his hands keeping to the rungs', () => {
    const p = room();
    goThrough(p, leaving(ladder));
    let last = 0, was = 0;
    step(p, 12, () => {
      if (p.arthur.act !== 'Ladder up') return;
      const h = p.pass!.h.arthur;
      expect(h).toBeGreaterThanOrEqual(last);
      if (last) expect((p.arthur.phase - was + 1) % 1).toBeCloseTo(((h - last) / 20 + 1) % 1, 5);
      last = h; was = p.arthur.phase;
    });
    expect(p.pass!.over).toBe(true);
    expect(last).toBeGreaterThan(100);
    expect(p.arthur.x).toBe(ladder.x);
  });

  it('lifts the lid before he goes down the hole, with the crate or without', () => {
    for (const holding of [false, true]) {
      const p = room();
      p.holding = holding;
      goThrough(p, leaving(hatch, holding));
      step(p, 12, () => { if (p.pass!.h.arthur < 0) expect(p.pass!.open).toBeGreaterThan(.9); });
      expect(p.pass!.over).toBe(true);
      expect(p.pass!.h.arthur).toBe(-DEEP);
      expect(p.holding).toBe(holding);
    }
  });

  it('brings both of them in on every way, onto the ground and apart, and shuts what was shut', () => {
    for (const make of [() => arriving(door), () => arriving(ladder), () => arriving(hatch), () => arriving({ ...hatch, shut: false, pushed: true }), () => arriving({ ...door, blank: true, shut: false }), () => frontWay(true, 56)]) {
      const p = room(), s = p.pass = make();
      for (let i = 0; i < 900 && p.pass; i++) stepParty(p, 1 / 60, STILL, 56);
      expect(p.pass).toBeNull();
      expect(s.h.arthur).toBe(0);
      expect(s.h.bobr).toBe(0);
      expect(s.hidden).toEqual({ arthur: false, bobr: false });
      expect(Math.abs(p.arthur.x - p.bobr.x) + Math.abs(p.arthur.y - p.bobr.y)).toBeGreaterThan(18);
      expect(p.arthur.y).toBeGreaterThanOrEqual(0);
      if (s.key === 'door1' && s.opening === 0) expect(p.arthur.y).toBeGreaterThan(door.y + BEFORE);
      expect(s.open).toBe(s.opening);
    }
  });
});
