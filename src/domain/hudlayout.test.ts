import { describe, it, expect } from 'vitest';
import { HUD_IDS, PRESETS, PRESET_IDS, defaultLayoutPrefs, sanitizeLayoutPrefs, resolveLayout, moveItem, hideItem, resetItem, resetPreset, setActive, clampOffset, nextPreset, orientOf, isHidden, offsetOf, isHoriz, turnItem } from './hudlayout';

describe('hud layout', () => {
  it('presets only name known controls and Classic changes nothing', () => {
    for (const id of PRESET_IDS) for (const o of ['p', 'l'] as const) for (const k of Object.keys(PRESETS[id][o])) expect(HUD_IDS as readonly string[]).toContain(k);
    const r = resolveLayout(defaultLayoutPrefs(), 'p', 390, 844); expect(r.hidden).toEqual([]); expect(r.offsets).toEqual({}); expect(r.horiz).toEqual([]);
  });
  it('a preset hides what it does not use, and an edit overrides it item by item', () => {
    let p = setActive(defaultLayoutPrefs(), 'hoops');
    expect(isHidden(p, 'rocket', 'p')).toBe(true); expect(isHidden(p, 'boost', 'p')).toBe(false);
    p = hideItem(p, 'rocket', 'p', false); expect(isHidden(p, 'rocket', 'p')).toBe(false); expect(isHidden(p, 'sky', 'p')).toBe(true);
    expect(isHidden(p, 'rocket', 'l')).toBe(true);   // (the other orientation is its own layout)
    expect(isHidden(setActive(p, 'space'), 'acro', 'p')).toBe(true);
    expect(isHidden(setActive(p, 'classic'), 'acro', 'p')).toBe(false);
  });
  it('offsets are stored as fractions and come back in px for any screen', () => {
    let p = moveItem(defaultLayoutPrefs(), 'gauge', 'p', 39, -84.4, 390, 844);
    expect(resolveLayout(p, 'p', 390, 844).offsets.gauge).toEqual([39, -84]);
    expect(resolveLayout(p, 'p', 360, 800).offsets.gauge).toEqual([36, -80]);
    expect(resolveLayout(p, 'l', 844, 390).offsets.gauge).toBeUndefined();
    p = resetItem(p, 'gauge', 'p'); expect(resolveLayout(p, 'p', 390, 844).offsets.gauge).toBeUndefined();
    p = moveItem(hideItem(p, 'sky', 'p', true), 'eye', 'p', 10, 10, 390, 844); p = resetPreset(p, 'p'); expect(resolveLayout(p, 'p', 390, 844)).toEqual({ offsets: {}, hidden: [], horiz: [] });
  });
  it('edits belong to the preset that was active', () => {
    const p = moveItem(setActive(defaultLayoutPrefs(), 'acro'), 'keys', 'p', 20, 0, 400, 800);
    expect(resolveLayout(p, 'p', 400, 800).offsets.keys).toEqual([20, 0]);
    expect(resolveLayout(setActive(p, 'space'), 'p', 400, 800).offsets.keys).toBeUndefined();
  });
  it('keeps a control on the screen', () => {
    const r = { x: 300, y: 100, w: 42, h: 42 };   // standing at its offset (-10, 0) already
    expect(clampOffset(r, [-10, 0], [200, 0], 390, 844)).toEqual([38, 0]);
    expect(clampOffset(r, [-10, 0], [-900, -900], 390, 844)).toEqual([-310, -100]);
    expect(clampOffset(r, [-10, 0], [0, 900], 390, 844, 4)).toEqual([0, 844 - 4 - 42 - 100]);
  });
  it('sanitises what is read back', () => {
    const s = sanitizeLayoutPrefs({ v: 2, active: 'nope', edits: { acro: { p: { gauge: { dx: 5, dy: 'x', hidden: true }, bogus: { dx: 1 } }, l: 3 }, other: {} } });
    expect(s.active).toBe('classic'); expect(s.edits.acro.p).toEqual({ gauge: { dx: 1, hidden: true } }); expect(s.edits.acro.l).toEqual({});
    expect(sanitizeLayoutPrefs(null)).toEqual(defaultLayoutPrefs()); expect(sanitizeLayoutPrefs({ active: 'space' }).active).toBe('space');
  });
  it('cycles presets and tells the orientation', () => {
    expect(nextPreset('classic')).toBe('acro'); expect(nextPreset('space')).toBe('classic'); expect(orientOf(390, 844)).toBe('p'); expect(orientOf(844, 390)).toBe('l');
  });

  it('each view (flying, free, walking) keeps its own layout', () => {
    let l = defaultLayoutPrefs();
    l = moveItem(l, 'pattern', orientOf(390, 844, 'free'), 40, -20, 390, 844);
    l = moveItem(l, 'throw', orientOf(390, 844, 'foot'), 0, -100, 390, 844);
    expect(orientOf(390, 844, 'fly')).toBe('p'); expect(orientOf(844, 390, 'foot')).toBe('l:foot');
    expect(offsetOf(l, 'pattern', 'p', 390, 844)).toEqual([0, 0]);
    expect(offsetOf(l, 'pattern', 'p:free', 390, 844)).toEqual([40, -20]);
    expect(offsetOf(l, 'throw', 'p:foot', 390, 844)).toEqual([0, -100]);
    expect(offsetOf(l, 'throw', 'p', 390, 844)).toEqual([0, 0]);
    expect(sanitizeLayoutPrefs(JSON.parse(JSON.stringify(l))).edits.classic['p:foot'].throw?.dy).toBeCloseTo(-100 / 844, 6);
    expect(Object.keys(sanitizeLayoutPrefs({ v: 2, edits: { classic: { 'x:y': { pattern: { dx: 1 } } } } }).edits.classic)).toEqual(['p', 'l']);
  });

  it('spaceflight has no minimap or hoop count and lays the altitude bar across the top; the FPV view has no attitude instrument', () => {
    const sp = setActive(defaultLayoutPrefs(), 'space'), r = resolveLayout(sp, 'p', 390, 844);
    for (const id of ['minimap', 'score', 'best'] as const) expect(r.hidden).toContain(id);
    expect(r.horiz).toEqual(['altbar']);
    expect(resolveLayout(defaultLayoutPrefs(), 'p', 390, 844).horiz).toEqual([]);
    expect(isHidden(defaultLayoutPrefs(), 'gauge', 'p')).toBe(false);
    expect(isHidden(defaultLayoutPrefs(), 'gauge', orientOf(390, 844, 'fpv'))).toBe(true);
    const shown = hideItem(defaultLayoutPrefs(), 'gauge', orientOf(390, 844, 'fpv'), false);
    expect(isHidden(shown, 'gauge', 'p:fpv')).toBe(false);   // (the player can bring it back)
    expect(isHoriz(turnItem(defaultLayoutPrefs(), 'altbar', 'p', true), 'altbar', 'p')).toBe(true);
  });

  it('an old shared layout (no version) is dropped once, and the preset kept', () => {
    const old = sanitizeLayoutPrefs({ active: 'space', edits: { space: { p: { gauge: { dx: 0.4 } } } } });
    expect(old.active).toBe('space'); expect(old.edits.space.p).toEqual({}); expect(old.v).toBe(2);
  });
});
