import { describe, it, expect } from 'vitest';
import { farAxes } from './bodymaps';
import { moonBasis, moonState, dirToMoon } from './ephemeris';

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const eye = { east: [1, 0, 0], south: [0, 1, 0], up: [0, 0, 1] };   // (an eye whose local axes are the cube axes, up the third)

describe('far body axes', () => {
  it('the moon seen from the planet: the three axes are an orthonormal frame', () => {
    const [x, y, z] = farAxes(eye, true, 1000, 1000), cx = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    expect(dot(x, x)).toBeCloseTo(1, 6); expect(dot(x, y)).toBeCloseTo(0, 6); expect(Math.abs(dot(cx, z))).toBeCloseTo(1, 6);
  });
  it('the moon is tidally locked: its +x looks at the planet, i.e. against the moon\'s position', () => {
    const t = 5000, m = moonState(t).r, [x] = farAxes(eye, true, t, t), l = Math.hypot(m[0], m[1], m[2]);
    expect(dot(x, [-m[0] / l, -m[1] / l, m[2] / l])).toBeCloseTo(1, 5);   // (the eye's third local axis is minus up: this eye's up is +z, so z flips)
  });
  it('the planet seen from the moon: the planet axes in the moon frame of the visit', () => {
    const t0 = 7000, [x, y, z] = farAxes(eye, false, t0, t0), [ex, ey, ez] = moonBasis(t0);
    expect(x[0]).toBeCloseTo(ex[0], 6); expect(x[1]).toBeCloseTo(ey[0], 6); expect(-x[2]).toBeCloseTo(ez[0], 6);
    expect(dot(y, y)).toBeCloseTo(1, 6); expect(dot(z, z)).toBeCloseTo(1, 6);
    // a planet-fixed vector round-trips: its map coordinates (dotted with the three axes) are its own
    const v = [0.3, -0.5, 0.81], l = Math.hypot(v[0], v[1], v[2]), u = [v[0] / l, v[1] / l, v[2] / l], inMoon = dirToMoon(t0, u as [number, number, number]);
    const local = [inMoon[0], inMoon[1], -inMoon[2]];
    expect(dot(local, x)).toBeCloseTo(u[0], 5); expect(dot(local, y)).toBeCloseTo(u[1], 5); expect(dot(local, z)).toBeCloseTo(u[2], 5);
  });
});
