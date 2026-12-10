import { describe, expect, it } from 'vitest';
import { addTrack, cleanDraft, emptyDraft, endAngle, EXAMPLES, exampleMap, fits, gripAt, makeLevel, tap, type Example } from './editor';
import { applesLeft, newGame, tick, type Controls, type Game } from './game';
import { DT } from './tuning';
import { TRACK_IDS } from './trackParts';

/** The same simple driver as the level test: for the nearest cone, then the target, at up to `cap` m/s, leaning to stay level. */
function drive(g: Game, cap: number, seconds = 120): Game {
  for (let t = 0; t < seconds && g.status === 'riding'; t += DT) {
    const c = g.car, x = c.chassis.x, level = g.level;
    const left = level.apples.filter((_, i) => !g.taken[i]).sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x));
    const want = (left[0] ?? level.flower)[0], dir = want > x ? 1 : -1;
    let brake = false, turn = false;
    if (dir !== c.dir && Math.abs(want - x) > 1.5) { if (Math.abs(c.chassis.vx) < 1) turn = true; else brake = true; }
    const input: Controls = { turn, gas: !brake && c.chassis.vx * (turn ? -c.dir : c.dir) < cap, brake, tilt: 0 };   // (it never leans: the tracks must be drivable by just holding the gas)
    tick(g, input);
  }
  return g;
}

describe('wooden track', () => {
  it('only the gentlest pieces go on a flat road: steeper ones come one rung at a time', () => {
    const d = emptyDraft();
    const ok = TRACK_IDS.filter(id => fits(d, id, false)).sort();
    expect(ok).toEqual(['slope_01', 'straight_l', 'straight_m', 'straight_s']);
    expect(addTrack(d, 'slope_04')).toBe(d);
    let up = addTrack(d, 'slope_01');
    expect(endAngle(up)).toBe(6);
    expect(fits(up, 'slope_03', false)).toBe(false);
    expect(fits(up, 'slope_02', false)).toBe(true);
    expect(fits(up, 'slope_01', true)).toBe(false);   // a steeper turn downwards is a kink
    up = addTrack(addTrack(up, 'slope_02'), 'slope_03');
    expect(fits(up, 'slope_04', false)).toBe(true);
    expect(fits(up, 'curve_crest', false)).toBe(false);
  });
  it('a piece adds its top edge to the ground, in order, and survives saving', () => {
    const d = addTrack(addTrack(emptyDraft(), 'slope_01'), 'slope_02');
    d.ground.slice(1).forEach((p, i) => expect(p[0]).toBeGreaterThanOrEqual(d.ground[i][0]));
    expect(d.pieces).toHaveLength(2);
    expect(cleanDraft(JSON.parse(JSON.stringify(d)))!.pieces).toHaveLength(2);
    expect(makeLevel(d).wood).toHaveLength(2);
  });
  it('moving a point of a piece turns it back into plain ground; the eraser takes the whole piece', () => {
    const d = addTrack(addTrack(emptyDraft(), 'slope_01'), 'straight_s');
    const g = d.ground[2];
    const erased = tap(d, 'erase', g, 0.2);
    expect(erased.pieces).toHaveLength(1);
    expect(cleanDraft({ ...d, ground: d.ground.filter((_, i) => i !== 3) })!.pieces).toHaveLength(1);
    expect(gripAt(d, g, 0.2)).not.toBeNull();
  });
  it('a gap needs track before it, leaves a floor with spikes under it, and a loop needs flat road', () => {
    const d = emptyDraft();
    expect(fits(d, 'gap_m', false)).toBe(false);
    const up = addTrack(addTrack(d, 'straight_m'), 'gap_m');
    expect(fits(up, 'gap_s', false)).toBe(false);
    const level = makeLevel(up);
    expect(level.floors).toHaveLength(1);
    expect(level.spikes.length).toBeGreaterThan(3);
    expect(level.segments.some(s => s[0] === s[2] && s[3] > s[1])).toBe(true);   // the edges' faces
    expect(fits(addTrack(d, 'slope_01'), 'loop', false)).toBe(true);
    expect(fits(addTrack(addTrack(addTrack(d, 'slope_01'), 'slope_02'), 'slope_03'), 'loop', false)).toBe(false);
    const looped = addTrack(d, 'loop');
    expect(makeLevel(looped).loops).toHaveLength(1);
    expect(fits(looped, 'loop', false)).toBe(false);
    expect(cleanDraft(JSON.parse(JSON.stringify(looped)))!.pieces).toHaveLength(1);
  });
  it.each(Object.keys(EXAMPLES) as Example[])('the example track %s can be finished', name => {
    const d = exampleMap(name);
    expect(d.pieces!.length).toBeGreaterThan(20);
    const level = makeLevel(d), tries: string[] = [];
    for (let cap = 14; cap >= 5; cap -= 0.5) {
      const g = drive(newGame(level), cap);
      if (g.status === 'won') return;
      tries.push(`${cap}: ${g.status} at x=${g.car.chassis.x.toFixed(1)}, ${applesLeft(g)} cones left`);
    }
    throw new Error(tries.join('\n'));
  });
});
