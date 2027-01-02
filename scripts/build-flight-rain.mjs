// Paperplane's rain, cut from the catalog's weather sprites (terrain pack living20) into one row.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const { entries, packs } = JSON.parse(readFileSync('public/assets/catalog/world.json', 'utf8'));
const ids = { streak: '005', slant: '006', curtain: '007', splash: '010', ripple: '012', shower: '008' };
const sprites = {}, layers = [];
let x = 0, height = 0;
for (const [name, n] of Object.entries(ids)) {
  const [, , , , pack, left, top, width, h] = entries.find(e => e[0] === 'w-WEA-' + n);
  const input = await sharp(`public/assets/terrain/${packs[pack]}/albedo-0.png`).extract({ left, top, width, height: h }).png().toBuffer();
  layers.push({ input, left: x, top: 0 });
  sprites[name] = [x, 0, width, h];
  x += width + 1; height = Math.max(height, h);
}
await sharp({ create: { width: x, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toFile('src/assets/flight-rain.png');
writeFileSync('src/assets/flight-rain.json', JSON.stringify({ width: x, height, sprites }) + '\n');
console.log(x, height);
