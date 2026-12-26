// Loop on a moving quay. Distant shore, water and ground all close on the same frame.
import sharp from 'sharp';
import { rgb } from './bird-pixels.mjs';

const colours = '869b9f 9eada9 b3bbb0 c9c4a9 e3cb9b f7dfaa 949f99 7d908e 627c80 53737b 415963 304353 253446 9e9675 7e7b69 545763 363a47'.split(' ').map(s=>[...rgb(s),255]);
function harbour(panel,f) {
  const page=panel(360,144,(_,y)=>colours[y<24?0:y<48?1:y<64?2:y<75?3:y<88?4:y<114?9:y<129?14:16]);
  function bar(x,y,w,h,k){
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      if(j>=0&&j<144) page.data.set(colours[k],4*(j*360+(i%360+360)%360));
    }
  }
  for(let y=-15;y<=15;y++){
    const r=Math.round(Math.sqrt(232-y*y));
    bar(119-r,52+y,2*r,1,5);
  }
  for(let i=0;i<14;i++) {
    const x=i*73+27, y=13+(i*29)%56;
    bar(x,y,39,2,y<40?1:3);
    bar(x-12,y+2,69,1,y<40?1:3);
  }
  for(let i=0;i<46;i++){
    const x=i*8, y=75+(i*37%11);
    bar(x,y,10,88-y,6);
    if(i%7===0){
      const h=18+i%9;
      bar(x+2,y-h,4,h,6);
      bar(x+1,y-h,6,2,7);
      bar(x+2,y-h+5,4,2,7);
    }
  }
  for(let i=0;i<24;i++){
    const y=80+(i*13%7);
    bar(i*15,y,17,89-y,7);
    bar(i*15+4,y+2,3,1,4);
  }
  bar(0,88,360,3,8);
  for(let i=0;i<90;i++){
    const x=i*67+Math.round(Math.sin((f+i)*Math.PI/8)*3);
    bar(x,91+i*11%23,3+i%13,1,i%3?8:10);
  }
  bar(0,113,360,2,11);
  bar(0,115,360,1,13);
  bar(0,128,360,1,15);
  bar(0,130,360,2,12);
  const shift=f<8?0:f<24?(f-8)*3:48;
  for(let i=0;i<9;i++){
    const x=i*48-shift;
    for(let y=0;y<12;y++)bar(x-(y>>1),116+y,1,1,15);
    bar(x+4,118,13,1,13); bar(x+21,127,8,1,15);
    bar(x+13,133,2,11,11); bar(x+15,133,1,11,15);
  }
  return page;
}
export async function review(dir,sets,draw,panel,enlarged) {
  const poses=panel(480,288,(_,y)=>colours[Math.floor(y/96)%2?2:7]);
  const levels=panel(288,288,(_,y)=>colours[Math.floor(y/96)%2?2:7]);
  const maps=panel(576,288,()=>colours[10]);
  for(let i=0;i<3;i++){
    for(let p=0;p<5;p++) draw(poses,sets[0][i],p,0,48+p*96,i*96+81);
    for(let l=0;l<3;l++) draw(levels,sets[l][i],0,0,48+l*96,i*96+81,2**l);
    sets[0][i].rig.maps.forEach((m,j)=>draw(maps,sets[0][i],0,0,48+j*96,i*96+81,1,m));
  }
  await enlarged(poses,3).png().toFile(dir+'/Smoghul_Poses.png');
  await enlarged(levels,3).png().toFile(dir+'/Smoghul_LODs.png');
  await enlarged(maps,2).png().toFile(dir+'/Smoghul_Maps.png');
  const frames=[];
  for(let f=0;f<48;f++){
    const page=harbour(panel,f);
    for(let i=0;i<3;i++){
      const sheet=sets[0][i], air=f>=26 && f<42;
      const lift=air?Math.round(13+27*Math.sin(Math.PI*(f-26)/15)):0;
      const pose=air?[4,3,2,3][(f-26)%4]:f>=3+i && f<5+i?1:0;
      const walk=f>=8 && f<24?sheet.rig.walk[(f-8)%8]:0;
      draw(page,sheet,pose,walk,i*120+60,123,1,'albedo',lift,f);
    }
    frames.push(await enlarged(page,3).raw().toBuffer());
  }
  await sharp(Buffer.concat(frames),{raw:{width:1080,height:432*frames.length,pageHeight:432,channels:4}})
    .gif({loop:0,delay:100,dither:0,effort:4}).toFile(dir+'/Smoghul.gif');
}
