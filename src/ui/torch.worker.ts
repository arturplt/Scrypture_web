/// Entry of the torch worker (a Vite module worker, see torchScene.ts): the light of Arthur's torch on the meadow, pixel by pixel.
import type { Cut } from './torchRelief';
import { createTorchPixels, type TorchJob } from './torchScene';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: Uint32Array, transfer: Transferable[]): void; onmessage: ((e: { data: TorchJob }) => void) | null };
const cuts = new Map<number, Cut>(), paint = createTorchPixels();
scope.onmessage = ({ data: j }) => {
  if (j.forget) cuts.clear();
  for (const [id, cut] of j.cuts) cuts.set(id, cut);
  paint(j, j.things.map((o) => ({ ...o, cut: cuts.get(o.cut)! })), j.px);
  scope.postMessage(j.px, [j.px.buffer as ArrayBuffer]);
};
