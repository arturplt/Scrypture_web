/// Entry of the soil worker (a Vite module worker, see penSoil.ts): paints one chunk's soil and cave light at a time.
import { soilJob, type SoilDone, type SoilJob } from './penSoil';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: SoilDone, transfer: Transferable[]): void; onmessage: ((e: { data: SoilJob }) => void) | null };
let last = Promise.resolve();
scope.onmessage = (e) => {
  last = last.then(() => soilJob(e.data)).then(
    (d) => scope.postMessage(d, [d.soil, d.dark, ...(d.glow ?? [])].filter((b) => !!b)),
    () => scope.postMessage({ n: e.data.n, art: false, failed: true }, []),
  );
};
