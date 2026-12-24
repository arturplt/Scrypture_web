import sharp from 'sharp'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const src=await sharp('source.png').ensureAlpha().raw().toBuffer()
const palette='000000 152733 213643 304553 405764 59707b 788989 a5a393 d1b987 372f32 493d39 604c3c 806342 997b50 b69761 233d34 374f32 52672d 718331 99a641 643c39 904c3e b3654a'.split(' ').map(x=>parseInt(x+'ff',16))
palette[0]=0
const grid=(w,h)=>Array.from({length:h},()=>Array(w).fill(0))
const img=g=>{let width=g[0].length,height=g.length,b=Buffer.alloc(width*height*4);g.flat().forEach((v,i)=>b.writeUInt32BE(palette[v],4*i));return sharp(b,{raw:{width,height,channels:4}})}
const sprites=[],manifest={}
function add(name,g,pivot){let i=sprites.length,x=i%6*52+2,y=Math.floor(i/6)*52+2
sprites.push(g);manifest[name]={file:'sprites/'+name+'.png',pivot,rect:[x,y,g[0].length,g.length]}}
const names='moss_boulders shale_stack stone_arch cobbles forked_log stump branch hollow_log ribbon_grass hornwort red_pondweed tuft roots_fine roots_large roots_split roots_dense'.split(' ')
for(let i=0;i<16;i++){
 let row=i>>2,col=i%4,size=[38,38,34,28,42,38,42,36,32,32,32,24,34,34,34,34][i],g=grid(size,size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 let p=(Math.floor([0,303,607,929][row]+(y+.5)*[303,304,322,310][row]/size)*1254+Math.floor(col*313.5+(x+.5)*313.5/size))*4
 let [r,b,c,a]=src.subarray(p,p+4)
 if(a<150)continue
 let best=Infinity
 palette.forEach((v,j)=>{let d=(r-(v>>>24))**2+(b-(v>>16&255))**2+(c-(v>>8&255))**2;if(j&&d<best){best=d;g[y][x]=j}})
 }
 let seen=new Set,groups=[]
 for(let j=0;j<size*size;j++){
 if(!g[Math.floor(j/size)][j%size]||seen.has(j))continue
 let q=[j];seen.add(j);groups.push(q)
 for(let k of q)for(let d of [-size,0,size])for(let e of [-1,0,1]){
 let l=k+d+e;if(!seen.has(l)&&g[Math.floor(l/size)]?.[l%size]){seen.add(l);q.push(l)}}
 }
 let main=groups.sort((a,b)=>b.length-a.length)[0],xs=main.map(k=>k%size),ys=main.map(k=>Math.floor(k/size)),x=Math.min(...xs),y=Math.min(...ys)
 for(let q of groups.slice(1))for(let k of q)g[Math.floor(k/size)][k%size]=0
 g=g.slice(y,Math.max(...ys)+1).map(r=>r.slice(x,Math.max(...xs)+1))
 add(names[i],g,[g[0].length>>1,row===3?0:g.length-1])
}
function paste(g,s,x,y){s.forEach((r,j)=>r.forEach((v,i)=>{if(v&&g[y+j]?.[x+i]!=null)g[y+j][x+i]=v}))}
function rock(g,x,y,w,h,b){
 for(let j=0;j<h;j++){
 let t=j/h,l=Math.floor(w*(t<.25?.22-t*.8:t>.7?(t-.7)*.5:0)),r=w-Math.ceil(w*(t<.4?.27-t*.65:t>.8?.12:0))
 for(let k=l;k<r;k++)if(g[y+j]?.[x+k]!=null)g[y+j][x+k]=b+(j===h-1?0:t<.24?3:k>w*.72-t*w*.18?1:2)
 }}
const wave=(i,n)=>Math.sin(i*Math.PI*2/n)
for(let a=0;a<6;a++){
 let g=grid(48,32)
 for(let x=0;x<48;x++){
 let f=wave(x,94)**2,top=7+Math.round(f*(4*wave(x+a*6,47)+1.5*wave(x+2*a,17))),mid=14+Math.round(f*3*wave(x+3*a,37)),low=22+Math.round(f*3*wave(x+a*4,33))
 for(let y=top;y<32;y++)g[y][x]=y>=low?2:y===low-1?1:y>=mid?9+(y-mid<2?2:1):y===top?(x===47||x%13<5?14:13):y<top+3?12:11
 }
 for(let i=0;i<10;i++){let x=2+(i*13+a*7)%40,y=g.findIndex(r=>r[x]);rock(g,x,y+1+(i%3),3+i%4,2+i%2,i%2?3:10)}
 for(let i=0;i<4;i++)rock(g,1+i*11,23+(i+a)%4,8+(a+i*3)%5,4+(a+i)%4,1)
 for(let i=0;i<3;i++)rock(g,3+i*14,18+(a+i)%3,6+i,2,9)
 add('bed_'+a,g,[0,7])
}
for(let a=0;a<4;a++){
 let g=grid(32,48)
 for(let y=0;y<48;y++){
 let x0=11+Math.round(wave(y,94)**2*(6*wave(y+9*a,44)+2*wave(y,13)))
 for(let x=x0;x<32;x++)g[y][x]=x===x0?12:x<x0+4?10:x<x0+8?9:2
 }
 for(let j=0,y=2;y<44;j++){
 let x=g[y].findIndex(Boolean),h=Math.min(46-y,5+(a*7+j*5)%9)
 rock(g,19+(j%3),y,11-j%3,h,1)
 rock(g,x-2,y,22-x,h-1,j%3===a%3?9:2)
 if(h>8)rock(g,x-3,y+4,7+j%4,h-4,1)
 if(j%2)rock(g,x+3,y-1,6,3,3)
 y+=h
 }
 if(a===2){for(let y=18;y<37;y++)for(let x=0;x<22-Math.floor((y-28)**2/9);x++)g[y][x]=x<9?0:1;rock(g,4,34,18,5,2)}
 add('right_bank_'+a,g,[11,0]);add('left_bank_'+a,g.map(r=>r.slice().reverse()),[20,0])
}
let c=grid(32,32)
for(let y=0;y<32;y++)for(let x=0;x<32;x++){
 let edge=11-Math.floor(y*y/5)
 c[y][x]=y>=7?sprites[16][y][0]:x>=edge?sprites[22][0][Math.min(31,x-edge+11)]:0
}
rock(c,7,4,16,8,2);rock(c,17,10,14,9,1);rock(c,4,10,9,5,3)
add('right_foot',c,[11,7]);add('left_foot',c.map(r=>r.slice().reverse()),[20,7])
const atlas=grid(312,312),scene=grid(352,144)
for(let [i,m] of Object.values(manifest).entries()){
 await img(sprites[i]).png().toFile(m.file);paste(atlas,sprites[i],...m.rect)
}
await img(atlas).png().toFile('atlas.png')
fs.writeFileSync('manifest.json',JSON.stringify({atlas:'atlas.png',rect:'x,y,width,height',pivot:'local x,y',sprites:manifest},null,2))
for(let y=0;y<144;y++)scene[y].fill(y<16?4:y<48?3:y<81?2:1)
const put=(i,x,y)=>paste(scene,sprites[i],x,y)
put(23,0,0);put(27,0,48);put(24,320,0);put(28,320,48);put(31,0,96);put(30,320,96)
for(let i=0;i<6;i++)put(16+i,32+i*48,96)
for(let [i,x,y] of [[12,9,0],[14,294,0],[9,60,105],[8,37,107],[4,55,107],[3,81,108],[1,107,105],[11,139,104],[10,209,103],[7,175,105],[2,238,106],[8,285,106],[0,298,108]])put(i,x,y?y-sprites[i].length:0)
scene.splice(128)
await img(scene).resize(1408,512,{kernel:'nearest'}).png().toFile('preview.png')
