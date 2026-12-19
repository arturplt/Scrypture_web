import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { RIGS, RIG_STAGES, solve, imageNames } from '../src/domain/rig/rig';
import { FRAMES, SECONDS, MOTIONS, motionFrame } from '../src/domain/rig/motions';
import { padOf, raster } from '../src/domain/rig/raster';

const sheets = [];
let count = 0;
const clips = MOTIONS.map((name) => {
  const start = count;
  count += FRAMES[name];
  return { name, start, frames: FRAMES[name], ms: SECONDS[name] * 1000 };
});
const cols = Math.ceil(Math.sqrt(count));
for (const stage of RIG_STAGES) {
  const rig = RIGS[stage],
    pad = padOf(rig);
  const sprites = Object.fromEntries(
    await Promise.all(
      imageNames(rig).map(async (id) => {
        const {
          data,
          info: { width, height },
        } = await sharp('public/assets/bobr-rig/' + stage + '/' + id + '.png')
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        return [id, { width, height, data: new Uint8ClampedArray(data) }];
      }),
    ),
  );
  const w = rig.canvas[0] + 2 * pad,
    h = rig.canvas[1] + pad + 4;
  const width = cols * w,
    height = Math.ceil(count / cols) * h;
  const atlas = Buffer.alloc(width * height * 4);
  for (const clip of clips)
    for (let i = 0; i < clip.frames; i++) {
      const { pose, face, view } = motionFrame(rig, clip.name, i);
      const frame = raster(rig, solve(rig, pose, view), sprites, face);
      const index = clip.start + i;
      for (let y = 0; y < h - 4; y++) {
        const offset = ((Math.floor(index / cols) * h + y) * width + (index % cols) * w) * 4;
        atlas.set(frame.data.subarray(y * w * 4, (y + 1) * w * 4), offset);
      }
    }
  const png = await sharp(atlas, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  sheets.push({ stage, w, h, url: 'data:image/png;base64,' + png.toString('base64') });
  if (stage === 'hatchling') {
    // Seven seconds cover the entire idle loop. All clips use their own clocks.
    const cellW = 100,
      cellH = 84,
      sw = cellW * 7,
      sh = cellH * 5,
      n = 70;
    const labels = clips
      .map(
        ({ name }, i) =>
          '<text text-anchor="middle" x="' +
          ((i % 7) * cellW + 50) +
          '" y="' +
          (Math.floor(i / 7) * cellH + 77) +
          '" fill="#ffdc9d" font-family="DejaVu Sans" font-size="11">' +
          name.toUpperCase() +
          '</text>',
      )
      .join('');
    const bg = await sharp(
      Buffer.from('<svg width="' + sw + '" height="' + sh + '"><rect width="100%" height="100%" fill="#202c3a"/>' + labels + '</svg>'),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
    const reel = Buffer.alloc(n * bg.length);
    for (let f = 0; f < n; f++) {
      bg.copy(reel, f * bg.length);
      clips.forEach(({ start, ms, frames }, i) => {
        const id = start + Math.floor((((f * 100) % ms) * frames) / ms);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const p = ((Math.floor(id / cols) * h + y) * width + (id % cols) * w + x) * 4;
            if (!atlas[p + 3]) continue;
            const d = f * bg.length + ((Math.floor(i / 7) * cellH + y) * sw + (i % 7) * cellW + 14 + x) * 4;
            reel.writeUInt32LE(atlas.readUInt32LE(p), d);
          }
      });
    }
    await sharp(reel, { raw: { width: sw, height: sh * n, pageHeight: sh, channels: 4 } })
      .gif({ delay: Array(n).fill(100), loop: 0, dither: 0 })
      .toFile('art/bobr/hatchling.gif');
  }
}
const html = readFileSync('scripts/bobr-gallery.html', 'utf8');
writeFileSync(
  'art/bobr/animations.html',
  html.replace('/*ATLAS*/', () => JSON.stringify({ cols, sheets, clips })),
);
