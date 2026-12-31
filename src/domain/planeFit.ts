/**
 * The paper plane against the ground: how high its middle must be drawn so that no part of it goes into a terrace beside it, and its shadow laid over the steps.
 * Map coordinates: x east, y SOUTH, heights up, all in tiles.
 */
import { chartDir, eyeFrame } from './cube';

export type GroundAt = (x: number, y: number) => number;
/** The plane's own directions (nose, right wing, back) in x east, y south, z UP. */
export interface PlaneAxes { f: number[]; r: number[]; u: number[] }

/** From a heading on the map with a roll and a pitch, or from the glider's own nose and top (`basis`: x east, y NORTH, z up). */
export function planeAxes(dx: number, dy: number, roll: number, pitch: number, basis?: { f: ArrayLike<number>; u: ArrayLike<number> }): PlaneAxes {
  if (basis) {
    const F = basis.f, U = basis.u;
    return { f: [F[0], -F[1], F[2]], u: [U[0], -U[1], U[2]], r: [F[1] * U[2] - F[2] * U[1], -(F[2] * U[0] - F[0] * U[2]), F[0] * U[1] - F[1] * U[0]] };
  }
  const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const u1 = [-dy * sr, dx * sr, cr];
  return { r: [-dy * cr, dx * cr, -sr], f: [dx * cp + u1[0] * sp, dy * cp + u1[1] * sp, u1[2] * sp], u: [u1[0] * cp - dx * sp, u1[1] * cp - dy * sp, u1[2] * cp] };
}

/** The corners of the model that touch things first (forward, right, up; the model is 1 long): the nose, the wing tips, the tail, and the fold underneath. From src/assets/paper_plane.glb. */
export const PLANE_POINTS: readonly (readonly [number, number, number])[] = [
  [0.5, 0, 0.084], [-0.374, -0.171, 0.086], [-0.373, 0.171, 0.091], [-0.5, -0.148, 0.086], [-0.5, 0.148, 0.09], [-0.441, 0.002, -0.091], [0.054, 0, 0.014],
  [-0.475, -0.036, 0.082], [-0.475, 0.036, 0.083], [-0.124, 0, 0.09],
  [0.063, -0.086, 0.085], [0.063, 0.086, 0.087],   // (half way along the front edge of each wing: a step can come up between the nose and a tip)
];

/** The least height of the plane's middle over the ground right under it that keeps every point `gap` above the ground below that point. */
export function restHeight(a: PlaneAxes, len: number, x: number, y: number, ground: GroundAt, gap: number): number {
  const g0 = ground(x, y); let h = -Infinity;
  for (const [f, r, u] of PLANE_POINTS) {
    const px = x + (a.f[0] * f + a.r[0] * r + a.u[0] * u) * len, py = y + (a.f[1] * f + a.r[1] * r + a.u[1] * u) * len, pz = (a.f[2] * f + a.r[2] * r + a.u[2] * u) * len;
    h = Math.max(h, ground(px, py) - g0 - pz + gap);
  }
  return h;
}

/** Eases towards `want`: `up` seconds to rise, `down` to sink (time constants). */
export const easeTo = (v: number, want: number, dt: number, up: number, down: number): number => v + (want - v) * (1 - Math.exp(-dt / (want > v ? up : down)));

/** Where the light carries a point at height `z` (above sea level) to: along (sx, sy) for each tile it falls, onto the ground it meets there. A few rounds settle which step that is. */
export function castDown(x: number, y: number, z: number, sx: number, sy: number, ground: GroundAt): [number, number, number] {
  let g = ground(x, y), px = x, py = y;
  for (let i = 0; i < 4; i++) {
    const h = Math.max(0, z - g); px = x + h * sx; py = y + h * sy;
    const n = ground(px, py); if (Math.abs(n - g) < 1e-6) break;
    g = n;
  }
  return [px, py, g];
}

/** Cells along and across each half of the shadow. */
export const SHADOW_CELLS = 10;
/**
 * The plane's shadow as small flat pieces, each lying on the ground below its own middle, so over a ledge the shadow breaks and goes on along the shelf below instead of hanging in the air.
 * `put` gets the four corners of each piece (x, y) and its ground height. The outline is the plane's seen from above: the nose, the two tips and the tail between them.
 */
export function shadowPieces(a: PlaneAxes, len: number, x: number, y: number, z: number, sx: number, sy: number, ground: GroundAt, put: (c: readonly [number, number][], g: number) => void): void {
  const P = PLANE_POINTS, at = (p: readonly number[]) => [0, 1, 2].map(k => (a.f[k] * p[0] + a.r[k] * p[1] + a.u[k] * p[2]) * len);
  const nose = at(P[0]), ring = [at(P[2]), at(P[4]), at(P[3]), at(P[1])], N = SHADOW_CELLS;
  /** a flat plane over level ground needs no pieces */
  const g0 = ground(x, y), level = ring.concat([nose]).every(q => Math.abs(castDown(x + q[0], y + q[1], z + q[2], sx, sy, ground)[2] - g0) < 1e-6);
  const nu = level ? 1 : N;
  for (let k = 0; k < 3; k++) {
    const nv = level ? 1 : k === 1 ? N : 2;   // (the middle triangle is the wide one)
    const pt = (i: number, j: number) => { const t = i / nu, s = j / nv; return [0, 1, 2].map(q => nose[q] + (ring[k][q] + (ring[k + 1][q] - ring[k][q]) * s - nose[q]) * t); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const c = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], m = [0, 1, 2].map(q => (c[0][q] + c[1][q] + c[2][q] + c[3][q]) / 4);
      const g = castDown(x + m[0], y + m[1], z + m[2], sx, sy, ground)[2];
      put(c.map(q => { const h = Math.max(0, z + q[2] - g); return [x + q[0] + h * sx, y + q[1] + h * sy] as [number, number]; }), g);
    }
  }
}

/** The plane sizes of the settings slider, metres long. */
export const PLANE_SIZES = [0.3, 0.5, 0.8, 1.2, 2, 3, 4, 6, 8];

/**
 * How far the ball moves a point of the flat chart, seen from the eye (x east, y south, Z DOWN): the ground is bent onto the planet by `curveK` (see the vertex shader in worldgl.ts), the plane is drawn rigid, so
 * the whole plane has to be moved as far as the ground under it, or near a corner of the cube, where the chart's grid is skewed against the ball, it stands beside its own shadow.
 */
export function bendOffset(x: number, y: number, z: number, eye: ArrayLike<number>, R: number, curveK: number): [number, number, number] {
  const fr = R > 0 ? eyeFrame(eye[0], eye[1]) : null, d = [0, 0, 0]; if (!fr || !chartDir(x, y, d)) return [0, 0, 0];
  const at = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const s = Math.max(0, Math.min(1, (R * Math.acos(Math.max(-1, Math.min(1, at(d, fr.up)))) / R - 0.05) / 0.3)), k = Math.max(curveK, s * s * (3 - 2 * s));
  if (k <= 0) return [0, 0, 0];
  const w = [0, 1, 2].map(i => (d[i] - fr.up[i]) * R - d[i] * z);
  return [(at(w, fr.east) - (x - eye[0])) * k, (at(w, fr.south) - (y - eye[1])) * k, (-at(w, fr.up) - z) * k];
}
