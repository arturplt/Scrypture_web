// The Pen's bird sheets: the pack's L1 and L2 rigs (public/assets/birds/l1, l2) put together, one picture for every pose, so a bird is one draw.
// Columns: standing, pecking, wings down, held out, up, then the eight steps of the walk. Run after build-field-birds.mjs, from the repository root.
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const garden = read('src/domain/birdLods.json'), field = read('src/domain/fieldBirds.json');
const out = 'public/assets/birds/pen';
mkdirSync(out, { recursive: true });

let bytes = 0;
for (let n = 1; n <= 120; n++) {
  const id = 'b' + String(n).padStart(2, '0');
  for (const level of [1, 2]) {
    const rig = garden[level].ids.includes(id) ? garden[level] : field.levels[level], [w, h] = rig.body, [lw, lh] = rig.leg;
    const src = await sharp(`public/assets/birds/l${level}/${id}-albedo.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cols = 5 + rig.walk.length, W = w * cols, data = Buffer.alloc(W * h * 4);
    const paste = (sx, sy, sw, sh, x, y) => {
      for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
        const p = ((sy + j) * src.info.width + sx + i) * 4;
        if (src.data[p + 3]) src.data.copy(data, ((y + j) * W + x + i) * 4, p, p + 4);
      }
    };
    for (let k = 0; k < cols; k++) {
      const pose = k < 5 ? k : 0, step = k < 5 ? rig.rest : rig.walk[k - 5];
      // (the far leg, the near one, then the body over both)
      if (pose < 2) for (const row of rig.legRows) paste(step * lw, row, lw, lh, k * w + rig.legOrigin[0], rig.legOrigin[1]);
      paste(pose * w, 0, w, h, k * w, 0);
    }
    const info = await sharp(data, { raw: { width: W, height: h, channels: 4 } }).png({ compressionLevel: 9, effort: 10 }).toFile(`${out}/${id}-${level}.png`);
    bytes += info.size;
  }
}
console.log(`240 sheets, ${(bytes / 1e3).toFixed(0)} kB`);
