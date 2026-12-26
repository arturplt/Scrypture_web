/// Entry of the pose worker (a Vite module worker, see poseMaker.ts): the software renderer of Arthur and Bóbr, one pose at a time.
import { createActors } from './arthurActors';
import type { PoseDone, PoseJob } from './poseMaker';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: PoseDone | { failed: true }, transfer?: Transferable[]): void; onmessage: ((e: { data: PoseJob }) => void) | null };
const made = new Map<number, { actors: ReturnType<typeof createActors>; outfit: string }>();
scope.onmessage = ({ data: j }) => {
  try {
    let a = made.get(j.stage);
    if (!a) made.set(j.stage, a = { actors: createActors(j.stage), outfit: '' });
    if (a.outfit !== j.outfit) a.actors.wear(a.outfit = j.outfit);
    const { canvas, colour, normal, foot, lamp, tip } = a.actors.scan(j.kind, j.yaw, j.tilt, j.act, j.phase);
    scope.postMessage({ gen: j.gen, key: j.key, n: canvas.width, colour, normal, foot, lamp, tip }, [colour.buffer, normal.buffer]);
  } catch { scope.postMessage({ failed: true }); }
};
