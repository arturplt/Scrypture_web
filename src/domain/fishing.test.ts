import { describe, expect, it } from 'vitest';
import { castFrom, FISH, fishCaught, type Fishing, type Hooked, landFish, mergeFish, newFishing, NIGHT_FEEDERS, pickFish, sanitizeFish, sizeOf, sizeRange, startCast, stepFishing, stopFishing, useRod } from './fishing';
import { cancel, goFishing, newParty, perform, stepParty, walkTo } from './arthur';
import { MEADOW_SPAN } from './penMeadow';
import { randomStream, roster } from './penWorld';

const still = { dx: 0, dz: 0, run: false };
const someFish = (cm = 30, freed: string[] = []): Hooked => ({ id: 'FISH-001', name: 'Rainbow trout', cm, x: 200, y: 60, dir: 1, free() { freed.push('free'); } });
/** plays on until `stage`, or gives up after `max` seconds */
function until(f: Fishing, stage: Fishing['stage'], max = 40, each?: () => void) {
  for (let t = 0; t < max; t += 1 / 60) { if (f.stage === stage) return true; each?.(); if (stepFishing(f, 1 / 60)) return false; }
  return f.stage === stage;
}
const casting = (fish: () => Hooked | null, seed = 1) => { const f = newFishing({ stand: 100, side: 1, spot: 160 }, fish, randomStream(seed)); startCast(f); return f; };
/** pulls while the fish rests and lets it run */
const skilled = (f: Fishing) => () => { if (!f.running && f.strain < .6) useRod(f); };

describe('casting', () => {
  it('casts ahead of him, or behind him if only there is water, or not at all', () => {
    expect(castFrom(100, 1, () => true)).toEqual({ stand: 100, side: 1, spot: 160 });
    expect(castFrom(100, 1, (x) => x < 100)).toEqual({ stand: 100, side: -1, spot: 40 });
    expect(castFrom(100, 1, () => false)).toBeNull();
  });
  it('goes to where he can reach what was pointed at', () => {
    expect(castFrom(100, 1, () => true, 170)).toEqual({ stand: 100, side: 1, spot: 170 });
    expect(castFrom(100, 1, () => true, 400)).toEqual({ stand: 340, side: 1, spot: 400 });
    expect(castFrom(100, 1, () => true, 95)).toEqual({ stand: 155, side: -1, spot: 95 });
    expect(castFrom(100, 1, (x) => x < 300, 400)).toBeNull();
  });
});

describe('the bite', () => {
  it('comes to the hook, and is off if nobody strikes', () => {
    const freed: string[] = [], f = casting(() => someFish(30, freed));
    expect(until(f, 'bite')).toBe(true);
    expect(Math.abs(f.fish!.x - f.spot)).toBeLessThan(26);
    expect(until(f, 'wait')).toBe(true);
    expect(f.events).toContain('missed');
    expect(freed).toEqual(['free']);
  });
  it('is frightened by a strike too soon', () => {
    const f = casting(() => someFish());
    until(f, 'nibble');
    useRod(f);
    expect(f.stage).toBe('wait');
    expect(f.fish).toBeNull();
  });
  it('goes on when he is impatient with an empty line', () => {
    const f = casting(() => null);
    until(f, 'wait'); useRod(f);
    expect(f.stage).toBe('wait');
  });
});

describe('the fight', () => {
  it('lands every kind of fish, played well, whatever its size', () => {
    for (const cm of [5, 30, 90, 200]) for (let seed = 1; seed < 12; seed++) {
      const f = casting(() => someFish(cm), seed);
      until(f, 'bite'); useRod(f);
      expect(until(f, 'lift', 60, skilled(f)), `${cm} cm, seed ${seed}`).toBe(true);
    }
  });
  it('takes longer with a big one', () => {
    const time = (cm: number) => { const f = casting(() => someFish(cm), 3); until(f, 'bite'); useRod(f); let n = 0; until(f, 'lift', 60, () => { n++; skilled(f)(); }); return n; };
    expect(time(120)).toBeGreaterThan(time(8) * 1.5);
  });
  it('breaks the line of whoever pulls without a pause at a big one', () => {
    let broke = 0;
    for (let seed = 1; seed <= 20; seed++) { const f = casting(() => someFish(150), seed); until(f, 'bite'); useRod(f); until(f, 'lift', 30, () => { if (f.stage === 'fight') useRod(f); }); if (f.events.includes('snapped')) broke++; }
    expect(broke).toBeGreaterThan(12);
  });
  it('loses the fish nobody pulls at', () => {
    const f = casting(() => someFish()); until(f, 'bite'); useRod(f);
    until(f, 'wait');
    expect(f.events).toContain('slipped');
  });
  it('shows the catch and puts it back', () => {
    const freed: string[] = [], f = casting(() => someFish(20, freed)); until(f, 'bite'); useRod(f);
    until(f, 'show', 60, skilled(f));
    expect(freed).toEqual([]);
    let over = false;
    for (let i = 0; i < 600 && !over; i++) over = stepFishing(f, 1 / 60);
    expect(over).toBe(true);
    stopFishing(f);
    expect(freed).toEqual(['free']);
    expect(f.events.slice(-2)).toEqual(['caught', 'home']);
  });
});

it('keeps the fish out of the bank from the hook until it is back in the water', () => {
  for (const [stand, side, spot, room] of [[100, 1, 160, [174, 600]], [160, -1, 100, [114, 600]], [240, -1, 180, [-300, 166]], [120, 1, 180, [-300, 166]]] as const) for (let seed = 1; seed < 9; seed++) {
    const fish = { ...someFish(60), x: room[0] < 0 ? room[0] : room[1], room }, f = newFishing({ stand, side, spot }, () => fish, randomStream(seed));
    startCast(f);
    const dry = () => { if (f.fish) { expect(fish.x).toBeGreaterThanOrEqual(room[0]); expect(fish.x).toBeLessThanOrEqual(room[1]); } };
    until(f, 'bite', 40, dry); useRod(f);
    expect(until(f, 'back', 60, () => { dry(); skilled(f)(); })).toBe(true);
    until(f, 'walk', 2, dry); dry();
  }
});

describe('Arthur with the rod', () => {
  const party = () => { const p = newParty(1000, 50); return p; };
  it('walks to the edge, casts, and is not to be steered away or set to anything else', () => {
    const p = party(), freed: string[] = [], f = newFishing({ stand: 1040, side: 1, spot: 1100 }, () => ({ ...someFish(30, freed), x: 1100 }), randomStream(2));
    expect(goFishing(p, f)).toBe(true);
    for (let i = 0; i < 60 * 6; i++) stepParty(p, 1 / 60, still);
    expect(p.arthur.act).toBe('Fish');
    expect(p.front - p.arthur.y).toBeLessThan(1);
    until(f, 'nibble');
    stepParty(p, 1 / 60, { dx: 1, dz: 0, run: false });
    expect(p.fishing).toBe(f);
    expect(perform(p, 'Roll')).toBe(false);
    const { x, y } = p.arthur;
    for (let i = 0; i < 30; i++) stepParty(p, 1 / 60, { dx: -1, dz: -1, run: true });
    expect(p.arthur).toMatchObject({ x, y });
    expect(freed).toEqual([]);
    cancel(p);
    expect(p.fishing).toBeNull();
    expect(freed).toEqual(['free']);
  });
  it('casts from beside what stands on the edge, or not at all when there is no room', () => {
    const wall = (x: number, w: number) => ({ x0: x - w / 2, x1: x + w / 2, y0: MEADOW_SPAN - 14, y1: MEADOW_SPAN + 4 });
    const p = party(); p.blocks = [wall(1040, 20)];
    const f = newFishing({ stand: 1040, side: 1, spot: 1100 }, () => null);
    expect(goFishing(p, f)).toBe(true);
    expect(Math.abs(f.stand - 1040)).toBeGreaterThan(8);
    for (let i = 0; i < 60 * 8; i++) stepParty(p, 1 / 60, still);
    expect(p.fishing?.stage).toBe('wait');
    p.blocks = [wall(1100, 400)];
    expect(goFishing(p, newFishing({ stand: 1040, side: 1, spot: 1100 }, () => null))).toBe(false);
  });
  it('leaves off when he is sent somewhere, and does not start with the crate in his arms', () => {
    const p = party(), make = () => newFishing({ stand: 1000, side: 1, spot: 1060 }, () => null);
    goFishing(p, make()); walkTo(p, { x: 900, y: 40 });
    expect(p.fishing).toBeNull();
    p.holding = true;
    expect(goFishing(p, make())).toBe(false);
  });
});

describe('the fish and the book', () => {
  it('knows a length for each, and all live somewhere in the pen', () => {
    expect(FISH).toHaveLength(48);
    for (const { id } of FISH) {
      const [a, b] = sizeRange(id);
      expect(a).toBeLessThan(b);
      expect(sizeOf(id, 0)).toBe(a); expect(sizeOf(id, 1)).toBe(b);
      expect(roster.find((s) => s.id === id)?.zone).toBe('water');
    }
    expect([...NIGHT_FEEDERS].every((id) => FISH.some((f) => f.id === id))).toBe(true);
  });
  it('counts the catches and keeps the longest', () => {
    let b = landFish({}, 'FISH-001', 40); b = landFish(b, 'FISH-001', 31); b = landFish(b, 'nope', 9);
    expect(b).toEqual({ 'FISH-001': { n: 2, cm: 40 } });
    expect(fishCaught(b)).toBe(1); expect(fishCaught(undefined)).toBe(0);
  });
  it('reads a damaged save, and merges two', () => {
    expect(sanitizeFish({ 'FISH-001': { n: 2.7, cm: 900 }, 'FISH-002': { n: 0, cm: 5 }, 'FISH-003': 4, x: { n: 1, cm: 1 }, 'FISH-004': { n: 1 } })).toEqual({ 'FISH-001': { n: 2, cm: 75 }, 'FISH-004': { n: 1, cm: 0 } });
    expect(sanitizeFish(null)).toEqual({}); expect(sanitizeFish([1])).toEqual({});
    expect(mergeFish({ 'FISH-001': { n: 3, cm: 30 } }, { 'FISH-001': { n: 1, cm: 50 }, 'FISH-002': { n: 1, cm: 20 } })).toEqual({ 'FISH-001': { n: 3, cm: 50 }, 'FISH-002': { n: 1, cm: 20 } });
  });
  it('sends new kinds sooner, and night feeders by night', () => {
    const r = randomStream(5), tally = (book: object, night: boolean, ids: string[]) => { let n = 0; for (let i = 0; i < 400; i++) if (pickFish(book as never, ids, night, r()) === ids[0]) n++; return n; };
    expect(tally({ 'FISH-002': { n: 4, cm: 1 } }, false, ['FISH-001', 'FISH-002'])).toBeGreaterThan(300);
    expect(tally({}, true, ['FISH-019', 'FISH-001'])).toBeGreaterThan(300);
    expect(pickFish({}, [], false, .5)).toBeNull();
  });
});
