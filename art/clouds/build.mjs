import sharp from 'sharp'
import {writeFileSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const out='../../public/assets/Clouds/atlas'
for(const dir of [out,'sprites']) mkdirSync(dir,{recursive:true})
const types=['cumulus','stratocumulus','cirrus','cumulonimbus','cirrocumulus','altocumulus_lenticularis','stratus','nimbostratus']
const palette='242e55 303e6c 3a5083 48629e 5975b2 6e8ac6 859ed5 9cafe0 b2c0e6 c8cde8 dcd9e8 eee2e2 ffedce fff5de fffff4'.split(' ').map(c=>[...Buffer.from(c,'hex')])
const maps=['color','normal','height']
const frames=[]
const raw=(data,width,height)=>sharp(data,{raw:{width,height,channels:4}})
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function smooth(a,w,n){
  for(let j=0;j<n;j++) for(const d of [1,w]){
    a=a.map((v,i)=>(2*v+(a[i-d]||0)+(a[i+d]||0))/4)
  }
  return a
}
for(const sheet of ['a','b']){
 const pixels=await sharp('source/'+sheet+'.png').removeAlpha().raw().toBuffer()
 const cuts=sheet==='a'?[0,288,495,700,1024]:[0,300,550,740,1024]
 for(let row=0;row<4;row++)for(let col=0;col<3;col++){
  const t=row+(sheet==='a'?0:4), type=types[t], id=type+'_'+(col+1)
  const W=176,H=116, lum=new Float32Array(W*H), counts=new Uint8Array(W*H)
  for(let y=cuts[row];y<cuts[row+1];y++)for(let x=0;x<512;x++){
    const p=(y*1536+col*512+x)*3, r=pixels[p],g=pixels[p+1],b=pixels[p+2]
    if(g>Math.max(r,b)+12 || g>r+55) continue
    const i=(2+Math.floor((y-cuts[row])/3))*W+2+Math.floor(x/3)
    counts[i]++; lum[i]+=(r+g)/2
  }
  for(let i=0;i<lum.length;i++){
    const count=counts[i]
    lum[i]=count>=(t===2||t===4?3:5)?lum[i]/count/255:0
  }
  // Drop isolated flecks but preserve detached cloudlets.
  const seen=new Set()
  for(let i=0;i<lum.length;i++)if(lum[i]&&!seen.has(i)){
    const group=[i]
    seen.add(i)
    for(const j of group)for(const k of [j-1,j+1,j-W,j+W,j-W-1,j-W+1,j+W-1,j+W+1])
      if(lum[k]&&!seen.has(k)){group.push(k);seen.add(k)}
    if(group.length<4)for(const j of group)lum[j]=0
  }
  const mask=lum.map(v=>+!!v), core=smooth(mask,W,40), detail=smooth(lum,W,2)
  const relief=detail.map((v,i)=>v*3.6+core[i]*6+mask[i]*0.45)
  const buffers=maps.map(()=>Buffer.alloc(W*H*4))
  let left=W,right=0,top=H,bottom=0
  lum.forEach((v,i)=>{
    if(!v)return
    const x=i%W,y=Math.floor(i/W)
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
    const index=clamp(Math.round((v*255-41)/15.3),0,14)
    buffers[0].set([...palette[index],255],4*i)
    const dx=(relief[i-1]-relief[i+1])/2,dy=(relief[i+W]-relief[i-W])/2
    const f=127.5/Math.hypot(dx,dy,1)
    buffers[1].set([dx,dy,1].map(z=>Math.round(127.5+z*f)).concat(255),4*i)
    const h=Math.round(relief[i]*25)
    buffers[2].set([h,h,h,255],4*i)
  })
  const w=right-left+1,h=bottom-top+1,images={}
  for(const [k,map] of maps.entries()){
    const file='sprites/'+id+'_'+map+'.png'
    await raw(buffers[k],W,H).extract({left,top,width:w,height:h}).png().toFile(file)
    images[map]=file
  }
  frames.push({id,type,w,h,pivot:[Math.floor(w/2),h-1],images})
 }
}
// Skyline search across four-pixel-aligned widths, no rotation.
function pack(width){
 const skyline=new Array(width).fill(0),boxes={}
 for(const {id,w,h} of [...frames].sort((a,b)=>b.h-a.h)){
   let x=0,y=Infinity
   for(let j=0;j<=width-w-4;j++){
     let level=0
     for(let k=j;k<j+w+4;k++)level=Math.max(level,skyline[k])
     if(level<y){x=j;y=level}
   }
   skyline.fill(y+h+4,x,x+w+4)
   boxes[id]=[x+2,y+2,w,h]
 }
 const height=Math.ceil(Math.max(...skyline)/4)*4
 return {width,height,boxes,area:width*height}
}
const {width,height,boxes}=Array.from({length:129},(_,i)=>pack(256+4*i)).sort((a,b)=>a.area-b.area)[0]
for(const f of frames)f.rect=boxes[f.id]
for(const map of maps){
 const layers=await Promise.all(frames.map(async f=>({
  input:await sharp(f.images[map]).extend({top:1,left:1,right:1,bottom:1,extendWith:'copy'}).png().toBuffer(),
  left:f.rect[0]-1,top:f.rect[1]-1
 })))
 await sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers)
 .png({compressionLevel:9,palette:map==='color',dither:0}).toFile(out+'/'+map+'.png')
}
const manifest={width,height,origin:'top-left',rect:'x y width height',normal:'linear RGB +X right +Y up +Z viewer',extrusion:1,gutter:1,atlases:Object.fromEntries(maps.map(m=>[m,m+'.png'])),frames:frames.map(({images,...rest})=>rest)}
writeFileSync(out+'/manifest.json',JSON.stringify(manifest))
writeFileSync('manifest.json',JSON.stringify({...manifest,atlases:Object.fromEntries(maps.map(m=>[m,'atlas/'+m+'.png'])),frames},null,2))
console.log(width,height,frames.reduce((s,f)=>s+f.w*f.h,0)/(width*height))
const layers=[]
let svg='<svg width="1116" height="1176" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#101f36"/><g font-family="DejaVu Sans" fill="#ffebc8"><text x="32" y="46" font-size="25">SCRYPTURE    /    CLOUD STUDIES</text><text x="835" y="44" font-size="14">08 FAMILIES     •     24 FORMS     /     2×</text>'
let y=72
for(const i of [2,4,5,6,1,0,7,3]){
 const row=frames.slice(i*3,i*3+3),h=Math.max(...row.map(f=>f.h))*2+20
 svg+='<text x="32" y="'+(y+14)+'" font-size="14" letter-spacing="2">'+types[i].replaceAll('_',' ').toUpperCase()+'</text>'
 y+=24
 svg+='<rect x="30" y="'+y+'" width="1056" height="'+h+'" fill="'+(i===7?'#86b3cf':i===3?'#5377a4':'#277fb4')+'"/>'
 for(const [j,f] of row.entries())layers.push({input:await sharp(f.images.color).resize(f.w*2,f.h*2,{kernel:'nearest'}).png().toBuffer(),left:206+j*352-f.w,top:y+h-10-f.h*2})
 y+=h+16
}
await sharp(Buffer.from((svg+'</g></svg>').replace('1176',String(y+14)))).composite(layers).png().toFile('Clouds.png')
// libimagequant assigns arbitrary RGB to the clear index. Keep it black.
const png=(await import('node:fs')).readFileSync(out+'/color.png')
let paletteStart, length
for(let p=8;p<png.length;p+=12+png.readUInt32BE(p)){
 const tag=png.toString('ascii',p+4,p+8)
 if(tag==='PLTE'){paletteStart=p+8;length=png.readUInt32BE(p)}
 if(tag==='tRNS'){
  const clear=png.subarray(p+8,p+8+png.readUInt32BE(p)).indexOf(0)
  if(clear<0)throw Error('Missing transparent index')
  png.fill(0,paletteStart+3*clear,paletteStart+3*clear+3)
  let crc=-1
  for(const byte of png.subarray(paletteStart-4,paletteStart+length)){
   crc^=byte
   for(let b=0;b<8;b++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  png.writeUInt32BE((~crc)>>>0,paletteStart+length)
  writeFileSync(out+'/color.png',png)
 }
}
