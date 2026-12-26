// B103 cosmetic variants. The source strips use 96 px cells:
// stance, feeding, flight body, three near wings and three far wings.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rgb, ramp, tile, png, pixel, solid, put, each, paste, stroke, surface } from './bird-pixels.mjs';

const rigs = JSON.parse(readFileSync('src/domain/birdLods.json', 'utf8'));
const root = 'art/birds/smoghul';
const variants = [
  { id:'b103-oil', eyes:[[68,28],[78,69],[74,44]], feet:'64383e a4615c d38e72 f6bb8a' },
  { id:'b103-vent', eyes:[[68,26],[76,69],[74,44]], feet:'362136 72405a a36478 dc8c78' },
  { id:'b103-smoghul', eyes:[[70,27],[75,63],[74,44]], feet:'171626 34263e 604858 967264' },
];
const smoke = { size:[44,16], vents:[[51,16],[48,18],[45,27]], frames:8, frameMs:100 };
const maps = [...rigs[0].maps, 'emission'];
writeFileSync('src/domain/smoghul.json',JSON.stringify({parent:'b103', ids:variants.map(v=>v.id), smoke, maps},null,2)+'\n');

const toxic = (r,g,b) => g>135 && g>b*1.6 && g>=r*.97;
const acid=rgb('c8ec1c'), spark=rgb('f1ff6b'), soot=rgb('161322');

// Cull detached single-pixel flecks after sampling thin feather tips.
function connected(pic) {
  const {w,h}=pic, seen=new Set(), groups=[];
  each(pic,(x,y)=>{
    const seed=y*w+x;
    if(seen.has(seed)) return;
    const part=[seed];
    groups.push(part);
    seen.add(seed);
    for(const p of part) {
      const px=p%w, py=Math.floor(p/w);
      for(let j=py-1;j<=py+1;j++) for(let i=px-1;i<=px+1;i++) {
        const k=j*w+i;
        if(solid(pic,i,j) && !seen.has(k)) { seen.add(k); part.push(k); }
      }
    }
  });
  groups.sort((a,b)=>b.length-a.length);
  for(const part of groups.slice(1)) for(const p of part) pic.data.fill(0,p*4,p*4+4);
  return pic;
}

function reduce(src,d,eye,pose,evolved) {
  const pic=tile(96/d,96/d);
  for(let y=0;y<pic.h;y++) for(let x=0;x<pic.w;x++) {
    let r=0,g=0,b=0,lit=0;
    const set=[];
    for(let j=y*d;j<(y+1)*d;j++) for(let i=x*d;i<(x+1)*d;i++) {
      if(!solid(src,i,j)) continue;
      const p=pixel(src,i,j), c=src.data.subarray(p,p+3);
      r+=c[0]; g+=c[1]; b+=c[2];
      if(toxic(...c)) lit++;
      set.push(c);
    }
    const n=set.length;
    if(n<.39*d*d && !lit) continue;
    const score=c=>(c[0]-r/n)**2+(c[1]-g/n)**2+(c[2]-b/n)**2;
    const ink=set.reduce((a,b)=>score(a)<score(b)?a:b);
    put(pic,x,y,d>1 && lit>=d*d*.2 ? acid : ink);
  }
  const [x,y]=eye;
  if(d>1) {
    put(pic,x-1,y,soot); put(pic,x+1,y,soot);
    put(pic,x,y,acid);
    if(d===2) { put(pic,x,y-1,spark); put(pic,x+1,y-1,soot); }
    if(d===4) {
      const gold=rgb('f8b937'), hook=evolved?soot:rgb('cf7b20');
      if(pose===1) {
        put(pic,x,18,gold);
        put(pic,x,19,hook);
      } else {
        put(pic,x+1,y+1,gold);
        put(pic,x+2,y+1,hook);
        if(evolved) put(pic,x+2,y+2,soot);
      }
    }
  } else {
    put(pic,x,y,spark);
    put(pic,x+1,y,acid);
  }
  return connected(pic);
}

function webbed(rig,level,near,step,col) {
  const foot=tile(...rig.leg), [ox,oy]=rig.legOrigin;
  const [x,y]=rig.hips[near?1:0], bottom=rig.pivot[1]-1;
  const cycle=[
    [[55,0],[52,0],[49,0],[46,0],[43,0],[42,3],[47,5],[53,3]],
    [[28,0],[26,0],[25,0],[23,0],[22,0],[21,2],[23,3],[26,2]],
    [[14,0],[12,0],[11,0],[12,1]],
  ][level];
  const rest=[[44,54],[22,27],[11,14]][level];
  const [heel,lift]=step?cycle[(step-1+(near?0:cycle.length/2))%cycle.length]:[rest[near?0:1],0];
  const base=bottom-lift, ankle=base-[2,1,1][level], bend=Math.floor((y+ankle)/2);
  const hx=Math.round((x+heel)/2)-[2,1,0][level];
  const line=(i,x,y,u,v)=>stroke(foot,col[Math.max(0,i-(near?0:1))],x-ox,y-oy,u-ox,v-oy);
  for(let j=0;j<(level===0?3:1);j++) {
    line(j===1?2:1,x+j,y,hx+j,bend);
    line(j===1?2:1,hx+j,bend,heel+j,ankle);
  }
  const toe=heel+[9,4,1][level];
  line(1,heel-(level===0?2:0),base,toe,base);
  if(level<2) line(2,heel,base-1,toe-1,base-1);
  if(level===0) {
    line(2,heel,base-2,toe-4,base-2);
    line(3,heel+2,base-2,toe-2,base-1);
    line(0,toe-2,base,toe-1,base);
  }
  return foot;
}

// Vary plume thickness and curl in whole pixels. Its root stays fixed at the stack.
function plume(level) {
  const d=2**level, [w,h]=smoke.size.map(v=>v/d), a=tile(w*smoke.frames,h);
  const colors=ramp('312d40 494254 61596c 84798a');
  for(let k=0;k<smoke.frames;k++) {
    // Overlap drifting lobes. New puffs emerge from the lip, expand, then disperse.
    for(let i=0;i<9;i++){
      const t=(i+k/smoke.frames)/9, x=(1-t)*(w-1);
      const y=(12-8*Math.sqrt(t)+1.6*Math.sin(11*t))/d;
      const radius=(1+4.2*Math.sin(Math.PI*t)**.7)/d;
      const dot=(cx,cy,r)=>{
        for(let v=0;v<h;v++)for(let u=0;u<w;u++){
          const dx=(u-cx)*.84, dy=v-cy;
          if(dx*dx+dy*dy>r*r) continue;
          const shade=(dy+.2*dx)/r;
          put(a,k*w+u,v,colors[shade<-.56?3:shade<-.14?2:shade<.51?1:0]);
        }
      };
      dot(x,y,radius);
      if (t>.15 && t<.85) dot(x-1/d,y-radius*.45,radius*.75);
    }
    const y=12/d;
    stroke(a,colors[1],(k+1)*w-1,y,(k+1)*w-1-Math.ceil(5/d),y-Math.ceil(3/d));
  }
  return a;
}

for(const [index,variant] of variants.entries()) {
  const cells=await Promise.all(Array.from({length:9},async(_,k)=>{
    const data=await sharp(root+'/source/stage'+(index+1)+'.png').extract({left:k*96,top:0,width:96,height:96}).ensureAlpha().raw().toBuffer();
    return {...tile(),data};
  }));
  const bodies=cells.slice(0,2);
  for(let k=0;k<3;k++){
    const body=tile();
    for(const part of [cells[k+6],cells[2],cells[k+3]]) paste(body,part);
    bodies.push(body);
  }
  for(const [level,rig] of rigs.entries()){
    const d=2**level, dir='public/assets/birds/l'+level;
    mkdirSync(dir,{recursive:true});
    const atlas=Object.fromEntries(maps.map(m=>[m,tile(...rig.atlas)]));
    function add(pic,left,top,pose,eye){
      const layers=surface(pic,pose,eye,rig,d);
      layers.emission=tile(pic.w,pic.h);
      each(pic,(x,y,p)=>{
        const c=pic.data.subarray(p,p+3);
        put(layers.emission,x,y,toxic(...c)?c:[0,0,0]);
        if (pose>=0 && c[0]<50 && c[2]<75) layers.orm.data[p+1]=96;
      });
      for(const m of maps) paste(atlas[m],layers[m],left,top);
    }
    for(const [pose,src] of bodies.entries()){
      const eye=variant.eyes[Math.min(2,pose)].map(v=>Math.floor(v/d));
      add(reduce(src,d,eye,pose,index===2),pose*rig.body[0],0,pose,eye);
    }
    for(const [j,row] of rig.legRows.entries()) for(const step of new Set([0,...rig.walk]))
      add(webbed(rig,level,j===1,step,ramp(variant.feet)),step*rig.leg[0],row,-1,[0,0]);
    if(index===2) atlas.smoke=plume(level);
    for(const [key,pic] of Object.entries(atlas)) await png(pic).toFile(dir+'/'+variant.id+'-'+key+'.png');
  }
}
