// Bake colony cells once at build time. The colony never instantiates live rigs.
import sharp from 'sharp';
import { imageNames, RIG_STAGES, RIGS, solve } from '../src/domain/rig/rig';
import { motionFrame, FRAMES, SECONDS, MOTIONS } from '../src/domain/rig/motions';
import { padOf, raster } from '../src/domain/rig/raster';
import { writeFileSync } from 'node:fs';

const cells = Buffer.alloc(50 * 9 * 44 * 4 * 4);
const clips = ['walk', 'wave', 'cheer', 'pick', 'eat', 'sleep', 'enter', 'turn', 'yawn'] as const;
const preview = clips.flatMap((m) => Array.from({ length: FRAMES[m] }, (_, i) => ({ m, i })));
const width = 580,
  height = 158,
  stride = width * height * 4;
const reel = Buffer.alloc(stride * preview.length);
let base = 0;
for (const stage of RIG_STAGES) {
  const rig = RIGS[stage],
    pad = padOf(rig);
  const images = Object.fromEntries(
    await Promise.all(
      imageNames(rig).map(async (name) => {
        const {
          data,
          info: { width, height },
        } = await sharp('public/assets/bobr-rig/' + stage + '/' + name + '.png')
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        return [name, { width, height, data: new Uint8ClampedArray(data) }];
      }),
    ),
  );
  for (const [frame, { m, i }] of preview.entries()) {
    const { pose, face, view } = motionFrame(rig, m, i);
    const pic = raster(rig, solve(rig, pose, view), images, face);
    for (let y = 0; y < pic.height - pad; y++)
      for (let x = 0; x < pic.width; x++) {
        const p = 4 * (y * pic.width + x);
        if (pic.data[p + 3])
          reel.set(pic.data.subarray(p, p + 4), frame * stride + 4 * ((y + height - 6 - pic.height + pad) * width + x + base));
      }
  }
  base += rig.canvas[0] + 35;
  if (stage === 'hatchling' || stage === 'ancient') continue;
  for (const row of stage === 'adult' ? [0, 1] : [stage === 'baby' ? 2 : 3]) {
    for (let col = 0; col < 9; col++) {
      const { pose, face, view } = motionFrame(rig, col === 0 ? 'rest' : 'walk', col - 1);
      const pic = raster(
        rig,
        solve(rig, pose, view).filter((p) => !p.part.gear),
        images,
        face,
      );
      const k = Math.min(41 / rig.canvas[1], 38 / rig.canvas[0]);
      for (let y = 0; y < 44; y++)
        for (let x = 0; x < 50; x++) {
          const u = Math.floor((x - 24.5) / k + pic.width / 2),
            v = pic.height - pad - 1 - Math.floor((43 - y) / k);
          if (u < 0 || v < 0 || u >= pic.width) continue;
          const p = 4 * (v * pic.width + u),
            d = 4 * ((row * 44 + y) * 450 + col * 50 + x);
          if (!pic.data[p + 3]) continue;
          cells.set(pic.data.subarray(p, p + 4), d);
          // A distinct cinnamon coat for the second adult. Keep eye and tooth highlights.
          if (row === 1 && cells[d] < 233 && cells[d] > 68) {
            cells[d] = Math.min(255, cells[d] + 21);
            cells[d + 1] += 16;
            cells[d + 2] += 13;
          }
        }
    }
  }
}
await sharp(cells, { raw: { width: 450, height: 176, channels: 4 } })
  .png()
  .toFile('src/assets/pen/colony.png');
for (let i = 0; i < reel.length; i += 4) if (!reel[i + 3]) reel.set([38, 50, 66, 255], i);
await sharp(reel, { raw: { width, height: height * preview.length, pageHeight: height, channels: 4 } })
  .gif({ loop: 0, delay: preview.map(({ m }) => Math.round((1000 * SECONDS[m]) / FRAMES[m])), dither: 0 })
  .toFile('art/bobr/movement.gif');
writeFileSync(
  'art/bobr/clips.json',
  JSON.stringify(Object.fromEntries(MOTIONS.map((m) => [m, { frames: FRAMES[m], durationMs: 1000 * SECONDS[m] }])), null, 2) + '\n',
);
for (const motion of ['walk', 'enter', 'turn', 'sleep', 'yawn'] as const) {
  const first = preview.findIndex(({ m }) => m === motion);
  const count = FRAMES[motion];
  await sharp(reel.subarray(first * stride, (first + count) * stride), {
    raw: { width, height: height * count, pageHeight: height, channels: 4 },
  })
    .gif({ loop: 0, delay: Array(count).fill(Math.round((1000 * SECONDS[motion]) / count)), dither: 0 })
    .toFile('art/bobr/' + motion + '.gif');
}
