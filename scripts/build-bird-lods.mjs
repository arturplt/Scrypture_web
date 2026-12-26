// Native source strips in art/birds/l0: legless idle, legless peck and the flight torso.
// Run from the repository root with node scripts/build-bird-lods.mjs.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { rgb, ramp, tile, png, pixel, solid, put, paste, stroke, surface, wing, softenRim } from './bird-pixels.mjs';

const root = 'art/birds', out = 'public/assets/birds';
mkdirSync(out, { recursive: true });
const warm = '422930 774334 b46e47 e8a668', cool = '302537 60434c 946866 d09b83';
// Primary, vane, covert and leading edge colours. Eye centres pin specular and relief details.
const birds = [
  ['b01', [64,35], [72,67], warm, '493032 664239 855337 a67247 cb9158 f3bc70'],
  ['b02', [63,40], [73,70], cool, '15182a 242f50 364d7a 3865a4 5589cb 8eb8e5'],
  ['b03', [64,33], [75,69], cool, '161827 272b3d 394355 4c5c74 6e809c 98aac2'],
  ['b04', [63,42], [73,70], cool, '151521 242534 3d3e4d 585865 79767b a49a94'],
  ['b05', [63,44], [73,70], cool, '1c1926 322a34 59424a 735456 976664 f0b4a1'],
  ['b06', [65,36], [75,68], warm, '312938 4b383a 623828 945635 b9733c de9650'],
  ['b07', [64,37], [74,68], warm, '423039 643627 873e24 98532b b76c35 d88e48'],
  ['b08', [64,37], [73,69], warm, '443039 593828 80472a 9e5c35 c88045 eca25a'],
  ['b09', [64,44], [69,68], warm, '483033 633b28 784528 914e28 b97035 eba24d'],
];
// 24 pixels travelled per revolution. Five contact samples at -3 px per step,
// then toe-off, folded swing and reach. Both hips continue inside the belly.
const steps=[[55,79],[52,79],[49,79],[46,79],[43,79],[42,76],[47,74],[53,76]];
function leg(near,phase,inks) {
  const a=tile(40,20), hip=near?45:51;
  const [heel,sole]=phase===0?[near?45:55,79]:steps[(phase-1+(near?0:4))%8];
  const hock=Math.round(hip*.64+heel*.36)-3, bend=sole>76?73:71;
  const line=(i,x,y,u,v)=>stroke(a,inks[Math.max(0,i-(near?0:1))],x-28,y-64,u-28,v-64);
  for(const [j,c] of [[0,0],[1,2]]){
    line(c,hip+j,67,hock+j,bend);
    line(c,hock+j,bend,heel+j,sole);
  }
  line(0,heel-4,sole+1,heel-3,sole);
  line(1,heel-3,sole,heel+5,sole);
  line(0,heel+5,sole,heel+6,sole+1);
  line(0,heel,sole+1,heel+3,sole+1);
  line(3,heel,sole-1,heel+3,sole-1);
  line(2,hock,bend,hock+1,bend);
  return a;
}
const layout = {
  ids:birds.map(b=>b[0]), atlas:[480,136], body:[96,96], pivot:[48,81],
  poses:['idle','peck','down','glide','up'], flightCycle:[2,3,4,3], flightFrameMs:80,
  leg:[40,20], legOrigin:[28,64], legRows:[96,116], hips:[[51,67],[45,67]],
  rest:0, walk:[1,2,3,4,5,6,7,8], stride:24, walkFrameMs:100,
  drawOrder:['shadow','far','near','body'], maps:['albedo','normal','height','orm','shadow'],
};
const levels = [
  layout,
  { ...layout, atlas:[240,72], body:[48,48], pivot:[24,41],
    leg:[20,12], legOrigin:[14,31], legRows:[48,60], hips:[[26,33],[22,33]], stride:12 },
  { ...layout, atlas:[120,38], body:[24,24], pivot:[12,20],
    leg:[12,7], legOrigin:[6,15], legRows:[24,31], hips:[[13,16],[11,16]],
    walk:[1,1,2,2,3,3,4,4], stride:6 },
];

// Preserve the palette and use the full-resolution source at both distances.
// Pick the representative source colour nearest each cell's centre of mass in RGB.
// Thick features use majority coverage. Allow a narrow tip at the ends of a tail or bill.
function smallerBody(src, level, id, pose, [ex,ey], wingInks) {
  const d = 2 ** level, a = tile(...levels[level].body);
  for (let y=0; y<a.h; y++) for (let x=0; x<a.w; x++) {
    const samples=[];
    let r=0, g=0, b=0;
    for (let j=y*d; j<(y+1)*d; j++) for (let i=x*d; i<(x+1)*d; i++) {
      if (!solid(src,i,j)) continue;
      const p=pixel(src,i,j), c=src.data.subarray(p,p+3);
      r+=c[0]; g+=c[1]; b+=c[2];
      samples.push(c);
    }
    const n=samples.length;
    if (n < d*d*(x*d<25 || x>ex ? .26 : .45)) continue;
    let best=Infinity, colour;
    for (const c of samples) {
      const score=(c[0]-r/n)**2+1.4*(c[1]-g/n)**2+(c[2]-b/n)**2;
      if (score<best) { best=score; colour=c; }
    }
    put(a,x,y,colour);
  }
  // Separate the eye from the bill and reserve one highlight for each dark hood.
  const dark=rgb('201c29'), glint=rgb('fff3d8');
  const face=rgb({b01:'f18a17',b02:'e6e2df',b03:'555d70',b04:'64626b',b05:'fff4e7',
    b06:'958079',b07:'ce9960',b08:'b9a59a',b09:'eba24d'}[id]);
  const conical=id==='b06' || id==='b07';
  if (pose>=2) {
    // Three primary groups stay readable where the twelve L0 vanes merge.
    const accents=[
      [[5,19,8,16],[6,21,9,17],[9,21,11,17]],
      [[2,9,6,10],[4,8,7,9]],
      [[4,5,7,8],[5,3,8,7],[7,2,9,6]],
    ][pose-2];
    const unit=4/d;
    for (const [x,y,u,v] of accents) for (let j=0; j<=4*unit; j++) {
      const px=Math.round(x*unit+(u-x)*j/4), py=Math.round(y*unit+(v-y)*j/4);
      if (solid(a,px,py) && solid(a,px+1,py) && solid(a,px-1,py)) put(a,px,py,wingInks[1]);
    }
  }
  if (level===1) {
    put(a,ex-1,ey-1,glint);
    put(a,ex,ey-1,dark);
    put(a,ex-1,ey,dark);
    put(a,ex,ey,dark);
  } else {
    put(a,ex,ey,dark);
    if (['b03','b04','b06'].includes(id)) put(a,ex-1,ey-1,glint);
    if (pose===0) {
      if (id==='b07') put(a,ex-2,ey+1,rgb('423039')); // tree sparrow cheek
      if (id==='b02') stroke(a,rgb('3865a4'),ex-1,ey-2,ex+1,ey-2);
      if (id==='b01') put(a,ex-1,ey,face);
      if (id==='b09') stroke(a,glint,ex-3,ey-1,ex-1,ey-1);
      if (id==='b03') stroke(a,dark,17,13,15,16);
      if (['b02','b03','b04','b06','b07'].includes(id)) stroke(a,glint,10,13,11,14);
    }
  }
  if (pose===1) {
    const tip=level===1?40:19;
    const x=ex+(level===1?2:1);
    if (level===2) put(a,ex,ey+1,face);
    stroke(a,dark,x-1,tip-(level===1?3:1),x,tip);
    if (conical) put(a,x-1,tip-1,rgb('735659'));
  } else {
    const x=ex+(level===1?4:2), y=ey+1;
    if (level===2) {
      put(a,ex+1,ey,face);
      // Remove the sampled tip above the new one without cutting the far wing.
      if (pose!==3) for (let i=x;i<=x+1;i++) a.data.fill(0,pixel(a,i,ey),pixel(a,i,ey)+4);
    }
    stroke(a,dark,x-1,y,x+(level===1?2:0),y);
    if (conical && level===1) stroke(a,rgb('9b7770'),x-1,y-1,x+1,y-1);
  }
  return a;
}

// Redraw the legs in whole pixels. Near and far feet exchange contact half a
// cycle apart. L2 uses four distinct keys on the same eight-tick clock.
function smallLeg(level,near,frame,inks) {
  const rig=levels[level], a=tile(...rig.leg);
  const [ox,oy]=rig.legOrigin, [hip,top]=rig.hips[near?1:0];
  const keys=level===1 ? [[28,40],[26,40],[25,40],[23,40],[22,40],[21,38],[23,37],[26,38]]
                       : [[14,19],[12,19],[11,19],[12,18]];
  const rest=level===1 ? [near?22:27,40] : [near?11:14,19];
  const [heel,y]=frame===0 ? rest : keys[(frame-1+(near?0:keys.length/2))%keys.length];
  const line=(c,x1,y1,x2,y2)=>stroke(a,inks[Math.max(0,c-(near?0:1))],x1-ox,y1-oy,x2-ox,y2-oy);
  const hock=level===1 ? Math.round((hip*2+heel)/3)-2 : Math.round((hip+heel)/2)-1;
  const bend=level===1 ? Math.min(36,y-2) : 17;
  line(1,hip,top,hock,bend);
  line(1,hock,bend,heel,y-1);
  line(1,heel-(level===1?2:0),y,heel+(level===1?3:1),y);
  if (level===1) {
    line(2,hock,bend,hock,bend);
    line(2,heel,y-1,heel+1,y-1);
  }
  return a;
}

async function build([id,eye,peck,feet,plumage]){
  const file=root+'/l0/'+id+'.png';
  const [idle,feed,torso]=await Promise.all([0,1,2].map(async k=>{
    const data=await sharp(file).extract({left:96*k,top:0,width:96,height:96}).ensureAlpha().raw().toBuffer();
    return {...tile(),data};
  }));
  softenRim(idle,eye); softenRim(feed,peck); softenRim(torso,[72,45]);
  const bodies=[idle,feed];
  for(let k=0;k<3;k++){
    const body=wing(k,true,id,ramp(plumage));
    paste(body,torso);
    paste(body,wing(k,false,id,ramp(plumage)));
    bodies.push(body);
  }
  for (const [level,rig] of levels.entries()) {
    const d=2**level, dir=out+'/l'+level;
    mkdirSync(dir,{recursive:true});
    const maps=Object.fromEntries(rig.maps.map(name=>[name,tile(...rig.atlas)]));
    function add(pic,left,top,k,point) {
      const layers=surface(pic,k,point,rig,d);
      for(const name of rig.maps) paste(maps[name],layers[name],left,top);
    }
    let flightReference;
    bodies.forEach((body,k)=>{
      const point=(k===0?eye:k===1?peck:[72,45]).map(v=>Math.floor(v/d));
      const pic=level===0?body:smallerBody(body,level,id,k,point,ramp(plumage));
      // At small sizes a cell can straddle the far wing and the forehead.
      // Keep the face colours stable even when that wing is overhead.
      if (k===2) flightReference=pic;
      if (level && k>2) {
        for (let y=43>>level;y<=(46>>level);y++) for(let x=70>>level;x<=(73>>level);x++) {
          const p=pixel(pic,x,y);
          flightReference.data.copy(pic.data,p,p,p+4);
        }
      }
      add(pic,k*rig.body[0],0,k,point);
    });
    rig.legRows.forEach((row,j)=>{
      for (const frame of new Set([0,...rig.walk])) {
        const foot=level===0?leg(j===1,frame,ramp(feet)):smallLeg(level,j===1,frame,ramp(feet));
        add(foot,frame*rig.leg[0],row,-1,[0,0]);
      }
    });
    for(const [key,img] of Object.entries(maps)) await png(img).toFile(dir+'/'+id+'-'+key+'.png');
  }
}


writeFileSync('src/domain/birdLods.json',JSON.stringify(levels,null,2)+'\n');
for(const bird of birds) await build(bird);
