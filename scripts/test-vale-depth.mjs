// Headless test for the authored horizon bank and world chunk renderer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const bank=JSON.parse(readFileSync(new URL('../public/assets/vale/depth-sprites.json',import.meta.url),'utf8'));
const catalog=JSON.parse(readFileSync(new URL('../public/assets/catalog/vale.json',import.meta.url),'utf8'));
assert.equal(Object.keys(bank).length,catalog.entries.length);
for(const e of catalog.entries)for(const level of [1,2]){
 const [w,h,data]=bank[e.id.slice(2)].frames[level-1];
 assert.deepEqual([w,h],e['lod'+level].slice(3));
 assert.equal(Buffer.from(data,'base64').length,w*h*4);
}
globalThis.ScryptureDepthSprites=bank;
await import('./vendor/vale-depth.js');
await import('./vendor/long-vale-world.js');
const V=globalThis.ScryptureWorld, depth=globalThis.ScryptureDepth;
const factory=(w,h)=>{let c={width:w,height:h};c.getContext=()=>({createImageData:(a,b)=>({data:new Uint8ClampedArray(a*b*4)}),putImageData:im=>{c.data=im.data}});return c};
const seen=new Set(),tiers=new Set(),original=depth.draw;
depth.draw=(p,id,tier,...args)=>{const rendered=original(p,id,tier,...args);if(rendered){seen.add(id);tiers.add(tier)}return rendered};
const w=V.create('Bracken',1,factory);
for(let n=0;n<V.W/V.T/2;n++){
 const a=w.chunk(2,n);
 assert.deepEqual(a.data,w.chunk(2,n+V.W/V.T/2).data);
 assert(w.cacheSize<=64);
}
assert.deepEqual([...tiers].sort(),[1,2]);
assert(seen.size>=70,'Too few distinct distance sprites: '+seen.size);
console.log('All atlas dimensions match. '+seen.size+' unique distance sprites drawn, two LODs, all landscape chunks wrap, cache bounded.');
