import { expect, it } from 'vitest';
import { CloudSim } from './simulation';
import { DEFAULT_SIDE, sideLayerViews } from './sideScene';
import { manifest, testEnv } from './testkit';

it('keeps the plans of a very wide sky instead of making them again every second', () => {
  let asked = 0;   // (each plan asks for the hour once)
  const sim = new CloudSim({ ...testEnv(1618, { windGain: 8 }), hourAt: () => { asked++; return 23; } }, manifest());
  sim.setLayerViews(sideLayerViews({ width: 2550, height: 900, horizon: 900, pxScale: 1, camPx: 0, focusX: 0, focusY: 0 }, { ...DEFAULT_SIDE, parallaxScale: .25 }, []));
  sim.seek(3e7);
  const first = asked;
  expect(first).toBeGreaterThan(5000);
  asked = 0;
  for (let i = 0; i < 10; i++) sim.advance(1);
  expect(asked).toBeLessThan(first / 4);
});
