import sharp from 'sharp'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildWorld,loadTiles,route,render} from '../public/assets/terrain/living07/burrows.mjs'
const dir='public/assets/terrain/living07/'
const meta=JSON.parse(readFileSync(dir+'burrows.json'))
const plans=JSON.parse(readFileSync(dir+'habitats.json'))
const read=k=>sharp(dir+k+'.png').ensureAlpha().raw().toBuffer()
const soils={}
for(const i of [2,3,4,10,16,17])soils[i]=await read('soil'+i)
for(let lod=0;lod<3;lod++){
 const n=64>>lod
 const tiles=loadTiles(meta,lod,await read('lod'+lod+'-albedo'))
 const masks=loadTiles(meta,lod,await read('lod'+lod+'-fill'))
 for(const p of plans){
  const a=buildWorld(p,n,masks)
  const path=route(a,p.start,p.goal,true)
  assert(path.length,p.name)
  for(const [x,y,id] of p.tiles)if(id>=15)assert(route(a,p.start,[x,y],true).length,p.name+' chamber '+x+','+y)
  if(p.id==='BUR-054'){
   assert(!route(a,p.start,p.goal,false).length)
   assert(a.wet[path[0]]);assert(path.every(i=>i>=a.line*a.w||i%a.w>=4*n))
   assert(!a.wet[path.at(-1)])
  }
  if(p.id!=='BUR-054'){
   for(const [x] of p.entrances)assert(route(a,[x,1],p.goal,true).length,p.name+' entrance '+x)
   const sealed=structuredClone(p)
   sealed.entrances[0][2]=36
   assert(!route(buildWorld(sealed,n,masks),p.start,p.goal,true).length)
  }
  const buf=render(p,a,tiles,soils,'scene',path)
  if(process.argv[2]&&lod===1)await sharp(buf,{raw:{width:a.w,height:a.h,channels:4}}).png().toFile(process.argv[2]+'/'+p.id+'.png')
 }
 const test={tiles:[[1,2,1,0],[2,2,12,0],[3,2,1,0]],entrances:[],water:9}
 assert(!route(buildWorld(test,n,masks),[1,2],[3,2],true).length)
}
console.log('12 habitats × 3 levels passed')
