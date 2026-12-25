/// Entry of the deep rock's worker (a Vite module worker, see penDeep.ts): paints one square of rock at a time, and works out the planet's core once.
import { deepJob, type DeepDone, type DeepJob } from './penDeep';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: DeepDone, transfer: Transferable[]): void; onmessage: ((e: { data: DeepJob }) => void) | null };
let last = Promise.resolve();
scope.onmessage = (e) => {
  last = last.then(() => deepJob(e.data)).then(
    (d) => scope.postMessage(d, [d.square?.data.buffer, d.core?.map.spots.buffer, d.square?.hot.buffer, d.core?.map.edges.buffer, ...(d.core?.map.discs.map((x) => x.buffer) ?? [])].filter((b): b is ArrayBuffer => !!b)),
    () => scope.postMessage({ key: e.data.key, failed: true }, []),
  );
};
