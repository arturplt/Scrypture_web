// Run via node scripts/review-bird-lods.mjs --all [--pack].
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

export async function review(dir,sets,draw,panel,enlarged) {
  const result=await build({entryPoints:['src/domain/birds.ts'],format:'esm',bundle:true,write:false});
  const {BIRDS}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
  const pale=[211,224,208,255],land=[174,192,151,255],dark=[27,50,57,255];
  const sheet=panel(1600,1664,(x,y)=>{
    if(y<80)return dark;
    const line=(y-80)%132;
    if(line>=100)return [239,240,223,255];
    return line>=88?land:pale;
  });
  let labels='<svg width="1600" height="1664" xmlns="http://www.w3.org/2000/svg" font-family="DejaVu Sans">';
  labels+='<text x="26" y="51" font-size="32" font-weight="bold" fill="#f4eccb">British birds</text><text x="1574" y="48" text-anchor="end" font-size="18" letter-spacing="2" fill="#c4d9ca">FAUNARITE  /  120 SPECIES  /  L0</text>';
  for(const [i,s] of sets[0].entries()){
    if(s.id!==BIRDS[i].id)throw Error('Catalogue order '+i);
    const x=i%10*160+80, y=80+Math.floor(i/10)*132;
    draw(sheet,s,0,0,x,y+88);
    const name=BIRDS[i].name;
    labels+='<text x="'+(x-69)+'" y="'+(y+18)+'" font-size="12" fill="#466056">'+s.id.toUpperCase()+'</text>';
    labels+='<text x="'+x+'" y="'+(y+21+100)+'" text-anchor="middle" font-weight="bold" font-size="'+(name.length>20?10:name.length>16?11:13)+'" fill="#223c43">'+name+'</text>';
  }
  await enlarged(sheet,1).composite([{input:Buffer.from(labels+'</svg>')}]).png().toFile(dir+'/British_Birds.png');

  const sample=[10,15,22,31,40,53,58,61,63,69,81,88,95,103,107];
  const frames=[],delay=[];
  for(let t=0;t<32;t++){
    const flight=t>=20;
    const p=panel(520,360,(x,y)=>{
      if(y%120<104)return pale;
      if(y%120===110&&(x+3*Math.min(16,t))%24<4)return [122,151,107,255];
      return land;
    });
    sample.forEach((n,j)=>{
      const s=sets[0][n-1],pose=flight?s.rig.flightCycle[t%4]:t===17||t===19?1:0;
      draw(p,s,pose,t<16?s.rig.walk[t%8]:0,j%5*104+52,Math.floor(j/5)*120+104,1,'albedo',flight?21:0);
    });
    frames.push(await enlarged(p,2).raw().toBuffer());
    delay.push(t<16?100:flight?80:240);
  }
  await sharp(Buffer.concat(frames),{raw:{width:1040,height:720*frames.length,pageHeight:720,channels:4}})
    .gif({loop:0,delay,dither:0,effort:4}).toFile(dir+'/Birds_Motion.gif');
  const proof=panel(864,120*10,(_,y)=>Math.floor(y/120)%2?pale:[93,120,126,255]);
  for(const [j,n] of [15,31,40,58,61,63,81,88,103,107].entries()){
    const y=j*120+93;
    for(let pose=0;pose<5;pose++)draw(proof,sets[0][n-1],pose,0,48+pose*96,y);
    for(let l=1;l<3;l++)for(let k=0;k<2;k++)draw(proof,sets[l][n-1],k?4:0,0,528+192*(l-1)+96*k,y,2**l);
  }
  await enlarged(proof,2).png().toFile(dir+'/Birds_Poses.png');
  if(!process.argv.includes('--pack'))return;
  const work=mkdtempSync(join(tmpdir(),'british-birds-'));
  try{
    const files=['Bird_LOD.md','British_Birds.png','Birds_Poses.png','Birds_Motion.gif'];
    const hips=JSON.parse(readFileSync(dir+'/hips.json','utf8'));
    const layouts={};
    const catalogue={};
    for(const [level,sheets] of sets.entries()){
      for(const [index,{id,rig,maps}] of sheets.entries()){
        const key=(index<9?'garden':'field')+level;
        if(!layouts[key]){
          const {ids,...layout}=rig,parts={};
          rig.poses.forEach((p,i)=>{parts[p]=[i*rig.body[0],0,...rig.body]});
          rig.legRows.forEach((row,j)=>new Set([0,...rig.walk]).forEach(k=>{
            parts[(j?'near':'far')+'_'+(k?'step_'+k:'rest')]=[rig.leg[0]*k,row,...rig.leg];
          }));
          layouts[key]={...layout,parts};
        }
        const {name,latin,group}=BIRDS[index];
        const bird=catalogue[id]??={name,latin,group,levels:[]};
        const entry={layout:key,hips:hips[id]?.[level]??rig.hips,atlases:{}};
        bird.levels.push(entry);
        const [width,height]=rig.atlas;
        for(const map of rig.maps){
          const path='L'+level+'/'+id+'/'+map;
          mkdirSync(work+'/'+path,{recursive:true});
          entry.atlases[map]=path+'/atlas.png';
          copyFileSync('public/assets/birds/l'+level+'/'+id+'-'+map+'.png',work+'/'+path+'/atlas.png');
          const pic=sharp(maps[map],{raw:{width,height,channels:4}});
          await Promise.all(Object.entries(layouts[key].parts).map(([part,[left,top,w,h]])=>
            pic.clone().extract({left,top,width:w,height:h}).png().toFile(work+'/'+path+'/'+part+'.png')));
        }
      }
    }
    writeFileSync(work+'/manifest.json',JSON.stringify({layouts,catalogue},null,2));
    for(const file of files)copyFileSync(dir+'/'+file,work+'/'+file);
    execFileSync('python3',['-m','zipfile','-c',process.cwd()+'/'+dir+'/British_Birds_3LOD.zip','L0','L1','L2','manifest.json',...files],{cwd:work,stdio:'inherit'});
  }finally{rmSync(work,{recursive:true,force:true})}
}
