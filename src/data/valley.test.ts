import { describe, expect, it } from 'vitest';
import { createStore } from './store';
import { normalize } from './storage';

const mk = () => { let t = 1000; return createStore(null, () => (t += 1000)); };

describe('building in the valley', () => {
  it('pays for a thing, and gives it all back when it is taken away', () => {
    const s = mk();
    s.actions.addItem('stick', 5); s.actions.addItem('stone', 2);
    const id = s.actions.buildPlace('v-cottage', { stick: 4, stone: 2 }, 10, 0.375)!;
    expect(id).toBeTruthy();
    expect(s.getState().inventory).toMatchObject({ stick: 1, stone: 0 });
    expect(s.getState().valley.placed).toHaveLength(1);
    s.actions.buildMove(id, 12, 0.625, true);
    expect(s.getState().valley.placed[0]).toMatchObject({ x: 12, depth: 0.625, flip: true });
    s.actions.buildMove(id, 12, 0.625, false);
    expect(s.getState().valley.placed[0].flip).toBeUndefined();
    expect(s.actions.buildRemove(id)).toBe(true);
    expect(s.getState().inventory).toMatchObject({ stick: 5, stone: 2 });
    expect(s.getState().valley.placed).toHaveLength(0);
    expect(s.getState().deleted.some(d => d.kind === 'valley' && d.id === id)).toBe(true);
  });
  it('takes nothing when the bag is short', () => {
    const s = mk();
    s.actions.addItem('stick', 1);
    expect(s.actions.buildPlace('v-cottage', { stick: 4 }, 10, 0.375)).toBeNull();
    expect(s.getState().inventory.stick).toBe(1);
    expect(s.getState().valley.placed).toHaveLength(0);
  });
  it('travels, and keeps where he is through a save and load', () => {
    const s = mk();
    s.actions.travel(-2);
    expect(s.getState().valley).toMatchObject({ pos: 126, trip: 1 });
    s.actions.setValleyPos(40.5);
    const back = normalize(JSON.parse(JSON.stringify(s.getState())));
    expect(back.valley).toMatchObject({ pos: 40.5, trip: 1 });
  });
});

it('round-trips Pen excavation through the regular save format', () => {
  const s = mk(), edits = [{x: 25, y: 70, tool: 5}, {x: 80, y: 220, tool: 56}];
  expect(s.actions.editSoil(44, edits)).toBe(true);
  expect(s.actions.editSoil(44, [{x:-1,y:80,tool:2}])).toBe(false);
  expect(normalize(JSON.parse(JSON.stringify(s.getState()))).valley.excavations?.[44].edits).toEqual(edits);
});
