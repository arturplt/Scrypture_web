/** The planner's and the sky overview's picture as a 3D scene (see view3d.ts): the body, the moon's path, the plane's orbit, the path after a burn and the encounter. */
import { BODIES, MOON, MOON_ORBIT, MOON_SOI_R } from '../domain/bodies';
import { moonState } from '../domain/ephemeris';
import { elements, cross, dot, len, mul, sub, unit, type V3 } from '../domain/kepler';
import { coast, type SpaceState } from '../domain/space';
import type { PathPreview } from '../domain/nodes3';
import type { Scene } from './view3d';

export type Focus = 'fit' | 'orbit' | 'moon' | 'sky';
const MOON_T = 2 * Math.PI * Math.sqrt(Math.pow(MOON_ORBIT.a, 3) / BODIES.planet.mu);   // (one lap of the moon, s)

export function buildOrbitScene(sp: SpaceState, pv: PathPreview, o: { W: number; H: number; focus: Focus; sun?: V3 }): Scene {
  const body = BODIES[sp.body], planet = sp.body === 'planet';
  const m = planet ? moonState(sp.t) : null, n = planet ? unit(cross(m!.r, m!.v)) : unit(cross(sp.r, sp.v));
  const ex = unit(sub(sp.r, mul(n, dot(sp.r, n)))), ext = (pts: V3[]) => pts.reduce((a, q) => Math.max(a, len(q)), 0);
  const fit = Math.max(ext(pv.raw.cur), ext(pv.raw.post), pv.raw.moonAt ? len(pv.raw.moonAt) + MOON_SOI_R : 0, body.R * 1.4);
  const reach = o.focus === 'moon' ? MOON_ORBIT.a * 1.2 : o.focus === 'sky' ? MOON_ORBIT.a * 3 : o.focus === 'orbit' ? Math.max(ext(pv.raw.cur), body.R * 1.4) * 1.12 : fit * 1.1;
  const sc: Scene = { W: o.W, H: o.H, reach: planet ? Math.max(reach, body.R * 1.3) : reach, ex, n, body: { R: body.R, color: planet ? '#3aa655' : '#a8a8b8', dark: planet ? '#16405a' : '#3a3a48', sun: o.sun }, paths: [], marks: [], balls: [], arrow: o.sun ? { dir: o.sun, color: '#ffd54f' } : undefined };
  if (planet) {
    const ring: V3[] = []; for (let i = 0; i <= 90; i++) ring.push(moonState(sp.t + (i / 90) * MOON_T).r);
    sc.paths.push({ pts: ring, color: '#34406a', width: 1, dash: true });
    sc.balls.push({ c: m!.r, r: MOON_SOI_R, color: '#4a5a80', dash: true });
    sc.balls.push({ c: m!.r, r: MOON.R, color: '#d8d8e8', fill: '#d8d8e8', minPx: 2 });
    sc.marks.push({ p: m!.r, color: '#d8d8e8', label: 'MOON', size: 1, drop: true });
  }
  sc.paths.push({ pts: pv.raw.cur, color: '#4fd0ff' });
  if (pv.raw.post.length) sc.paths.push({ pts: pv.raw.post, color: pv.event.kind === 'soi-in' ? '#7dff9a' : '#ffb347' });
  const el = elements({ r: sp.r, v: sp.v }, body.mu);
  if (el.bound && Number.isFinite(el.tApo)) sc.marks.push({ p: coast(sp, el.tApo).r, color: '#8fe0ff', label: 'AP', size: 3 });
  if (Number.isFinite(el.tPeri) && el.tPeri > 0) sc.marks.push({ p: coast(sp, el.tPeri).r, color: '#8fe0ff', label: 'PE', size: 3 });
  if (pv.raw.node) sc.marks.push({ p: pv.raw.node, color: '#ffd54f', label: 'NODE', drop: true });
  if (pv.raw.moonAt) {
    sc.balls.push({ c: pv.raw.moonAt, r: MOON_SOI_R, color: '#7dff9a', dash: true });
    sc.balls.push({ c: pv.raw.moonAt, r: MOON.R, color: '#7dff9a', fill: '#7dff9a', minPx: 2 });
    sc.marks.push({ p: pv.raw.moonAt, color: '#7dff9a', label: 'ENC', size: 1, drop: true });
  }
  sc.marks.push({ p: sp.r, color: '#ffffff', label: 'YOU', drop: true });
  return sc;
}
