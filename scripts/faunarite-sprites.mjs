// Postprocess freshly imported book strips. All offsets are native pixels.
import sharp from 'sharp';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const assets = new URL('../public/assets/', import.meta.url).pathname;
const read = file => sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const save = (file,data,width,height) => sharp(data,{raw:{width,height,channels:4}}).png().toFile(file);
const tau = 2*Math.PI;
// Reconnect fine antennae, toes and barbels across gaps in the source masks.
// Process each cell separately so neighbours cannot bleed across frames.
function repair(buf,w,h,side){
  for(let start=0;start<w;start+=side){
    const offset=p=>4*(Math.floor(p/256)*w+start+(p%256));
    const remaining=new Set();
    for(let y=0;y<h;y++) for(let x=0;x<side;x++){
      const p=y*256+x;
      if(buf[offset(p)+3]) remaining.add(p);
    }
    const parts=[];
    while(remaining.size){
      const part=[remaining.values().next().value];
      remaining.delete(part[0]);
      for(const p of part) for(const d of [-257,-256,-255,-1,1,255,256,257])
        if(remaining.delete(p+d)) part.push(p+d);
      parts.push(part);
    }
    parts.sort((a,b)=>b.length-a.length);
    const body=parts.shift();
    assert(body,'Empty sprite');
    while(parts.length){
      let best=Infinity,from,to,index;
      parts.forEach((part,i)=>{
        for(const a of part) for(const b of body){
          const dist=(a%256-b%256)**2+((a>>8)-(b>>8))**2;
          if(dist<best){best=dist;from=a;to=b;index=i}
        }
      });
      const [part]=parts.splice(index,1);
      if(best>25 && part.length<=2){
        for(const p of part) buf.fill(0,offset(p),offset(p)+4);
        continue;
      }
      const n=Math.ceil(Math.sqrt(best));
      for(let j=1;j<n;j++){
        const x=Math.round(from%256+(to%256-from%256)*j/n);
        const y=Math.round((from>>8)+((to>>8)-(from>>8))*j/n);
        const p=y*256+x;
        if(!buf[offset(p)+3]) buf.writeInt32BE(buf.readInt32BE(offset(from)),offset(p));
        body.push(p);
      }
      body.push(...part);
    }
  }
}

async function fish(file) {
  const {data,info:{width:w,height:h}} = await read(file);
  const result = Buffer.from(data);
  const light = i => (data[i]+2*data[i+1]+data[i+2])/4;
  const cell = w/4;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=4*(y*w+x);
    if(!data[i+3] || light(i)>100) continue;
    const inside=(u,v)=>v>=0 && v<h && Math.floor(u/cell)===Math.floor(x/cell) && data[4*(v*w+u)+3]>127;
    const depth=(u,v)=>Number(inside(u-1,v))+Number(inside(u+1,v))+Number(inside(u,v-1))+Number(inside(u,v+1));
    if(depth(x,y)===4) continue;
    const samples=[];
    for(let v=y-1;v<=y+1;v++) for(let u=x-1;u<=x+1;u++){
      const j=4*(v*w+u);
      if(inside(u,v) && depth(u,v)>=3 && light(j)>light(i)+10) samples.push(j);
    }
    if(samples.length){
      samples.sort((a,b)=>light(a)-light(b));
      const j=samples[Math.floor(samples.length/2)];
      data.copy(result,i,j,j+3);
    }
  }
  repair(result,w,h,cell);
  await save(file,result,w,h);
}

// Extract the intact studies instead of overlaying a second skeleton on a cropped body.
async function studies(file){
  const {data,info:{width:w,height:h}}=await read(file);
  repair(data,w,h,w/4);
  return [0,1,2,3].map(k=>{
    const pixels=[];
    for(let y=0;y<h;y++) for(let x=0;x<w/4;x++){
      const i=4*(y*w+k*w/4+x);
      if(data[i+3]>=128) pixels.push([x,y,data.readUInt32BE(i)|255]);
    }
    const bottom=Math.max(...pixels.map(p=>p[1]));
    const top=Math.min(...pixels.map(p=>p[1]));
    const xs=pixels.map(p=>p[0]);
    const centre=Math.round((Math.min(...xs)+Math.max(...xs))/2);
    return {height:bottom-top+1,pixels:pixels.map(([x,y,c])=>[x-centre,y-bottom,c])};
  });
}

function frame(poses,id,style,t,run){
  const phase=t*tau, stride=run?3:2;
  const flutter=style==='Flutter', leap=style==='Leap';
  const seq=leap?[0,3,1,2,2,2,3,0]:flutter?[0,1,2,1,0,1,2,1]:null;
  const k=seq?seq[Math.floor(t*8)]:['Slither','Low crawl'].includes(style)?2:0;
  const {pixels,height}=poses[k];
  const out=Buffer.alloc(96*96*4);
  const put=(x,y,c)=>{
    assert(x>=0 && x<96 && y>=0 && y<96,id+' clipped');
    out.writeInt32BE(c,4*(y*96+x));
  };
  const placed=new Map();
  for(const [x,y,c] of pixels){
    let dx=0,dy=0;
    if(leap){
      dy=-(run?18:10)*Math.max(0,Math.sin((t-.25)*tau));
    }else if(flutter){
      dy=-30+3*Math.cos(phase*2)+height/2;
    }else if(style==='Tripod'){
      // Top view. Alternate front/rear and middle legs on opposing sides.
      const leg=Math.max(0,Math.min(1,(Math.abs(x)-9)/7));
      const pair=y < -height*.53 || y > -height*.28 ? 1:-1;
      dy=leg*pair*Math.sign(x)*stride*Math.sin(phase);
      dx=leg*Math.cos(phase);
    }else if(['Slither','Undulate','Glide','Creep'].includes(style)){
      const wave=phase+x*.16;
      const amp=style==='Slither'?stride:style==='Undulate'?2:1;
      dy=-amp*(1+Math.sin(wave));
      dx=Math.cos(wave)*amp*.6;
    }else{
      // Move the existing feet around their roots. Keep the toes planted on the return stroke.
      const crawl=style==='Low crawl';
      const reach=Math.min(1,Math.max(0,1+y/(crawl?7:height*.32)));
      const step=phase+(crawl?(x<0?Math.PI:0):Math.floor((x+24)/7)*Math.PI);
      dx=reach*stride*Math.cos(step);
      dy=-reach*stride*Math.max(0,Math.sin(step));
      if(crawl && x < -9) dy-=Math.min(1,(-x-9)/11)*(1+Math.sin(phase+x*.18));
    }
    const u=48+x+Math.round(dx),v=84+y+Math.round(dy);
    // Bridge pixel steps where a bent, one-pixel limb would otherwise break.
    for(const [a,b] of [[-1,0],[0,-1],[-1,-1],[1,-1]]){
      const prev=placed.get((y+b)*96+x+a);
      if(!prev) continue;
      const [px,py]=prev, n=Math.max(Math.abs(px-u),Math.abs(py-v));
      for(let j=1;j<n;j++) put(Math.round(px+(u-px)*j/n),Math.round(py+(v-py)*j/n),c);
    }
    placed.set(y*96+x,[u,v]);
    put(u,v,c);
  }
  return out;
}

async function wildlife(){
  const dir=assets+'wildlife-book/';
  const rows=readFileSync(new URL('../src/domain/wildlifeBook.ts',import.meta.url),'utf8');
  for(const line of rows.split('\n').filter(l=>l.trim().startsWith('{"id":"ACT-'))){
    const {id,category,clips,poses}=JSON.parse(line.trim().replace(/,$/,''));
    if(category==='Mammals'||id.startsWith('ACT-M')||!poses) continue;
    const source=await studies(dir+id+'-poses-L0.png');
    for(const [mode,{n,style}] of Object.entries(clips)){
      const frames=Array.from({length:n},(_,i)=>frame(source,id,style,i/n,mode==='run'));
      for(const level of [0,1]){
        const side=96>>level,w=side*n,strip=Buffer.alloc(w*side*4);
        frames.forEach((buf,i)=>{
          for(let y=0;y<96;y++) for(let x=0;x<96;x++){
            const p=4*(96*y+x);
            if(buf[p+3]) buf.copy(strip,4*((y>>level)*w+i*side+(x>>level)),p,p+4);
          }
        });
        await save(dir+id+'-'+mode+'-L'+level+'.png',strip,w,side);
      }
    }
  }
}

if(process.argv[2]==='wildlife') await wildlife();
else if(process.argv[2]==='fishing'){
  const dir=assets+'fishing-book/';
  for(const name of readdirSync(dir)) if(/^FISH-\d+-L[01]\.png$/.test(name)) await fish(dir+name);
}else throw Error('Expected wildlife or fishing');
