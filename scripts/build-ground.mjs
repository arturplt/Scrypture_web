// Native periodic ground profiles. The right half of the runtime atlas is packed normal XY + relief.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const out='public/assets/ground';
mkdirSync(out,{recursive:true});
const read=async file=>sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const save=(file,data,width,height)=>sharp(data,{raw:{width,height,channels:4}}).png().toFile(file);
const db=JSON.parse(readFileSync('public/assets/catalog/vale.json'));
const pages=await Promise.all([0,1].map(i=>read('public/assets/catalog/vale-'+i+'.png')));
const regions=JSON.parse(readFileSync('public/assets/vale/vale.json')).regions;
const sizes=[[155,9],[160,15],[155,21],[173,26]];
const labels=['distant','middle','near','foreground'];
// Shadow through sunlight. Each biome has a separate ground type and dressing.
const profiles=[
 ['shingle','162634 253d49 385862 577682 819594 b5b6a4 f5e3bd','skerry shell driftwood'],
 ['sand','725039 996c46 c08b55 d9aa68 efc782 ffdda1 fff0bd','shell marram driftwood'],
 ['dune','793b21 9b4c28 ba642d d88138 e99e49 f9bf62 ffdd87','sandrock stubble agaveLow'],
 ['strata','452338 6b3030 883b2b ad502f d16839 e98749 ffaf63','sandrock shelf drygrass'],
 ['grass','3d2c1f 604023 825927 a17831 b99a3e dcbd59 ffe394','drygrass stubble foxtail'],
 ['meadow','142b11 263f0d 365718 537213 778b15 abb929 e2de70',''],
 ['wood','13201e 1a3424 274522 405b24 5a7222 84973a bcc853','shield fern mushrooms trunk'],
 ['grass','193337 254635 355d3a 547c36 77973c 9fba44 dce77a','rock sedge irisbud reedlean'],
 ['fen','182930 253c2f 364e2d 54642d 71842a 96a641 d2ce5b','softrush sedge reedhead reeds'],
 ['leaves','391e23 592a21 7e3721 a74c23 ca6826 ec962f ffc953','trunk mushrooms drygrass'],
 ['needles','102127 1b3031 28423b 3a5846 537553 80936c c7cdb1','snowrock fern stump'],
 ['heath','2e2435 443546 5e4853 745960 876b71 b98a96 e9abb7','heather rock tufted'],
 ['frost','373340 524857 725f5b 91776b b39a7e d1bfa2 f0e5d6','snowrock stubble snowdrift'],
 ['ice','233e78 35589a 497eb6 619ed8 83c1ea b7e4fa f2ffff','slab ice snowdrift'],
 ['slate','192337 263850 3a506d 546884 738ca3 aabfd0 e3edf6','snowrock skerry snowdrift'],
 ['shingle','272337 3f384a 594c5a 75616a 9b8177 c1a48a f0c999','shell skerry antler']
];
const stride=71,aw=346,ah=16*stride,atlas=Buffer.alloc(aw*ah*4);
const manifest={atlas:'atlas.png',stride,channels:'Left half colour, right half normal X, normal Y, relief',regions:[]};
const clamp=n=>Math.max(0,Math.min(255,Math.round(n)));
for(const [i,[kind,ramp,objects]] of profiles.entries()){
 const {id,name}=regions[i],colors=ramp.split(' ').map(c=>Buffer.from(c,'hex')),parts=objects.split(' ');
 const soil=['#'+ramp.split(' ')[3],'#'+ramp.split(' ')[1]];
 const soft=['grass','wood','fen','needles','heath','meadow','leaves'].includes(kind);
 const region={id,name,kind,soil,sway:soft,tiles:[]};
 manifest.regions.push(region);
 let top=i*stride;
 for(const [layer,[w,h]] of sizes.entries()){
  let seed=(i+11)*19137+layer*149;
  const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)};
  const wrap=x=>(x%w+w)%w,at=(x,y)=>4*(wrap(x)+y*w);
  const data=Buffer.alloc(w*h*4);
  function dot(x,y,col){
   if(y<0||y>=h)return;
   const c=typeof col==='number'?colors[Math.min(6,Math.max(0,col))]:col,k=at(x,y);
   data[k]=c[0];data[k+1]=c[1];data[k+2]=c[2];data[k+3]=255;
  }
  const edge=[];
  for(let x=0;x<w;x++){
   const t=x*Math.PI*2/w;
   const wave=Math.sin(t*2+i+layer)*.075+Math.sin(t*5-i)*.052+Math.cos(t*9+layer)*.026;
   edge.push(Math.min(h-4,Math.round(h*((soft?.53:.4)+wave))));
  }
  for(let x=0;x<w;x++)for(let y=edge[x];y<h;y++){
    const t=(y-edge[x])/(h-edge[x]),b=Math.sin(2*Math.PI*x/w*4+Math.floor(y/2));
    let ink=Math.floor(4.8-3.5*t+b*.52);
    if(y===edge[x])ink=5;
    if(kind==='strata')ink=[5,4,3,2,4,3,3,2,1][Math.min(8,Math.floor(t*9))];
    if(kind==='ice')ink=Math.min(6,ink+1);
    dot(x,y,ink);
  }
  const streak=(x,y,len,c)=>{for(let u=0;u<len;u++)if(y>=edge[wrap(x+u)])dot(x+u,y,c)};
  for(let j=0;j<45+layer*22;j++){
    const x=rnd(w),y=edge[x]+rnd(h-edge[x]);
    streak(x,y,2+rnd(7),Math.max(1,Math.round(4*(h-y)/(h-edge[x])))+rnd(3)-1);
  }
  if(['sand','dune','ice','frost','strata'].includes(kind)){
    for(let j=0;j<7+layer*2;j++){
      const x=rnd(w),y=edge[x]+rnd(h-edge[x]-1),length=12+rnd(27);
      for(let u=0;u<length;u++){
        const v=y+Math.round(Math.sin(u*5/length)*h*.065);
        const k=x+u;if(v<edge[wrap(k)])continue;
        dot(k,v,kind==='ice'?5:4);if(u<length*.65)dot(k,v+1,kind==='ice'?3:2);
      }
    }
    if(kind==='ice'||kind==='strata')for(let j=0;j<7;j++){
      let x=rnd(w),y=edge[x];const slope=rnd(2)?1:-1;
      for(let k=0;k<3+rnd(5);k++){dot(x,y,2);dot(x+1,y,5);y++;x+=slope*rnd(3)}
    }
  }
  if(['shingle','slate','strata','frost','wood','needles','ice'].includes(kind)){
   for(let j=0;j<(kind==='shingle'?86:23)+layer*6;j++){
    const x=rnd(w),y=edge[x]+rnd(h-edge[x]),r=1+rnd(2+layer);
    const peak=Math.max(1,Math.floor(r*(kind==='slate'?1.4:.72)));
    for(let dy=0;dy<=peak;dy++){
      let half=Math.max(0,r-Math.floor(dy*.8));
      for(let u=-half;u<=half;u++)dot(x+u,y-dy,dy===peak?(kind==='slate'||kind==='ice'?6:5):dy===0?1:u<0?4:2);
    }
   }
  }
  if(soft&&kind!=='meadow'){
   for(let n=0;n<85;n++){
    const x=rnd(w),y=edge[x]+rnd(h-edge[x]);
    for(let j=0;j<5;j++){
     let blade=1+rnd(Math.min(y,Math.ceil(h*(kind==='fen'?.45:.29))));
     const lean=rnd(7)-3,shade=1+rnd(3);
     for(let k=0;k<blade;k++)dot(x+Math.round(lean*k/blade),y-k,shade+Math.floor(3*k/blade));
    }
   }
   if(kind==='leaves'||kind==='heath')for(let k=0;k<56;k++){
    let x=rnd(w),y=edge[x]+rnd(h-edge[x]);dot(x,y,2);dot(x+1,y,4);dot(x+2,y-1,5+rnd(2));
   }
  }
  if(kind==='meadow'){
    const base=await read('src/assets/pen/grass'+(layer+1)+'.png');
    base.data.copy(data);
  }else{
   // Stamp whole native clusters around the circumference, including across the join.
   const count=[1,2,4,6][layer];
   for(let j=0;j<count;j++){
    let key=parts[(j+layer)%parts.length];
    const e=db.entries.find(e=>e.id==='v-'+key),page=pages[e.page],[sx,sy,sw,sh]=e.rect;
    const base=Math.min(h-1,Math.floor(h*.76)+rnd(3)),dx=Math.floor((j+.35)*w/count)+rnd(7);
    let dh=Math.max(3,Math.round(h*(.34+rnd(34)/100)));
    if(/shell|stubble|snowdrift|shelf|trunk|driftwood/.test(key))dh=Math.max(2,Math.floor(dh*.5));
    const dw=Math.min(30,Math.max(3,Math.round(dh*sw/sh)));
    for(let v=0;v<dh;v++)for(let u=0;u<dw;u++){
     const xx=Math.floor((u+.5)*sw/dw),yy=Math.floor((v+.5)*sh/dh);
     const k=4*((sy+yy)*page.info.width+sx+(j%2?xx:sw-1-xx));
     if(page.data[k+3])dot(dx+u-(dw>>1),base-dh+v+1,page.data.subarray(k,k+3));
    }
   }
  }
  const file=id+'_'+labels[layer]+'.png';
  await save(out+'/'+file,data,w,h);
  region.tiles.push({file,rect:[0,top,w,h]});
  const z=(x,y)=>{const k=at(x,Math.max(0,Math.min(h-1,y)));return data[k+3]?40+(data[k]+data[k+1]*2+data[k+2])*.17:0};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=at(x,y),k=4*((top+y)*aw+x),m=k+aw*2;
    data.copy(atlas,k,p,p+4);
    if(!data[p+3])continue;
    const dx=(z(x-1,y)-z(x+1,y))*.006,dy=(z(x,y+1)-z(x,y-1))*.006,f=127/Math.hypot(dx,dy,1);
    atlas.set([clamp(128+dx*f),clamp(128+dy*f),clamp(z(x,y)*1.3),255],m);
  }
  top+=h;
 }
}
await save(out+'/atlas.png',atlas,aw,ah);
writeFileSync('src/domain/groundTiles.json',JSON.stringify(manifest,null,2)+'\n');
