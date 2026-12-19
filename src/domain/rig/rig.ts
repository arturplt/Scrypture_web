/** Bóbr's rig: his finished picture in layers (see scripts/build-bobr-rig.mjs), hung on one another by their pivots. Pure; all numbers are native sprite pixels, y down. */
import baby from './data/baby.json';
import adult from './data/adult.json';
import ancient from './data/ancient.json';
import hatchling from './data/hatchling.json';
import young from './data/young.json';

export const RIG_STAGES = ['hatchling', 'baby', 'young', 'adult', 'ancient'] as const;
export type RigStage = (typeof RIG_STAGES)[number];

export interface RigPart {
  id: string;
  file: string;
  parent: string | null;
  z: number;
  size: number[];
  origin: number[];
  pivot: number[];
  pivot_world: number[];
  offset_from_parent_pivot: number[] | null;
  /* Optional equipment, held props and alternative sprite names. */ gear?: boolean;
  prop?: boolean;
  variants: string[];
}
export interface Rig {
  stage: string;
  canvas: number[];
  ground_anchor: number[];
  /** the expressions its head has besides the neutral one */ faces: string[];
  parts: RigPart[];
}

export type Face = 'neutral' | 'blink' | 'happy' | 'open' | 'curious' | 'surprised' | 'sad' | 'sleep';
/** the pictures a stage needs: one per part, and one per other expression */
export const imageNames = (rig: Rig) => [
  ...rig.parts.map((p) => p.id),
  ...rig.parts.flatMap((p) => p.variants.map((v) => `${p.id}@${v}`)),
];

export const RIGS: Record<RigStage, Rig> = { hatchling, baby, young, adult, ancient };

/** How one part is moved from the rest pose. `a`: degrees clockwise about its pivot; `x`, `y`: slide in its parent's frame*/
export interface PartPose {
  z?: number;
  variant?: string;
  hidden?: boolean;
  a?: number;
  x?: number;
  y?: number;
}
export type Pose = Record<string, PartPose>;

/** Where a part ends up: its pivot in the canvas and its total turn. */
export interface Placed {
  part: RigPart;
  variant?: string;
  x: number;
  y: number;
  angle: number;
}

export function turn(x: number, y: number, deg: number): [number, number] {
  const r = (deg * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
}

/** Every part placed, back to front. Pivots are rounded to whole pixels only for the result, so children do not collect rounding. */
export function solve(rig: Rig, pose: Pose = {}, view?: string): Placed[] {
  const byId = new Map(rig.parts.map((p) => [p.id, p]));
  const done = new Map<string, { x: number; y: number; angle: number }>();
  const place = (part: RigPart): { x: number; y: number; angle: number } => {
    const had = done.get(part.id);
    if (had) return had;
    const own = pose[part.id] ?? {};
    const [px, py] = part.pivot_world;
    const parent = part.parent ? byId.get(part.parent) : undefined;
    let x = px + (own.x ?? 0),
      y = py + (own.y ?? 0),
      angle = own.a ?? 0;
    if (parent) {
      const up = place(parent);
      const [dx, dy] = turn(x - parent.pivot_world[0], y - parent.pivot_world[1], up.angle);
      x = up.x + dx;
      y = up.y + dy;
      angle += up.angle;
    }
    const at = { x, y, angle };
    done.set(part.id, at);
    return at;
  };
  return rig.parts
    .filter(
      (p) =>
        !pose[p.id]?.hidden &&
        (!p.prop || pose[p.id]?.hidden === false) &&
        !(view === 'rear' && ['eye', 'eyeBack', 'glasses', 'mouth', 'beard', 'belly'].includes(p.id)) &&
        !(view === 'profile' && ['eyeBack', 'glasses'].includes(p.id)),
    )
    .sort((a, b) => (pose[a.id]?.z ?? a.z) - (pose[b.id]?.z ?? b.z))
    .map((part) => {
      const at = place(part);
      return {
        part,
        variant: pose[part.id]?.variant ?? (part.id === 'head' ? view : undefined),
        x: Math.round(at.x),
        y: Math.round(at.y),
        angle: at.angle,
      };
    });
}

/** Moved rotation centres, by part. The rest picture stays as it was. */
export type Nudges = Record<string, [number, number]>;

export function nudged(rig: Rig, nudges: Nudges): Rig {
  const moved = rig.parts.map((p) => {
    const [dx, dy] = nudges[p.id] ?? [0, 0];
    return { ...p, pivot: [p.pivot[0] + dx, p.pivot[1] + dy], pivot_world: [p.pivot_world[0] + dx, p.pivot_world[1] + dy] };
  });
  const byId = new Map(moved.map((p) => [p.id, p]));
  return {
    ...rig,
    parts: moved.map((p) => {
      const up = p.parent ? byId.get(p.parent) : undefined;
      return {
        ...p,
        offset_from_parent_pivot: up ? [p.pivot_world[0] - up.pivot_world[0], p.pivot_world[1] - up.pivot_world[1]] : null,
      };
    }),
  };
}
