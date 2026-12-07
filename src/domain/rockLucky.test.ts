import { describe, expect, it } from 'vitest';
import { initGame, step, throwRock, setPower, type GameState, type Target } from './rockgame';

const rng = () => 0.5;
/** A game with one rock in the air and one still target right on it. */
const shot = (spawnedAfter: boolean): GameState => {
  const g = throwRock(setPower(initGame('PRACTICE', 0, rng), 0.5)), rock = g.rocks[0];
  const target: Target = { ...g.targets[0], id: spawnedAfter ? rock.id + 1 : rock.id - 1, x: rock.x, y: rock.y, movement: 'STATIC' };
  return { ...g, targets: [target] };
};

describe('lucky shot', () => {
  it('pays double for a target that appeared after the throw', () => {
    const plain = step(shot(false), 0.01, 0, rng).hits[0], lucky = step(shot(true), 0.01, 0, rng).hits[0];
    expect(plain.lucky).toBe(false);
    expect(lucky.lucky).toBe(true);
    expect(Math.abs(lucky.points - 2 * plain.points)).toBeLessThanOrEqual(1);
  });
});
