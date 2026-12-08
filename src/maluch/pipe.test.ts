import { describe, expect, it } from 'vitest';
import { newPipe, PIPE, tickPipe, type Pipe } from './pipe';
import { specOf } from './spec';
import { DT } from './tuning';

/** Pump: drive up a wall, and once the climb is spent turn round and drive up the other. */
function pump(spec = specOf()): Pipe {
  const g = newPipe(spec);
  let wait = 0;
  for (let t = 0; t < 30 && g.status === 'riding'; t += DT) {
    const c = g.car, turn = wait <= 0 && c.chassis.x * c.dir > 6 && c.chassis.vy > -0.5;
    wait = turn ? 1 : wait - DT;
    tickPipe(g, { gas: true, brake: false, tilt: 0, turn });
  }
  return g;
}

describe('maluch half pipe', () => {
  it('can be pumped above the lip without crashing, and higher with upgrades', () => {
    const stock = pump(), best = pump(specOf({ engine: 3, tyres: 3, suspension: 3 }));
    expect([stock.status, best.status]).toEqual(['riding', 'riding']);
    expect(stock.top).toBeGreaterThan(PIPE.lip);
    expect(best.top).toBeGreaterThan(stock.top + 0.5);
  });
});
