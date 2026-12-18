import {readFileSync} from 'node:fs'
import {createGround,renderGround,sliceAtlas,solidAt,maskAt,paint} from '../public/assets/terrain/living06/terrain.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const folder='public/assets/terrain/living06/'
const meta=JSON.parse(readFileSync(folder+'terrain.json'))
for(let lod=0;lod<3;lod++){
 const raw={}
 for(const k of [...meta.channels,'masks']){
  let p=sharp(folder+'lod'+lod+'-'+k+'.png')
  raw[k]=await (k==='masks'?p.greyscale():p.ensureAlpha()).raw().toBuffer()
 }
 const a=sliceAtlas(meta,lod,raw)
 assert.equal(a.tiles.masks.length,55)
 assert.equal(new Set(meta.lookup).size,47)
 for(const ch of meta.channels){
  for(const [idx,tile] of a.tiles[ch].entries()){
   if(idx>=28)continue
   const n=a.n
   for(let k=0;k<n;k++){
    if(idx<16||idx>=22)assert.deepEqual(tile.slice(k*4,k*4+4),tile.slice(((n-1)*n+k)*4,((n-1)*n+k+1)*4))
    if(idx<22)assert.deepEqual(tile.slice(k*n*4,k*n*4+4),tile.slice(((k+1)*n-1)*4,(k+1)*n*4))
   }
  }
 }
 for(let i=0;i<4;i++){
  const f=createGround(i)
  assert(!solidAt(f,meta,a,3.5,2.5))
  assert(solidAt(f,meta,a,4.5,2.5))
  for(const mode of [...meta.channels,'collision']){
   const {width,height,pixels}=renderGround(f,meta,a,mode)
   assert.equal(pixels.length,width*height*4)
  }
  for(const id of [...Array.from({length:39},(_,j)=>j),47,48,49,50,51,52,53,54]){paint(f,3,2,id);if(i===0)renderGround(f,meta,a)}
 }
}
