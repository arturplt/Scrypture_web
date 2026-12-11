/// Entry of the pen's worker (a Vite module worker, see penWorkerClient.ts): just wires `PenWorkerHost` to the worker's own scope.
import { PenWorkerHost } from './penWorker';
import type { FromWorker, ToWorker } from './penWorkerProto';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: { data: ToWorker }) => void) | null };
const host = new PenWorkerHost(m => scope.postMessage(m));
scope.onmessage = e => host.message(e.data);
