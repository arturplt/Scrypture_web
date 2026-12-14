/**
 * node scripts/maluch-materials.mjs <maluch_69_pbr_2to1> <Polish_Cars_II> <Mototeka_Track v2>
 * Run after build-maluch-cars.py. Preserve the in-game masks and pivots, including
 * the separate wheel arches. Only pack frames the 2D renderer actually uses.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const [fiat, cars, track] = process.argv.slice(2);
if (!track) throw Error('Supply the Fiat, Polish Cars II and track v2 source directories');
const base = 'public/assets/maluch';
const json = async name => JSON.parse(await readFile('src/maluch/' + name + '.json', 'utf8'));
const read = async path => {
  // Sharp's 8-bit output takes the high byte of the linear R16 height and depth.
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { pixels: data, w: info.width, h: info.height };
};
async function maps(dir, small = false) {
  const names = ['albedo', 'normal', 'height', 'orm', small ? 'diffuse' : 'depth'];
  const layers = {};
  for (const name of names) layers[name] = await read(join(dir, name + '.png'));
  return layers;
}

// Three planes in one PNG. Keep data opaque so Canvas never premultiplies
// normal, height, depth or roughness by a material channel.
async function pack(name, frames, width) {
  let x = 0, y = 0, row = 0;
  const rects = {};
  for (const { id, w, h } of frames.sort((a, b) => b.h - a.h)) {
    if (x + w > width) { y += row; x = row = 0; }
    rects[id] = [x, y, w, h];
    x += w;
    row = Math.max(row, h);
  }
  const height = y + row, plane = width * height * 4, bytes = Buffer.alloc(plane * 3);
  for (const { id, source, mask, colour, left = 0, top = 0 } of frames) {
    const [ox, oy, w, h] = rects[id];
    const { albedo, normal, height: relief, depth, orm, diffuse } = source;
    const stride = albedo.w;
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const i = (v * w + u) * 4;
      let sx = left + u, sy = top + v;
      if (diffuse) {
        sx = Math.floor((u + 0.5) * stride / w);
        sy = Math.floor((v + 0.5) * albedo.h / h);
        // The independently sampled 69 mask differs by a pixel at some edges.
        // Pick the nearest covered texel there, never blend across the outline.
        if (!albedo.pixels[(sy * stride + sx) * 4 + 3] && mask.pixels[i + 3]) {
          let best = Infinity;
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
            const a = Math.floor((u + 0.5) * stride / w) + dx, b = Math.floor((v + 0.5) * albedo.h / h) + dy;
            if (a < 0 || b < 0 || a >= stride || b >= albedo.h || !albedo.pixels[(b * stride + a) * 4 + 3]) continue;
            if (dx * dx + dy * dy < best) { best = dx * dx + dy * dy; sx = a; sy = b; }
          }
        }
      }
      const p = (sy * stride + sx) * 4, t = ((oy + v) * width + ox + u) * 4;
      const alpha = mask ? mask.pixels[i + 3] : albedo.pixels[p + 3];
      if (!alpha) continue;
      const valid = albedo.pixels[p + 3] > 0;
      for (let k = 0; k < 3; k++) {
        // Transfer the albedo correction to the original Fiat livery. The
        // other rig bodies already have a wheel-free colour map.
        const value = diffuse ? mask.pixels[i + k] + albedo.pixels[p + k] - diffuse.pixels[p + k]
          : colour ? colour.pixels[i + k] : albedo.pixels[p + k];
        const ao = valid ? orm.pixels[p] : 255;
        bytes[t + k] = Math.max(0, Math.min(255, Math.round(value * (0.7 + 0.3 * ao / 255))));
        bytes[t + plane + k] = valid ? normal.pixels[p + k] : k === 2 ? 255 : 128;
      }
      bytes[t + 3] = bytes[t + plane + 3] = bytes[t + plane * 2 + 3] = 255;
      const z = t + 2 * plane;
      bytes[z] = valid ? relief.pixels[p] : 128;
      // The Fiat pack has relative relief only. Give its whole range 24 native pixels.
      bytes[z + 1] = !valid ? 128 : depth ? depth.pixels[p] : 128 + Math.round(bytes[z] * 24 / 255);
      bytes[z + 2] = valid ? orm.pixels[p + 1] : 180;
    }
  }
  await sharp(bytes, { raw: { width, height: height * 3, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(join(base, name + '.png'));
  return rects;
}

const index = { cars: [] };
for (const [n, car] of [null, ...await json('cars.art')].entries()) {
  const dir = car ? 'cars/' + n + '/' : '';
  const atlas = car && await maps(join(cars, car.id, 'atlas'));
  const frames = [];
  for (const [id, cell] of Object.entries({ right: 14, left: 10, front: 8, rear: 12 })) {
    const side = id === 'right' || id === 'left';
    const body = !side ? id : car ? 'body_' + id : 'side_' + id + '_body';
    const mask = await read(join(base, dir, body + '.png'));
    const source = atlas ?? await maps(join(fiat, side ? 'rig/side_' + id + '/body' : 'views/' + id), true);
    const colour = side && car ? await read(join(base, dir, 'albedo_' + id + '.png')) : undefined;
    const left = car ? cell % 8 * 256 + 128 + car[id][0] : 0;
    const top = car ? Math.floor(cell / 8) * 256 + 128 + car[id][1] : 0;
    frames.push({ id, w: mask.w, h: mask.h, mask, source, colour, left, top });
  }
  index.cars.push(await pack(dir + 'materials', frames, frames.reduce((sum, f) => sum + f.w, 0)));
}
const source = await maps(join(track, 'atlas'));
const near = [], far = [];
for (const [id, [left, top, w, h, , , group]] of Object.entries((await json('rally.atlas')).sprites)) {
  if (['sky', 'bridge', 'track'].includes(group)) continue;
  if (['asphalt', 'gravel', 'timber'].includes(group) && !/_(straight|finish)$/.test(id)) continue;
  if (group === 'landscape' && !id.startsWith('cloud_')) continue;
  if (['near_meadow', 'gate_meta', 'gate_back', 'banner_finish'].includes(id)) continue;
  const mobile = ['fuel', 'pit', 'verge', 'foreground', 'asphalt', 'gravel', 'timber', 'signs', 'barriers', 'lights'].includes(group)
    || ['street_lamp_on', 'street_lamp_off', 'floodlight', 'finish_stripe', 'finish_tape', 'banner_start', 'banner_meta'].includes(id);
  (mobile ? near : far).push({ id, left, top, w, h, source });
}
index.near = await pack('rally/materials_near', near, 640);
index.far = await pack('rally/materials_far', far, 1024);
await writeFile('src/maluch/materials.json', JSON.stringify(index) + '\n');
