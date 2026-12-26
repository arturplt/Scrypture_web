// Optional review pack. Only the atlases under public/ ship in the game.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const variant=process.argv.includes('--smoghul') ? JSON.parse(readFileSync('src/domain/smoghul.json','utf8')) : null;
const dir=variant?'art/birds/smoghul':'art/birds', base='public/assets/birds';
const rigs=JSON.parse(readFileSync('src/domain/birdLods.json','utf8'));
if(variant) for(const rig of rigs) {
  rig.ids=variant.ids;
  rig.maps=variant.maps;
}
const raw=(buf,w,h)=>sharp(buf,{raw:{width:w,height:h,channels:4}});
const field=process.argv.includes('--all') ? JSON.parse(readFileSync('src/domain/fieldBirds.json','utf8')) : null;
const sets=[];
for(const [level,rig] of rigs.entries()) {
  const sheets=await Promise.all([...rig.ids,...(field?.ids??[])].map(async id=>{
    const maps={};
    for(const key of rig.maps) maps[key]=await sharp(base+'/l'+level+'/'+id+'-'+key+'.png').raw().toBuffer();
    if(variant && id===variant.ids[2]) maps.smoke=await sharp(base+'/l'+level+'/'+id+'-smoke.png').raw().toBuffer();
    return {maps,rig:field?.ids.includes(id)?field.levels[level]:rig,level,id};
  }));
  sets.push(sheets);
}
function panel(w,h,bg) {
  const data=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) data.set(bg(x,y),4*(x+y*w));
  return {data,w,h};
}
function draw(page,{maps,rig,level},pose,step,cx,ground,scale=1,mat='albedo',lift=0,tick=0) {
  const [side]=rig.body, [width]=rig.atlas;
  const x0=cx-scale*rig.pivot[0], y0=ground-scale*rig.pivot[1];
  function paint(layer,alpha,dy,pitch=width) {
    function part(x,y,w,h,dx,ty) {
      for(let j=0;j<h;j++) for(let i=0;i<w;i++){
        const from=((y+j)*pitch+x+i)*4;
        if(!layer[from+3]) continue;
        for(let a=0;a<scale;a++) for(let b=0;b<scale;b++){
          const u=x0+(i+dx)*scale+a, v=y0+(j+ty)*scale+b-dy;
          if(u<0 || v<0 || u>=page.w || v>=page.h) throw Error('Preview clipped');
          const to=(v*page.w+u)*4;
          for(let c=0;c<3;c++)page.data[to+c]=Math.round(page.data[to+c]*(1-alpha)+layer[from+c]*alpha);
        }
      }
    }
    if(layer===maps.smoke) {
      const smoke=variant.smoke, d=2**level, [w,h]=smoke.size.map(n=>n/d);
      const [x,y]=smoke.vents[Math.min(pose,2)];
      part(w*(tick%smoke.frames),0,w,h,Math.floor(x/d)-w+1,Math.floor(y/d)-12/d);
      return;
    }
    if(pose<2) for(const y of rig.legRows) part(step*rig.leg[0],y,...rig.leg,...rig.legOrigin);
    part(pose*side,0,side,side,0,0);
  }
  if(mat==='albedo') paint(maps.shadow,pose<2?.32:.16,0);
  if(mat==='albedo' && maps.smoke) paint(maps.smoke,1,lift,maps.smoke.length/(4*(variant.smoke.size[1]>>level)));
  paint(maps[mat],1,lift);
}
const enlarged=(p,k)=>raw(p.data,p.w,p.h).resize(p.w*k,p.h*k,{kernel:'nearest'});
if(field) {
  const {review}=await import('./review-field-birds.mjs');
  await review(dir,sets,draw,panel,enlarged);
} else if(variant) {
  const {review}=await import('./smoghul-preview.mjs');
  await review(dir,sets,draw,panel,enlarged);
} else {
const pale=[199,213,193,255],dark=[64,83,89,255],land=[132,157,110,255];
const proof=panel(288,80*9,(_,y)=>Math.floor(y/80)%2?pale:dark);
const maps=panel(480,96*3,()=>dark);
for(const [l,sheets] of sets.entries()){
  for(const [i,sheet] of sheets.entries()) draw(proof,sheet,0,0,48+96*l,i*80+62,2**l);
  for(const [j,key] of rigs[l].maps.entries()) draw(maps,sheets[1],4,0,j*96+48,96*l+82,2**l,key);
}
await enlarged(proof,2).png().toFile(dir+'/Garden_LODs.png');
await enlarged(maps,3).png().toFile(dir+'/Garden_LOD_Maps.png');
const frames=[],delay=[];
for(let f=0;f<32;f++) {
  const frame=panel(576,360,(x,y)=>{
    if(y%120<105)return pale;
    if(y%120===105)return [163,179,113,255];
    const d=x%192<104?1:x%192<160?2:4;
    const move=f<16?Math.round(f*3/d):0;
    if(y%120===111 && (x+move)%(24/d)<4/d)return [105,135,98,255];
    return land;
  });
  for(const [l,sheets] of sets.entries()) for(const [i,sheet] of sheets.entries()) {
    const {flightCycle,walk}=sheet.rig;
    const fly=f>=20, pose=fly?flightCycle[(f-20)%4]:f===17||f===19?1:0;
    const x=192*(i%3)+[52,132,172][l], y=120*Math.floor(i/3);
    draw(frame,sheet,pose,f<16?walk[f%8]:0,x,y+105,1,'albedo',fly?24:0);
  }
  frames.push(await enlarged(frame,2).raw().toBuffer());
  delay.push(f<16?100:f<20?230:80);
}
await sharp(Buffer.concat(frames),{raw:{width:1152,height:720*frames.length,pageHeight:720,channels:4}})
  .gif({loop:0,delay,dither:0,effort:5}).toFile(dir+'/Garden_LOD_Motion.gif');
}
if(!field && process.argv.includes('--pack')) {
  const work=mkdtempSync(join(tmpdir(),'bird-lods-'));
  try {
    const files=variant?['Smoghul.md','Smoghul.gif','Smoghul_Poses.png','Smoghul_Maps.png','Smoghul_LODs.png']:['Bird_LOD.md','Garden_LODs.png','Garden_LOD_Maps.png','Garden_LOD_Motion.gif','Garden_Poses.png'];
    const levels=[];
    for(const [l,rig] of rigs.entries()){
      const [width,height]=rig.atlas, parts={}, entries={};
      rig.poses.forEach((name,k)=>{parts[name]=[k*rig.body[0],0,...rig.body]});
      rig.legRows.forEach((row,j)=>new Set([0,...rig.walk]).forEach(k=>{
        parts[(j?'near':'far')+'_'+(k?'step_'+k:'rest')]=[rig.leg[0]*k,row,...rig.leg];
      }));
      for(const [i,id] of rig.ids.entries()) {
        entries[id]={};
        if(sets[l][i].maps.smoke){
          const path='L'+l+'/'+id+'/smoke';
          mkdirSync(work+'/'+path,{recursive:true});
          entries[id].smoke=path+'/atlas.png';
          const src=base+'/l'+l+'/'+id+'-smoke.png';
          copyFileSync(src,work+'/'+entries[id].smoke);
          const [w,h]=variant.smoke.size.map(n=>n>>l);
          for(let k=0;k<variant.smoke.frames;k++) await sharp(src).extract({left:k*w,top:0,width:w,height:h}).png().toFile(work+'/'+path+'/smoke_'+k+'.png');
        }
        for(const key of rig.maps) {
          const sub='L'+l+'/'+id+'/'+key;
          mkdirSync(work+'/'+sub,{recursive:true});
          entries[id][key]=sub+'/atlas.png';
          copyFileSync(base+'/l'+l+'/'+id+'-'+key+'.png',work+'/'+sub+'/atlas.png');
          const source=raw(sets[l][i].maps[key],width,height);
          await Promise.all(Object.entries(parts).map(([name,[left,top,w,h]])=>
            source.clone().extract({left,top,width:w,height:h}).png().toFile(work+'/'+sub+'/'+name+'.png')));
        }
      }
      levels.push({...rig,parts,entries});
    }
    writeFileSync(work+'/manifest.json',JSON.stringify({...variant,levels},null,2));
    for (const file of files) copyFileSync(dir+'/'+file,work+'/'+file);
    execFileSync('python3',['-m','zipfile','-c',process.cwd()+'/'+dir+(variant?'/Smoghul_3LOD.zip':'/Garden_Birds_3LOD.zip'),
      'L0','L1','L2','manifest.json',...files],{cwd:work,stdio:'inherit'});
  } finally {rmSync(work,{recursive:true,force:true})}
}
