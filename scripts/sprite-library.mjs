// The catalogue needs dimensions and frame addresses, never the decoded artwork.
// Read PNG headers only. Everything under public/assets stays at its existing URL.
import { closeSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

export async function spriteLibrary(root = 'public/assets') {
  const json = name => JSON.parse(readFileSync(join(root, name + '.json'), 'utf8'));
  const files = [], frames = [], groups = {}, pivots = {};
  const header = Buffer.alloc(24);
  const paths = readdirSync(root, { recursive: true }).map(p => p.replaceAll('\\', '/')).sort();
  for (const path of paths) {
    if (!/\.(png|gif|webp|jpe?g|svg)$/i.test(path)) continue;
    const file = join(root, path);
    if (/\.png$/i.test(path)) {
      const fd = openSync(file, 'r');
      try {
        if (readSync(fd, header, 0, 24, 0) === 24 && header.readUInt32BE(0) === 0x89504e47) {
          files.push([path, header.readUInt32BE(16), header.readUInt32BE(20)]);
          continue;
        }
      } finally { closeSync(fd); }
    }
    try {
      const { width, height } = await sharp(file).metadata();
      if (width && height) files.push([path, width, height]);
    } catch { console.warn('Unreadable sprite', path); }
  }
  for (const path of paths.filter(p => /^terrain\/living\d+\/manifest.json$/.test(p))) {
    const pack = path.split('/')[1];
    for (const r of json(path.slice(0, -5)).entries) {
      groups['w-' + r.planning_id] = [r.group, r.tags ?? [], !!r.repeat];
      if (r.type === 'UI asset') {
        const { rect, pivot } = r.lod[0];
        frames.push([r.planning_id, r.name, 'interface', r.group, `terrain/${pack}/albedo-0.png`, rect, pivot]);
      }
    }
  }
  for (const dir of ['Clouds', 'Fireworks']) {
    for (const r of json(dir + '/atlas/manifest').frames) {
      frames.push([dir + '-' + r.id, r.id.replaceAll('_', ' '), 'effects', dir, dir + '/atlas/color.png', r.rect, r.pivot]);
    }
  }
  for (const [pack, kind] of [['living06', 'terrain'], ['living07', 'burrows']]) {
    const data = json('terrain/' + pack + '/' + kind);
    data.levels[0].rects.forEach((rect, i) => {
      const r = data.entries[i];
      frames.push([r.id, r.name, 'terrain', kind + ' · ' + r.kind, `terrain/${pack}/lod0-albedo.png`, rect]);
    });
  }
  for (const r of json('terrain/heart/terrain-lod0').entries) {
    const motion = r.kind === 'effect';
    const key = 'heart-' + r.id;
    groups[key] = [r.layer, ['underground', r.kind], !!r.repeat];
    frames.push([key, r.id, motion ? 'effects' : 'terrain', 'Earth · ' + r.kind,
      'terrain/heart/lod0-albedo.png', r.rect, r.pivot, motion]);
  }
  // The Pen compiles trimmed frames. Reuse the pivot on the original canvas
  // only when the corresponding full-size strip has the same cell dimensions.
  const { dir } = json('wildlife/current');
  for (const [id, clips] of Object.entries(json('wildlife/' + dir + '/manifest').art)) {
    for (const action of ['walk', 'run']) {
      const level = clips[action]?.levels[0];
      if (level) pivots[`wildlife-book/${id}-${action}-L0.png`] = [...level.cell, ...level.pivot];
    }
  }
  for (const e of json('catalog/pack2').entries) {
    const section = { sky: 'effects', effects: 'effects', water: 'water' }[e.layer] ?? 'terrain';
    e.frames.forEach(([page, ...rect], i) => {
      const motion = e.frames.length > 1;
      frames.push([i ? e.id + '#' + i : e.id, motion ? e.name + ' · ' + (i + 1) : e.name,
        section, 'Pack 2 · ' + e.layer, `catalog/pack2-${page}.png`, rect, e.pivot, motion]);
    });
  }
  const usage = {};
  const assign = (id, region, layer) => {
    const items = usage[id] ??= [];
    if (!items.some(([r, l]) => r === region && l === layer)) items.push([region, layer]);
  };
  for (const [region, page] of json('biomes/manifest').pages.entries()) {
    for (const layer of ['distant', 'far', 'floor', 'underground']) {
      for (const frame of page[layer]) assign(frame.id, region, layer);
      assign('lib/file/biomes/' + page.id + '.png', region, layer);
    }
    assign('lib/file/biomes/' + page.id + '-n.png', region, 'floor');
    for (const [suffix, layer] of [['ranges', 'distant'], ['land','far'], ['land_wild','far'], ['path','floor']]) {
      const path = 'vale/' + page.id + '_' + suffix + '.png';
      assign('lib/' + path, region, layer);
      assign('lib/file/' + path, region, layer);
    }
    assign('lib/file/ground/atlas.png', region, 'floor');
  }
  for (const [x, , id] of json('vale/valley').flora) assign(id, Math.floor(x / 8) % 16, 'floor');
  return { files, frames, groups, pivots, usage };
}
