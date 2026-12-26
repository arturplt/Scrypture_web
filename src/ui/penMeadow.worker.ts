/// Entry of the meadow worker (a Vite module worker, see penMeadowPaint.ts): paints the pieces of the pen's meadow with pictures of its own.
import { CHUNK } from '../domain/penWorld';
import type { Built } from '../domain/valley';
import { createMeadowPainter, type MeadowJob, type MeadowWord, ROW_FEET, ROW_SHEET, STRIP_H } from './penMeadowPaint';
import { createValleyPainter } from './penValley';

// (the project compiles with the DOM library, whose `self` is a Window: only what is used here is stated)
const scope = self as unknown as { postMessage(m: MeadowWord, transfer?: Transferable[]): void; onmessage: ((e: { data: MeadowJob }) => void) | null };
const painter = createValleyPainter(() => scope.postMessage({ ready: painter.ready })), meadow = createMeadowPainter(painter);
const sheet = (h: number) => new OffscreenCanvas(CHUNK, h), strip = sheet(STRIP_H), rows = ROW_FEET.map(() => sheet(ROW_SHEET));
const pen = (c: OffscreenCanvas) => c.getContext('2d') as unknown as CanvasRenderingContext2D;
let built: readonly Built[] = [];
scope.onmessage = ({ data: j }) => {
  try {
    if (j.built) built = j.built;
    let all = true;
    rows.forEach((r, i) => { if (!meadow.row(pen(r), j.n, i, built, j.light, j.selected)) all = false; });
    if (!meadow.strip(pen(strip), j.n, rows as unknown as HTMLCanvasElement[], j.light, j.open)) all = false;
    const pictures = [...rows, strip].map((c) => c.transferToImageBitmap());
    scope.postMessage({ n: j.n, all, pictures }, pictures);
  } catch { scope.postMessage({ failed: true }); }
};
