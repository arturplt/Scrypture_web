/**
 * The fireflies as lights: the nearest few that are lit light the ground and whatever else has a normal map, as the sun and moon do. The shader that draws them
 * (penLife.ts) works their place out from the time alone; this works out the same place on the page (the same drift and pulse), so no number goes back and forth.
 * Each light is four numbers: x and y in the scene's pixels, its reach in pixels, how bright (0 is off).
 */
import type { FlySpec } from './penLife';

export const GLOWS = 8;
const TAU = Math.PI * 2;
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (x: number) => x - Math.floor(x);

/** Fills `out` (4 * GLOWS numbers) with the brightest lit fireflies on screen. `night` 0..1, `pos` where Bóbr is, `t` the life clock in seconds. */
export function fireflyGlows(out: Float32Array, flies: readonly FlySpec[], span: number, t: number, pos: number, night: number, W: number, H: number) {
  out.fill(0);
  const on = Math.max(0, Math.min(1, (night - 0.3) * 1.6));
  if (on <= 0 || !(W > 0)) return;
  const dm = W / 1080, found: [number, number, number, number][] = [];
  for (const f of flies) {
    const sc = 0.45 + f.z * 1.1;
    const uu = ((((f.wx - pos * (0.6 + 0.6 * f.z) + span * 1.5) % span) + span) % span) - span * 0.5;
    const m = 0.078 * (0.45 + 1.1 * f.z) + 0.12 * (0.5 + f.z), edge = Math.max(0, Math.min(1, (0.5 - Math.abs(uu) - 0.5 * m) / (0.5 * m)));
    if (edge <= 0) continue;
    const ph = fract((t + f.delay) / f.dur), ddx = f.dx * W / 100, ddy = f.dy * W / 100;
    let dx: number, dy: number;
    if (ph < 0.3) { const e = ease(ph / 0.3); dx = mix(0, ddx, e); dy = mix(0, -0.6 * ddy, e); }
    else if (ph < 0.65) { const e = ease((ph - 0.3) / 0.35); dx = mix(ddx, -0.7 * ddx, e); dy = mix(-0.6 * ddy, ddy, e); }
    else { const e = ease((ph - 0.65) / 0.35); dx = mix(-0.7 * ddx, 0, e); dy = mix(ddy, 0, e); }
    const pul = 0.5 - 0.5 * Math.cos(TAU * (t - fract(f.wx * 13.7) * 4) / f.pulse);
    const bright = (0.3 + 0.55 * pul) * (0.4 + f.z * 0.5) * on * edge;
    found.push([(0.5 + uu) * W + dx, f.top * H + dy, 60 * dm * 1.6 * sc, bright]);
  }
  found.sort((a, b) => b[3] - a[3]);
  for (let i = 0; i < Math.min(GLOWS, found.length); i++) out.set(found[i], i * 4);
}
