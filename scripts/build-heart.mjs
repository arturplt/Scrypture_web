import {finish} from './heart-lod1.mjs'
import sharp from 'sharp'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out='public/assets/terrain/heart', kit='art/heart'
for(const dir of [out,kit+"/sprites",kit+"/lod0",kit+"/lod2",kit+"/lod3"])fs.mkdirSync(dir,{recursive:true})
const layers='humus loam roots shale sandstone limestone aquifer marble amethyst granite basalt olivine transition mantle outer_core inner_core'.split(' ')
const palettes=[
'211623 3e2423 633427 874627 b56936 e5994f',
'241727 42262c 693432 99533c c5794d edaa68',
'231827 39222a 523133 724539 986243 c48b58',
'131829 24253b 39394e 545268 7b7582 aca29a',
'30192b 602637 9a412f c26231 e69346 ffc974',
'101627 1e2840 354564 536585 8594a1 c9c7b9',
'0d182c 112e46 194962 256e82 40a9b5 93e6d6',
'211e33 39334b 56516b 7c7689 a99eac e9d6bf',
'17132c 2e2050 4a317b 7950ab b57be0 f4ccff',
'171726 2b2738 433749 645364 887377 bca292',
'190f20 301729 482436 693433 a44527 ed702f',
'211926 373028 55502c 787335 a89c43 e8cc63',
'2a1325 51192f 802338 b4403e e2703f ffaf53',
'2e1021 61172a 902332 bf3e2e ef672d ffad42',
'541b20 8c301b c85414 f38a13 ffce36 fff8a1',
'75331a ac551b de8526 ffc449 ffe89c fffbe6'
].map(s=>s.split(' ').map(hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16))))
let seed=7812
const rand=n=>Math.floor(n*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
const {sin,cos,round,floor,hypot,abs,min,max,PI}=Math, T=PI*2/64, clamp=(v,m=255)=>min(m,max(0,round(v)))
const sprites=[]
let a,p,l
function start(i){a=Buffer.alloc(16384);p=palettes[i];l=i}
function dot(x,y,c){x=round(x);y=round(y);if(x>=0&&x<64&&y>=0&&y<64)a.set([...(Array.isArray(c)?c:ink(c)),255],(y*64+x)*4)}
function grid(fn){for(let y=0;y<64;y++)for(let x=0;x<64;x++)fn(x,y)}
function line(x,y,u,v,c){let n=max(1,round(hypot(u-x,v-y)*1.5));for(let j=0;j<=n;j++)dot(x+(u-x)*j/n,y+(v-y)*j/n,c)}
function add(kind,i,pivot=[32,64],repeat='',id=layers[l]+'_'+kind+'_'+i){
 sprites.push({id,layer:layers[l],kind,pivot,repeat,a})
}
function ink(c){
 const i=clamp(2*c,10)
 return i%2?p[i>>1].map((v,j)=>(v+p[(i+1)>>1][j])>>1):p[i>>1]
}
// Toroidal cell centres make fracture planes and strata continuous through both axes.
function bed(v){
 const cells=Array.from({length:24},()=>[rand(64),rand(64),rand(5)*.5])
 const phase=rand(63)+v*.37
 grid((x,y)=>{
 const u=x*T,z=y*T,bend=sin(u+phase)*3+sin(2*u+z)*2+sin(4*u-z)*.8
 const grain=sin(3*u+5*z)+sin(7*u-4*z+phase)+cos(8*u+9*z)
 let d=1e6,next=d,dx,dy,tone
 for(const [cx,cy,t] of cells){
 const i=(128+x+32-cx+sin(3*z)*1.4)%64-32,j=(128+y+32-cy+bend)%64-32
 const n=i*i+j*j*(l===10?.46:l===3?5:1.6)
 if(n<d){next=d;d=n;dx=i;dy=j;tone=t}
 else if(n<next)next=n
 }
 const gap=Math.sqrt(next)-Math.sqrt(d),rim=dx+dy*2<0
 const stripe=(y+bend+x*(v%2)/4)*T*4
 let c=gap<1?0:gap<2.6?(rim?3.5:1):1.45+tone*.62-(dx+dy)*.055
 if(l<3)c=c*.69+grain*.34+.44
 if([3,4,5,6,7].includes(l)){
 const q=(stripe/(2*PI)+8)%1
 c=c*.48+(q<.09?-.4:q<.2?2.45:q<.38?1.85:q<.79?1.25:.5)
 if(l===4)c+=.6*sin(stripe*.5)
 }
 if(l===10)c=gap<.86&&sin(u+z+phase)>.12?5:c*.68
 if(l>=11&&l<15){
 const r=z*3+u*(v%2+1)+sin(u+phase)*3.2+sin(2*u+z)*1.9+sin(z*2-u)*.6
 c=2.4+1.47*sin(r)+.53*sin(2*r)+.29*cos(5*r)+.12*grain
 if(l===11)c=c*.53+tone*.6+(gap<1?-.9:.25)
 if(l===14&&sin(r)>.86)c=5
 }
 if(l===15)c=gap<1?1:tone+1.4+(dx<0?.65:0)+(dy<0?.65:0)
 if(v>=3){
 const h=(v===3?y:63-y)-round(27+sin(u+phase)*7+sin(3*u)*4+sin(7*u)*1.6+sin(12*u))
 if(h<0)return
 if(h<6)c=h===0?0:v===3?4.65-h*.22+grain*.24:1-h*.1
 }
 dot(x,y,c+grain*.13)
 })
}
function rock(x,y,w,h){
 const slant=rand(9)-4
 for(let j=0;j<=h;j++){
 const t=j/h,k=round(slant*(1-t)),r=round(w*min(.38+1.4*t,1.08-.19*t))
 for(let i=-r;i<=r;i++){
 const b=i/w,q=t+.11*b,vein=sin(i*.36+j*.77)+sin(i*.93-j*.3)
 let c=q<.25?4:q<.33?3.5:b<-.42+t*.13?3:b>.53-.46*t?1:2
 if(j===h||i===r)c=0
 else if(j===0||i===-r||abs(q-.25)<.023)c+=1.2
 else if(q>.8)c-=.6
 if(l===4||l===3||l===7)c+=.6*sin(j*.78+i*.18)
 if(l===10&&abs(i-round(sin(j*.45)*2+j*.3))<1&&t>.21)c=5
 dot(x+k+i,y-h+j,c+vein*.24)
 }}
}
function prism(x,y,h,w,lean){
 for(let j=0;j<h;j++){
 const t=j/h,b=x+round(lean*t),r=min(w,floor((h-j-1)*.68)),m=round(-r*.27)
 for(let i=-r;i<=r;i++){
 const face=j>h-w*2+abs(i-m)*.72
 let c=i===r?0:i===m||i===-r?4.5:face?i<m?5:4:i<m?3.5:i<r*.57?2.5:1.5
 if(j<h*.32)c-=1
 if(!face&&(j+i===round(h*.59)||j+i===round(h*.59)+1))c+=1
 dot(b+i,y-j,c)
 }}
}
for(let layer=0;layer<16;layer++){
 for(let v=0;v<5;v++){
 start(layer);bed(v)
 add(v<3?'fill':v===3?'floor':'ceiling',v<3?v:0,[0,0],v<3?'xy':'x')
 }
 for(let v=0;v<4;v++){
 start(layer)
 rock(30,59,[23,15,17,20][v],[18,35,54,26][v])
 if(v>0)rock(46,60,12,14+rand(17))
 for(let i=0;i<5;i++)rock(10+i*10,61+rand(3),6+rand(4),4+rand(11))
 add('outcrop',v)
 }
 for(let v=0;v<3;v++){
 start(layer)
 const paths=[]
 let x=14+rand(14),y=2
 for(let i=0;i<8;i++){
 let u=clamp(x+rand(15)-5,54),z=y+7
 paths.push([x,y,u,z,2])
 if(i%2===1){
 const d=i%4===1?-1:1,b=x+d*(6+rand(5))
 paths.push([x,y,b,y-4,1],[b,y-4,b+d*5,y-11,0])
 }
 x=u;y=z
 }
 for(let pass=0;pass<3;pass++)for(const [x,y,u,z,w] of paths){
 if(pass===0)for(let j=-w-1;j<=w+1;j++)line(x+j,y,u+j,z,0)
 if(pass===1)for(let j=-w;j<=w;j++)line(x+j,y,u+j,z,j<0?4:2)
 if(pass===2)line(x,y,u,z,5)
 }
 add('vein',v,[32,32])
 }
 for(let v=0;v<3;v++){
 start(layer)
 prism(31,60,58-rand(10),8+rand(4),v*9-9)
 prism(24,61,28+rand(14),6,-13)
 prism(38,61,24+rand(17),7,13)
 prism(29,62,19+rand(12),5,rand(10)-5)
 for(let i=0;i<6;i++)rock(12+i*8,63,5,3+rand(6))
 add('cluster',v)
 }
 for(let v=0;v<3;v++){
 start(layer)
 for(let x=8;x<=56;){
 const w=4+rand(5),h=14+rand(45)
 for(let j=0;j<h;j++){
 const r=round(w*(1-j/h)**1.28)
 for(let i=-r;i<=r;i++)dot(x+i,v===1?63-j:j,(i===-r?4:i===r?0:i<=0?3:1.5)+sin(j*.31+i*.35)*.45)
 }x+=w+5
 }
 add(v===1?'spires':'pendants',v,[32,v===1?64:0])
 }
}
const names='oak_roots stump skull fungi moss_rock fern ammonite fish_fossil trilobite shell fern_fossil theropod turquoise geode limestone_spires sapphire arch amethyst_cluster vent obsidian lava_bubble lava_rock columns sulphur olivine garnet agate malachite ruby pyrite gold_cluster heart gold ore_drop spiral crown'.split(' ')
const raw=(data,width,height)=>sharp(data,{raw:{width,height,channels:4}})
const src=await sharp(kit+'/source.png').ensureAlpha().raw().toBuffer()
for(let i=0;i<36;i++){
 start([2,0,2,0,0,0,4,3,3,4,4,4,6,8,5,6,5,8,10,10,10,10,10,10,11,12,7,11,13,9,14,15,14,14,15,15][i])
 let buf=Buffer.alloc(209*209*4),x0=209,y0=209,x1=0,y1=0
 for(let y=0;y<209;y++)for(let x=0;x<209;x++){
 let k=((floor(i/6)*209+y)*1254+i%6*209+x)*4
 let r=src[k],g=src[k+1],b=src[k+2]
 if(r>205&&b>205&&g<65&&min(r,b)>g*2&&abs(r-b)<38)continue
 buf.set([r,g,b,255],(209*y+x)*4)
 x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)
 }
 let {data,info}=await raw(buf,209,209).extract({left:x0,top:y0,width:x1-x0+1,height:y1-y0+1}).resize(60,60,{fit:'inside',kernel:'cubic'}).raw().toBuffer({resolveWithObject:true})
 const {width:w,height:h}=info
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 let k=(y*w+x)*4
 if(data[k+3]>130)dot(x+floor((64-w)/2),y+64-h,[...data.subarray(k,k+3)])
 }
 let quant=await raw(a,64,64).png({palette:true,colours:16,dither:0}).toBuffer()
 a=await sharp(quant).ensureAlpha().raw().toBuffer()
 grid((x,y)=>{let k=(y*64+x)*4;if(!a[k+3])a.fill(0,k,k+4)})
 add('prop',i,[32,64],'',names[i])
}
const animations={}
for(const [j,name] of 'drip ripple falls bubbles glint lavafall ember steam current pulse'.split(' ').entries()){
 animations[name]={fps:8,frames:[]}
 for(let f=0;f<6;f++){
 start([6,6,6,6,8,14,14,9,14,15][j])
 const t=f/6
 grid((x,y)=>{
 const u=x-32,v=y-32
 if(j===0){
 const dy=y-round(8+t*t*72)
 if(hypot(u,dy)<4||dy<0&&dy>=-8&&abs(u)<3+dy*.36)dot(x,y,u<0&&dy<0?5:u>1?2:4)
 }
 if(j===1){
 const d=hypot(u,v*3)
 if(abs(d-5-28*t)<1.7||f>1&&abs(d-28*t+4)<1)dot(x,y,5-2*t+(u<0?.5:0))
 }
 if(j===2||j===5){
 const z=sin((y/64-t)*PI*2+floor(x/5)*7),r=16+round(z*1.6)
 if(abs(u)<r)dot(x,y,abs(u)>=r-2?2:3.1+sin(x*.63)+z+cos(x*1.7)*.46)
 }
 if(j===4||j===9){
 const r=j===9?6+26*t:5+21*sin(t*PI)+5*t
 const d=j===4?(abs(u)+1)*(abs(v)+1):abs(abs(u)+abs(v)-r)
 if(d<(j===4?r:2.2))dot(x,y,5-(abs(u)+abs(v))/18-t)
 }
 if(j===8){
 const d=sin(T*y*3+sin(T*x+2*PI*t)*2)
 if(d>.45)dot(x,y,d*5)
 }
 })
 if([3,6,7].includes(j))for(let i=0;i<5;i++){
 const q=(t+i*.21)%1,x=12+i*10+4*sin(q*6+i),y=56-48*q
 if(j===6){line(x,y,x+2,y+4,5-3*q);line(x-1,y,x+1,y+4,3-2*q)}
 else for(let k=0;k<96;k++){
 const r=j===7?2+q*6:2+i%3
 dot(x+r*cos(k/15),y+r*sin(k/15),k>48&&k<70?5:2.5-q)
 }
 }
 const id='fx_'+name+'_'+f
 animations[name].frames.push(id)
 add('effect',f,[32,32],[2,5].includes(j)?'y':j===8?'xy':'',id)
 }}
// Reduce from the authority only. Preserve thin animation strokes and exact palette colours.
function reduce(s){
 const dst=Buffer.alloc(4096)
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
 const k=(128*y+2*x)*4
 const samples=[k,k+4,k+256,k+260].filter(n=>s.a[n+3])
 if(samples.length<(s.kind==='effect'?1:2))continue
 const weight=n=>s.a[n]+2*s.a[n+1]+s.a[n+2]
 samples.sort((a,b)=>weight(a)-weight(b))
 const n=samples[floor(samples.length/2)]
 s.a.copy(dst,(32*y+x)*4,n,n+4)
 }
 return {...s,a:dst,pivot:s.pivot.map(v=>v/2)}
}
const channels=['albedo','height','normal','orm','emission','masks']
assert.equal(sprites.length,384)
// Evaluate 4x4 footprints directly in the master. Keep palette highlights on
// ore and small props, and favour coverage on fine branching veins.
function miniature(s){
 const dst=Buffer.alloc(16*16*4)
 const threshold=({vein:3,effect:1,pendants:4,spires:4})[s.kind]??7
 const lum=n=>s.a[n]+2*s.a[n+1]+s.a[n+2]
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){
  const samples=[]
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
   const n=((4*y+j)*64+4*x+i)*4
   if(s.a[n+3])samples.push(n)
  }
  if(samples.length<threshold)continue
  samples.sort((a,b)=>lum(a)-lum(b))
  let q=.5
  if(s.kind==='vein')q=.8
  if(s.kind==='prop'||s.kind==='cluster'){
   if(samples.length<12)q=.22
   else if(lum(samples.at(-1))-lum(samples[0])>400)q=.73
  }
  const n=samples[floor(q*samples.length)]
  s.a.copy(dst,(16*y+x)*4,n,n+4)
 }
 // Keep a centred one-pixel sparkle and a legible falling droplet at distance.
 const f=Number(s.id.at(-1))
 const put=(x,y,c)=>dst.set([...palettes[layers.indexOf(s.layer)][c],255],(y*16+x)*4)
 if(s.id.startsWith('fx_glint_')){
  dst.fill(0)
  const r=[1,3,5,7,5,3][f]
  for(let k=-r;k<=r;k++){
   const tone=abs(k)<2?5:f>3?2:3
   put(8,8+k,tone)
   if(abs(k)<=r*.78)put(8+k,8,tone)
  }
  if(r>=5)for(const x of [7,9])for(const y of [7,9])put(x,y,4)
 }
 if(s.id.startsWith('fx_drip_')){
  dst.fill(0)
  const y=[1,2,4,6,10,14][f]
  put(8,y-1,3);put(7,y,5);put(8,y,4);put(8,y+1,2)
 }
 return {...s,a:dst,pivot:s.pivot.map(v=>v/4)}
}
// LOD3 uses the full master footprint. Keep narrow shafts, facets and veins
// readable without averaging colours across transparent cutouts.
function distant(s){
 const dst=Buffer.alloc(8*8*4)
 const ramp=palettes[layers.indexOf(s.layer)]
 const put=(x,y,c)=>{if(x>=0&&x<8&&y>=0&&y<8)dst.set([...ramp[clamp(c,5)],255],4*(8*y+x))}
 const light=k=>s.a[k]+2*s.a[k+1]+s.a[k+2]
 const limit=({vein:10,pendants:16,spires:16,cluster:19,outcrop:20})[s.kind]??27
 if(s.kind!=='effect'){
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const hits=[]
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
   const k=4*((8*y+j)*64+8*x+i)
   if(s.a[k+3])hits.push(k)
  }
  if(hits.length<limit)continue
  hits.sort((a,b)=>light(a)-light(b))
  let q=.5
  if(s.kind==='vein')q=hits.length<28?.26:.79
  if(s.kind==='prop'||s.kind==='cluster')q=hits.length<40?.25:light(hits.at(-1))-light(hits[0])>390?.7:.5
  if(s.kind==='fill')q=light(hits[32])<light(hits[10])+60?.32:.64
  const k=hits[floor(hits.length*q)]
  s.a.copy(dst,4*(8*y+x),k,k+4)
 }
 }else{
 
 // Each distant loop keeps the original six beats.
 const [,name,index]=s.id.split('_'),f=Number(index),angle=f*PI/3
 if(name==='drip'){
  const y=[1,2,3,4,5,7][f]
  put(4,y-1,3);put(4,y,5)
  if(f>2)put(3,y,4)
 }
 if(name==='bubbles'||name==='steam'||name==='ember'){
  for(let i=0;i<3;i++){
   const y=7-((round(8*f/6)+3*i)%8),x=1+i*2+round(sin(angle+i))
   put(x,y,3+y*.28)
   if(name==='steam'||name==='bubbles'&&i===1)put(x+1,y,2)
   if(name==='steam')put(x+1,y-1,3)
   if(name==='ember'&&i===1)put(x,y+1,2)
  }
 }
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const dx=abs(x-4),dy=abs(y-4)
  if(name==='glint'){
   const r=[0,1,2,3,2,1][f]
   if(dx+dy<=r&&(!dx||!dy||r===3))put(x,y,dx+dy===0?5:f>3?2:4)
  }
  if(name==='ripple'){
   const d=hypot(x-3.5,(y-4)*2.5)
   if(abs(d-(.5+.59*f))<(f===5?1.05:.63))put(x,y,5-f*.6)
  }
  if(name==='pulse'&&abs(dx+dy-[0,1,2,3,3,4][f])<.5)put(x,y,5-max(0,f-3))
  if(name==='falls'||name==='lavafall'){
   const wave=sin(y*PI/4-angle+x*2)
   if(x>=2&&x<=5)put(x,y,3.4+wave*1.4+(x===2?-.7:0))
  }
  if(name==='current'){
   const w=cos(y*PI/2+1.6*sin(x*PI/4+angle))
   if(w>.1)put(x,y,2+3*w)
  }
 }
 }
 if(s.id==="heart"){
  const rows=["..2442..",".354543.","24533542","45355354","45355354","23533542",".234432.","..1221.."]
  dst.fill(0)
  rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(c!==".")put(x,y,Number(c))}))
 }
 return {...s,a:dst,pivot:s.pivot.map(v=>v/8)}
}
const onlyDistant=process.argv.includes('--lod3')
const onlyNative=process.argv.includes("--lod1")
for(const lod of onlyNative?[1]:onlyDistant?[3]:[3,2,0,1]){
 const size=64 >> lod,stride=size+4,W=stride*8,H=stride*48
 const frames=lod===3?sprites.map(distant):lod===2?sprites.map(miniature):lod?sprites.map(s=>finish(reduce(s),layers,palettes)):sprites
 const pages=channels.map(()=>Buffer.alloc(W*H*4)),entries=[],seen=new Set()
 for(const [i,s] of frames.entries()){
 const {a,id,layer,kind,repeat,pivot}=s
 const key=a.toString('base64')
 assert(!seen.has(key),id);seen.add(key)
 const X=2+i%8*stride,Y=2+floor(i/8)*stride
 entries.push({id,layer,kind,repeat,pivot,rect:[X,Y,size,size]})
 await raw(a,size,size).png().toFile(kit+(lod===3?"/lod3/":lod===2?"/lod2/":lod?'/sprites/':'/lod0/')+id+'.png')
 const coord=(v,axis)=>repeat.includes(axis)?(v+size)%size:clamp(v,size-1)
 const idx=(x,y)=>4*(coord(x,'x')+size*coord(y,'y'))
 const height=(x,y)=>{let k=idx(x,y);return a[k+3]?clamp(65+.22*a[k]+.36*a[k+1]+.1*a[k+2]):0}
 const metal=['gold','pyrite','gold_cluster','crown','spiral','heart'].includes(id)||layer==='inner_core'&&kind!=='effect'
 const paint=(x,y)=>{
 let k=idx(x,y),h=height(x,y)
 if(!h)return
 let r=a[k],g=a[k+1],b=a[k+2]
 let nx=(height(x-1,y)-height(x+1,y))/165,ny=(height(x,y+1)-height(x,y-1))/165,m=127/hypot(nx,ny,1)
 let glow=layer==='outer_core'||layer==='inner_core'||['vent','lava_bubble','lava_rock'].includes(id)&&r>150&&r>b*2||id.startsWith('fx_glint')
 let e=glow?clamp((h-88)*2):0,rough=metal?60:kind==='cluster'?88:194
 let values=[[r,g,b],[h,h,h],[128+nx*m,128+ny*m,128+m],[min(255,156+.64*h),rough,metal?255:0],[r*e/255,g*e/255,b*e/255],[e,kind==='effect'?255:0,kind==='prop'?255:0]]
 values.forEach((rgb,j)=>pages[j].set([...rgb.map(v=>clamp(v)),255],((Y+y)*W+X+x)*4))
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)paint(x,y)
 for(let y=-2;y<size+2;y++)for(let x=-2;x<size+2;x++)if(x<0||y<0||x>=size||y>=size){
 const k=((Y+coord(y,'y'))*W+X+coord(x,'x'))*4
 for(const page of pages)page.copy(page,((Y+y)*W+X+x)*4,k,k+4)
 }
 }
 for(const [i,c] of channels.entries()){
 const file=out+'/lod'+lod+'-'+c+'.png'
 await raw(pages[i],W,H).png().toFile(file)
 const data=await sharp(file).ensureAlpha().raw().toBuffer()
 assert(data.equals(pages[i]))
 for(let k=3;k<data.length;k+=4)assert(data[k]===pages[0][k]&&[0,255].includes(data[k]))
 }
 for(const [i,s] of frames.entries()){
 const [X,Y]=entries[i].rect
 let n=0
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const k=4*((Y+y)*W+X+x)
 assert.equal(pages[0].readUInt32BE(k),s.a.readUInt32BE(4*(y*size+x)))
 n+=pages[0][k+3]
 if(!x&&s.repeat.includes('x'))for(const page of pages)assert.equal(page.readUInt32BE(k-4),page.readUInt32BE(k+4*(size-1)))
 if(!y&&s.repeat.includes('y'))for(const page of pages)assert.equal(page.readUInt32BE(k-4*W),page.readUInt32BE(k+4*W*(size-1)))
 }
 assert(n>0&&(s.kind!=='fill'||n===255*size*size),s.id)
 }
 fs.writeFileSync(out+(lod===3?"/terrain-lod3.json":lod===2?"/terrain-lod2.json":lod?'/terrain.json':'/terrain-lod0.json'),JSON.stringify({version:1,channels,width:W,height:H,layers,animations,entries},null,1))
 console.log(lod,W,H,seen.size)
}
if(!onlyNative&&!onlyDistant){
const parts=[]
let labels=''
function label(x,y,t,n=16,c='#eec790'){labels+='<text x="'+x+'" y="'+y+'" font-family="DejaVu Sans Mono" font-weight="bold" font-size="'+n+'" fill="'+c+'">'+t+'</text>'}
function place(i,x,y){parts.push({input:sprites[i].a,raw:{width:64,height:64,channels:4},left:x,top:y})}
label(30,52,'SCRYPTURE   /   HEART OF THE WORLD',30)
label(950,48,'LOD 0    •    64 × 64    /    384 FRAMES',16,'#98afbe')
for(let j=0;j<16;j++){
 const y=86+j*73
 label(30,y+40,String(j+1).padStart(2,'0')+' '+layers[j].replace('_',' ').toUpperCase())
 for(let k=0;k<18;k++)place(j*18+k,184+k*69,y)
}
label(30,1300,'DISCOVERIES    /    36 PROPS',20)
for(let i=0;i<36;i++)place(288+i,30+i%6*78,1325+floor(i/6)*78)
label(530,1300,'EFFECTS    /    6 FRAMES EACH',20)
Object.keys(animations).forEach((name,j)=>{
 label(530+j%2*460,1340+floor(j/2)*94,name.toUpperCase(),15,'#98afbe')
 for(let f=0;f<6;f++)place(324+j*6+f,530+j%2*460+f*71,1345+floor(j/2)*94)
})
parts.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1820">'+labels+'</svg>'),top:0,left:0})
await sharp({create:{width:1440,height:1820,channels:4,background:'#191927'}}).composite(parts).png().toFile(kit+'/Heart_LOD0.png')
const gif=[]
for(let f=0;f<6;f++){
 const cells=Array.from({length:10},(_,j)=>({input:sprites[324+j*6+f].a,raw:{width:64,height:64,channels:4},left:12+j%5*88,top:12+floor(j/5)*88}))
 const frame=await sharp({create:{width:440,height:176,channels:4,background:'#191927'}}).composite(cells).raw().toBuffer()
 gif.push(frame)
}
await sharp(Buffer.concat(gif),{raw:{width:440,height:1056,channels:4,pageHeight:176}}).gif({loop:0,delay:[120,130,120,130,120,130],dither:0}).toFile(kit+'/Heart_Effects.gif')

const tiny=sprites.map(miniature)
const sheet=[],loops=[]
for(const [i,s] of tiny.entries()){
 const row=i<288?floor(i/18):i<324?16+floor((i-288)/18):18+floor((i-324)/6/3)
 const col=i<324?i%18:(i-324)%18
 sheet.push({input:s.a,raw:{width:16,height:16,channels:4},left:6+col*20,top:6+row*20+(row>=16?6:0)+(row>=18?6:0)})
}
const board=await sharp({create:{width:368,height:460,channels:4,background:'#1c1c2e'}}).composite(sheet).png().toBuffer()
await sharp(board).resize(1472,1840,{kernel:'nearest'}).png().toFile(kit+'/Heart_LOD2.png')
for(let f=0;f<6;f++){
 const cells=Array.from({length:10},(_,j)=>({input:tiny[324+j*6+f].a,raw:{width:16,height:16,channels:4},left:4+j%5*24,top:4+floor(j/5)*24}))
 const pic=await sharp({create:{width:120,height:48,channels:4,background:'#191927'}}).composite(cells).png().toBuffer()
 loops.push(await sharp(pic).resize(480,192,{kernel:'nearest'}).raw().toBuffer())
}
await sharp(Buffer.concat(loops),{raw:{width:480,height:1152,channels:4,pageHeight:192}}).gif({loop:0,delay:[120,130,120,130,120,130],dither:0}).toFile(kit+'/Heart_LOD2_Effects.gif')
}
if(!onlyNative){
const tiny=sprites.map(distant)
const sheet=[],loops=[]
for(const [i,s] of tiny.entries()){
 const row=i<288?floor(i/18):i<324?16+floor((i-288)/18):18+floor((i-324)/6/3)
 const col=i<324?i%18:(i-324)%18
 sheet.push({input:s.a,raw:{width:8,height:8,channels:4},left:3+col*10,top:3+row*10+(row>=16?6:0)+(row>=18?6:0)})
}
const board=await sharp({create:{width:184,height:236,channels:4,background:'#1c1c2e'}}).composite(sheet).png().toBuffer()
await sharp(board).resize(1472,1888,{kernel:'nearest'}).png().toFile(kit+'/Heart_LOD3.png')
for(let f=0;f<6;f++){
 const cells=Array.from({length:10},(_,j)=>({input:tiny[324+j*6+f].a,raw:{width:8,height:8,channels:4},left:2+j%5*12,top:2+floor(j/5)*12}))
 const pic=await sharp({create:{width:60,height:24,channels:4,background:'#191927'}}).composite(cells).png().toBuffer()
 loops.push(await sharp(pic).resize(480,192,{kernel:'nearest'}).raw().toBuffer())
}
await sharp(Buffer.concat(loops),{raw:{width:480,height:1152,channels:4,pageHeight:192}}).gif({loop:0,delay:[120,130,120,130,120,130],dither:0}).toFile(kit+'/Heart_LOD3_Effects.gif')
}
if(!onlyDistant){
const tiny=sprites.map(s=>finish(reduce(s),layers,palettes))
const sheet=[],loops=[]
for(const [i,s] of tiny.entries()){
 const row=i<288?floor(i/18):i<324?16+floor((i-288)/18):18+floor((i-324)/6/3)
 const col=i<324?i%18:(i-324)%18
 sheet.push({input:s.a,raw:{width:32,height:32,channels:4},left:12+col*40,top:12+row*40+(row>=16?24:0)+(row>=18?24:0)})
}
const board=await sharp({create:{width:736,height:944,channels:4,background:'#1c1c2e'}}).composite(sheet).png().toBuffer()
await sharp(board).resize(1472,1888,{kernel:'nearest'}).png().toFile(kit+'/Heart_LOD1.png')
for(let f=0;f<6;f++){
 const cells=Array.from({length:10},(_,j)=>({input:tiny[324+j*6+f].a,raw:{width:32,height:32,channels:4},left:8+j%5*48,top:8+floor(j/5)*48}))
 const pic=await sharp({create:{width:240,height:96,channels:4,background:'#191927'}}).composite(cells).png().toBuffer()
 loops.push(await sharp(pic).resize(480,192,{kernel:'nearest'}).raw().toBuffer())
}
await sharp(Buffer.concat(loops),{raw:{width:480,height:1152,channels:4,pageHeight:192}}).gif({loop:0,delay:[120,130,120,130,120,130],dither:0}).toFile(kit+'/Heart_LOD1_Effects.gif')
}
