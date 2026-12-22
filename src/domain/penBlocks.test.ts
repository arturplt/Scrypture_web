import { describe, expect, it } from 'vitest';
import { newParty, perform, setBlocks, stepParty, useCrate, walkTo, jump, type Party } from './arthur';
import { BODY_X, BODY_Y, type Block, clear, hit, inside, passable, straight, wayRound, type Ground } from './penBlocks';
import { MEADOW_SPAN } from './penMeadow';

const STILL = { dx: 0, dz: 0, run: false };
const TREE: Block = { x0: 1091, x1: 1109, y0: 73, y1: 80 }, HOUSE: Block = { x0: 1100, x1: 1190, y0: 79, y1: 93 };
const g = (...blocks: Block[]): Ground => ({ blocks, front: MEADOW_SPAN, minX: -Infinity, maxX: Infinity });
/** plays it, and gives how deep in something Arthur ever was */
const run = (p: Party, seconds: number, steer = STILL) => {
  let deep = 0;
  for (let i = 0; i < seconds * 60; i++) { stepParty(p, 1 / 60, steer); for (const b of p.blocks) deep = Math.max(deep, inside(b, p.arthur.x, p.arthur.y)?.depth ?? 0); }
  return deep;
};
const party = (y: number, ...blocks: Block[]) => { const p = newParty(1000, y); p.crateHere = false; setBlocks(p, blocks); return p; };

describe('solid things', () => {
  it('takes up its foot and room for a body, no more', () => {
    expect(inside(TREE, 1100, 76)).not.toBeNull();
    expect(inside(TREE, 1100, 80 + BODY_Y + .1)).toBeNull();
    expect(inside(TREE, 1109 + BODY_X + .1, 76)).toBeNull();
  });
  it('finds the free place nearest to one that is not', () => {
    for (let x = 1080; x < 1210; x += 7) for (let y = 0; y <= MEADOW_SPAN; y += 5) { const at = clear(g(TREE, HOUSE), { x, y }); expect(hit(g(TREE, HOUSE), at.x, at.y, .01), `${x} ${y}`).toBe(false); }
  });
  it('finds a way round a row of houses', () => {
    const all = g(HOUSE, { ...HOUSE, x0: 1180, x1: 1290 }), from = { x: 1150, y: 105 }, way = wayRound(all, from, { x: 1150, y: 60 });
    expect(way.length).toBeGreaterThan(1);
    expect(way[way.length - 1]).toMatchObject({ x: 1150, y: 60 });
    [from, ...way].reduce((a, b) => { expect(straight(all, a, b)).toBe(true); return b; });
  });
  it('is not solid when it would shut him in', () => {
    expect(passable(TREE, MEADOW_SPAN)).toBe(true);
    expect(passable({ ...TREE, y0: 0, y1: 14 }, 10)).toBe(false);
  });
});

describe('Arthur among them', () => {
  it.each([70, 74, 76.5, 77, 80])('steered along the valley at a tree (%d), he slides round it', (y) => {
    for (const fast of [false, true]) {
      const p = party(y, TREE);
      expect(run(p, 5, { dx: 1, dz: 0, run: fast })).toBeLessThan(.1);
      expect(p.arthur.x).toBeGreaterThan(1130);
    }
  });
  it.each([[0, 14], [97, MEADOW_SPAN]])('slides round the open side of what stands at the edge of the meadow (%d to %d)', (y0, y1) => {
    for (let y = y0; y <= y1; y += 1) {
      const p = party(y, { x0: 1060, x1: 1096, y0, y1 });
      run(p, 6, { dx: 1, dz: 0, run: false });
      expect(p.arthur.x, `from ${y}`).toBeGreaterThan(1120);
    }
  });
  it('stops at the front of a house, and walks behind it', () => {
    const p = party(105, HOUSE);
    p.arthur.x = 1145;
    run(p, 3, { dx: 0, dz: -1, run: true });
    expect(p.arthur.y).toBeCloseTo(93 + BODY_Y, 1);
    walkTo(p, { x: 1145, y: 60 });
    expect(run(p, 8)).toBeLessThan(.1);
    expect(p.arthur).toMatchObject({ x: 1145, y: 60 });
  });
  it('sent into a house, goes as near as he can and stops', () => {
    const p = party(105, HOUSE);
    walkTo(p, { x: 1145, y: 86 });
    run(p, 6);
    expect(p.target).toBeNull();
    expect(p.arthur.act).toBe('Idle');
    expect(Math.abs(p.arthur.x - 1145)).toBeLessThan(2);
  });
  it('gives up where there is no way', () => {
    const p = party(60, { x0: 1040, x1: 1050, y0: 1, y1: 60 }, { x0: 1040, x1: 1050, y0: 60, y1: 110 });
    p.minX = 900; p.maxX = 1200;
    walkTo(p, { x: 1150, y: 60 });
    run(p, 8);
    expect(p.target).toBeNull();
    expect(p.arthur.x).toBeLessThan(1050);
  });
  it('jumps over a low rock, but not through a tree', () => {
    for (const [low, over] of [[true, true], [undefined, false]] as const) {
      const p = party(60, { x0: 1040, x1: 1052, y0: 0, y1: 105, low });
      run(p, .15, { dx: 1, dz: 0, run: true });
      jump(p);
      run(p, .6, { dx: 1, dz: 0, run: true });
      expect(p.arthur.x > 1052).toBe(over);
    }
  });
  it('is eased out from under what is put up on top of him, and set down beside it at the start', () => {
    const p = party(60);
    setBlocks(p, [{ x0: 5000, x1: 5010, y0: 0, y1: 5 }]);
    setBlocks(p, [{ x0: 960, x1: 1040, y0: 55, y1: 67 }]);
    stepParty(p, 1 / 60, STILL);
    expect(Math.abs(p.arthur.y - 60)).toBeLessThan(3);
    run(p, 1);
    expect(hit(g(...p.blocks), p.arthur.x, p.arthur.y, .01)).toBe(false);
    const q = party(76, { ...TREE, x0: 991, x1: 1009 });
    expect(hit(g(...q.blocks), q.arthur.x, q.arthur.y, .01)).toBe(false);
  });
  it('fetches the crate from behind a house, and never sets it down in one', () => {
    const p = newParty(1000, 105);
    Object.assign(p.crate, { x: 1145, y: 70 });
    setBlocks(p, [HOUSE]);
    useCrate(p);
    expect(run(p, 10)).toBeLessThan(.1);
    expect(p.holding).toBe(true);
    useCrate(p, { x: 1145, y: 86 });
    run(p, 10);
    expect(p.holding).toBe(false);
    expect(hit(g(HOUSE), p.crate.x, p.crate.y, .5)).toBe(false);
  });
  it('pushes the crate up to a tree and no further', () => {
    const p = newParty(1000, 76);
    Object.assign(p.crate, { x: 1060, y: 76 });
    setBlocks(p, [TREE]);
    perform(p, 'Push');
    run(p, 8);
    expect(p.haul).toBeNull();
    expect(p.crate.x).toBeLessThan(1091 - BODY_X + 1);
    expect(p.crate.x).toBeGreaterThan(1070);
  });
});

describe('Bóbr among them', () => {
  it('comes after Arthur without going through anything', () => {
    const p = party(105, HOUSE, { x0: 1210, x1: 1240, y0: 90, y1: 104 }, { x0: 1250, x1: 1270, y0: 60, y1: 72 });
    walkTo(p, { x: 1300, y: 66 });
    let deep = 0;
    for (let i = 0; i < 60 * 12; i++) { stepParty(p, 1 / 60, STILL); for (const b of p.blocks) deep = Math.max(deep, inside(b, p.bobr.x, p.bobr.y)?.depth ?? 0); }
    expect(p.arthur.x).toBeCloseTo(1300, 0);
    expect(Math.abs(p.bobr.x - 1300)).toBeLessThan(80);
    expect(deep).toBeLessThan(.1);
  });
  it('reaches what lies under a tree', () => {
    const p = party(76, TREE);
    p.loot = { x: 1100, y: 76 };
    let found = false;
    for (let i = 0; i < 60 * 4 && !found; i++) { stepParty(p, 1 / 60, STILL); found = p.found; }
    expect(found).toBe(true);
  });
});
