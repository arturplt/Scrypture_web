// Assemble B10–B120 from the three hand-registered native poses. Same body cells,
// clock and ground pivot as the garden birds. Deep leg rows fit herons and egrets.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rgb, ramp, tile, png, pixel, solid, put, paste, stroke, surface, wing, softenRim } from './bird-pixels.mjs';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const birds = read('art/birds/field.json');
const levels = read('src/domain/birdLods.json').map((base,l)=>{
  const {ids,hips,...layout}=base;
  const h=48>>l, w=base.body[0];
  return {...layout,shadowSlope:.09,atlas:[w*5,w+h*2],leg:[base.leg[0],h],
    legRows:[w,w+h],legOrigin:[base.legOrigin[0],44>>l]};
});
const colours={
  soot:'181722 292635 353546 454457 5b5c74 8489a2',
  walnut:'2b1e2a 422d30 644031 86543a b17b51 dbad74',
  buff:'362733 543930 78503b 996943 c48f59 eac28b',
  olive:'31272a 51412b 776429 96832e beaa3a e7da71',
  blue:'171829 222449 283966 39538c 4971ae 85a4d6',
  marine:'1a2330 233949 215a76 157f9c 22abc0 70e0db',
  green:'1b1a29 223039 244844 32665c 409177 80be91',
  ash:'242130 3a3545 585367 746f80 9993a0 c2bfbd',
  pearl:'242331 414150 78778a a8a6b4 cbc9d1 f7f0e6',
  snow:'66585d 978388 b9a6a1 ddcac0 f2e4d7 fff6e6',
  black:'211927 37252f 594247 795958 a67f6b bf997c',
  russet:'2a1d26 482934 71392c 9a4a2b c4743c eea760',
};
const palettes=[
 'soot walnut buff green black black olive ash olive olive',
 'ash walnut soot olive buff olive ash walnut walnut soot',
 'soot soot soot soot green black ash ash ash buff',
 'buff walnut buff buff buff soot black olive walnut walnut',
 'walnut buff walnut blue blue walnut black ash marine black',
 'soot pearl snow walnut soot walnut ash soot soot snow',
 'snow walnut buff walnut soot walnut walnut soot buff walnut',
 'walnut russet ash russet ash ash walnut walnut buff walnut',
 'walnut buff buff russet snow walnut green buff soot soot',
 'buff pearl pearl pearl soot soot pearl soot black soot',
 'pearl pearl green soot walnut russet snow soot pearl pearl buff'
].join(' ').split(' ');
function plumage(n) {
  const is=(...ids)=>ids.includes(n);
  const pointed=is(53,54,55,56,58,78,79,83,84,85,95,97,113,114,115,120)||n>=101&&n<=112||n>=118;
  const broad=n>=29&&n<=33||n>=40&&n<=42||n>=61&&n<=77||n>=80&&n<=94||n===99;
  const bar=is(15,16,18)?'ffda4f':n===35?'72bce0':n===63?'4953a3':n===65?'299476':
    is(14,17,22,34,36,45,46,60,64,67,68,81,96,99,113,117)?'f8eee1':undefined;
  return {shape:pointed?'pointed':broad?'broad':'round',scale:is(19,41,42,90,107,108,109)?.86:1,
    bar,bars:is(37,38,57,80,82,83,85,88,89,90,91,92,95,100),
    fingers:is(29,30,31,32,61,62,80,81,82,86,87),tip:n>=101&&n<=106?'fdf2e0':undefined};
}

const feet={
  slate:'272333 494051 756473 a2928c', rose:'452739 8a4e56 cb7d74 f9b397',
  ochre:'452330 814633 b87546 e7b975', gold:'512a31 a45c24 eaa12b ffda62',
  red:'572134 9e3937 dc5131 ff9254', orange:'642c2b b55321 f9812e ffb555',
  moss:'373035 696038 9e9349 dbcb64', ivory:'49333b 906f63 c6aa94 f4ddbe'
};
function anatomy(n){
  const is=(...ids)=>ids.includes(n);
  const kind=n>=80&&n<=92?'talon':n>=63&&n<=72||n>=101&&n<=112||is(77,116,117,118,119)?'web':
    is(61,62,73,74,78,79,95,96,97,100,113,114,115,120)?'wader':'perch';
  const colour=is(41,102,114,118,119)?'red':is(58,63,65,67,68,72,107,115)?'orange':
    n>=80&&n<=87&&n!==86||n===104?'gold':is(86,88,89,90,91,92,94)?'ivory':
    is(61,73,78,103,116)?'moss':is(13,14,15,16,17,18,19,25,26,35,36,37,38,39,43,44,47,48,51,52,96,100,101,105,111,113,117)?'rose':
    is(10,11,12,20,21,27,28,40,42,57,79,93,97)?'ochre':'slate';
  return {kind,colour};
}
function legs(n,level,near,phase,top){
  const {kind,colour}=anatomy(n), rig=levels[level], a=tile(...rig.leg);
  const [ox,oy]=rig.legOrigin, floor=rig.pivot[1]-1;
  const x=near?[45,22,11][level]:[51,26,13][level];
  const keys=[[[55,0],[52,0],[49,0],[46,0],[43,0],[42,3],[47,5],[53,3]],
    [[28,0],[26,0],[25,0],[23,0],[22,0],[21,2],[23,3],[26,2]],
    [[14,0],[12,0],[11,0],[12,1]]][level];
  const [u,lift]=phase?keys[(phase-1+(near?0:keys.length/2))%keys.length]:[near?x:[55,27,14][level],0];
  const y=floor-lift, knee=Math.round(x*.64+u*.36)-[3,2,1][level], mid=Math.round(top+(y-top)*.42);
  const ink=ramp(feet[colour]),toe=n===62?ramp(feet.gold):ink;
  const line=(c,i,j,k,l,col=ink)=>stroke(a,col[Math.max(0,c-(near?0:1))],i-ox,j-oy,k-ox,l-oy);
  const thick=level===0?(kind==='talon'||kind==='web'?3:2):1;
  for(let dx=0;dx<thick;dx++){
    const c=thick===1?2:dx===0?0:dx===1?2:1;
    line(c,x+dx,top,knee+dx,mid);
    line(c,knee+dx,mid,u+dx,y-1);
  }
  if(level===0){
    line(3,knee,mid,knee+1,mid);
    if(kind==='web'){
      line(0,u-2,y,u+8,y,toe);
      line(2,u-1,y-1,u+7,y-1,toe);
      line(2,u,y-2,u+4,y-2,toe);
      line(3,u+1,y-2,u+6,y-1,toe);
    }else{
      const length=kind==='wader'?8:6;
      line(0,u-4,y,u-2,y-1,toe);
      line(1,u-2,y-1,u+length,y-1,toe);
      line(0,u+length,y-1,u+length+1,y,toe);
      line(0,u,y,u+3,y,toe);
      line(3,u,y-2,u+length-2,y-2,toe);
      if(kind==='talon'){
        line(2,u-3,y-2,u+5,y-2,toe);
        for(const i of [-4,2,5])line(0,u+i,y-2,u+i+1,y);
      }
    }
  }else{
    const r=level===2?1:kind==='perch'?3:4;
    line(2,u-(level===2?0:1),y,u+r,y,toe);
    if(level===1&&kind==='web')line(3,u,y-1,u+2,y-1,toe);
    if(level===1&&kind==='talon')line(0,u+4,y,u+4,y);
  }
  return a;
}

// Remove isolated samples along fine crests and toes after quantisation.
function clean(a) {
  const seen=new Set(),groups=[];
  for(let i=0;i<a.w*a.h;i++){
    if(!a.data[4*i+3]||seen.has(i))continue;
    const q=[i];seen.add(i);
    for(const j of q) for(const dy of [-a.w,0,a.w])for(const dx of [-1,0,1]){
      const u=j+dx+dy;
      if(!seen.has(u)&&a.data[u*4+3]){q.push(u);seen.add(u)}
    }
    groups.push(q);
  }
  groups.sort((a,b)=>b.length-a.length);
  for(const g of groups.slice(1))for(const i of g)a.data.fill(0,i*4,i*4+4);
  return a;
}
function reduce(src,l,[ex,ey],pose){
  const d=2**l,a=tile(...levels[l].body);
  for(let y=1;y<a.h-1;y++)for(let x=1;x<a.w-1;x++){
    const colours=[],sum=[0,0,0];
    for(let i=x*d;i<(x+1)*d;i++)for(let j=y*d;j<(y+1)*d;j++)if(solid(src,i,j)){
      const p=pixel(src,i,j),c=src.data.subarray(p,p+3);
      colours.push(c);
      for(let k=0;k<3;k++)sum[k]+=c[k];
    }
    if(colours.length<d*d*(x>ex||x*d<25||pose===1&&y>=ey?.24:.45))continue;
    const diff=c=>c.reduce((s,v,i)=>s+(v-sum[i]/colours.length)**2,0);
    put(a,x,y,colours.reduce((c,b)=>diff(c)<=diff(b)?c:b));
  }
  // The final 4 × 4 bin can straddle the ground. Keep the bill on the same
  // pixel row as the planted foot even for wide bills.
  if(pose===1)a.data.fill(0,4*a.w*levels[l].pivot[1]);
  put(a,ex,ey,rgb('1a1621'));
  if(l===1){
    put(a,ex-1,ey,rgb('1a1621'));
    put(a,ex-1,ey-1,rgb('fff4da'));
  }else if(solid(a,ex-1,ey-1)&&a.data[pixel(a,ex-1,ey-1)]<80)put(a,ex-1,ey-1,rgb('ffebcb'));
  return clean(a);
}
const sockets={};
for(const [num,{eyes}] of Object.entries(birds)){
  const n=+num,id='b'+n;
  const parts=await Promise.all([0,1,2].map(async k=>clean({...tile(),data:await sharp('art/birds/l0/'+id+'.png')
    .extract({left:k*96,top:0,width:96,height:96}).ensureAlpha().raw().toBuffer()})));
  parts.forEach((part,k)=>softenRim(part,eyes[k]));
  const [idle,peck,torso]=parts,style=plumage(n),inks=ramp(colours[palettes[n-10]]);
  const bodies=[idle,peck];
  for(let k=0;k<3;k++){
    const body=wing(k,true,id,inks,style);
    paste(body,torso);
    paste(body,wing(k,false,id,inks,style));
    bodies.push(clean(body));
  }
  sockets[id]=[];
  for(const [level,rig] of levels.entries()){
    const d=2**level, dir='public/assets/birds/l'+level;
    mkdirSync(dir,{recursive:true});
    const maps=Object.fromEntries(rig.maps.map(name=>[name,tile(...rig.atlas)]));
    function add(pic,left,top,k,point) {
      const layers=surface(pic,k,point,rig,d);
      for(const name of rig.maps) paste(maps[name],layers[name],left,top);
    }
    const pics=bodies.map((body,k)=>{
      const point=eyes[Math.min(2,k)].map(v=>v>>level);
      const pic=level?reduce(body,level,point,k):body;
      if(k>=2){
        // Lock the face to the torso even if the far wing passes behind it.
        const face=level?reduce(torso,level,point,k):torso;
        const [ex,ey]=point;
        for(let y=ey-2;y<=ey+2;y++)for(let x=ex-2;x<=ex+2;x++)if(solid(face,x,y)||Math.max(Math.abs(x-ex),Math.abs(y-ey))<=1){
          const p=pixel(pic,x,y);
          face.data.copy(pic.data,p,p,p+4);
        }
      }
      add(pic,k*rig.body[0],0,k,point);
      return pic;
    });
    const hips=[];
    for(const [j,row] of rig.legRows.entries()){
      const x=j===1?[45,22,11][level]:[51,26,13][level];
      let y=rig.pivot[1]-2;
      const seated=y=>solid(pics[0],x,y)&&solid(pics[1],x,y);
      while(y>rig.legOrigin[1]&&!seated(y))y--;
      if(!seated(y))throw Error('No common hip '+[id,level,x,y]);
      for(let i=0;i<(3>>level)&&seated(y-1)&&y>rig.legOrigin[1]+1;i++)y--;
      hips.push([x,y]);
      for(const phase of new Set([0,...rig.walk])) add(legs(n,level,j===1,phase,y),phase*rig.leg[0],row,-1,[0,0]);
    }
    sockets[id].push(hips);
    await Promise.all(Object.entries(maps).map(([key,img])=>png(img).toFile(dir+'/'+id+'-'+key+'.png')));
  }
}
writeFileSync('src/domain/fieldBirds.json',JSON.stringify({ids:Object.keys(sockets),levels},null,2)+'\n');
writeFileSync('art/birds/hips.json',JSON.stringify(sockets)+'\n');
