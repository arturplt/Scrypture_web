// Native-grid pond tiles for the Vale. Run from the project root after build-ground.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'public/assets/ponds';
const W = 320, H = 80;
const layers = ['far-bank', 'water', 'reflections', 'ripples', 'aquatics', 'near-bank'];
const regions = JSON.parse(readFileSync('public/assets/vale/vale.json')).regions;
const catalog = JSON.parse(readFileSync('public/assets/catalog/vale.json'));
const atlas = await Promise.all([0, 1].map(i => sharp('public/assets/catalog/vale-' + i + '.png').ensureAlpha().raw().toBuffer()));
const ground = JSON.parse(readFileSync('src/domain/groundTiles.json'));
// Deep, middle, shallow, glint / wet soil, dry bank, rim / margin plants and stones.
const regionsArt = [
 ['153558 216482 48a0a6 c4efe4','323340 736860 b69f76','skerry marram shell driftwood sandrock'],
 ['086777 0b9f9c 51cbbb e9f7c0','996743 e2b66e ffe5a4','marram shell driftwood palm agaveLow'],
 ['10565d 147e77 4bb598 eaf4af','9e522c df923c ffdb79','sandrock agaveBlue drygrass yucca pear'],
 ['393355 405a77 879690 ffe0a1','73362d c66038 f5a55c','sandrock blade drygrass agave shelf'],
 ['33494c 537768 91aa63 fbe190','72492b b9863c dcb956','drygrass foxtail marram sandrock reedlean'],
 ['133e54 206f80 54a997 d6f3c2','423729 846433 c8ab54','reeds daisy grass rock iris clover'],
 ['102f39 165554 3b8871 b5dba1','302521 665332 a18e49','fern stump mushrooms rock bracken trunk'],
 ['153760 226698 5cb0bd d0f8ef','333243 706868 bfb18b','rock reedhead sedge iris driftwood'],
 ['1c393f 315e58 6f9561 d9e592','342a2a 675333 a4954a','reeds iris softrush reedburst reedbloom sedge'],
 ['302e46 544964 997064 fdd184','4b282d 9a5027 e59533','rock mushrooms trunk heather drygrass'],
 ['152f47 245563 5e9085 cde5c6','2d2833 535448 998862','stump snowrock fern rock cotton'],
 ['222e4b 37577a 7796a9 e2e1ca','39303e 776175 c3a486','rock cotton heather fescue cairn'],
 ['313755 516e8b 8cb1b1 f7f2df','43343b 86695b c6b593','snowrock cotton heather snowdrift stubble'],
 ['204d81 438fc0 88d4ea f2ffff','395e91 90bde4 e7f7ff','ice slab snowdrift fissure needle'],
 ['162944 1a536f 4f939d d4edef','2b3349 626f84 bac9d6','snowrock rock snowdrift skerry ice'],
 ['1a3053 315677 6598a3 fde6bd','3b3141 8a6260 dbac80','skerry shell driftwood marram sandrock']
];
const colours = s => s.split(' ').map(x => Buffer.from(x, 'hex'));
const mix = (a,b,f) => a.map((c,k) => Math.round(c+(b[k]-c)*f));
const blank = () => Buffer.alloc(W*H*4);
const img = b => sharp(b,{raw:{width:W,height:H,channels:4}});
function put(b,x,y,c) {
  if (x<0||x>=W||y<0||y>=H) return;
  const j=(y*W+x)*4; b[j]=c[0];b[j+1]=c[1];b[j+2]=c[2];b[j+3]=255;
}
function sprite(b,name,cx,base,height,flip=false) {
  const e=catalog.entries.find(e=>e.id==='v-'+name);
  const [sx,sy,w,h]=e.rect;
  const width=Math.min(40,Math.max(3,Math.round(w*height/h)));
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const j=((sy+Math.floor((y+.5)*h/height))*1024+sx+Math.floor(((flip?width-1-x:x)+.5)*w/width))*4;
    if(atlas[e.page][j+3])put(b,cx+x-(width>>1),base-height+1+y,atlas[e.page].subarray(j,j+3));
  }
}
const manifest={size:[W,H],pivot:[160,79],layers,regions:[]};
mkdirSync(out,{recursive:true});
for(const [i,region] of regions.entries()){
 const strips = await Promise.all(ground.regions[i].tiles.map(t =>
   sharp('public/assets/ground/'+t.file).ensureAlpha().raw().toBuffer({resolveWithObject:true})));
 const [wet,dry,flora]=regionsArt[i], [deep,mid,shoal,spark]=colours(wet),[mud,earth,rim]=colours(dry);
 const names=flora.split(' '),ice=i===13,snow=i===14||ice,green=i>=5&&i<=8;
 let seed=(i+317)*197;
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)};
 const [far,water,reflection,ripples,plants,near]=layers.map(blank), planes=[far,water,reflection,ripples,plants,near];
 const upper=[],lower=[],phase=i*1.83, sin=Math.sin;
 const start=17+rand(10),end=W-17-rand(10);
 for(let x=start;x<=end;x++){
  const t=(x-start)/(end-start), oval=Math.sqrt(Math.max(0,4*t*(1-t)));
  const bend=sin(x*.042+phase)*2.6+sin(x*.085+i)*1.3;
  const inlet=Math.exp(-(((t-(.26+(i*7%11)*.045))/.105)**2));
  const center=44+bend+sin(t*Math.PI*2+phase)*[1,3,2,4][i%4];
  const width=[15,17,18,14,16,17,16,19,19,17,14,16,15,17,14,16][i];
  const radius=oval*(width+sin(x*(.025+i*.003)+phase)*2.3+sin(t*8-i)*2.6);
  const bay=[7,2,1,10,4,4,8,2,8,5,9,6,6,2,10,8][i]*inlet*oval;
  upper[x]=Math.round(center-radius+(i%2?bay:0)+oval*(sin(x*.14+phase)+sin(x*.32)*.6));
  lower[x]=Math.round(center+radius-(i%2?0:bay)+oval*(sin(x*.084+i)*1.6+sin(x*.24)));
 }
 for(let x=start-5;x<=end+5;x++){
  const k=Math.max(start,Math.min(end,x)),a=upper[k],b=lower[k],outside=Math.abs(k-x);
  for(const front of [false,true]){
   const plane=front?near:far,edge=front?b:a,sign=front?1:-1;
   const thickness=7+Math.round(1.6*sin(x*.14+i)+1.4*sin(x*.31))-outside;
   for(let z=0;z<=thickness;z++){
    const u=z+Math.round(sin(x*.58+z*.65)*.68);
    const c=z===0?mud:u<3?mix(mud,earth,.45):u===3?rim:mix(earth,rim,rand(3)*.12);
    put(plane,x,edge+sign*z,c);
   }
   // Use the local terrain profile at the waterline.
   const strip=strips[(front?2:0)+(i%2)], stride=strip.info.width;
   const h=green?front?11:8:snow?4:i<5||i===15?5:8;
   for(let y=0;y<h;y++){
    const p=(Math.floor(y*strip.info.height/h)*stride+(x+37*i+(front?70:0))%stride)*4;
    const c=strip.data.subarray(p,p+3);
    if(!strip.data[p+3])continue;
    const l=(c[0]+c[1]*2+c[2])/650;
    const tint=green?c:mix(c,mix(mud,rim,Math.min(1,l+.1)),.35);
    const yy=front?edge+thickness-h+1+y:edge-3-h+1+y;
    if(yy>=edge-1||!front)put(plane,x,yy,tint);
   }
  }
  if(outside)continue;
  for(let y=a+1;y<b;y++){
   const d=Math.min(y-a,b-y), band=Math.floor((x+sin(y*.51)*6)/9);
   const z=d+Math.round(sin(band*.72+y*.53)*.9+sin(x*.12+y)*.55);
   let c=z<=1?mix(shoal,rim,.36):z<=3?shoal:z<6?mix(shoal,mid,.53):z<10?mid:mix(mid,deep,.62);
   if(ice&&z<5)c=z<2?spark:shoal;
   put(water,x,y,c);
   if(y-a<3)put(reflection,x,y,mix(c,mud,.43));
   if(b-y===1&&sin(x*.24)>-.4)put(ripples,x,y,mix(shoal,spark,.65));
  }
 }
 for(const front of [false,true]){
  const plane=front?near:far;
  for(let n=0;n<90;n++){
   let x=start+rand(end-start),y=(front?lower[x]+2:upper[x]-2)+(front?1:-1)*rand(4),w=1+rand(4);
   for(let u=0;u<w;u++){put(plane,x+u,y,mud);if(u<w-1)put(plane,x+u,y-1,rim)}
  }
  for(let n=0;n<(front?10:14);n++){
   const x=start+6+rand(end-start-12),edge=front?lower[x]:upper[x],name=names[(n+rand(2))%names.length];
   if(front&&x>110&&x<210&&n%3)continue;
   let h=front?6+rand(9):10+rand(13);
   if(/shell|mat|stubble|snowdrift|shelf|trunk|driftwood/.test(name))h=4+rand(5);
   if(name==='palm')h=24;
   sprite(plane,name,x,edge+(front?5:-1),Math.min(h,edge-1),!!rand(2));
  }
 }
 // Broken reflected silhouettes, clipped against the shared water mask.
 for(let y=1;y<H;y++)for(let x=start;x<=end;x++){
   const j=(x+y*W)*4;if(!water[j+3])continue;
   const d=y-upper[x];if(d>13||d<2||ice||d%4===0)continue;
   const sy=upper[x]-d, sx=x+Math.round(sin(y*4+i)*2);
   const k=(sy*W+sx)*4;
   if(far[k+3])put(reflection,x,y,mix(water.subarray(j,j+3),far.subarray(k,k+3),.32*(1-d/16)));
 }
 for(let n=0;n<105;n++){
   const x=start+rand(end-start),y=upper[x]+1+rand(Math.max(1,lower[x]-upper[x]-2)),len=2+rand(11);
   const c=n%8===0?spark:n%3===0?mix(shoal,spark,.35):n%2===0?shoal:mid;
   for(let k=0;k<len;k++){
    const xx=x+k,yy=y+(ice?Math.floor(k/3):0);
    if(water[(xx+yy*W)*4+3]&&xx<W)put(ripples,xx,yy,c);
   }
 }
 if(green){
  for(let n=0;n<(i===8?10:5);n++){
   let x=(n%2?77:233)+rand(46)-23;
   sprite(plants,n%4===0?'lily':n%5===0?'bud':'pad',x,lower[x]-3-rand(8),n%4===0?7:4,!!rand(2));
  }
 }
 if(!green||i===9){
  for(let n=0;n<(ice?12:7);n++){
   const x=start+18+rand(end-start-36),y=upper[x]+4+rand(Math.max(1,lower[x]-upper[x]-9));
   const ocean=[0,1,15].includes(i),cold=[12,13,14].includes(i);
   const width=cold?4+rand(8):ocean?4+rand(6):2+rand(3);
   const ink=cold||ocean?spark:i===9?colours('ed8928 f7be4b ba5028')[n%3]:mix(earth,rim,.55);
   for(let k=0;k<width;k++){
    const yy=y+(k>width*.6?1:0), j=((yy*W)+x+k)*4;
    if(!water[j+3])continue;
    if(water[j+W*4+3])put(plants,x+k,yy+1,cold?shoal:deep);
    if(!ocean||k%3!==1)put(plants,x+k,yy,ink);
    if(cold&&k>1&&k<width-1&&water[j-W*4+3])put(plants,x+k,yy-1,mix(spark,shoal,.5));
   }
  }
 }
 const dir=out+'/'+region.id;
 mkdirSync(dir,{recursive:true});
 let composite=blank();
 for(let k=0;k<planes.length;k++){
  const plane=planes[k];await img(plane).png().toFile(dir+'/'+layers[k]+'.png');
  for(let j=0;j<plane.length;j+=4)if(plane[j+3])plane.copy(composite,j,j,j+4);
 }
 await img(composite).png().toFile(out+'/'+region.id+'.png');
 manifest.regions.push({id:region.id,name:region.name,start,end,upper:upper.slice(start,end+1),lower:lower.slice(start,end+1)});
}
writeFileSync(out+'/ponds.json',JSON.stringify(manifest));
