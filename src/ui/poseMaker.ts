/**
 * Arthur's and Bóbr's poses, drawn ahead by a worker (pose.worker.ts): the one wanted now first, then the rest of the same movement the same way
 * round, so that it is there before he gets to it. Until a pose comes the layer shows the one before it (arthurLayer.ts).
 */
export interface PoseAsk { kind: 'arthur' | 'bobr'; act: string; /** which of the TURNS ways he faces */ rot: number; f: number; /** how many pictures the movement has */ frames: number }
export interface PoseJob { gen: number; stage: number; outfit: string; key: string; kind: PoseAsk['kind']; yaw: number; tilt: number; act: string; phase: number }
/** a drawn pose without its canvas: `n` its side */
export interface PoseDone { gen: number; key: string; n: number; colour: Uint32Array; normal: Uint32Array; foot: readonly number[]; lamp: readonly number[] | null; tip: readonly number[] | null }

export const poseKey = (kind: string, act: string, rot: number, f: number) => `${kind}/${act}/${rot}/${f}`;

/** What to draw next: of what is wanted and not there, else the first one missing ahead of either of them. */
export function nextPose(want: ReadonlyMap<string, PoseAsk>, ahead: ReadonlyMap<string, PoseAsk>, there: (key: string) => boolean): PoseAsk | null {
  for (const a of want.values()) if (!there(poseKey(a.kind, a.act, a.rot, a.f))) return a;
  for (let k = 1; ; k++) {
    let more = false;
    for (const a of ahead.values()) {
      if (k >= a.frames) continue;
      more = true;
      const f = (a.f + k) % a.frames;
      if (!there(poseKey(a.kind, a.act, a.rot, f))) return { ...a, f };
    }
    if (!more) return null;
  }
}

/** movements that look alike enough for one to stand in for another for a moment: nobody's hands are full, and each is drawn alone */
const PLAIN = new Set(['Idle', 'Walk', 'Run', 'Jump', 'Land', 'Crouch', 'Crouch walk', 'Crouch down', 'Rise']);
export const standsIn = (shown: string, wanted: string) => shown === wanted || (PLAIN.has(shown) && PLAIN.has(wanted));

/** `look`: whose models (Bóbr's stage, Arthur's clothes); `there`: it is kept or on its way back; `got` takes a finished one */
export function createPoseMaker(turn: number, tilt: number, look: () => { stage: number; outfit: string }, there: (key: string) => boolean, got: (d: PoseDone, wanted: boolean) => void) {
  let worker: Worker | null = null, gen = 0, busy: string | null = null;
  const want = new Map<string, PoseAsk>(), ahead = new Map<string, PoseAsk>();
  const quit = () => { worker?.terminate(); worker = null; busy = null; };
  const go = () => {
    if (!worker || busy) return;
    const a = nextPose(want, ahead, there);
    if (!a) return;
    busy = poseKey(a.kind, a.act, a.rot, a.f);
    worker.postMessage({ gen, ...look(), key: busy, kind: a.kind, yaw: a.rot * turn, tilt, act: a.act, phase: a.f / a.frames } satisfies PoseJob);
  };
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    try {
      worker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = quit;
      worker.onmessage = ({ data }: MessageEvent<PoseDone | { failed: true }>) => {
        if ('failed' in data) { quit(); return; }
        busy = null;
        if (data.gen === gen) {
          let wanted = false;
          for (const [kind, a] of want) if (poseKey(a.kind, a.act, a.rot, a.f) === data.key) { want.delete(kind); wanted = true; }
          got(data, wanted);
        }
        go();
      };
    } catch { worker = null; }
  }
  return {
    get live() { return !!worker; },
    /** this one is wanted now (`missing`), or is being shown: the rest of its movement is drawn ahead */
    ask(a: PoseAsk, missing: boolean) {
      if (missing) want.set(a.kind, a); else want.delete(a.kind);
      ahead.set(a.kind, a);
      go();
    },
    /** other clothes, or another Bóbr: whatever is being drawn is of no use */
    forget() { gen++; want.clear(); ahead.clear(); },
    stop: quit,
  };
}
