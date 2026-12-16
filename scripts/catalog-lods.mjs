// Pack each sprite separately so neighbouring ink never leaks into the smaller tiers.
import sharp from 'sharp';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

export async function packCatalogLods(out, legacy) {
  const sources = new Map();
  for (const shelf of ['vale', 'studio']) {
    const file = join(out, shelf + '.json');
    const data = JSON.parse(readFileSync(file));
    for (const factor of [2, 4]) {
      const tier = factor === 2 ? 'lod1' : 'lod2';
      const side = 1024;
      let page = 0, x = 1, y = 1, line = 0, buf = Buffer.alloc(side * side * 4);
      const flush = () => sharp(buf, { raw: { width: side, height: y + line + 1, channels: 4 } })
        .png().toFile(join(out, shelf + '-' + tier + '-' + page + '.png'));
      for (const e of [...data.entries].sort((a, b) => b.rect[3] - a.rect[3])) {
        const name = shelf + '-' + String(e.page).padStart(shelf === 'studio' ? 2 : 1, '0') + '.png';
        const path = join(factor === 4 ? legacy : out, name);
        if (!sources.has(path)) sources.set(path, await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
        const { data: src, info } = sources.get(path);
        const [sx, sy, sw, sh] = e.rect;
        if (sx + sw > info.width || sy + sh > info.height) throw Error('Invalid source rectangle ' + e.id);
        const w = Math.ceil(sw / factor), h = Math.ceil(sh / factor);
        if (x + w >= side) { y += line + 1; x = 1; line = 0; }
        if (y + h >= side) { await flush(); page++; buf = Buffer.alloc(side * side * 4); x = y = 1; line = 0; }
        // Pick the nearest painted sample in each block, preserving fine stalks and cords.
        let painted = 0;
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
          const a = Math.floor(u * sw / w), b = Math.floor((u + 1) * sw / w);
          const c = Math.floor(v * sh / h), d = Math.floor((v + 1) * sh / h);
          let best = Infinity, index = -1;
          for (let j = c; j < d; j++) for (let i = a; i < b; i++) {
            const k = ((sy + j) * info.width + sx + i) * 4;
            const dist = (2 * i + 1 - a - b) ** 2 + (2 * j + 1 - c - d) ** 2;
            if (src[k + 3] && dist < best) { best = dist; index = k; }
          }
          if (index >= 0) { src.copy(buf, ((v + y) * side + x + u) * 4, index, index + 4); painted++; }
        }
        if (!painted) throw Error('Empty ' + e.id);
        e[tier] = [page, x, y, w, h];
        x += w + 1; line = Math.max(line, h);
      }
      await flush();
    }
    writeFileSync(file, JSON.stringify(data) + '\n');
  }
}
