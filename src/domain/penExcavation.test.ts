import { expect, it } from 'vitest';
import { DIG, ENTRANCE, excavate, habitats } from './penExcavation';
import { generateChunk, residents } from './penWorld';
import { mergeValley, sanitizeValley, VALLEY_PW } from './valley';

it('painting and decorating preserve the seeded underground in every region', () => {
  for (let i = 0; i < VALLEY_PW; i++) {
    const c = generateChunk(i);
    excavate(c, [1, 16, 29, 38, 39, 53].map(tool => ({x: 100, y: 200, tool})));
    expect(c).toEqual(generateChunk(i));
  }
});

it('all room styles branch from a real entrance along exactly the carved waypoints', () => {
  for (let k = 0; k < habitats.length; k++) {
    const c = generateChunk(43);
    const before = generateChunk(43);
    expect(excavate(c, [{x: 97, y: 300, tool: 54+k}])).toBe(1);
    const path = c.routes[0], branch = c.passages[c.passages.length-1];
    expect(c.entrances).toContainEqual(path[0]);
    expect(path.slice(-branch.points.length)).toEqual(branch.points);
    expect(c.passages.slice(0,-1)).toEqual(before.passages);
    expect(c.chambers[c.chambers.length-1]).toMatchObject(path[path.length-1]);
    expect(branch.points.length).toBeGreaterThan(3);
    expect(residents(c).some(a => a.shelter === 'burrow' && a.path[0] === path[0])).toBe(true);
  }
});

it('keeps new entrances usable when another branch is removed and protects open water', () => {
  const hole = {x: 80, y: 0, tool: ENTRANCE}, dig = {x: 157, y: 350, tool: DIG};
  const c = generateChunk(43), other = generateChunk(43);
  expect(excavate(c, [dig, hole])).toBe(2);
  expect(excavate(other, [hole])).toBe(1);
  expect(c.routes[1]).toEqual(other.routes[0]);
  expect(c.routes[1][0]).toEqual({x:80, y:0});
  expect(excavate(generateChunk(58), [{...dig,y:50}])).toBe(0);
  expect(excavate(generateChunk(0), [hole,dig])).toBe(0);
});

it('validates saves and merges the latest edit per chunk, including erasure', () => {
  const edit = {x:80, y:100, tool:56};
  const older = sanitizeValley({excavations: {43:{at:1, edits:[edit]}, 44:{at:2, edits:[edit,{...edit,x:256},{...edit,tool:23}]}}});
  const newer = sanitizeValley({excavations:{43:{at:3,edits:[]}}});
  expect(mergeValley(older,newer,new Set()).excavations).toEqual({43:{at:3,edits:[]},44:{at:2,edits:[edit]}});
});
