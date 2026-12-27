// npm run bobr:colony. The beavers of the world map (src/screens/beaversprites.ts), drawn once from Bóbr's 3D model:
// a row each for the grown male, the grown female, the baby and the young; in a row, standing, then eight steps of the walk, headed right.
import sharp from 'sharp';
import { createBober } from '../src/ui/arthurActors';

const W = 50, H = 44, STEPS = 8, COLS = STEPS + 1, N = 128;
const out = Buffer.alloc(W * COLS * H * 4 * 4);
const g = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} };
const easel = { width: N, height: N, getContext: () => g } as unknown as HTMLCanvasElement;
for (const [row, stage] of [3, 4, 1, 2].entries()) {
  const model = createBober(stage);
  // as near as it can be with every step inside its cell, his feet on the bottom row
  for (let zoom = 1; ; zoom -= 0.01) {
    if (zoom < 0.2) throw Error('Does not fit');
    const pictures = Array.from({ length: COLS }, (_, i) => {
      model.render(easel, N, 1.15, -0.2, i ? 'Walk' : 'Idle', i ? (i - 1) / STEPS : 0, false, false, zoom);
      return model.buffers[N].pic.data.slice();
    });
    let left = N, right = 0, top = N, bottom = 0;
    for (const p of pictures) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (p[(y * N + x) * 4 + 3]) {
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (right - left + 1 > W - 2 || bottom - top + 1 > H - 1) continue;
    const x0 = Math.round((left + right + 1 - W) / 2), y0 = bottom - H + 1;
    pictures.forEach((p, col) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const s = ((y0 + y) * N + x0 + x) * 4;
        if (p[s + 3]) out.set(p.subarray(s, s + 4), ((row * H + y) * W * COLS + col * W + x) * 4);
      }
    });
    break;
  }
}
await sharp(out, { raw: { width: W * COLS, height: H * 4, channels: 4 } }).png({ compressionLevel: 9 }).toFile('src/assets/pen/colony.png');
