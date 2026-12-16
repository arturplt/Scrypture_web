// Extract the existing native LOD atlas frames for the CPU panorama renderer.
// Regenerate after build-catalog.mjs. No new artwork or resampling here.
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'public/assets/catalog');
const {entries} = JSON.parse(readFileSync(join(path, 'vale.json')));
const pages = new Map();
const bank = {};
for (const e of entries) {
  const frames = [];
  for (const level of [1, 2]) {
    if (!e['lod'+level]) continue;
    const [page,x,y,w,h] = e['lod'+level], name = 'vale-lod'+level+'-'+page+'.png';
    if (!pages.has(name)) pages.set(name, await sharp(join(path,name)).ensureAlpha().raw().toBuffer({resolveWithObject:true}));
    const {data,info} = pages.get(name);
    const raw = Buffer.alloc(w*h*4);
    for (let j=0;j<h;j++) data.copy(raw,j*w*4,((y+j)*info.width+x)*4,((y+j)*info.width+x+w)*4);
    frames.push([w,h,raw.toString('base64')]);
  }
  if (frames.length===2) bank[e.id.slice(2)] = {type:e.type,leaf:e.leaf,cat:e.cat,frames};
}
writeFileSync(join(root,'public/assets/vale/depth-sprites.json'),JSON.stringify(bank)+'\n');
console.log(Object.keys(bank).length+' sprites with both reduced tiers');
