import sharp from 'sharp'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const out='../../public/assets/Fireworks/atlas'
mkdirSync(out,{recursive:true})
const names=['willow','chrysanthemum','palm','peony','ring','crossette','lift']
const lengths=[44,30,36,24,28,32,16]
const ramps=[
'6e3543 b65633 e98a39 ffc456 ffe78e fff4ca fffff2',
'77253a b53929 f25d26 ff9544 ffc174 ffe4a5 fffde3',
'705073 ac7362 d69b65 ffc991 ffe3b3 fff3db ffffff',
'6f1347 a41650 d6215d ff4273 ff7f9b ffc3c9 fff2ea',
'183e68 126482 06949d 12c8be 65f5dd bbfff1 ffffff',
'42206e 6826a9 9034dd b964ff e39aff f3caff fffaff']
const {sin,cos,PI,round,exp,min,max,hypot}=Math
const size=128, layers=['color','normal','height'],frames=[],art=new Map()
function render(k,f){
 const field=new Uint8Array(size*size), t=f/lengths[k]
 let seed=487+k
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 function dot(x,y,b){
  x=round(x)+64;y=round(y)+64;b=min(7,round(b))
  if(b<1)return
  if(x<=0||y<=0||x>=127||y>=127)throw Error([k,f,x,y])
  const p=x+y*128
  field[p]=max(field[p],b)
 }
 function star(x,y,b,r=1){
  dot(x,y,b)
  for(let j=1;j<=r;j++)for(const s of [-j,j]){
   dot(x+s,y,b-2*j);dot(x,y+s,b-2*j)
  }
 }
 const ease=u=>(1-exp(-3*u))/.950213
 const n=[48,82,7,126,42,9,1][k]
 for(let i=0;i<n;i++){
  const a=k===3?i*2.39996:2*PI*i/n+.08, z=rnd(),h=rnd(),v=rnd()
  const life=i===0?1:.76+.24*z, fade=max(0,(t-life+.25)*25)
  let dx=cos(a),dy=sin(a),g=13,tail=.25
  if(k===0||k===2){
   const q=k===2?(i-3)/3:(i+.5)/n*2-1
   dx=51*sin(q*1.45)*(.93+.1*h)
   dy=-(k===2?48:51)*cos(q*1.29)*(k===2?1:.7+.48*v)
   g=k===0?70:58;tail=k===0?.62:.53
  }else if(k===4){
   dx=45*cos(a)+15*sin(a);dy=-27*cos(a)+25*sin(a);tail=.09
  }else if(k===5){
   dx*=32;dy*=32;tail=.16
  }else if(k===6){
   dx=0;dy=0;tail=.39
  }else{
   const radius=(k===3?49:45)*(i%3===0?.36+.38*h:.88+.2*z)
   const d=k===3?46*Math.sqrt(1-(i/n)**2):radius
   dx*=d;dy*=d;g=10;tail=k===3?0:.36
  }
  const split=k===5&&t>=.4
  for(let arm=0;arm<(split?4:1);arm++){
   const angle=arm*PI/2+h*1.5
   function pos(u){
    if(k===6)return [1.5*sin(6*u),54*(1-u)**1.65]
    const d=k===0?(1-exp(-5*u)):ease(u),r=split?18*ease(max(0,u-.4)*1.65):0
    return [dx*d+cos(angle)*r,dy*d+g*u*u+sin(angle)*r]
   }
   const [x,y]=pos(t)
   const bright=i===0?7-fade:6.6+sin(i*7+f*.85)*.8-fade
   const power=k===6?7:bright
   if(tail){
    for(let j=1;j<=100;j++){
     const w=j/100,u=t-tail*w
     if(u<0)break
     const [px,py]=pos(u)
     const b=power-1-w*5+.6*sin(i+j*.23)
     dot(px,py,b)
     if(k===2||k===6){
      dot(px+1,py,b-1);dot(px-1,py,b-1);dot(px,py+1,b-1);dot(px,py-1,b-1)
      if(j%5===0)dot(px+sin(i*41+j)*w*5,py+w*4,b-1)
     }
    }
   }
   star(x,y,power,k===2||k===6||k===4?2:(k===3&&i%4===0?0:1))
  }
 }
 if(k===2&&f<14)for(let j=0;j<42;j++)dot(0,j,6-j*.13-f*.35)
 if(k!==6&&f<5){
  for(let j=0;j<9-f*2;j++)star(0,0,7-j*.5-f,2),dot(0,j,7-j*.6-f),dot(0,-j,7-j*.6-f),dot(j,0,7-j*.6-f),dot(-j,0,7-j*.6-f)
 }
 const colors=ramps[k%6].split(' ').map(s=>Buffer.from(s,'hex'))
 const maps=layers.map(()=>Buffer.alloc(128*128*4))
 for(let p=0;p<field.length;p++)if(field[p]){
  const b=field[p],l=round(255*b/7)
  const x=field[p-1]-field[p+1],y=field[p+128]-field[p-128],scale=127/hypot(x,y,6)
  maps[0].set([...colors[b-1],255],4*p)
  maps[1].set([round(128+x*scale),round(128+y*scale),round(128+6*scale),255],4*p)
  maps[2].set([l,l,l,255],4*p)
 }
 return maps
}
const img=(data,width=128,height=128)=>sharp(data,{raw:{width,height,channels:4}})
for(const [k,type] of names.entries()){
 mkdirSync('sprites/'+type,{recursive:true})
 for(let i=0;i<lengths[k];i++){
  const id=type+'_'+String(i).padStart(2,'0'),maps=render(k,i)
  art.set(id,maps)
  let x=128,y=128,r=-1,b=-1
  for(let p=0;p<16384;p++)if(maps[0][4*p+3]){
   x=min(x,p%128);y=min(y,p>>7);r=max(r,p%128);b=max(b,p>>7)
  }
  if(r<0)throw Error(id)
  frames.push({id,type,index:i,durationMs:50,w:r-x+1,h:b-y+1,pivot:[64-x,64-y],offset:[x,y]})
  await Promise.all(maps.map((m,j)=>img(m).png().toFile('sprites/'+type+'/'+id+'_'+layers[j]+'.png')))
 }
}
// Try skyline widths and retain the smallest area.
const ordered=[...frames].sort((a,b)=>b.h-a.h||b.w-a.w)
let width,height,area=Infinity
for(let W=512;W<=1024;W+=4){
 const skyline=new Uint16Array(W)
 const rects=ordered.map(({w,h})=>{
  let X=0,Y=Infinity
  for(let x=0;x+w+4<=W;x++){
   let y=0
   for(let u=x;u<x+w+4&&y<Y;u++)y=max(y,skyline[u])
   if(y<Y){X=x;Y=y}
  }
  skyline.fill(Y+h+4,X,X+w+4)
  return [X+2,Y+2,w,h]
 })
 const H=max(...skyline)
 if(W*H<area&&H<=1024){
  width=W;height=H;area=W*height
  ordered.forEach((a,i)=>a.rect=rects[i])
 }
}
if(!width)throw Error("Atlas exceeds 1024px")
console.log(width,height)
const atlases={}
for(const [j,key] of layers.entries()){
 const data=Buffer.alloc(area*4)
 for(const {id,rect:[X,Y,w,h],offset:[x,y]} of frames){
  const source=art.get(id)[j]
  for(let v=-1;v<=h;v++)for(let u=-1;u<=w;u++){
   const p=4*((y+max(0,min(h-1,v)))*128+x+max(0,min(w-1,u)))
   data.writeUInt32LE(source.readUInt32LE(p),4*((Y+v)*width+X+u))
  }
 }
 atlases[key]=key+'.png'
 const path=out+'/'+atlases[key]
 await img(data,width,height).png({compressionLevel:9}).toFile(path)
 const decoded=await sharp(path).ensureAlpha().raw().toBuffer()
 for(const {id,rect:[X,Y,w,h],offset:[x,y]} of frames){
  const full=Buffer.alloc(65536)
  for(let v=0;v<h;v++){
   const start=4*((Y+v)*width+X)
   decoded.copy(full,4*((y+v)*128+x),start,start+4*w)
  }
  if(!full.equals(art.get(id)[j]))throw Error(id)
 }
}
const manifest={width,height,origin:'top-left',rect:'x y width height',normal:'linear RGB +X right +Y up +Z viewer',extrusion:1,gutter:1,atlases,sourceSize:[128,128],sourcePivot:[64,64],loop:false,animations:names.map((type,i)=>({type,first:frames.findIndex(a=>a.type===type),count:lengths[i],durationMs:lengths[i]*50})),frames}
writeFileSync(out+'/manifest.json',JSON.stringify(manifest))
writeFileSync('manifest.json',JSON.stringify({...manifest,atlases:Object.fromEntries(layers.map(k=>[k,out+'/'+k+'.png'])),frames:frames.map(a=>({...a,files:Object.fromEntries(layers.map(k=>[k,'sprites/'+a.type+'/'+a.id+'_'+k+'.png']))}))},null,2))
function sheet(tick,layer=0){
 const buf=Buffer.alloc(384*256*4,Buffer.from([9,11,38,255]))
 for(let k=0;k<6;k++){
  const i=tick<0?[30,12,19,12,14,19][k]:tick<16?tick:tick-16
  const a=art.get((tick>=0&&tick<16?'lift':names[k])+'_'+String(i).padStart(2,'0'))?.[layer]
  if(!a)continue
  for(let p=0;p<16384;p++)if(a[4*p+3])buf.writeUInt32LE(a.readUInt32LE(4*p),4*((128*(k>=3?1:0)+(p>>7))*384+128*(k%3)+p%128))
 }
 return buf
}
await img(sheet(-1),384,256).resize(1152,768,{kernel:'nearest'}).png().toFile('Fireworks.png')
await img(sheet(-1,1),384,256).resize(768,512,{kernel:'nearest'}).png().toFile('Normals.png')
const pages=68
await sharp(Buffer.concat(Array.from({length:pages},(_,i)=>sheet(i))),{raw:{width:384,height:256*pages,channels:4,pageHeight:256}}).gif({delay:Array(pages).fill(50),loop:0,dither:0}).toFile('Fireworks.gif')
