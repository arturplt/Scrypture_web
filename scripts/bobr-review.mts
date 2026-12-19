// npm exec vite-node scripts/bobr-review.mts
import sharp from 'sharp';
import { RIGS, RIG_STAGES, solve, imageNames } from '../src/domain/rig/rig';
import { motionFrame, type Motion } from '../src/domain/rig/motions';
import { raster } from '../src/domain/rig/raster';
const poses: [Motion, number][] = [
  ['rest', 0],
  ['walk', 2],
  ['wave', 5],
  ['cheer', 6],
  ['pick', 5],
  ['eat', 3],
  ['sleep', 5],
  ['enter', 0],
];
const layers: sharp.OverlayOptions[] = [];
const body: sharp.OverlayOptions[] = [];
let left = 0;
for (const stage of RIG_STAGES) {
  const rig = RIGS[stage];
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
  for (const [i, [motion, index]] of poses.entries()) {
    const { pose, face, view } = motionFrame(rig, motion, index);
    const { width, height, data } = raster(rig, solve(rig, pose, view), images, face);
    layers.push({
      input: Buffer.from(data),
      raw: { width, height, channels: 4 },
      left,
      top: i * 185 + 149 - height + Math.round(rig.canvas[0] / 4),
    });
  }
  if (stage === 'adult') {
    for (const [j, p] of rig.parts.entries()) {
      const pic = images[p.id];
      const input = await sharp(Buffer.from(pic.data), { raw: { width: pic.width, height: pic.height, channels: 4 } })
        .trim({ threshold: 1 })
        .png()
        .toBuffer();
      const { width, height } = await sharp(input).metadata();
      body.push({
        input,
        left: (j % 6) * 60 + Math.floor((60 - width!) / 2),
        top: Math.floor(j / 6) * 60 + Math.floor((60 - height!) / 2),
      });
    }
  }
  left += Math.round(rig.canvas[0] * 1.5);
}
async function sheet(name: string, width: number, height: number, items: sharp.OverlayOptions[], scale: number) {
  const input = await sharp({ create: { width, height, channels: 4, background: '#263242' } })
    .composite(items)
    .png()
    .toBuffer();
  await sharp(input)
    .resize({ width: width * scale, kernel: 'nearest' })
    .png()
    .toFile('art/bobr/' + name + '.png');
}
await sheet('poses', left, poses.length * 185, layers, 2);
await sheet('anatomy', 360, 360, body, 3);
await sheet(
  'stages',
  left,
  180,
  layers.slice().filter((_, i) => i % poses.length === 0),
  3,
);
