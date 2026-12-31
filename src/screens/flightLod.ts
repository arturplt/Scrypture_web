import { cubeRadius, eyeFrame, faceOverHorizon, FACES, type V3 } from '../domain/cube';
import { farLevelFor } from '../domain/terrace';

/** Once a ring drops out, descend 10% below its threshold before bringing it
 * back. Speed has its own dead band because 60 m/s skips several rings at once. */
export function flightLod(height: number, speed: number, from: readonly number[], previous: number, fast: boolean) {
  fast = speed > (fast ? 54 : 60);
  const demand = Math.max(height, fast ? speed * 25 : 0);
  const level = Math.max(farLevelFor(demand, from), Math.min(previous, farLevelFor(demand / 0.9, from)));
  return { level, fast };
}

/** Coarse globe coverage for this camera. Use the same conservative horizon as
 * the renderer and start with the face under the eye, including at a cut edge. */
export function visibleGroundFaces(size: number, eye: V3): number[] {
  const up = eyeFrame(eye[0], eye[1])?.up, radius = cubeRadius(size);
  const score = (i: number) => {
    const c = FACES[i].c;
    return up ? c[0] * up[0] + c[1] * up[1] + c[2] * up[2] : 0;
  };
  return FACES.map((_, i) => i)
    .filter(i => !up || !faceOverHorizon(i, up, radius, Math.abs(eye[2]), radius * 0.06))
    .sort((a, b) => score(b) - score(a));
}

export interface RingCentre { x: number; y: number }

/** Coarsest missing coverage first. A centre is recorded only once the whole
 * replacement is on the GPU, so an in-flight upload never counts as coverage. */
export function nextGroundMesh(
  rings: readonly { moveBy: number }[], centres: readonly (RingCentre | null)[], first: number,
  x: number, y: number, visible: readonly number[], faces: readonly boolean[],
  /** where each ring should be centred, when that is not on the plane (see flightStream.ts) */ aim?: (ring: number) => RingCentre,
): number | null {
  for (const face of visible) if (!faces[face]) return rings.length + face;
  for (let i = rings.length - 1; i >= first; i--) {
    const at = centres[i], want = aim?.(i);
    if (!at || Math.hypot(at.x - (want?.x ?? x), at.y - (want?.y ?? y)) >= rings[i].moveBy) return i;
  }
  const spare = faces.indexOf(false);
  return spare < 0 ? null : rings.length + spare;
}
