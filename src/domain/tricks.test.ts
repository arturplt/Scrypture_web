import { describe, expect, it } from 'vitest';
import { newGlider, stepGlider, type GlideEnv } from './glider';
import { DEFAULT_PATTERNS, startManeuver, stepManeuver } from './maneuver';
import { newTrickState, stepTricks, resetTricks, type TrickName } from './tricks';

/** Turn the heading through `deg` in a second, with the given bank and climb angle, then hold still: what the trick reader says. */
function turn(deg: number, phi: number, gamma = 0): TrickName[] {
  const g = newGlider(0, 0, 0, 30), t = newTrickState(), got: TrickName[] = [];
  g.z = 30; g.phi = phi; g.gamma = gamma; g.vx = 8; g.vy = 0; g.vz = 0; resetTricks(t, g);
  for (let i = 0; i < 60; i++) { g.psi += (deg * Math.PI / 180) / 60; got.push(...stepTricks(t, g, 1 / 60)); }
  for (let i = 0; i < 60; i++) got.push(...stepTricks(t, g, 1 / 60));
  return got;
}
describe('turning tricks', () => {
  it('half a turn flown upright is a U-turn, a quarter turn is a turn90', () => {
    expect(turn(180, 0.6)).toContain('uTurn'); expect(turn(90, 0.6)).toContain('turn90');
  });
  it('half a turn made upside down (a split S) or straight up and over is not a U-turn', () => {
    expect(turn(180, Math.PI)).not.toContain('uTurn');
    expect(turn(180, 0.3, 1.2)).not.toContain('uTurn');
    expect(turn(90, Math.PI)).not.toContain('turn90');
  });
});

describe('a flown split S and Immelman', () => {
  const still: GlideEnv = { windX: 0, windY: 0, air: () => 0 };
  for (const name of ['Split S', 'Immelman']) it(`${name}: pays its own trick, never a U-turn`, () => {
    const g = newGlider(0, 0, 0.4, 150); for (let i = 0; i < 240; i++) stepGlider(g, { pitch: 0, roll: 0, yaw: 0 }, still, 1 / 60);
    const m = startManeuver(DEFAULT_PATTERNS.find(p => p.name === name)!, g), t = newTrickState(), got: string[] = []; resetTricks(t, g);
    for (let i = 0; i < 60 * 16; i++) { const c = stepManeuver(m, g, 1 / 60); stepGlider(g, c ? { ...c } : { pitch: 0, roll: 0, yaw: 0 }, still, 1 / 60); got.push(...stepTricks(t, g, 1 / 60)); }
    expect(got).not.toContain('uTurn'); expect(got).not.toContain('turn90');
  });
});
