import sharp from 'sharp'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildWorld,loadTiles,route,render} from '../../public/assets/terrain/living07/burrows.mjs'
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
  const buf=render(p,a,tiles,soils,'scene',[])
  await sharp(buf,{raw:{width:a.w,height:a.h,channels:4}}).png().toFile(process.argv[2]+'/'+p.id+'-'+lod+'.png')
 }
}
