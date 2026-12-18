// The Long Vale · Scrypture. An integer pixel landscape. Illustrated catalogue.
(function (root) {
"use strict";
const W=32768,H=240,T=256, ROAD=211, WATER=144, PI=Math.PI, round=Math.round;
const mod=(x,n)=>((x%n)+n)%n, clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
function hash(s,i=0,j=0) {
 let n=s^Math.imul(i,0x9e3779b1)^Math.imul(j,0x27d4eb2d);
 n=Math.imul(n^(n>>>16),0x7feb352d); n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))>>>0;
}
function key(str){let s=2166136261;for(let ch of String(str))s=Math.imul(s^ch.codePointAt(0),16777619);return hash(s)}
function random(s) {let n=0;let r=(l,h)=>l+Math.floor(hash(s,++n)/4294967296*(h-l+1));r.pick=a=>a[r(0,a.length-1)];return r}
const pal=s=>s.split(' ').map(x=>parseInt(x,16));
function mix(a,b,t){return (round((a>>16)*(1-t)+(b>>16)*t)<<16)|(round((a>>8&255)*(1-t)+(b>>8&255)*t)<<8)|round((a&255)*(1-t)+(b&255)*t)}
class Pixels {
 constructor(w,h){this.w=w;this.h=h;this.buf=new Uint32Array(w*h)}
 dot(x,y,c){x=round(x);y=round(y);if(x>=0&&x<this.w&&y>=0&&y<this.h)this.buf[x+y*this.w]=c}
 get(x,y){return x<0||x>=this.w||y<0||y>=this.h?0:this.buf[y*this.w+x]}
 rect(x,y,w,h,c){
  let a=Math.max(0,round(x)),b=Math.min(this.w,round(x+w)),v=Math.min(this.h,round(y+h));
  if(a>=b)return;for(let k=Math.max(0,round(y));k<v;k++)this.buf.fill(c,k*this.w+a,k*this.w+b)
 }
 line(x,y,u,v,c,w=1) {
  let n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
  for(let j=0;j<=n;j++){let a=x+(u-x)*j/n,b=y+(v-y)*j/n;if(w===1)this.dot(a,b,c);else this.rect(a,b,w,w,c)}
 }
 oval(x,y,w,h,c){
  for(let j=-h;j<=h;j++){let k=round(w*Math.sqrt(1-(j*j)/((h+.25)**2)));this.rect(x-k,y+j,2*k+1,1,c)}
 }
 poly(p,c){
  let a=this.h,b=0;for(let i=1;i<p.length;i+=2){a=Math.min(a,p[i]);b=Math.max(b,p[i])}
  for(let y=Math.max(0,Math.ceil(a));y<=Math.min(b,this.h-1);y++){
   let xs=[];for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    if((p[i+1]>y)!=(p[j+1]>y))xs.push(round(p[i]+(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])))
   }
   xs.sort((u,v)=>u-v);for(let k=0;k<xs.length;k+=2)this.rect(xs[k],y,xs[k+1]-xs[k]+1,1,c)
  }
 }
 paste(p,x,y){x=round(x);y=round(y);for(let v=Math.max(0,-y);v<Math.min(p.h,this.h-y);v++)for(let u=Math.max(0,-x);u<Math.min(p.w,this.w-x);u++){
  let c=p.buf[u+v*p.w];if(c)this.buf[x+u+(y+v)*this.w]=c
 }}
 canvas(factory,time=0){
  let out=factory(this.w,this.h),ctx=out.getContext('2d'),im=ctx.createImageData(this.w,this.h),a=im.data;
  for(let i=0;i<this.buf.length;i++){let c=this.buf[i];if(!c)continue;
    if(time)c=tone(c,time);
    a[i*4]=c>>16;a[i*4+1]=c>>8&255;a[i*4+2]=c&255;a[i*4+3]=255
  }ctx.putImageData(im,0,0);return out
 }
}
const bark=pal('241735 392039 592e39 824239 b86538 dc944e ffc968'),
silver=pal('201c38 37304b 63526a a1807c dcae84 ffe8b4 fff7d4'),
stone=pal('23203b 37324d 574965 846979 b38a82 e1b285 ffd892'),
brass=pal('402137 793237 b44d27 df722a ffad38 ffdf68 fff7be'),
leaves=[
 pal('13263b 163d42 305444 577238 93a335 cdc83e ffee78'),
 pal('391d3c 6c233b 9c3036 d54927 f57923 ffaf2d ffea61'),
 pal('271d3d 55303c 904135 c76a24 eba329 ffda40 fff58a'),
 pal('15203a 163246 174e50 247061 49905b 8db758 dedc77'),
 pal('1b203a 2b3143 534045 805536 a67e34 d6ac43 f7df72'),
 pal('162039 193a43 2a5a48 468349 80ae3e bed847 fdf281')
];
const lamp=pal('ff8224 ffb832 ffe461 fff3a6 fffcd6'),petals=[pal('852f50 e85155 ff9781'),pal('514197 9872e2 e8b6ff'),pal('db7020 ffbb24 fff094'),pal('7c81a2 ffe5cd fffff0'),pal('974170 f86b99 ffc1aa')];
const glow=new Set(lamp);
const dyes=[null,new Map(),new Map()];
function tone(c,t){
 if(glow.has(c)||c===0x6ffde1)return c;
 let cache=dyes[t];if(cache.has(c))return cache.get(c);
 let n=t===1?mix(c,0x2882a3,.08):mix(c,0x0c1447,.52);
 if(t===2)n=(round((n>>16)*.78)<<16)|(n&65535);
 cache.set(c,n);return n
}
// Lobes, tips and shadow pockets stay on the same branch skeleton for bare and leaf layers.
function tuft(p,r,x,y,w,h,L,light=0){
 let k=clamp(1+light,0,3);
 p.oval(x,y,w,h,L[k]);p.oval(x-1,y-2,w-1,Math.max(2,h-2),L[k+1]);
 for(let j=0;j<16;j++){
  let a=j*PI/8,u=round(x+Math.cos(a)*(w-2)),v=round(y+Math.sin(a)*(h-2));
  let col=L[clamp(k+round(1-Math.cos(a)*.5-Math.sin(a)),0,5)];
  p.oval(u,v,r(2,4),r(1,3),col);p.rect(u+r(-4,1),v+r(-2,2),r(2,4),1,col);
 }
 for(let i=0;i<w*h*.7;i++){
  let a=r(-w,w),b=r(-h,h);if(a*a*h*h+b*b*w*w>w*w*h*h)continue;
  let q=clamp(round(k+1.26-1.6*b/h-.68*a/w+r(-1,1)*.72),0,6);
  let u=x+a,v=y+b;
  p.rect(u,v,r(1,4),1,L[q]);p.rect(u+r(-2,1),v+1,2,1,L[Math.max(0,q-1)]);
  if(q>3&&r(0,2)===0)p.rect(u+1,v-1,2,1,L[Math.min(q+1,6)]);
 }
}
function tree(type,s,layer='full',fall=-1){
 const r=random(s),pine=type==='fir',willow=type==='willow',birch=type==='birch',fruit=type==='apple';
 let w=pine?86:birch?94:fruit?112:166,h=pine?172:birch?149:fruit?101:148;
 let wood=new Pixels(w,h),crown=new Pixels(w,h),cx=w/2,bot=h-3,top=r(15,24),lean=r(-7,7),B=birch?silver:bark;
 let L=leaves[pine?3:willow?5:fruit?0:fall>=0?fall:birch?2:r.pick([0,1,2,5])];
 let nodes=[],origin=cx;
 function limb(x,y,u,v,d,e){
  let steps=Math.max(1,round(Math.hypot(u-x,v-y)));
  if(Math.abs(v-y)*1.5<Math.abs(u-x)){
   for(let i=0;i<=steps;i++){
    let t=i/steps,k=Math.max(1,round(d+(e-d)*t)),yy=round(y+(v-y)*t)-(k>>1),xx=round(x+(u-x)*t);
    wood.rect(xx,yy,1,k,B[0]);if(k>2)wood.rect(xx,yy+1,1,k-2,B[birch?5:3]);if(k>4)wood.dot(xx,yy+1,B[5])
   }
   return
  }
  for(let a=0;a<=steps;a++){
   let t=a/steps,k=Math.max(1,round(d+(e-d)*t)),xx=round(x+(u-x)*t)-Math.floor(k/2),yy=round(y+(v-y)*t);
   wood.rect(xx,yy,k,1,B[0]);
   if(k>2)wood.rect(xx+1,yy,k-2,1,B[birch?4:2]);
   if(k>3)wood.rect(xx+1,yy,Math.ceil(k/3),1,B[birch?5:4]);
   if(k>5){wood.dot(xx+1,yy,B[5]);wood.dot(xx+round(k*.65+Math.sin(a*.32)),yy,B[3]);if(r(0,9)<2)wood.rect(xx+r(1,k-4),yy,r(2,4),1,B[1])}
  }
 }
 let joints=[[cx,bot-1]];
 for(let i=1;i<=6;i++)joints.push([cx+round(lean*i/6)+(pine?0:r(-5,5)),round(bot+(top+3-bot)*i/6)]);
 for(let dir of [-1,1])for(let i=0;i<3;i++)limb(origin,bot-7,origin+dir*r(6,pine||birch?12:23),bot+r(-1,1),7,1);
 for(let i=0;i<6;i++){
  let [x,y]=joints[i],[u,v]=joints[i+1],d=(pine||birch?8:fruit?12:18);
  limb(x,y,u,v,d*(6-i)/6+1,d*(5-i)/6+1);
  if(i===0)continue;
  for(let sign of [-1,1]){
   let a=r(0,4)/5,bx=round(x+(u-x)*a),by=round(y+(v-y)*a);
   let len=round((w/2-(pine?9:21)-Math.abs(bx-cx))*(1-(i-1)*.11)*r(78,100)*.01);
   let tx=bx+sign*len,ty=Math.max(18,by-(pine?-6:r(10,fruit?18:32)));
   let mx=bx+sign*round(len*.58),my=pine?by+4:by-r(3,12);
   limb(bx,by,mx,my,(6-i)*(pine||birch?.79:1.65),3);limb(mx,my,tx,ty,4,1);
   if(!pine){let uy=Math.max(14,ty-r(5,16)),ux=mx+sign*r(0,8);limb(mx,my,ux,uy,3,1);nodes.push([ux,uy]);nodes.push([tx,ty])}
  }
 }
 if(!pine&&!birch){
  for(let i=0;i<13;i++){let [x,y]=joints[r(3,5)];nodes.push([x+r(-22,22),y+r(-13,14)])}
 }
 if(pine){
  let x=cx+lean;
  for(let i=0;i<17;i++){
   let v=top+i*7,len=5+round(i*1.7),u=round(cx+lean*(1-i/19));
   for(let j=0;j<9;j++){
    let d=r(-len,len),y=v+Math.abs(d)*.48+r(-5,1),q=clamp(round(2-d/len+r(-1,1)),1,5);
    crown.poly([u,v-11,u+d,y,u+d+r(-3,3),y+5,u,v+6],L[q-1]);
    for(let k=0;k<Math.abs(d)+5;k++){
     let a=r(0,100)*.01,px=u+d*a,py=v-9+(y-v+9)*a;
     crown.line(px,py+r(-2,1),px+Math.sign(d)*2,py+r(1,5),L[clamp(q+r(-1,1),0,5)])
    }
    crown.line(u,v-10,u+d,y-1,L[clamp(q+1,2,6)])
   }
  }
  crown.line(x,top-7,x,top+8,L[5])
 }else{
  nodes.push([joints[6][0],Math.max(18,top)]);
  nodes.sort((a,b)=>b[1]-a[1]);
  for(let [x,y] of nodes){
   let a=birch?r(8,13):fruit?r(11,17):r(14,22),b=birch?r(9,14):r(8,14);
   x=clamp(x,a+4,w-a-5);y=clamp(y,b+5,h-b-5);
   if(willow)for(let j=0;j<5;j++){
    let u=x+r(-a,a),end=Math.min(bot-3,y+r(19,65)),col=r(1,3);
    crown.line(u,y,u-2,end-4,L[col-1]);
    for(let k=y;k<end;k+=r(2,4)){
     let m=u+round(Math.sin(k*.15));crown.line(m,k,m-2,k+3,L[col]);crown.dot(m+1,k,L[col+1])
    }
   }
   tuft(crown,r,x,y,a,b,L,y<top+34?1:y>bot*.54?-1:0);
   if(fruit)for(let j=0;j<r(1,4);j++){
    let u=x+r(-a+3,a-3),v=y+r(0,b);crown.oval(u,v,2,2,0x9c2433);crown.rect(u-1,v-1,3,2,0xf14e26);crown.dot(u-1,v-1,0xffca4e)
   }
  }
 }
 if(layer==='wood')return wood;if(layer==='leaves')return crown;
 wood.paste(crown,0,0);return wood
}
function boulder(p,r,x,y,w,h,moss=true){
 let a=x-(w>>1),b=a+w-1,t=y-h,u=a+r(1,Math.ceil(w*.29)),v=b-r(2,Math.ceil(w*.27)),z=x+r(-2,3);
 p.poly([a,y,a+1,t+h*.55,u,t+2,z,t,v,t+2,b,t+h*.5,b-1,y+1],stone[1]);
 p.poly([a,y-2,a+2,t+h*.55,u,t+2,z,t+1,v,t+2,z+2,t+h*.52,z,y-1],stone[3]);
 p.poly([a+2,t+h*.6,u,t+2,z,t,v,t+2,z+2,t+h*.34,u+1,t+h*.42],stone[5]);
 p.poly([z+2,t+h*.45,v,t+3,b-1,t+h*.54,z+4,y-1],stone[2]);
 p.line(u,t+2,z,t,stone[6]);p.line(a+1,t+h*.6,u,t+2,stone[4]);
 for(let j=0;j<w/2;j++){
  let i=r(a+1,b-1),k=r(t+2,y-1),q=stone.indexOf(p.get(i,k));if(q>0)p.rect(i,k,r(1,3),1,stone[clamp(q+r(-1,1),1,5)])
 }
 if(moss)for(let j=0;j<w*.64;j++){
  let i=r(u-2,v),k=round(t+Math.abs(i-z)*.23)+r(-2,2);
  p.rect(i,k,3,r(2,5),leaves[0][2]);p.rect(i,k-1,3,2,leaves[0][4]);p.dot(i,k-2,leaves[0][6])
 }
}
function herb(p,r,type,x,y){
 const L=leaves[r.pick([0,5,4])],f=r.pick(petals);
 for(let i=0;i<(type==='reeds'?14:21);i++){
  let a=x+r(-7,7),d=r(-9,9),h=r(3,type==='reeds'?29:type==='fern'?16:10),u=a+d,v=y-h,q=r(1,4);
  p.line(a,y,a+d*.3,y-h*.62,L[q]);p.line(a+d*.3,y-h*.62,u,v,L[q+1]);p.line(a-1,y,a+d*.3-1,y-h*.54,L[q-1]);
  if(type==='fern')for(let j=2;j<h;j+=2){
   let tx=a+d*(1-j/h)**2,ty=v+j;p.line(tx,ty,tx+4,ty-2,L[q]);p.line(tx,ty,tx-3,ty-2,L[q+1])
  }
  if(type==='reeds'&&i%4===0){p.line(u,v-7,u,v,BROWN,2);p.line(u,v-7,u,v-3,bark[5])}
  if(type==='flowers'&&i%3===0){
   p.line(a,y,a+d,y-h-5,L[3]);v-=5;p.rect(u-1,v-2,3,4,f[0]);p.rect(u-2,v-1,5,2,f[1]);p.rect(u-1,v-2,2,2,f[2]);p.dot(u,v,lamp[2])
  }
  if(type==='foxglove'&&i%5===0){
   let v=y-r(18,30);p.line(a,y,u,v,L[4]);
   for(let j=0;j<5;j++){let dx=u+(a-u)*(3*j)/(y-v)+(j%2?1:-2);p.rect(dx,v+j*3,3,3,f[0]);p.rect(dx,v+j*3,2,2,f[1]);p.dot(dx,v+j*3,f[2])}
  }
 }
}
const BROWN=bark[2];
function small(type,s,fall=0){
 let p=new Pixels(type==='bramble'?56:48,42),r=random(s);
 if(type==='rock'||type==='cairn'){
  if(type==='rock'){boulder(p,r,23,39,r(26,40),r(13,27));boulder(p,r,12,40,15,9,false)}
  else{let y=40;for(let i=0;i<4;i++){let h=r(5,9);boulder(p,r,23+r(-2,2),y,33-6*i,h,i===0);y-=h}}
 }else if(type==='bramble'){
  for(let i of [-1,1,0])tuft(p,r,27+i*11,31+Math.abs(i)*2-r(0,5),10,7,leaves[fall],i===0?1:0);
  for(let j=0;j<15;j++){let x=r(11,44),y=r(20,35);if(p.get(x,y)){p.rect(x,y,2,2,0xb02a39);p.dot(x,y,0xff8d38)}}
 }else if(type==='mushrooms'){
  for(let j=0;j<5;j++){let x=6+j*8,y=39-r(0,5),h=r(6,16),q=r(4,7);p.rect(x-1,y-h,4,h,stone[4]);p.rect(x,y-h,2,h,0xffdc95);
   p.oval(x,y-h,q,4,0xac2b35);p.rect(x-q,y-h,2*q+1,2,0xed5128);p.rect(x-q+1,y-h+2,2*q-1,1,0xffbf59);p.rect(x-2,y-h-3,3,2,0xffdd97);p.dot(x+3,y-h-1,0xffe5ba)}
  herb(p,r,'grass',24,40)
 }else herb(p,r,type,24,40);
 return p
}
// Masonry, joinery and lights share a limited set of ramps.
function beam(p,x,y,u,v,w=4,B=bark){
 p.line(x,y,u,v,B[0],w);p.line(x+1,y,u+1,v,B[3],w-2);
 p.line(x+(Math.abs(v-y)>Math.abs(u-x)?1:0),y,u+(Math.abs(v-y)>Math.abs(u-x)?1:0),v,B[5]);
}
function blocks(p,r,x,y,w,h,B=stone){
 p.rect(x,y,w,h,B[1]);
 for(let i=0;i<h;i+=6)for(let j=0;j<w;){
  let k=Math.min(r(7,14),w-j),q=r(2,4),v=Math.min(5,h-i);
  p.rect(x+j,y+i,k-1,v,B[q]);p.rect(x+j,y+i,k-2,1,B[q+1]);p.rect(x+j+1,y+i+2,Math.min(k-2,3),1,B[q-1]);j+=k
 }
}
function light(p,x,y){
 p.rect(x-4,y-6,9,13,bark[0]);p.rect(x-3,y-5,7,9,lamp[0]);p.rect(x-2,y-4,5,7,lamp[2]);p.rect(x-1,y-3,3,5,lamp[4]);
 p.poly([x-6,y-5,x,y-11,x+6,y-5],brass[1]);p.line(x-4,y-7,x,y-10,brass[4]);p.rect(x-5,y+4,11,2,brass[3]);p.dot(x,y+7,brass[5])
}
function windowPane(p,x,y,w,h){
 p.rect(x-2,y-2,w+4,h+5,bark[0]);p.rect(x-1,y-1,w+2,h+2,bark[4]);
 p.rect(x,y,w,h,lamp[0]);p.rect(x+1,y+2,w-2,h-3,lamp[2]);p.rect(x+1,y+h-6,w-3,5,lamp[3]);
 p.rect(x+(w>>1)-1,y-1,2,h+2,bark[2]);p.rect(x-1,y+4,w+2,2,bark[2]);beam(p,x-4,y+h+1,x+w,y+h+1,4)
}
const slate=pal('201d3a 332948 47405f 595882 78759c a490a4 dcb099'),tile=pal('321a38 5e2039 853239 ad3f2f d55a2b ed812f ffbb56'),green=pal('161831 173046 224456 286571 398885 66af91 c9d17c');
function roof(p,r,x,y,w,h,inset,B){
 p.poly([x,y,x+inset,y-h,x+w-inset,y-h,x+w,y],B[0]);
 for(let j=0;j<h;j+=4){
  let pad=round(inset*(1-j/h)),end=x+w-pad;
  for(let u=x+pad;u<end;){
   let q=clamp(r(2,4)+(j<7?1:0)-(u>x+w*.67?1:0),1,5),k=Math.min(r(5,9),end-u);
   p.rect(u,y-h+j,k,4,B[q-1]);p.rect(u,y-h+j,k-1,3,B[q]);p.rect(u,y-h+j+2,k-1,1,B[q+1]);u+=k
  }
 }
 beam(p,x,y,x+w-3,y,5);beam(p,x+inset-2,y-h-2,x+w-inset-1,y-h-2,3,B);
 p.line(x,y,x+inset,y-h,B[5],2);p.line(x+w-2,y,x+w-inset-2,y-h,B[1],2)
}
function chimney(p,r,x,y){
 blocks(p,r,x,y,11,24);p.rect(x-2,y-3,15,4,bark[1]);p.rect(x-2,y-4,15,2,stone[5])
}
function door(p,x,y){
 p.rect(x-11,y-26,22,26,bark[0]);p.oval(x,y-25,11,9,bark[0]);
 p.oval(x,y-25,8,6,lamp[1]);p.oval(x,y-24,6,5,lamp[3]);p.rect(x-1,y-32,2,10,bark[2]);p.rect(x-9,y-26,18,2,bark[2]);
 for(let i=-8;i<=6;i+=3){p.rect(x+i,y-23,3,23,bark[3]);p.rect(x+i,y-23,1,23,bark[4])}
 for(let v of [-21,-7])p.rect(x-8,y+v,16,2,bark[1]);p.rect(x+4,y-14,3,3,brass[2]);p.rect(x+4,y-14,2,2,brass[5]);
 p.rect(x-13,y-3,26,3,stone[2]);p.rect(x-13,y-4,26,2,stone[5]);p.rect(x-15,y-1,30,2,stone[4])
}
function building(type,s,variant){
 let r=random(s),p=new Pixels(158,137),B=r.pick([tile,slate,green]),w=type==='inn'?126:r(101,119),x=Math.floor(79-w/2),y=132,h=type==='inn'?70:46,v=y-h;
 if(variant>=0)B=[tile,green,slate][variant%3];
 blocks(p,r,x-1,y-13,w+2,14);
 p.rect(x,v,w,h-12,0xc67a49);p.rect(x+3,v,w-8,h-15,0xffc472);
 for(let j=0;j<40;j++)p.rect(x+r(4,w-14),v+r(2,h-15),r(2,7),1,0xeaa05e);
 let mid=round(x+w*.53);
 for(let a of [x,x+25,mid-16,mid+12,x+w-30,x+w-6])beam(p,a,v,a,y-10,5);
 for(let b of [v+3,y-15])beam(p,x-1,b,x+w-4,b);
 if(type==='inn'){
  beam(p,x-2,y-42,x+w-3,y-42,6);
  for(let i=0;i<4;i++)windowPane(p,x+9+i*30,v+8,13,14)
 }
 for(let dir of [-1,1]){
  let a=dir<0?x+8:x+w-23;windowPane(p,a,y-34,14,17);
  if(B===slate||B===green)for(let side of [-1,1]){
   let u=side===1?a+16:a-7;
   p.rect(u,y-35,5,17,B[1]);p.rect(u+1,y-34,3,15,B[3]);
   for(let z=0;z<7;z++)p.rect(u+1,y-33+2*z,3,1,B[5]);
  }
  p.rect(a-3,y-12,21,4,bark[2]);for(let j=-2;j<18;j++){
   let q=y-16-r(0,3);p.rect(a+j,q,2,4,leaves[0][r(2,5)]);if(r(0,2)===1)p.rect(a+j,q-1,2,2,r.pick(petals)[2])
  }
 }
 chimney(p,r,x+w-23,v-41);roof(p,r,x-6,v,w+12,32,19,B);
 let g=v+1,d=mid-25;
 p.poly([d,g+11,mid,g-30,d+50,g+11],bark[1]);
 p.poly([d+4,g+10,mid,g-25,d+46,g+10],0xe9a557);
 beam(p,d-3,g+8,mid-2,g-31,5);beam(p,mid-2,g-31,d+49,g+8,5);beam(p,d+3,g+8,d+43,g+8,5);
 beam(p,mid-2,g-26,mid-2,g+8,4);windowPane(p,mid-6,g-9,12,12);
 door(p,mid,y);light(p,mid+20,y-27);
 for(let i of [x,x+w-4]){
  for(let k=0;k<7;k++){let a=i+r(-4,4),z=v+r(5,17);p.line(a,v+3,a,z,leaves[0][2]);for(let j=v+5;j<z;j+=2)p.rect(a+r(-2,0),j,3,2,leaves[0][r(2,5)])}
 }
 return p
}
function tower(type,s,variant){
 let p=new Pixels(144,164),r=random(s),mill=type==='mill',B=r.pick([slate,tile,green]);
 if(variant>=0)B=[tile,green,slate][variant%3];
 for(let j=0;j<16;j++){let w=mill?31+j:39;blocks(p,r,72-w,63+j*6,w*2,6)}
 for(let x of [37,102])beam(p,x,67,x+(x===37?-7:7),155,6);
 beam(p,31,100,109,100,6);beam(p,29,149,111,149,5);door(p,72,159);
 for(let x of [48,86])windowPane(p,x,113,9,14);
 if(mill){
  roof(p,r,28,62,88,32,38,B);
  for(let k=0;k<4;k++){
   let a=k*PI/2+(s%13+5)*.055;
   let pt=(d,v)=>[72+d*Math.cos(a)-v*Math.sin(a),73+d*Math.sin(a)+v*Math.cos(a)];
   p.poly([...pt(14,1),...pt(60,1),...pt(58,12),...pt(21,10)],0xffcd83);
   for(let i=18;i<61;i+=6)p.line(...pt(i,1),...pt(i,11),bark[3]);
   beam(p,...pt(0,0),...pt(63,0),3);p.line(...pt(20,11),...pt(60,12),bark[2])
  }
  p.oval(73,74,6,6,bark[1]);p.oval(72,73,4,4,brass[4]);p.oval(72,73,2,2,brass[1])
 }else{
  p.rect(34,39,76,34,bark[1]);
  for(let x=39;x<111;x+=14)windowPane(p,x,44,9,20);
  roof(p,r,24,40,96,32,40,B);beam(p,26,70,113,70,6);
  for(let x=30;x<115;x+=9)beam(p,x,60,x,71,3);
  beam(p,25,59,114,59,3);windowPane(p,65,81,14,13);
  p.line(72,6,72,1,brass[5]);p.dot(71,2,lamp[3])
 }
 return p
}
function ruin(type,s,variant){
 let r=random(s),p=new Pixels(110,112),B=leaves[0];
 const style=variant>=0?variant%3:s%3;
 if(type==='arch'){
  for(let x of [12,73]){
   blocks(p,r,x,46,24,60);blocks(p,r,x-3,43,30,8);blocks(p,r,x-4,97,32,11)
  }
  for(let i=0;i<13;i++){
   let a=i*PI/13,b=(i+1)*PI/13-.018;
   let t=(d,z)=>[54+d*Math.cos(z),52-d*Math.sin(z)];
   let h=i===6?50:r(41,45);
   p.poly([...t(20,a),...t(h,a),...t(h,b),...t(20,b)],stone[1]);
   p.poly([...t(24,a),...t(h,a),...t(h,b),...t(24,b)],stone[r(2,4)]);
   p.line(...t(h,a),...t(h,b),stone[5]);p.line(...t(h-1,a),...t(25,a),stone[4]);
  }
  for(let x of [24,85]){blocks(p,r,x-16,52,32,5);beam(p,x-12,91,x+9,91,4,stone);p.rect(x-6,58,12,31,stone[2]);p.rect(x-5,58,9,31,stone[3]);p.line(x-4,58,x-4,88,stone[5]);p.line(x,64,x,80,stone[1],2);p.oval(x,72,4,4,stone[1]);p.oval(x-1,71,3,3,brass[4]);p.dot(x-1,70,lamp[4])}
  p.oval(54,16,6,7,stone[1]);p.oval(54,15,4,5,brass[3]);p.oval(53,14,2,3,brass[5]);
  p.line(54,25,54,33,bark[1]);light(p,54,42);
  if(style===1){
   for(let x of [15,78]){
    p.rect(x-1,48,17,33,bark[1]);p.rect(x,48,15,32,0x8b243c);
    p.poly([x,76,x+7,88,x+14,76],0x9e2a37);
    for(let d of [-1,1]){
     p.line(x+7,54,x+7+d*5,64,brass[5]);p.line(x+7,74,x+7+d*5,64,brass[5])
    }
    p.rect(x+6,61,3,7,brass[4]);beam(p,x-3,46,x+14,46,4,brass)
   }
  }
  if(style===2){
   for(let x of [23,85]){beam(p,x-9,29,x+5,29,4,stone);p.oval(x,24,6,7,0x22435c);p.oval(x,23,4,5,0x298390);p.oval(x-1,22,2,4,0x6ffde1)}
  }
  for(let j=0;j<(style===1?11:42);j++){
   let x=r(12,92),y=round(52-Math.sqrt(Math.max(0,43*43-(x-54)**2)));
   if(x>44&&x<69)continue;
   p.line(x,y,x-1,y+r(2,25),B[1]);for(let i=0;i<r(3,9);i++)p.rect(x+r(-3,1),y+i*2,4,2,B[r(1,5)])
  }
 }else{
  let v=r(19,42);
  p.poly([32,107,38,v+11,52,v,70,v+6,77,108],stone[1]);p.poly([34,106,39,v+13,51,v+2,63,v+7,62,106],stone[3]);
  p.poly([34,105,40,v+13,51,v+2,45,v+21,40,96],stone[5]);p.line(40,v+11,53,v,stone[6],2);
  let z=v+24;for(let k of [-1,1]){
   for(let q of [-1,1])p.line(52,z+q*13,52+k*8,z,0x15384b,3);
   for(let q of [-1,1])p.line(53,z+1+q*12,53+k*8,z+1,0x6ffde1)
  }
  if(style===1){
   p.rect(44,z-13,19,29,stone[3]);p.oval(53,z,9,10,stone[1]);p.oval(53,z,7,8,0x6ffde1);p.oval(55,z-2,6,7,stone[1]);
   p.line(53,z+11,53,z+16,0x6ffde1)
  }else if(style===2){
   p.rect(44,z-13,19,29,stone[3]);p.line(53,z-13,53,z+16,stone[1],2);p.line(53,z-13,53,z+16,0x6ffde1);
   for(let a of [-1,1])for(let k of [-4,4])p.line(53,z+k,53+a*7,z+k-6,0x6ffde1)
  }
  p.line(53,z+16,53,93,0x345054,2);p.line(53,z+16,53,88,0x6ffde1)
 }
 boulder(p,r,28,108,25,12);boulder(p,r,83,108,27,17);herb(p,r,'fern',52,109);
 return p
}
function prop(type,s,variant){
 let r=random(s),p=new Pixels(80,72);
 if(type==='fence'){
  for(let j of [48,59])beam(p,0,j,76,j+r(-2,2),4);
  for(let a of [9,67]){beam(p,a,43,a,65,6);p.rect(a,42,6,2,bark[5]);p.dot(a+3,49,brass[6])}
 }else if(type==='lamp'||type==='sign'){
  let lampPost=type==='lamp';beam(p,34,lampPost?7:23,34,62,7);blocks(p,r,31,62,13,7);
  if(lampPost){beam(p,25,12,58,12,4);beam(p,38,29,50,16,3);p.line(56,15,56,20,bark[2]);light(p,56,29);p.rect(33,5,9,3,brass[5])}
  else for(let i of [-1,1]){
   let v=34+i*7;beam(p,22,v,48,v,10);p.poly([40+18*i,v,40+25*i,v+5,40+18*i,v+10],bark[3]);
   p.line(40+i*4,v+4,40+i*12,v+4,0xffd97c);p.line(40+i*12,v+4,40+i*9,v+1,0xffd97c);p.line(40+i*12,v+4,40+i*9,v+7,0xffd97c);p.dot(37,v+5,bark[0])
  }
 }else if(type==='cart'){
  let cargo=variant>=0?variant%3:s%3;
  if(cargo===1){
   for(let j=0;j<3;j++){
    let u=16+14*j,v=30-r(0,6);
    p.rect(u-6,v,13,18,bark[1]);p.rect(u-5,v,10,18,bark[4]);p.oval(u,v,6,2,bark[5]);p.oval(u,v,4,1,bark[3]);
    for(let t of [3,10]){p.rect(u-6,v+t,13,2,stone[2]);p.rect(u-4,v+t,4,1,stone[5])}
   }
  }else{
   for(let j=0;j<3;j++)tuft(p,r,22+13*j,38-r(0,5),11,8,leaves[cargo===2?0:2],1);
   if(cargo===2)for(let j=0;j<24;j++){let x=r(16,51),y=r(28,36);p.oval(x,y,2,2,0xa92e36);p.rect(x-1,y-1,3,2,0xf35324);p.dot(x-1,y-1,0xffd477)}
  }
  for(let y of [38,44,50])beam(p,7,y,54,y,6);beam(p,56,51,75,47,4);
  for(let x of [10,51])beam(p,x,37,x,52,5);
  p.oval(31,56,13,13,bark[0]);p.oval(31,56,11,11,bark[4]);p.oval(31,56,9,9,0);
  for(let i=0;i<8;i++)p.line(30,55,30+10*Math.cos(i*PI/4),55+10*Math.sin(i*PI/4),bark[3],2);
  p.oval(31,56,3,3,bark[1]);p.oval(30,55,2,2,brass[4])
 }else{
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
   let x=18+i*14+j*7,y=61-j*11;
   beam(p,x-3,y-5,x+15,y-8,11);
   p.oval(x,y,7,7,bark[1]);p.oval(x,y,6,6,bark[5]);p.oval(x,y,4,4,bark[3]);p.oval(x,y,3,3,bark[5]);p.dot(x,y,bark[2])
  }
 }
 return p
}
// Small authored drawing routines for the different growing conditions along the crossing.
const frost=pal('182c56 254778 3966a2 5792c8 89c7e8 b3e6f9 f3ffff'),
sand=pal('442036 7d3530 ac5130 cf7537 e79c4a ffc86c fff1ae'),
succulent=pal('14383b 1c4c46 25634b 3c8755 70ab55 bed765 f7ed92'),
redwhite=pal('441d3c 692037 922637 c13c36 f06238 ff9842 ffc45e'),
chalk=pal('20203c 403858 726077 ae9a9a e1c6ac ffe5b9 fff9dd');
const newTrees=['palm','acacia','snowfir'],newPlants=['cactus','agave','heather','cotton','shell','snowrock','ice','sandrock','rush','drygrass','driftwood','snowdrift','reedbloom'],newProps=['mooring','buoy','beachsign'],newSites=['lighthouse','tent','obelisk','igloo','icegate','outcrop','snowhut','pavilion','fishrack'];
function climateTree(t,s,part){
 if(t==='snowfir'){
  let trunk=tree('fir',s,'wood'),needles=tree('fir',s,'leaves'),r=random(s+29);
  for(let y=needles.h-1;y>=0;y--)for(let x=0;x<needles.w;x++){
   let c=needles.get(x,y);if(!c)continue;
   let f=leaves[3].indexOf(c),edge=!needles.get(x,y-2)||!needles.get(x-1,y-2);
   if(f>=4||edge||f>1&&r(0,7)===1)needles.dot(x,y,frost[edge?6:clamp(f+r(-1,1),2,6)]);
  }
  if(part==='wood')return trunk;if(part==='leaves')return needles;trunk.paste(needles,0,0);return trunk
 }
 let r=random(s),ac=t==='acacia',p=new Pixels(ac?192:158,ac?122:151),q=new Pixels(p.w,p.h),cx=p.w/2,y=p.h-3;
 if(ac){
  let x=cx+r(-13,13),m=r(56,76),L=leaves[r.pick([0,2,4])];
  for(let d of [-1,1])beam(p,cx-6,y-18,cx+d*r(12,19),y-4,6);
  beam(p,cx-6,y-13,x-4,m,10);beam(p,cx-4,y-14,x-3,m,5);
  for(let j=0;j<11;j++){
   let tx=25+Math.floor(j*13.3),ty=r(18,28)+Math.floor(Math.abs(tx-cx)*.16),u=round((x+tx)/2),v=r(43,54);
   beam(p,x-3,m,u,v,5);beam(p,u,v,tx,ty,3);
   tuft(q,r,tx,ty,20,r(6,10),L,r(0,1))
  }
 }else{
  let d=r.pick([-1,1]),lean=r(8,19)*d,v=r(52,68),ox=cx+lean;
  for(let i=0;i<=y-v;i++){
   let f=i/(y-v),x=round(cx+lean*(f*f*.72+f*.28)-Math.sin(f*PI)*d*6),w=round(11-5*f),a=x-(w>>1),b=(i%6===0);
   p.rect(a,y-i,w,1,bark[1]);p.rect(a+1,y-i,w-3,1,bark[b?2:4]);p.rect(a+1,y-i,2,1,bark[b?4:5]);if(!b)p.dot(a+w-3,y-i,bark[3])
  }
  for(let j=0;j<14;j++){
   let dir=j%2?-1:1,k=Math.floor(j/2),len=r(39,51)-Math.abs(k-3)*6,lift=35-k*5,end=k*9-19,L=leaves[j<6?3:5];
   let prev=[ox,v];
   for(let a=0;a<len;a++){
    let f=a/len,x=ox+a*dir,y=v+end*f-lift*Math.sin(PI*f);
    let h=(1-f*.7)*(4+6*Math.sin(PI*f)),col=clamp(1+(j%4)+r(0,1),1,5);
    if(a%6!==1)q.line(x,y,x+dir*(3+f*5),y+h+r(0,5),L[col],2);
    q.line(...prev,x,y,L[dir<0?5:4],2);q.dot(x,y-1,L[6]);prev=[x,y]
   }
  }
  for(let i=0;i<4;i++){let x=ox+r(-6,5),y=v+r(0,6);q.oval(x,y,3,4,bark[1]);q.oval(x-1,y-1,2,3,bark[4]);q.dot(x-2,y-2,bark[5])}
 }
 if(part==='wood')return p;if(part==='leaves')return q;p.paste(q,0,0);return p
}
function iceShard(p,x,y,w,h,r){
 let a=x-(w>>1),b=a+w,v=y-h,m=x+r(-Math.floor(w*.21),Math.floor(w*.21));
 p.poly([a+2,y,a,v+h*.3,m,v,b,v+h*.17,b-3,y+1],frost[1]);
 p.poly([a+3,y-1,a+1,v+h*.3,m,v,m+1,y-2],frost[4]);
 p.poly([a,v+h*.3,m,v,b,v+h*.17,m+1,v+h*.4],frost[5]);
 p.poly([m+1,v+h*.4,b-1,v+h*.17,b-3,y,m+3,y-2],frost[3]);
 p.line(a,v+h*.3,m,v,frost[6],2);p.line(m,v,m+1,y-3,frost[5]);p.line(b-1,v+h*.17,m,v,frost[6]);
 for(let i=0;i<w/2;i++){
  let u=r(a+2,b-3),v2=r(y-Math.floor(h*.61),y-1);p.line(u,v2,u+1,v2-r(2,6),frost[r(3,5)])
 }
}
function climatePlant(t,s){
 let r=random(s),p=new Pixels(60,t==='cactus'||t==='ice'?86:44),y=p.h-3,L=succulent;
 if(t==='cactus'){
  let v=r(10,29);
  function stalk(x,top,bottom,d){
   p.oval(x,top,d,d,L[0]);p.rect(x-d,top,d*2+1,bottom-top+1,L[0]);
   p.oval(x-1,top,d-1,d-1,L[4]);p.rect(x-d+1,top,d*2-1,bottom-top,L[2]);
   for(let i=-d+1;i<d;i+=3){p.rect(x+i,top,2,bottom-top,L[i<0?4:3]);for(let j=top+3;j<bottom;j+=6)p.dot(x+i,j,L[5])}
   p.line(x-d+1,top+2,x-d+1,bottom-2,L[5])
  }
  for(let d of [-1,1]){
   let z=r(47,64),a=30+d*r(14,22),b=z-r(13,31);
   p.line(Math.min(30,a)-2,z-5,Math.max(30,a)-3,z-5,L[1],9);
   p.line(Math.min(30,a),z-5,Math.max(30,a),z-5,L[4],4);
   stalk(a,b,z,5);p.oval(a,b-6,3,2,0xd83144);p.rect(a-1,b-8,3,2,0xff9574)
  }
  stalk(30,v,y,7);
  for(let i=0;i<4;i++){let a=r(24,34);p.oval(a,v-7,3,2,0xe03848);p.rect(a-1,v-9,3,2,0xffb061)}
 }else if(t==='ice'){
  for(let a of [16,43,29])iceShard(p,a,y,a===29?23:18,r(23,40)+(a===29?31:0),r);
  p.oval(29,y-1,24,2,frost[5]);p.rect(12,y-3,22,1,frost[6])
 }else if(t==='sandrock'||t==='snowrock'){
  boulder(p,r,32,y,r(30,46),r(18,28),false);boulder(p,r,15,y,20,12,false);
  for(let k=0;k<p.buf.length;k++)if(p.buf[k]){
   let i=stone.indexOf(p.buf[k]);if(i>=0)p.buf[k]=(t==='sandrock'?sand:frost)[i]
  }
  if(t==='snowrock')for(let x=5;x<56;x++)for(let z=0;z<y;z++)if(p.get(x,z)){
   p.rect(x,z-2,1,5+r(0,2),frost[4]);p.rect(x,z-3,1,4,frost[6]);break
  }
 }else if(t==='snowdrift'){
  for(let a of [14,43,26]){let v=r(3,10);p.oval(a,y-1,12,v,frost[4]);p.oval(a-2,y-3,11,v,frost[6])}
 }else if(t==='driftwood'){
  beam(p,12,y-3,42,y-r(9,16),5,silver);beam(p,23,y-6,20,y-16,3,silver);beam(p,34,y-9,39,y-18,3,silver)
 }else if(t==='shell'){
  for(let i=0;i<5;i++){
   let x=r(7,50),v=y-r(0,6),q=r(2,5);p.oval(x,v,q,2,sand[2]);p.oval(x-1,v-2,q-1,2,chalk[5]);p.dot(x-2,v-3,chalk[6]);p.rect(x,v-3,1,2,0xe88968)
  }
 }else if(t==='agave'){
  for(let i=0;i<16;i++){
   let x=r(7,52),v=y-r(9,33),q=r(1,4);
   p.poly([24,y,x,v,37,y-1],L[q]);p.line(26,y-1,x,v,L[q+1]);p.dot(x,v,sand[6])
  }
 }else{
  let dry=t==='drygrass',h=t==='heather',snow=t==='cotton',reed=t==='reedbloom',B=leaves[dry||snow?4:h?3:5];
  for(let i=0;i<30;i++){
   let a=r(16,41),x=a+r(-11,12),v=y-r(4,dry?18:snow?24:reed?29:17),k=r(1,4);
   p.line(a,y,x,v,B[k],2);p.line(a-1,y-1,x,v,B[k+1]);
   if(snow&&i%4===1){p.oval(x,v,2,3,frost[4]);p.oval(x-1,v-1,2,2,0xfffbe3)}
   if(h||reed&&i%3===1){let f=petals[reed?2:1];for(let j=0;j<3;j++){let u=x+j%2;p.rect(u-1,v+j*2,3,3,f[0]);p.rect(u-2,v+j*2-1,3,2,f[r(1,2)])}}
   if(dry&&i%4===0)p.line(x,v,x+3,v-4,sand[5],2)
  }
 }
 return p
}
function sailor(t,s){
 let p=new Pixels(84,62),r=random(s);
 if(t==='mooring'){
  for(let x of [4,72]){
   beam(p,x,28,x,52,8);p.oval(x+4,28,5,2,bark[5]);p.rect(x-1,33,10,3,chalk[3]);p.rect(x-1,35,10,1,chalk[6]);
  }
  let d=r(10,21);for(let x=8;x<77;x++){
   let v=34+round(d*Math.sin((x-8)*PI/68));p.rect(x,v,1,4,bark[0]);p.dot(x,v,x%3?sand[5]:sand[3]);p.dot(x,v+1,bark[4])
  }
 }else if(t==='beachsign'){
  beam(p,36,20,36,54,7);let d=r(0,1)?1:-1;beam(p,20,18,50,18,9);p.poly([39+19*d,17,39+d*25,22,39+19*d,28],bark[3]);p.rect(25,20,26,4,0x248f9b);p.rect(27,20,12,1,0x9be7d7);
  p.oval(40,41,11,11,redwhite[3]);p.oval(40,41,6,6,0);for(let j=0;j<4;j++)p.rect(38+9*round(Math.cos(j*PI/2)),39+9*round(Math.sin(j*PI/2)),5,5,chalk[6])
 }else{
  let a=r(14,28);beam(p,41,a,41,54,4);p.poly([43,a,67,a+6,43,a+11],redwhite[4]);p.oval(42,48,10,11,redwhite[2]);p.oval(40,46,8,9,redwhite[4]);p.rect(32,44,20,5,chalk[5]);p.rect(34,44,6,3,chalk[6]);p.rect(31,56,22,3,stone[1])
 }
 return p
}
function climateSite(t,s){
 let p=new Pixels(152,160),r=random(s),B=r.pick([redwhite,green,slate]),y=155;
 if(t==='lighthouse'){
  let h=r(39,53),stripe=(s&1)?redwhite:green;
  for(let z=h;z<=y;z++){
   let w=round(12+(z-h)*.12),A=Math.floor((z-h)/17)%2?stripe:chalk;
   p.rect(76-w,z,2*w+1,1,A[1]);p.rect(77-w,z,2*w-2,1,A[3]);p.rect(78-w,z,round(w*1.35),1,A[5]);p.rect(80-w,z,round(w*.46),1,A[6]);
   if(z%6===0)p.rect(76+r(-9,9),z,r(2,6),1,A[4])
  }
  blocks(p,r,48,139,56,17);door(p,76,153);
  for(let k=h+14;k<120;k+=32)windowPane(p,71,k,8,10);
  p.rect(62,h-18,29,20,slate[0]);p.rect(65,h-16,23,15,lamp[1]);p.rect(67,h-14,18,11,lamp[3]);p.oval(75,h-9,6,6,lamp[4]);
  for(let x of [69,82])p.rect(x,h-18,2,19,slate[1]);
  p.poly([57,h-18,76,h-30,95,h-18],stripe[1]);p.poly([57,h-18,76,h-30,84,h-18],stripe[4]);p.line(57,h-18,76,h-30,stripe[6]);p.rect(75,h-34,2,6,brass[4]);
  for(let x=54;x<=98;x+=4)p.rect(x,h-6,1,11,slate[0]);
  for(let z of [h-6,h-3,h+3,h+5])p.rect(52,z,49,2,slate[1]);p.rect(53,h+3,44,1,stone[5]);
  for(let x of [33,110,20,129])boulder(p,r,x,157,r(23,32),r(11,20),false)
 }else if(t==='tent'){
  let m=r(66,84),v=r(78,95);
  p.poly([12,y,m,v,141,y],B[0]);p.poly([16,y,m,v,75,y],sand[4]);p.poly([m,v,74,y,137,y],B[3]);p.poly([m,v,107,y,119,y],B[5]);
  p.poly([m,v+14,42,y,77,y],bark[0]);p.poly([m,v+16,66,y,77,y],sand[2]);
  for(let d of [-1,1]){p.line(m+5*d,v-8,m-59*d,y,bark[2],3);p.line(m+5*d,v-8,m-59*d,y,bark[5])}
  for(let i=0;i<5;i++){let x=81+i*9;p.poly([x,143,x+5,136,x+9,143,x+5,150],sand[6]);p.dot(x+5,143,B[1])}
  beam(p,24,113,24,y-4,4);light(p,26,121);
 }else if(t==='pavilion'){
  for(let x of [22,61,97,126]){beam(p,x,96,x,y-6,6);p.rect(x,109,6,3,brass[5])}
  p.poly([10,97,74,60,141,97],B[2]);
  for(let x=11;x<133;x+=11){p.poly([x,97,74,60,x+10,97],x%2?sand[6]:B[4]);p.oval(x+5,98,5,5,x%2?sand[5]:B[3])}
  blocks(p,r,20,136,112,18,bark);beam(p,16,132,131,132,6,bark);
  for(let x=32;x<116;x+=20){for(let a=0;a<10;a++)p.oval(x+r(-5,6),r(126,131),3,3,leaves[(x>>2)%3][r(3,5)])}
  light(p,42,111);light(p,116,111)
 }else if(t==='obelisk'||t==='outcrop'){
  if(t==='obelisk'){
   let v=r(29,52);
   p.poly([55,145,64,v+22,76,v,88,v+22,97,145],sand[1]);p.poly([57,144,65,v+22,76,v,79,145],sand[4]);p.poly([65,v+22,76,v,88,v+22,76,v+28],sand[6]);
   p.line(65,v+22,57,144,sand[6],2);for(let z=v+34;z<130;z+=14){p.rect(66,z,9,2,sand[2]);p.rect(69,z+2,3,6,sand[2]);p.dot(69,z,0x6ffde1)}
   for(let i=0;i<3;i++)blocks(p,r,49-i*7,137+6*i,55+14*i,6,sand)
  }else{
   for(let [x,w,h] of [[100,38,r(41,68)],[47,37,r(50,86)],[72,35,r(80,121)]]){
    let d=0;
    for(let v=0;v<h;v++){
     if(!(v%8))d=r(-3,3);
     let a=x-(w>>1)-Math.floor(v*.08)+d,b=w+Math.floor(v*.16),z=y-h+v,q=v%11===1?1:v%11<4?3:2;
     p.rect(a,z,b,1,sand[q]);p.rect(a+1,z,b*.62,1,sand[q+1]);p.rect(a+1,z,b*.23,1,sand[q+2]);if(v<3)p.rect(a,z,b,1,sand[5])
    }
   }
  }
  for(let x of [29,118])p.paste(climatePlant('sandrock',r(0,65535)),x-29,115)
 }else if(t==='icegate'){
  for(let x of [34,118]){
   iceShard(p,x,155,42,r(72,93),r);iceShard(p,x+12,155,22,r(43,60),r)
  }
  for(let j=0;j<15;j++){
   let a=j*PI/15,b=a+PI/15,l=r(55,68),pt=(d,z)=>[76+d*Math.cos(z),93-d*Math.sin(z)];
   p.poly([...pt(30,a),...pt(l,a),...pt(l,b),...pt(30,b)],frost[2]);
   p.poly([...pt(34,a),...pt(l,a),...pt(l,b),...pt(41,b)],frost[4]);p.line(...pt(l,a),...pt(l,b),frost[6],2);
   let [u,v]=pt(33,a);p.line(u,v,u,v+r(3,13),frost[5])
  }
  for(let x of [32,120])p.paste(climatePlant('snowdrift',s+x),x-30,116)
 }else if(t==='igloo'){
  let h=r(38,54);
  for(let z=0;z<h;z++){
   let w=round(53*Math.sqrt(1-(1-z/h)**2));
   for(let x=-w;x<w;x++){
    let col=x>20?3:x<-8?5:4;if(z%8===7||mod(x+8*Math.floor(z/8),17)===0)col--;else if(z%8===0)col++;
    p.dot(69+x,155-h+z,frost[col])
   }
  }
  p.oval(97,144,26,20,frost[3]);p.rect(71,143,53,12,frost[3]);p.oval(104,144,20,20,frost[6]);p.rect(84,143,41,12,frost[6]);
  p.oval(104,144,13,14,frost[0]);p.rect(91,143,27,12,frost[0]);p.rect(93,149,19,6,lamp[0]);p.rect(93,152,15,3,lamp[2]);
  p.paste(climatePlant('snowdrift',s),14,114)
 }else if(t==='snowhut'){
  let hut=building('cottage',s,2);
  for(let x=0;x<hut.w;x++)for(let v=0;v<75;v++)if(hut.get(x,v)){
   for(let k=-4;k<2;k++)hut.dot(x,v+k,k<=-2?frost[6]:frost[4]);if(r(0,6)===0)hut.rect(x,v,1,r(3,8),frost[5]);break
  }
  p.paste(hut,-3,22);for(let x of [31,105,120])p.paste(climatePlant('snowdrift',s+x),x-30,115)
 }else{
  for(let x of [20,122]){beam(p,x,89,x,151,6);beam(p,x+2,128,x+16,152,4)}
  beam(p,15,94,131,94,5);beam(p,16,133,131,133,4);
  for(let i=0;i<8;i++){
   let x=35+i*11,v=r(103,111),w=r(2,4);p.line(x,96,x,v,chalk[4]);p.oval(x,v+8,w,9,i%2?slate[4]:green[4]);p.oval(x-1,v+7,w-1,7,chalk[4]);p.poly([x-4,v-3,x,v+3,x+4,v-3],slate[4]);p.dot(x-1,v+13,stone[0])
  }
  p.paste(sailor('buoy',s),59,97)
 }
 return p
}

const trees=['oak','birch','willow','apple','fir'],plants=['fern','bramble','flowers','reeds','foxglove','mushrooms','grass','rock','cairn'],extras=['lamp','sign','fence','logs','cart'],houses=['cottage','inn','mill','beacon','arch','rune'];
// Atlas recipes are stored as indices into a local palette. Resolve matching
// seed first so exported layers reassemble byte-for-byte.
const spriteBank = root.ScryptureArt || (typeof require==='function' ? require('./artwork/index.json') : null);
const decoded = new Map();
function illustrated(type,seed,layer,color) {
 const list=spriteBank?.library[type];
 if(!list)return null;
 const exact=[type,seed,layer,color].join('/');
 let id=exact;
 if(!spriteBank.runtime[id]){
  const choices=list.filter(k=>k.split('/')[2]===layer);
  if(!choices.length)return null;
  id=choices.find(k=>k.endsWith('/'+color))||choices[(seed>>>0)%choices.length];
 }
 const [w,h,pal,data]=spriteBank.runtime[id];
 let image=decoded.get(id);
 if(!image){
  const inds=typeof atob==='function'?atob(data):Buffer.from(data,'base64').toString('latin1');
  image=new Uint32Array(w*h);
  for(let i=0;i<image.length;i++)image[i]=pal[inds.charCodeAt(i)];
  decoded.set(id,image);
 }
 const p=new Pixels(w,h);p.buf.set(image);return p;
}
function sprite(type,s=1,layer='full',color=-1){
 const art=illustrated(type,s,layer,color);if(art)return art;
 if(Object.hasOwn(natureSpec,type))return natureSprite(type,s,layer,color);
 if(type==='skerry'||type==='breaker')return tidalSprite(type,s);
 if(Object.hasOwn(distantKinds,type))return miniature(type,s,color<0?1:color);
 if(newTrees.includes(type))return climateTree(type,s,layer);
 if(newPlants.includes(type))return climatePlant(type,s);
 if(newProps.includes(type))return sailor(type,s);
 if(newSites.includes(type))return climateSite(type,s);
 if(trees.includes(type))return tree(type,s,layer,color);
 if(plants.includes(type))return small(type,s,Math.max(0,color));
 if(extras.includes(type))return prop(type,s,color);
 if(type==='arch'||type==='rune')return ruin(type,s,color);
 if(type==='mill'||type==='beacon')return tower(type,s,color);
 if(type==='inn'||type==='cottage')return building(type,s,color);
 throw Error('Unknown sprite '+type)
}
// Background planes repeat at their own circumference. No local chunk RNG.
const moods=[
 {sky:'322766 514089 75559e a16aac d578a1 fb8c89 ffa970 ffc979 ffe59d',cloud:'985398 c26091 f28a89 ffab79 ffdc92 fff3bd',mountain:'453366 573f82 72488a 9d588e e87988 ffb891 ffe69d',fog:'e58a9f 935685 573c76 35305d 25284d 172244',lake:'413664 51417c 634b8a 8f608d e68391 ffc586 fff9bc'},
 {sky:'236099 347fbd 3b95ca 57aed4 75c4df 99dbed b6eaef d1f2eb fff4c9',cloud:'78add5 9dc9e5 b4e1ed d2eeee fff2d0 ffffe5',mountain:'394576 575789 726b9d 9a91b9 b9bdda e0ebf5 fff7e7',fog:'a0c8dd 6c99ba 446f99 275278 1c405a 132f46',lake:'175378 207398 2389ad 42acc0 75d4d5 b5eee4 fffde1'},
 {sky:'090d32 101644 161e56 1f286d 2c3681 41468d 6461ab 8876bb a08dc6',cloud:'24276a 2a327b 333887 413f93 61509e 8969af',mountain:'161944 1e2459 283778 38539d 5279c2 91bcea dcf8ff',fog:'4e5eaa 333d85 212a64 161f4a 12193e 0c1336',lake:'0d1947 18275b 1d357a 2954ab 4987c6 8bd6f9 f0ffff'}
].map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,pal(v)])));
function field(s,x,n,period){
 let i=Math.floor(x/n),u=x/n-i;let a=hash(s,mod(i,period/n)),b=hash(s,mod(i+1,period/n));
 return (a+(b-a)*u)/2147483648-1
}
function cells(base,period,size,pad,fn){
 for(let i=Math.floor((base-pad)/size);i<=Math.floor((base+T-1+pad)/size);i++)fn(i*size-base,mod(i,period/size))
}
// Horizon miniatures are drawn on their final pixel grid. All dimensions and pivots
// are independent of the light preset. Palettes run from shadow to upper-left rim.
const air=[
 {rock:'33264a 46305c 624474 87517d b3617b e78874 ffb16a ffe49f',wood:'262342 393054 5a4254 855156 a76252 c78153 efaa55 ffd574',clay:'4a253f 713043 9b4243 bb5140 dc693b e68d48 ffbb64 ffe793',ice:'333466 484f86 75649d a27da8 de8f9d fca899 ffd2ba fff1cf',roof:'3f223f 612b43 8d3748 bb4945 d96635 f18d46 ffba5a fce09a',wall:'432943 654060 905464 c87569 df9271 f5b573 fed78b fff4be',leaf:'222544 333453 444556 635554 936144 bd8035 eda735 ffd967',sea:'23274b 363864 46447a 644e8c 8b6596 c37792 f0998f ffc397'},
 {rock:'253658 354e6b 516884 677f96 889eac a6b8bc c9d5cf fff4cb',wood:'1e3245 28465b 3e585a 557063 6d905b 92b04d bdd666 f8ef96',clay:'693842 8b4541 a8583f c46b3c de873f f5a453 ffc175 ffe6a1',ice:'2a467a 355997 4874b2 6097c9 82bfdc addded d9f5f9 fffff3',roof:'3d354c 603744 804347 a55644 ca6a42 e98c45 ffa956 ffd17d',wall:'3d4660 5b5870 756873 998078 c6a284 ebca97 ffe7b7 fffad7',leaf:'16384b 205158 306967 42815a 689b4f 96bc4e c9dc60 fff69c',sea:'164466 1d5e80 207e96 2d98ad 43b5c1 78d9d6 a9eadd e9ffec'},
 {rock:'0c1236 111a47 1b2759 293871 384e90 5266a7 7087c3 a7c5f0',wood:'0b1332 101b3c 16264b 1b355b 244773 335a82 5579a8 88add4',clay:'181742 242351 383063 4e3c70 624879 815882 a7768e d09eac',ice:'0f1d4a 18306b 234787 3361a5 4c82c6 71acde a1d4f1 d9f5ff',roof:'131739 1d2144 2b2d56 423564 564272 6f5484 967ba7 b7a6cc',wall:'131943 1d2254 293066 39417a 535993 7575ae 979ace c4cfed',leaf:'0c1435 101b41 12254e 17305d 234276 305888 4674a6 6798bf',sea:'0a143c 101d4e 13295f 1d3d83 2a56a7 4778be 6ea7df abd9fa'}
].map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,pal(v)])));
const distantKinds={
 cumulus:'Cloud bank',cirrus:'High wisps',crag:'Split summit',serac:'Blue glacier',butte:'Sandstone buttes',
 schooner:'Two-masted schooner',cutter:'Fishing cutter',stack:'Sea arch',isle:'Beacon island',atoll:'Palm islands',berg:'Drifting iceberg',
 palms:'Oasis grove',ksar:'Sandstone citadel',umbrella:'Acacia grove',millstead:'Hillside mill',hamlet:'Hill hamlet',keep:'Highland keep',waterfall:'Cascade bluff',
 broadleaf:'Oak copse',autumn:'Copper copse',conifers:'Pine ridge',marsh:'Willow islet',harbour:'Lakeside village',watch:'Pine watchtower',stones:'Standing stones',snowpine:'Snowy pines'
};
const distantSize={cumulus:[164,60],cirrus:[152,32],crag:[174,96],serac:[148,58],butte:[158,76],schooner:[66,46],cutter:[44,36],stack:[118,52],isle:[136,60],atoll:[122,38],berg:[100,48],palms:[98,34],ksar:[138,61],umbrella:[112,46],millstead:[116,53],hamlet:[146,50],keep:[132,88],waterfall:[138,70],broadleaf:[90,40],autumn:[90,40],conifers:[104,45],marsh:[120,38],harbour:[158,49],watch:[98,72],stones:[102,35],snowpine:[112,46]};
const cloudPal=['984b86 b85581 da6682 f3807d ff9b72 ffc278 ffe9a0','69a7cd 85c1da a6d8e8 c5e6ef e0f5f4 fff7db ffffe7','1a2159 242d70 303a82 404b94 5762aa 807bc1 a99bcd'].map(pal);
function bank(p,r,x,y,w,h,time,thin){
 const C=cloudPal[time];
 if(thin){
  for(let j=0;j<4;j++){
   let u=x+r(-14,13),v=y-5*j,len=r(20,w-12);
   for(let i=-len;i<=len;i++){
    let z=v+round((i/len)**2*2-i*.04);
    if(i+len<6&&j%2)continue;
    p.rect(u+i,z,1,Math.max(1,round((1-Math.abs(i/len))*3)),C[3]);
    if(i<0)p.dot(u+i,z-1,C[5])
   }
  }
  return
 }
 // Irregular, nested cumulus lobes. Only the lit shoulder carries a pale rim.
 function lobe(cx,base,rx,ry,shade){
  for(let i=-rx;i<=rx;i++){
   let curve=Math.sqrt(1-(i/(rx+.2))**2),v=base-round(ry*curve),t=round((1-i/rx)*1.4);
   p.rect(cx+i,v,1,y-v+1,C[shade]);
   let l=clamp(round(.52*(base-v)+t-1),0,base-v+1);
   if(l>0)p.rect(cx+i,v,1,l,C[shade+1]);
   if(t>0)p.rect(cx+i,v,1,Math.min(t,base-v+1),C[shade+2]);
   if(i<0&&ry>7)p.dot(cx+i,v,C[6])
  }
 }
 let main=r(-16,16);
 for(let k=0;k<9;k++){
  let dx=round((k-4)*(w-12)/4)+r(-3,3),m=1-Math.min(.98,Math.abs((dx-main)/w));
  lobe(x+dx,y-r(0,2),r(9,20),Math.max(3,round(h*m*r(50,95)/100)),2)
 }
 for(let k=0;k<16;k++){
  let dx=r(-w+6,w-6),ry=r(2,Math.max(3,round(h*.46*(1-Math.abs(dx/w)))));
  lobe(x+dx,y,r(5,12),ry,r(0,2))
 }
 for(let j=0;j<3;j++)p.rect(x-w+5+j*7,y+j,2*w-j*14-10,1,C[1+j]);
 for(let k=0;k<14;k++)p.rect(x+r(-w,w-18),y+r(-3,6),r(7,23),1,C[r(1,4)])
}
function ridgeTree(p,x,y,h,L,s,kind='broadleaf'){
 let r=random(s),pine=kind==='conifers'||kind==='snowpine',ac=kind==='umbrella',willow=kind==='marsh';
 let f=Math.max(2,round(h*(ac?.8:willow?.68:.53))),w=Math.max(3,round(h*(ac?.84:willow?.61:.46)));
 if(pine){
  p.rect(x,y-h,1,h+1,L[0]);
  for(let j=2;j<h*.91;j++){
   let a=Math.floor(j*(.16+.14*(j%4)/3)),d=Math.ceil(a*.64);
   p.rect(x-a,y-h+j,2*a+1,1,L[1]);
   p.rect(x-a,y-h+j,d,1,L[j%3===1?3:2]);
   if(kind==='snowpine'&&j%4>1)p.rect(x-a,y-h+j,d+1,1,L[j%4===3?5:4])
  }
  return
 }
 let v=y-f,d=r(-2,2);
 p.line(x,y,x+d,v-1,L[0],h>19?2:1);
 for(let sign of [-1,1]){
  let u=x+sign*round(.65*w);
  p.line(x,y-round(f*.48),u,v,L[1]);
  if(h>13)p.line(x+d,y-round(f*.7),x+sign*3,v-3,L[0])
 }
 let lobes=h<11?5:10;
 for(let j=0;j<lobes;j++){
  let z=j/(lobes-1),l=round(x+(z-.5)*1.5*w),b=v-round((1-Math.abs(z-.5)*1.7)*h*(ac?.12:.25))+r(-1,1);
  let rx=clamp(round(w*r(24,44)/100),2,10),ry=clamp(round(h*(ac?.09:willow?.26:.18)),2,7),q=r(1,2);
  p.oval(l,b,rx,ry,L[q]);p.oval(l-1,b-1,rx-1,Math.max(1,ry-1),L[q+1]);
  for(let k=0;k<rx+2;k++){
   let u=l+r(-rx,rx-1),yy=b+r(-ry,ry);
   p.rect(u,yy,r(1,3),1,L[yy<b?r(2,4):r(0,2)])
  }
  if(willow)for(let k=0;k<5;k++)p.rect(l+r(-rx,rx),b,1,r(3,Math.floor(h*.59)),L[r(1,3)])
 }
}
// A local light-facing edge, mass in shadow and fractured ledges for each silhouette.
function cliff(p,r,cx,y,w,h,B,type){
 const glacial=type==='berg'||type==='serac',mesa=type==='butte'||type==='ksar';
 let n=mesa?5:glacial?9:7,summit=r(-8,8);
 for(let i=0;i<n;i++){
  let f=i/(n-1)-.5,x=cx+round(f*w*1.42),d=round(w*r(19,26)/100),a=round(h*(1-Math.min(.88,Math.abs(x-cx-summit)/w))*(r(76,115)/100)),jig=r(0,100);
  if(mesa)a=round(a*1.13);
  a=Math.min(h,Math.max(4,a));
  let edge=r(-4,5);
  for(let j=-d;j<=d;j++){
   let t=Math.abs(j-edge)/d,top=y-round(a*(1-Math.pow(Math.min(1,t),mesa?4:1.18)*.82))+round(Math.sin(j*.39+jig)*1.4);
   if(mesa)top=y-a+Math.floor((y-top-a)*-.092)*3;
   let u=x+j;
   for(let v=top;v<=y;v++){
    let face=j+Math.floor((v-top)*.15)+round(Math.sin(v*.25+jig)*1.25)-edge;
    let q=face<0?4:2;
    if(face<-d*.35||mod(j+jig,6)<2)q--;
    if(v-top<3)q+=2;
    if(mesa&&mod(v+jig,7)<=1)q++;
    if(!mesa&&mod(j+jig,8)===4&&v>top+6)q++;
    if(mesa&&v>top+4&&mod(j+jig,5)<2&&j<edge)q--;
    if(mesa&&v>top+6&&mod(v+jig,17)===3)q--;
    if(glacial&&face>0&&v-top<8&&j>0)q++;
    if(y-v<3)q--;
    p.dot(u,v,B[clamp(q,0,6)])
   }
   if(j<edge)p.dot(u,top,B[6]);
   if(glacial&&r(0,5)===1)p.rect(u,top,r(1,2),r(1,Math.max(2,Math.floor(a*.32))),B[6])
  }
 }
}
function summit(p,r,cx,y,w,h,L){
 let ridge=r(-12,12),s=r(0,200),m=new Int16Array(2*w+1);
 for(let j=-w;j<=w;j++){
  let q=Math.max(0,1-Math.abs((j-ridge)/(w-Math.sign(j-ridge)*ridge)));
  m[j+w]=y-round(h*q+Math.sin(j*.19+s)*4*q+Math.sin(j*.52)*2*q+r(-1,1))
 }
 for(let j=-w;j<=w;j++){
  let v=m[j+w],u=cx+j;
  for(let k=v;k<=y;k++){
   let d=k-v,t=j+round(d*.52),b=clamp(t+w,3,2*w-3);
   let lit=m[b-3]-m[b+3],n=Math.sin(t*.4)+Math.sin(t*.89+s)*.6;
   let boulder=field(s+5,u+round(d*.34),16,256)+.48*field(s+14,u-round(d*.23),4,256);
   let q=clamp(round(2.35+lit*.29+n+boulder-.012*d),0,4);
   if(k<y-h*.47+Math.sin(t*.41)*4&&lit+n>0&&d<.38*h+n*4+boulder*6)q+=3;
   if(d>6&&d<42&&boulder>.55&&n>.2)q=5;
   if(d===0)q=Math.max(4,q);
   p.dot(u,k,L[clamp(q,0,7)])
  }
 }
}
function miniature(type,s,time=1){
 if(natureSpec[type]?.group==='distance')return natureSprite(type,s,'full',time);
 let [w,h]=distantSize[type],p=new Pixels(w,h),r=random(s),x=w>>1,y=h-3;
 const D=air[time],R=D.rock,I=D.ice,A=D.clay,K=D.wall,F=D.roof,O=D.sea,G=D.leaf;
 const glass=time===1?K[1]:0xffc768,light=time===1?K[6]:0xffeb9c;
 function grove(u,v,n,spread,high,k='broadleaf',L=G){
  for(let j=0;j<n;j++){
   let a=r(-spread,spread);
   ridgeTree(p,u+a,v,r(Math.max(4,Math.floor(high*.44)),high),L,r(7,160000),k)
  }
 }
 function coast(u,v,a,b,L=R){
  p.oval(u,v-1,a,1,L[1]);
  for(let i=0;i<a*.38;i++){
   let j=r(-a+5,a-5),d=r(2,6),k=Math.max(1,round((1-Math.abs(j)/a)*r(1,b)));
   p.oval(u+j,v-k+1,d,k,L[r(1,3)]);p.rect(u+j-d+1,v-2*k+1,d,1,L[4])
  }
  p.rect(u-a,v-1,2*a,2,L[0]);p.rect(u-a+3,v-2,a,1,L[3])
 }
 function house(u,v,a,b,tower=false){
  let q=r(3,5),peak=tower?b>>1:round(a*.35);
  p.rect(u,v-b,a,b,K[2]);p.rect(u,v-b,Math.ceil(a*.63),b,K[q]);
  p.rect(u,v-b,a,2,K[1]);p.rect(u,v-1,a,1,R[0]);
  let roof=v-b,mid=u+Math.floor(a*.43);
  if(!tower)p.rect(u+a-4,roof-peak,2,peak,F[1]);
  p.poly([u-2,roof+1,mid,roof-peak,u+a+2,roof+1],F[1]);
  p.poly([u-2,roof+1,mid,roof-peak,mid+2,roof+1],F[4]);
  p.line(u-2,roof,mid,roof-peak,F[6]);
  p.rect(u-1,roof,a+2,1,R[0]);
  if(!tower)p.line(u+2,roof-1,mid,roof-peak+1,F[5]);
  for(let j=u+1;j<u+a-1;j+=4)for(let v2=roof+2;v2<v-1;v2+=5){
   p.rect(j,v2,2,3,K[1]);p.rect(j,v2,1,2,r(0,5)>0?glass:K[2]);if(r(0,1)&&time!==1)p.dot(j+1,v2,light)
  }
  if(tower){p.rect(mid,roof-peak-4,1,6,R[0]);p.rect(mid+1,roof-peak-4,4,2,F[5]);p.rect(u-1,roof+6,a+2,1,K[1])}
 }
 function palm(u,v,a){
  let z=u+r(-4,4);
  p.line(u,v,z,v-a,D.wood[0]);p.line(u+1,v,z+1,v-a,D.wood[2]);
  for(let j=0;j<9;j++){
   let d=j%2?-1:1,n=r(4,9),k=r(-3,5);
   for(let i=0;i<n;i++){
    let t=i/n,dx=z+d*i,dy=v-a-round(4*Math.sin(t*3.14))+round(k*t);
    p.rect(dx,dy,1,r(1,3),G[j%3+1]);if(j>5)p.dot(dx,dy,G[4])
   }
  }
 }
 if(type==='cumulus'||type==='cirrus')bank(p,r,x,y-7,x-16,h-19,time,type==='cirrus');
 else if(type==='crag')summit(p,r,x,y,x-4,h-14,I);
 else if(type==='butte'||type==='serac')cliff(p,r,x,y,x-4,h-10,type==='serac'?I:A,type);
 else if(type==='schooner'||type==='cutter'){
  let big=type==='schooner',a=x-6;
  p.poly([x-a,y-6,x+a,y-6,x+a-7,y+1,x-a+6,y+1],R[0]);
  p.rect(x-a+3,y-5,a*2-8,1,F[5]);p.rect(x-7,y-9,11,3,K[3]);p.rect(x-5,y-9,4,2,light);
  for(let j=0;j<(big?2:1);j++){
   let u=big?x-10+18*j:x-3,b=y-(big?(j?33:38):29),l=big?11:12;
   p.line(u,y-6,u,b,R[0]);p.rect(u,b,6,1,F[5]);p.rect(u,b+1,3,1,F[4]);
   p.line(u,b+4,u-l-1,y-7,R[2]);p.line(u,b+4,u+13,y-7,R[2]);
   p.poly([u-1,b+4,u-1,y-8,u-l-1,y-8],K[5]);
   p.poly([u-2,b+5,u-3,y-10,u-l,y-10],K[7]);p.rect(u-5,y-13,4,1,K[5]);
   p.poly([u+1,b+7,u+12,y-9,u+1,y-9],j?K[4]:F[4]);
   p.line(u+1,b+7,u+10,y-10,j?K[6]:F[6]);
   if(big){p.rect(u-7,b+10,14,1,R[1]);p.rect(u-3,b+3,6,1,K[7])}
  }
  p.rect(2,y+1,w-6,1,O[5]);p.rect(w-16,y,13,1,O[6]);p.rect(5,y-1,5,1,O[6])
 }else if(type==='berg'){
  cliff(p,r,x,y,x-4,h-9,I,type);p.rect(5,y-2,w-10,2,I[4]);p.rect(3,y,w-5,1,I[6])
 }else if(type==='stack'){
  cliff(p,r,x,y,x-8,h-12,R,'stack');
  let cx=x-3;
  for(let j=-17;j<=17;j++){
   let v=y-22-round(Math.sin((j+5)*.22)*2+Math.cos(j*.6))+Math.floor(Math.abs(j)*.14);
   p.rect(cx+j,v,1,Math.max(3,y-v),R[j<0?3:2]);
   p.rect(cx+j,v,1,2,R[5]);p.rect(cx+j,v-1,1,2,D.wood[j%3?2:3])
  }
  for(let j=-11;j<=11;j++){
   let z=round(Math.sqrt(121-j*j)),u=cx+j,v=y-6-z;
   p.rect(u,v,1,y-v+1,0);p.rect(u,v-2,1,2,R[0]);if(j<0)p.dot(u,v-3,R[5])
  }
  for(let u of [x-36,x+24])p.rect(u,y,22,1,O[5])
 }else if(type==='isle'){
  coast(x,y,x-6,9);grove(x-16,y-5,15,29,17,'conifers',D.wood);
  house(x-3,y-5,15,9);house(x+22,y-3,12,8);
  let u=x+14;
  for(let j=0;j<31;j++){let b=3+Math.floor(j/11);p.rect(u-b,y-34+j,b*2,1,R[1]);p.rect(u-b,y-34+j,b+1,1,(j>>3)%2?F[4]:K[6])}
  p.rect(u-6,y-36,12,2,R[0]);p.rect(u-4,y-42,8,6,F[1]);p.rect(u-3,y-41,5,4,0xffeb97);
  p.poly([u-6,y-42,u,y-48,u+6,y-42],F[3]);p.dot(u,y-48,F[6])
 }else if(type==='atoll'||type==='palms'){
  coast(x,y,x-7,4,D.wood);
  for(let j=-1;j<=1;j++)for(let i=0;i<3;i++)palm(x+j*round(w*.26)+r(-6,6),y-1,r(9,22));
  if(type==='atoll')p.rect(5,y,w-11,1,O[5])
 }else if(type==='ksar'){
  coast(x,y,x-6,7,A);
  for(let j=0;j<12;j++){
   let a=x+r(-44,32),b=r(9,18),v=y-r(9,23)-round((1-Math.abs(x-a)/48)*r(1,17));
   p.rect(a,v,b,y-v,A[2]);p.rect(a,v,b*.68,y-v,A[4]);p.rect(a-1,v,b+2,2,A[6]);
   for(let u=a+1;u<a+b-1;u+=4){p.rect(u,v-2,2,3,A[5]);p.rect(u,v+4,1,3,glass)}
  }
  p.rect(x-18,y-17,35,16,A[3]);p.rect(x-18,y-17,35,2,A[5]);p.oval(x,y-8,4,6,A[0]);p.rect(x-4,y-7,9,7,A[0]);palm(14,y,21);palm(w-14,y,14)
 }else if(['broadleaf','autumn','umbrella','conifers','snowpine','marsh'].includes(type)){
  let l=type==='autumn'?A:type==='snowpine'?I:G;
  if(type==='marsh')coast(x,y,x-7,4,G);
  grove(x,y-2,type==='umbrella'?3:type==='marsh'?5:10,round(x*.56),type==='umbrella'?28:h-11,type,l);
  for(let j=0;j<16;j++){let u=r(9,w-9);p.oval(u,y-2,r(3,7),r(1,3),l[r(1,3)])}
  p.rect(7,y-1,w-14,1,l[1])
 }else if(type==='millstead'||type==='hamlet'||type==='harbour'){
  let mill=type==='millstead',port=type==='harbour',n=mill?3:7;
  if(port)coast(x,y,x-6,5);
  grove(x,y-1,15,x-22,22,'conifers',G);
  if(!port)coast(x,y,x-6,4,D.wood);
  if(!mill)house(x-8,y-3,10,22,true);
  for(let j=0;j<n;j++){let a=mill?x+1+15*j:14+18*j;house(a,y-r(1,4),r(12,18),r(6,11))}
  if(mill){
   let u=32;p.poly([u-12,y,u-6,y-26,u+6,y-26,u+12,y],K[3]);
   p.poly([u-12,y,u-6,y-26,u+1,y-26,u+2,y],K[5]);
   p.poly([u-10,y-25,u,y-34,u+10,y-25],F[2]);p.rect(u-3,y-6,6,6,K[1]);p.rect(u+4,y-16,2,3,glass);
   let theta=r(3,10)*.1;
   for(let j=0;j<4;j++){
    let a=theta+j*PI/2,pt=(d,q)=>[u+d*Math.cos(a)-q*Math.sin(a),y-24+d*Math.sin(a)+q*Math.cos(a)];
    p.poly([...pt(6,0),...pt(20,0),...pt(19,4),...pt(7,3)],K[6]);p.line(u,y-24,...pt(21,0),R[0]);p.line(...pt(6,3),...pt(19,4),K[3])
   }
   p.oval(u,y-24,2,2,F[1])
  }
  if(!port){
   for(let j=0;j<40;j++){let u=r(9,w-10);p.oval(u,y-1,r(2,5),r(1,3),G[r(1,3)])}
  }
  if(port){
   p.rect(6,y-2,w-12,2,R[1]);for(let j=11;j<w-8;j+=9)p.rect(j,y-3,1,5,R[0])
  }
 }else if(type==='keep'||type==='watch'){
  let castle=type==='keep';
  cliff(p,r,x,y,x-9,castle?28:16,R,'cliff');
  grove(x,y-2,25,x-23,castle?20:26,'conifers',D.wood);
  if(castle){
   house(x-9,y-19,17,35,true);house(x+10,y-17,14,29,true);
   p.rect(x-30,y-31,60,17,R[2]);p.rect(x-30,y-31,60,2,R[4]);
   for(let j=-28;j<29;j+=5)p.rect(x+j,y-33,3,3,R[4]);
   p.oval(x+7,y-18,4,6,R[0]);p.rect(x+3,y-18,9,5,R[0]);
   for(let j of [-32,-17,23])house(x+j,y-10,11,r(22,29),true);
   for(let j of [-3,15]){p.rect(x+j,y-27,4,7,F[3]);p.dot(x+j+1,y-25,K[6])}
  }else house(x-7,y-9,14,35,true);
  for(let j=0;j<18;j++){let u=r(12,w-13);ridgeTree(p,u,y,r(6,14),D.wood,r(2,80000),'conifers')}
 }else if(type==='waterfall'){
  cliff(p,r,x,y,x-5,h-13,R,'cliff');
  for(let j=0;j<18;j++){
   let u=x+r(-44,44),v=0;while(v<y&&!p.get(u,v))v++;
   if(v>11&&v<y-3)ridgeTree(p,u,v+1,r(6,10),D.wood,r(0,5555),'conifers')
  }
  for(let j=-6;j<=6;j++){
   let u=x+j,v=16+Math.abs(j);
   while(v<y&&!p.get(u,v))v++;
   for(let k=v;k<=y;k++)p.dot(u+round((k-v)*.1),k,I[clamp(4+r(0,1)+(j%3===0?1:0),0,7)])
  }
  for(let j=0;j<14;j++)p.oval(x+r(-8,14),y-2,r(2,5),r(1,4),I[r(4,6)])
 }else if(type==='stones'){
  coast(x,y,x-8,4,R);
  for(let j=-2;j<=2;j++){
   let u=x+14*j,v=r(12,24);
   p.poly([u-5,y,u-3,y-v+2,u+3,y-v,u+6,y],R[1]);
   p.poly([u-4,y,u-3,y-v+2,u+2,y-v,u,y],R[4]);p.line(u-3,y-v+2,u+2,y-v,R[6])
  }
 }
 return p
}

function sky(p,s,base,time){
 let M=moods[time],K=M.sky,C=M.cloud,N=W/8;
 for(let j=0;j<WATER;j++){
  let t=Math.min(8,j/13),a=Math.floor(t),u=Math.floor((t-a)*3)/3;
  p.rect(0,j,T,1,mix(K[a],K[Math.min(8,a+1)],u))
 }
 if(time===2)for(let x=0;x<T;x++){
  let k=base+x,y=round(40+33*Math.sin(2*PI*k/512)+field(s,k,16,N)*5+field(s,k,4,N)*2);
  for(let j=Math.max(0,y-22);j<=y+22;j++){
   let g=field(s+j,k,8,N)*.6+field(s+j,k,2,N)*.5,q=Math.floor(4.8-Math.abs(y-j)/4+g);
   if(q>0)p.dot(x,j,mix(p.get(x,j),0xaf7af9,q*.072))
  }
  let r=random(hash(s,k,77));
  if(r(0,4)===0)p.dot(x,y+r(-11,11),r.pick([0xd1a2fe,0xffead9,0x888afb]))
 }
 cells(base,N,128,6,(x,i)=>{
  let r=random(hash(s,i,380));for(let j=0;j<(time===2?118:time===0?15:0);j++){
   let a=x+r(0,127),v=r(0,time===2?87:25);if(j===1&&time===2){p.line(a-2,v,a+2,v,0x937cec);p.line(a,v-2,a,v+2,0xb5b0ff)}
   p.dot(a,v,r.pick([0xffdfc3,0xbaa7ed,0xfefaff,0xb7caff]))
  }
 });
 // A repeating light source over each stretch of open water.
 cells(base,N,1024,80,(x,i)=>{
  let r=random(hash(s,i,381)),a=x+(i? r(190,820):326),v=r(29,47),d=time===1?12:17;
  let color=time===2?0xd7f8ff:0xfff8bc;
  for(let j=d+12;j>=d;j--){
   if(j>d&&j!==d+12&&j!==d+6&&j!==d+2)continue;
   for(let z=-j;z<=j;z++){
    let k=round(Math.sqrt(j*j-z*z)),row=v+z;
    let t=Math.max(0,row/13),m=Math.floor(t);let col=mix(mix(K[m],K[m+1],Math.floor((t-m)*3)/3),color,(j===d+12?.095:j===d+6?.19:.31)*(time===2?.52:1));
    p.rect(a-k,row,k*2+1,1,j===d?color:col)
   }
  }
  if(time===2)for(let j=-d;j<=d;j++){let u=round(Math.sqrt(d*d-j*j));for(let b=-u;b<=u;b++)if((b-7)**2+(j+5)**2<(d+1)*(d+1))p.dot(a+b,v+j,mix(K[Math.floor((v+j)/13)],color,.1))}
 });
 cells(base,N,128,94,(x,i)=>{
  let r=random(hash(s,i,676)),bankX=x+r(26,104),v=r(27,76);
  if(i%3!==1)bank(p,r,bankX,v,r(34,67),r(15,Math.min(34,v-1)),time,false);
  if(i%4!==0)bank(p,r,x+r(5,120),r(19,45),r(29,59),7,time,true);
  if(i%2===1)bank(p,r,x+r(0,126),r(84,97),r(32,70),r(7,13),time,false)
 })
}
// A repeatable transect, with a continuous ocean across the world seam.
const ZONE=2048;
const biomes=[
 ['West Ocean','2f9cce','lighthouse fishrack beachsign mooring','','shell mooring buoy','4','pier'],
 ['Palm Beach','f2d17e','beachsign pavilion fishrack tent','palm','shell rush driftwood agave','5','sand'],
 ['Desert','eda244','obelisk tent outcrop pavilion','cactus cactus palm','drygrass agave sandrock','4','dune'],
 ['Red Canyon','cd633e','outcrop tent obelisk outcrop','cactus','drygrass sandrock agave','4','red'],
 ['Savanna','cfac4e','tent pavilion outcrop mill','acacia acacia acacia','drygrass drygrass agave sandrock','4','dry'],
 ['Meadow','afd957','mill cottage inn pavilion','apple apple birch','flowers foxglove flowers grass','5 0','green'],
 ['Forest','4e9645','cottage arch rune inn','oak oak birch','fern mushrooms bramble fern','0 5 3','wood'],
 ['Lakes','51bdcb','fishrack cottage mooring beacon','willow birch','reeds reedbloom rock flowers','0 5','green'],
 ['Wetlands','5b9b84','fishrack mooring arch rune','willow willow birch','reeds rush reedbloom reeds fern','5 0','fen'],
 ['Autumn Woods','f28c38','inn mill arch cottage','oak birch oak','bramble mushrooms fern flowers','1 2','rust'],
 ['Taiga','237a70','beacon cottage snowhut arch','fir fir birch','fern logs rock heather','0 2','wood'],
 ['Highlands','aa82a3','rune cairn arch tent','fir','heather grass cairn rock','4 3','heath'],
 ['Tundra','ab866f','tent rune cairn snowhut','','heather cotton drygrass snowrock cotton','4','earth'],
 ['Ice Fields','b7ecff','icegate igloo ice snowhut','snowfir','snowdrift ice snowrock snowdrift','3','ice'],
 ['Fjords','729dc6','snowhut icegate lighthouse igloo','snowfir fir','snowrock snowdrift ice cotton','3','snow'],
 ['East Ocean','397dba','mooring lighthouse fishrack beachsign','','shell buoy mooring','4','pier']
].map(([name,color,sites,trees,flora,palette,soil],index)=>({name,index,x:index*ZONE,width:ZONE,color:'#'+color,sites:sites.split(' '),trees:trees?trees.split(' '):[],flora:flora.split(' '),palette:palette.split(' ').map(Number),soil}));
const names={cottage:'Cottage',mill:'Mill',inn:'Inn',beacon:'Watch',arch:'Gate',rune:'Stone',lighthouse:'Light',fishrack:'Fishery',beachsign:'Landing',mooring:'Pier',pavilion:'Market',tent:'Camp',obelisk:'Spire',outcrop:'Bluff',igloo:'Shelter',icegate:'Ice Arch',ice:'Crystals',cairn:'Cairn',snowhut:'Lodge'};
const roots='Alder Briar Bell Fallow Elder Hare Oak Ash Lark Elm Star Wren Willow Fox Moss Copper Rook Rose West Grey Lichen Trout Raven Reed Hazel Apple Flint Long Cedar High Gold Silver'.split(' ');
const tails='wick mere well hollow ford ridge beck vale wood brook shore hill dale fall moss field croft'.split(' ');
// The two layouts use the same original stream. Alternate natural groups have
// their own per-stop seed, so nothing surviving toggles changes seed or position.
const builtKinds = new Set([
 ...houses,...extras,...newProps,...newSites.filter(t=>t!=='outcrop'),'cairn',
 'isle','schooner','cutter','ksar','keep','watch','millstead','hamlet','harbour','stones'
]);
const isStructure=t=>builtKinds.has(t);
const naturalStops=[
 'skerry breaker skerry breaker','palm driftwood palm rush','cactus sandrock outcrop cactus',
 'outcrop cactus sandrock outcrop','acacia drygrass outcrop acacia','apple flowers birch rock',
 'oak mushrooms birch bramble','reeds willow rock birch','reedbloom willow rush reeds',
 'oak bramble birch mushrooms','fir rock fir birch','rock heather fir rock',
 'cotton snowrock heather drygrass','ice snowrock ice snowdrift','snowfir ice snowrock fir',
 'skerry breaker skerry breaker'
].map(row=>row.split(' '));
const siteWords={skerry:'Skerries',breaker:'Surf',palm:'Palms',driftwood:'Strand',rush:'Rushes',
 cactus:'Spines',sandrock:'Ledges',outcrop:'Bluff',acacia:'Thornwood',drygrass:'Grassland',
 apple:'Blossom',flowers:'Bloom',birch:'Grove',rock:'Crags',oak:'Oaks',mushrooms:'Glade',
 bramble:'Briars',reeds:'Reedbeds',willow:'Willows',reedbloom:'Marsh',fir:'Pines',heather:'Heath',
 cotton:'Cotton Grass',snowrock:'Frost',ice:'Icefall',snowdrift:'Drifts',snowfir:'Firs'};
const understory=[
 [],['shell','agave','rush'],['drygrass','agave'],['sandrock','drygrass'],['drygrass','agave'],
 ['flowers','grass','foxglove'],['fern','rock','mushrooms'],['flowers','reeds','reedbloom'],
 ['reedbloom','rush','reeds'],['bramble','fern','mushrooms'],['fern','rock','heather'],
 ['heather','rock','grass'],['cotton','heather','drygrass'],['snowrock','snowdrift'],
 ['snowdrift','ice','snowrock'],[]
];
function naturalLayout(base){
 const s=key(base.seed),used=new Set();
 const zones=base.zones.map((z,k)=>({...z,sites:[...naturalStops[k]],soil:z.soil==='pier'?'sea':z.soil,
   flora:z.flora.filter(t=>!isStructure(t))}));
 const objects=base.objects.filter(o=>!isStructure(o.type));
 const stops=base.stops.map((stop,i)=>{
  const k=i>>2,z=zones[k],type=z.sites[i%4],r=random(hash(s,i,6301));
  const nameBase=stop.name.split(' ')[0]+' '+siteWords[type];
  let name=nameBase,n=2;
  while(used.has(name))name=nameBase+' '+n++;
  used.add(name);
  function put(t,offset,y,layer){
   const color=trees.includes(t)||t==='bramble'?r.pick(z.palette):-1;
   objects.push({x:mod(stop.x+offset,W),y,z:layer,type:t,seed:hash(s,i,10000+offset),color})
  }
  if(z.soil==='sea'){
   const distance=Math.min(Math.abs(stop.x-ZONE),Math.abs(stop.x-15*ZONE));
   put(type,0,distance<268?r(158,172):r(188,206),2)
  }else if(isStructure(stop.type)){
   put(type,0,r(197,201),2);
   // Keep the gaps left by old houses varied, with open glades and low clusters.
   const choices=understory[k],d=r(0,1)?1:-1;
   put(r.pick(choices),d*r(28,53),r(201,206),5);
   if(r(0,3)!==0)put(r.pick(choices),-d*r(22,50),r(198,205),5);
   if(['driftwood','rock','flowers','mushrooms','heather','rush','snowdrift','cotton','drygrass'].includes(type)){
    put(r.pick(choices),d*r(9,20),204,5)
   }
  }
  return {x:stop.x,type,name,region:stop.region}
 });
 dressNature(objects);
 objects.sort((a,b)=>a.z-b.z||a.y-b.y||a.x-b.x);
 return {...base,structures:false,zones,stops,objects,road:{...base.road,visible:false}}
}
// These small sea formations are composed at native size using the world's
// regular foreground colour and lighting pass. Their last rows are broken foam.
function tidalSprite(type,s){
 const p=new Pixels(152,85),r=random(s),rock=type==='skerry';
 const R=pal('151c3c 252442 3e344f 60465b 886262 b87f69 e6ad77 fbd991');
 const F=pal('1c486b 166681 23899b 48afb5 7ad4d1 b5ecdf fff3c9');
 let ledge=r(45,60);
 for(let i=0;i<55;i++){
  let u=r(9,134),v=r(64,81),q=r(0,3);
  if(Math.abs(u-73)<69-(v-68)*2)p.rect(u,v,r(4,12),1,F[q])
 }
 if(rock){
  function slab(cx,base,w,h){
   let peak=cx+r(-8,4),lean=r(5,14),flaw=r(6,12);
   for(let j=0;j<h;j++){
    let t=j/h,v=base-h+j,g=field(s+cx,j,4,128),f=field(s+cx+1,j,8,128);
    let l=round(peak-w*(.25+.76*t)-lean*t+2*g),a=round(peak+3-lean*t+2*f),b=round(peak+w*(.21+.67*t)+3*f);
    for(let x=l;x<=b;x++){
     let q=x<a?4:x<a+4?3:x<b-4?2:1;
     let stratum=mod(j+Math.floor((x-cx)*.36),flaw);
     if(stratum<2&&j>4)q--;
     if(x<=l+1||j<2)q=6;
     if(j>h-5)q-=2;
     if(j>4&&Math.abs(x-a-5)<2&&g<.2)q--;
     p.dot(x,v,R[clamp(q,0,7)])
    }
   }
  }
  slab(98,69,r(20,29),r(18,39));slab(69,71,r(18,30),ledge);
  slab(42,73,r(12,18),r(7,20));slab(116,72,14,r(6,16));
  for(let j=0;j<33;j++){let u=r(22,122);p.rect(u,r(69,76),r(3,11),1,r.pick([R[0],F[1],F[3]]))}
 }
 for(let j=0;j<3;j++){
  let origin=r(19,115),span=r(17,26),height=r(3,rock?10:15);
  for(let x=-span;x<=span;x++){
   let u=origin+x,t=1-Math.abs(x/span),v=round(71+j*3-height*t*t+field(s+j,u,4,256)*1.4);
   let crest=field(s+2*j,u,4,256);
   for(let y=v;y<74+j*3;y++){
    let i=y-v;
    p.dot(u,y,F[i===0?6:i<2+t*3?5:i<5+t*3?4:3]);
    if(i>2&&crest>.48)p.dot(u,y,F[3])
   }
   if(t>.35&&crest<-.23){p.rect(u,v-r(1,4),r(1,3),2,F[6]);if(t>.72)p.dot(u+1,v-r(5,8),F[5])}
  }
 }
 for(let j=0;j<21;j++){let x=r(7,134);p.rect(x,r(74,82),r(2,12),1,F[r(2,6)])}
 return p
}


function plan(seed,structures=true){
 let s=key(seed),zones=biomes,stops=[],objects=[],used=new Set();
 function add(t,x,y,z,color=-1){
  let seed=hash(s,objects.length,814);
  if(z===6){
   let img=sprite(t,seed,'full',color);
   let occupied=img.h-Math.floor(img.buf.findIndex(c=>c!==0)/img.w);
   y=Math.max(y,ROAD+17+occupied-1)
  }
  objects.push({type:t,x:mod(x,W),y,z,seed,color})
 }
 for(let j=0;j<W/512;j++){
  let zone=zones[j>>2],left=j*512,r=random(hash(s,j,20)),t=zone.sites[j%4],a=left+(j===0?159:j===63?352:r(153,353));
  let word;do{word=r.pick(roots)+r.pick(tails)+' '+names[t]}while(used.has(word));used.add(word);
  stops.push({x:a,type:t,name:word,region:zone.name});
  let pier=zone.soil==='pier';
  add(t,a,pier?207:201,2);
  if(t==='lighthouse'){add('mooring',a-101,209,3);add('mooring',a+101,209,3)}
  else if(['mill','inn','cottage','beacon','snowhut'].includes(t)){
   add('lamp',a+92,206,4);for(let i=0;i<2;i++)add('fence',a-101-76*i,201,3);
   if(zone.index<11&&r(0,1))add('cart',a-81,207,4)
  }else if(['tent','arch','pavilion'].includes(t))add(r.pick(['lamp','sign']),a+92,205,4)
 }
 let dist=x=>{let i=Math.floor(x/512),d=8192;for(let j=i-1;j<=i+1;j++)d=Math.min(d,Math.abs(mod(stops[mod(j,64)].x-x+W/2,W)-W/2));return d};
 for(let z of zones){
  let start=z.x,end=start+ZONE,r=random(hash(s,z.index,21)),dense=[6,9,10].includes(z.index);
  function plant(t,x,y,k){add(t,x,y,k,trees.includes(t)||t==='bramble'?r.pick(z.palette):-1)}
  if(z.trees.length)for(let x=start+r(65,135);x<end-46;x+=dense?r(43,87):r(108,z.index===5||z.index===11?315:215)){
   if(dist(x)<85)continue;
   let t=r.pick(z.trees);
   if(z.index===2&&t==='palm'&&x>start+520)t='cactus';
   if(z.index===13&&x>start+380)t='ice';
   plant(t,x,r(196,202),1);
   if(dense&&r(0,2)===0)plant(r.pick(z.trees),x+35,195,0)
  }
  if(z.soil==='pier'){
   for(let x=start+37;x<end-30;x+=r(117,222)){
    if(dist(x)>137)plant(r.pick(['mooring','buoy','mooring']),x,209,3)
   }
   continue
  }
  for(let x=start+17;x<end-10;x+=r(18,[2,3,13].includes(z.index)?61:40)){
   let t=r.pick(z.flora);if(dist(x)<59&&!['flowers','grass','heather','snowdrift','shell'].includes(t))continue;
   if(t==='ice'&&r(0,2))t='snowdrift';
   if(z.index===13&&x>start+400&&x<end-310&&t==='ice')t='snowrock';
   if(t==='agave'&&r(1,3)===1)t='drygrass';
   if(t==='mushrooms'&&r(1,3)>1)t='fern';
   if(t==='logs'&&(dist(x)>165||r(0,4)))t='fern';
   plant(t,x,r(196,208),5)
  }
  let smalls=z.flora.filter(t=>!['ice','logs','cairn','rock','sandrock','snowrock','reeds'].includes(t));
  for(let x=start+15;x<end-20;x+=r(38,93))plant(r.pick(smalls),x,r(239,247),6)
 }
 dressNature(objects);
 objects.sort((a,b)=>a.z-b.z||a.y-b.y||a.x-b.x);
 const original={generator:'Scrypture / The Long Vale 2.4',seed:String(seed),structures:true,width:W,height:H,road:{y:ROAD,height:17},zones,stops,objects};
 return structures?original:naturalLayout(original)
}
// Perspective planes each span exactly one circuit. Interpolate neighbouring
// terrain descriptors over a belt, keeping the same endpoints for every seed.
function boundary(x,span){
 let n=mod(x,span*16)/span,i=Math.floor(n),f=n-i;
 let u=clamp((f<.5?f:1-f)*3.4,0,.5),a=f<.5?mod(i-1,16):i,b=mod(a+1,16),q=f<.5?.5+u:.5-u;
 q=q*q*(3-2*q);
 return {a,b,q,index:i}
}
const lerp=(a,b,t)=>a+(b-a)*t;
function grad(cols,c){return cols[c.a].map((v,i)=>mix(v,cols[c.b][i],c.q))}
function count(values,c){return lerp(values[c.a],values[c.b],c.q)}
const shorelines=[110,130,235,255,255,260,228,140,157,222,240,237,228,195,134,110];
const waterLine=(u,span)=>round(count(shorelines,boundary(u,span)));
const mountains=[0,.09,.08,.12,.24,.29,.42,.78,.23,.46,.68,.99,.45,1.17,1.09,0];
const vegetation=[0,.08,0,0,.22,.25,1,.4,.31,.86,1,.08,0,0,.31,0];
const desert=[0,0,1,1,.56,0,0,0,0,0,0,0,0,0,0,0];
const icecap=[0,0,0,0,0,0,0,0,0,0,0,0,.22,1,.76,0];
const hills=[0,18,45,53,36,46,35,24,16,40,42,51,28,34,18,0];
const hillTones=['27569b 4ca7c5 80e1d8','416a70 699e68 bccc69','a24932 dc833c ffd374','8d3536 c35c2f f4a452','815444 b98c3f e5be52','386857 7fa638 cee65a','103a45 215b46 529a44','16486b 31726e 75a45e','275664 4c8270 9db45c','653047 b14831 ed9f38','122d47 174c50 427964','42374e 795666 b99086','524052 9b625f d09e62','4773a7 8fcdee f4feff','294974 537db2 b2d9f5','27569b 4ca7c5 80e1d8'].map(pal);
function grade(c,time){
 return time===1?c:time===2?mix(c,0x09123e,.69):mix(c,0x9d345c,.19)
}
function ranges(p,s,base,time,full){
 let span=full?ZONE:ZONE/4,Msky=moods[time].sky;
 // The polar sky sits behind the three ridge profiles.
 
 for(let x=0;x<T;x++){
  let u=base+x,a=boundary(u,span),h=count(mountains,a),winter=count(icecap,a),hot=count(desert,a);
  if(time===2){
   let lat=count([0,0,0,0,0,0,0,0,0,0,.08,.25,.83,1,.78,0],a);
   if(lat>.03){
    // Parallel curtains of coloured light. Both the wisps and stars use the far plane's coordinates.
    let period=span*16,swirl=field(s+8,u,128,period)*16+field(s+4,u,32,period)*6;
    for(let l=0;l<2;l++){
     let baseY=round(36+swirl+7*Math.sin((u+43*l)*2*PI/256)+l*13);
     let ray=field(s+40,u,16,period)*.22+field(s+9,u,4,period)*.21;
     let light=clamp(.7+ray,0,1),length=round((19+light*16)*lat);
     for(let k=length;k>=0;k--){
      let y=baseY-k;if(y<0)continue;
      let t=y/13,m=Math.floor(t),bg=mix(Msky[m],Msky[m+1],Math.floor((t-m)*3)/3);
      let shade=mix(l?0x45edd9:0xa15bf6,l?0x9867f6:0x548bdc,k/length);
      let strength=Math.floor(10*lat*light*(1-k/length)**1.8)/10;
      if(strength>0)p.dot(x,y,mix(p.get(x,y)||bg,shade,strength))
     }
    }
    if(hash(s,u)%6===0)p.dot(x,hash(s,u,400)%55,0xd7ddff)
   }
  }
 }
 alpine(p,s,base,time,full)
}
// Snow breaks follow the shape of each ridge. The range rolls off near sea level
// so distant peaks never get squashed into a narrow strip at the coast.
function alpine(p,s,base,time,full){
 let span=full?ZONE:ZONE/4,N=span*16,M=moods[time];
 for(let j=0;j<3;j++){
  let S=s+1943*j;
  function height(u){
   let a=boundary(u,span),h=count(mountains,a);
   let octave=k=>field(S+k,u,k,N);
   let teeth=1-Math.abs(octave(64)),spikes=1-Math.abs(octave(16));
   let ridge=16*octave(128)+18*teeth+10*spikes+8*octave(32)+5*octave(8)+2.3*octave(4)+1.5*octave(2);
   return Math.max(17,round(132-h*(52-j*16+ridge*(1-j*.17))))
  }
  let profile=Int16Array.from({length:T+174},(_,k)=>height(base+k-84));
  for(let x=0;x<T;x++){
   let col=x+84,u=x+base,y=profile[col];if(y>131)continue;
   let a=boundary(u,span),high=count(mountains,a),ice=count(icecap,a);
   let L=air[time].ice,K=M.mountain.map((c,i)=>mix(c,L[i+(i>2?1:0)],ice*.67));
   let snowline=y+(9+10*field(S+5,u,32,N))+Math.max(0,(.86-high)*75)+5*j;
   for(let v=y;v<=132;v++){
    let t=v-y;
    let axis=col+round(t*.41+2.05*field(S+1,u+v,8,N)),idx=clamp(axis,7,profile.length-8);
    let tilt=(profile[idx-5]-profile[idx+5])*.195;
    let fold=field(S+3,u+(v>>1),8,N)*1.14+field(S+4,u+v,4,N)*.72+field(S+7,u+(v>>2),2,N)*.38;
    let sun=tilt+fold;
    let k=clamp(Math.floor(1.92+sun-.018*t),0,4);
    if(v<snowline+sun*5+fold*6&&t<25&&j<2){
     if(sun>-.22)k=clamp(5+Math.floor(.8*sun),4,6);
     else if(t<7||sun>-1.4)k=3
    }
    if(t===0&&sun>-.5&&j!==2)k=6;
    if(t>6&&j!==2){
     let rock=field(S+31,u-round(v*.47),8,N)+field(S+77,u+(v>>1),16,N)*.65;
     if(rock<-.58&&sun>-.45)k=Math.max(1,k-2);
     if(rock>.5&&sun>.13&&t<26)k=Math.min(6,k+1);
     if(rock<-.8&&sun<-.75)k=0
    }
    if(j===2)k=clamp(k-1,0,3);
    let haze=clamp((j===0?.34:j===1?.055:.12)+Math.max(0,Math.floor((v-69)*.16))*0.054+Math.max(0,.5-high)*.6,0,.69);
    p.dot(x,v,mix(K[k],M.fog[0],haze))
   }
  }
 }
}
const distantMixes=[
 ['stack','schooner','isle','cutter'],['atoll','cutter','palms','atoll'],['ksar','palms','butte','palms'],['butte','ksar','butte','butte'],
 ['umbrella','palms','umbrella','butte'],['broadleaf','hamlet','millstead','broadleaf'],['watch','keep','broadleaf','waterfall'],['cutter','harbour','waterfall','isle'],
 ['marsh','marsh','cutter','marsh'],['keep','hamlet','autumn','watch'],['watch','conifers','waterfall','keep'],['keep','stones','waterfall','watch'],
 ['stones','snowpine','stones','serac'],['serac','crag','serac','snowpine'],['waterfall','berg','serac','harbour'],['berg','schooner','stack','cutter']
];
// Draw a sprite with a bottom-centre anchor. A base of local rock and vegetation
// connects the sprite to the true slope. The water sprites get a broken reflection.
function vignette(p,type,seed,u,v,time,haze,strength,ground,water){
 const img=miniature(type,seed,time),L=air[time],w=img.w,h=img.h,r=random(seed),x=u-(w>>1),y=v-h+3;
 const dye=new Map();

 const soften=c=>{
  if(!c||c===0xffc768||c===0xffeb9c||c===0xffeb97)return c;
  if(!dye.has(c))dye.set(c,mix(c,haze,strength));
  return dye.get(c)
 };
 for(let k=0;k<w;k++){
  let a=x+k;if(a<0||a>=T)continue;
  let foot=-1;
  for(let j=0;j<h;j++){let c=img.buf[j*w+k];if(c){p.dot(a,y+j,soften(c));foot=y+j}}
  if(foot<0)continue;
  if(ground){
   let finish=ground(a);
   let K=['ksar','butte','palms'].includes(type)?L.clay:['crag','serac','snowpine'].includes(type)?L.ice:L.wood;
   let q=hash(seed,k>>2)%2+1;
   for(let j=foot+1;j<=finish+1;j++)p.dot(a,j,soften(K[j===foot+1?3:q]));
   if(finish>v-1&&k%5<3&&type!=='butte')p.rect(a,finish-1,1,2,soften(K[2]))
  }
  if(water){
   let n=type==='cutter'||type==='schooner'?9:20;
   for(let d=1;d<n&&foot+d<H;d++){
    let shift=(hash(seed,d,k>>3)%5)-2,j=img.h-3-d;
    if(hash(seed+1,d,k>>2)%5<2)continue;
    let c=img.get(k+shift,j),bg=p.get(a,v+d);
    if(!c||!bg)continue;
    let light=c===0xffc768||c===0xffeb9c||c===0xffeb97;
    p.dot(a,v+d,mix(bg,soften(c),light?.83:(.54-(d/n)*.41)))
   }
  }
 }
}
// null leaves an intentional stretch of open water or sky.
const naturalDistance=[
 ['stack',null,null,null],['atoll',null,'palms','atoll'],['butte','palms','butte','palms'],['butte',null,'butte','butte'],
 ['umbrella','palms','umbrella','butte'],['broadleaf',null,'broadleaf','broadleaf'],['conifers','broadleaf','broadleaf','waterfall'],[null,'marsh','waterfall',null],
 ['marsh','marsh',null,'marsh'],['autumn','conifers','autumn',null],['conifers','conifers','waterfall',null],[null,'conifers','waterfall',null],
 [null,'snowpine',null,'serac'],['serac','crag','serac','snowpine'],['waterfall','berg','serac','berg'],['berg',null,'stack',null]
];
function landscape(p,s,base,time,full,structures){
 let span=full?ZONE:ZONE/2,N=16*span,M=moods[time],L=air[time];
 const pad=144;
 let profiles=Array.from({length:T+pad*2},(_,i)=>{
  let u=base+i-pad,c=boundary(u,span);
  return {c,colors:grad(hillTones,c).map(a=>grade(a,time)),water:Math.min(H,round(Math.max(count(shorelines,c),185+6*(count(shorelines,c)-185)))),height:count(hills,c),winter:count(icecap,c),sand:count(desert,c),veg:count(vegetation,c)}
 });
 const at=x=>profiles[x+pad];
 // Allocate irregularly spaced scenery once per macrocell. Overscan and an
 // independent seed per feature keep every pixel identical across strip edges.
 let scenes=[];
 cells(base,N,256,116,(x,i)=>{
  let r=random(hash(s,i,591)),u=x+r(72,184);if(u<-98||u>T+98)return;
  let a=at(u),k=Math.floor(mod(u+base,N)/span),slot=Math.floor(mod(u+base,span)*4/span);
  if(full&&i%2===1&&r(0,3)>0)return;
  let t=(structures?distantMixes:naturalDistance)[k][slot];
  const falls=t==='waterfall';
  if(falls)t=({6:'braid',7:'steps',10:'ravine',11:'braid',14:'ravine'})[k]||'waterfall';
  if(t==='stack')t=k===0?'cape':'stacks';
  if(!t&&(k===0||k===15)&&slot===1)t='reef';
  if(!t&&k===0&&slot===3)t='stack';
  
  if(!t)return;
  let water=['cape','reef','stacks','isle','stack','marsh','harbour','atoll','cutter','schooner','berg'].includes(t);
  if(t==='atoll'&&a.water>150){t='palms';water=false}
  if(water&&a.water>166)return;
  let layer=water?4:falls?1:['watch','keep','millstead','hamlet','ksar','waterfall','stones'].includes(t)?1:0;
  if(k===6||k===9||k===10)layer=2;
  scenes.push({u,t,seed:hash(s,i,111),layer,k})
 });
 // Four receding slopes, separated by atmospheric bands. Distinct silhouettes
 // and less contrast in the back rows leave space for taller foreground trees.
 for(let layer=0;layer<4;layer++){
  let S=s+layer*311;
  const ground=new Int16Array(profiles.length);
  for(let i=0;i<ground.length;i++){
   let x=i-pad,u=x+base,a=at(x),des=a.sand;
   let h=field(S,u,128,N)*.29+field(S+1,u,64,N)*.19+field(S+7,u,16,N)*.051*(1-des)+field(S+3,u,4,N)*.02*(1-des);
   let y=117+layer*19-a.height*(.45+h)*(1-layer*.12);
   if(des>0){
    let duneY=88+layer*24+15*Math.sin(u/72+layer*3.55)+field(S,u,128,N)*14+field(S+14,u,32,N)*1.1;
    y=lerp(y,duneY,des)
   }
   if([2,3,4].includes(a.c.index)){
    let z=clamp(1-Math.abs(mod(u,N)/span-3.5)*1.45,0,1),mesa=clamp((field(S+8,u,64,N)+.13)*10,0,1);
    y-=z*(layer<2?44:21)*mesa;
    if(z>.29&&mesa>.2)y=lerp(y,round(y/4)*4,z*.8)
   }
   if(a.winter>.15)y+=a.winter*(field(S+11,u,16,N)*6+field(S+16,u,4,N)*1.5);
   ground[i]=round(y)
  }
  const floor=x=>ground[x+pad];
  for(let x=0;x<T;x++){
   let a=at(x),u=base+x,v=floor(x),finish=Math.min(H,a.water);
   if(v>=finish)continue;
   let d=(floor(x+13)-floor(x-13))*.095,B=a.colors;
   let q=clamp(.14*layer-.09*d+.18,0,1),shade=mix(B[1],B[2],q);
   let fog=[.52,.34,.17,.045][layer],bank=field(S+47,u,32,N);
   let band=field(S+26,u,64,N)*6+field(S+34,u,16,N)*1.5;
   let fieldY=round(v+8+band),crop=structures&&[4,5,9,11,12].includes(a.c.index)&&layer>0;
   for(let y=v;y<finish;y++){
    let steps=field(S+(y>>1),u,8,N)*.11+field(S+y,u,2,N)*.06;
    let depth=clamp((y-v)*.014+steps+.06,0,.63);
    let c=mix(shade,B[0],Math.floor(depth*9)/9);
    if(crop){
     let curve=mod(y+round(band*1.9+(y-v)*bank*.25),17),terrace=mod(u+round(1.6*(y-v)+band),89);
     if(curve<5&&terrace<63)c=mix(c,B[2],.18);
     if(curve===5&&terrace<63)c=mix(c,B[0],.20);
     if(y===fieldY&&bank>-.5)c=mix(c,B[2],.37);
     if(layer>1&&a.c.index===5){
      let hedge=x=>field(S+123,x,128,N)*5+field(S+124,x,32,N)*2;
      let seam=mod(y-round(hedge(u)),20);
      if(seam<2&&field(S+45,u,64,N)>.05)c=mix(c,B[0],.44);
      if(seam===2)c=mix(c,B[2],.35)
     }
    }
    if(a.sand>.02){
     let crest=Math.sin((u+1.24*(y-v))/72+layer*3.55+1.47)+field(S+1,u,128,N)*.30;
     let light=clamp(.18+d*.13+(crest>.02?.54:0)+field(S+12,u+y,32,N)*.13,0,1);
     let c2=mix(B[1],B[0],Math.floor(light*11)/14);
     if(crest<=.02)c2=mix(c2,B[2],.67-clamp(Math.floor((y-v)*.16)*.072,0,.50));
     if(y-v<2)c2=B[2];
     if(a.c.index===3){
      let stratum=mod(y+round(band*.35),9);
      if(stratum<2)c2=mix(c2,B[0],.23);
      if(stratum===2)c2=mix(c2,B[2],.14);
      if(d<-.9)c2=mix(c2,B[2],.28)
     }else if(y-v>5&&mod(y+round(band),6)===0&&field(S+y,u,32,N)>.22)c2=mix(c2,B[2],.13);
     c=mix(c,c2,a.sand)
    }
    if(a.winter>.23){
     let k=field(S+12,u+Math.floor(y*.85),8,N),j=mod(y+round(band),13);
     if(k>.44&&j<7)c=mix(c,L.ice[2],.27*a.winter);
     if(j<2&&k>-.42)c=mix(c,L.ice[7],.28*a.winter)
    }
    if(y===v)c=mix(c,B[2],.58);
    p.dot(x,y,mix(c,M.fog[0],fog))
   }
  }
  for(let b of scenes)if(b.layer===layer){
   let u=b.u,v=Math.min(floor(u)+6,at(u).water-2);
   if(['palms','stones','broadleaf','umbrella','snowpine','conifers','autumn'].includes(b.t))v=Math.min(at(u).water-3,Math.max(floor(u-30),floor(u),floor(u+30))+3);
   if((b.t==='waterfall'||natureSpec[b.t]?.base==='cascade')&&b.k===14)continue;
   // A small spur carries the buildings on broken ground.
   vignette(p,b.t,b.seed,u,v,time,M.fog[0],[.4,.24,.18,.1][layer],floor,false)
  }
  cells(base,N,32,42,(x,i)=>{
   let r=random(hash(S,i,472)),patch=field(S+77,base+x,64,N);
   for(let j=0;j<6;j++){
    let u=x+r(0,31);if(u< -32||u>T+32)continue;
    let a=at(u),v=floor(u)+1,B=a.colors,k=a.c.index;
    let density=a.veg*(.94+patch*.72),d=1;
    for(let b of scenes)if(Math.abs(u-b.u)<distantSize[b.t][0]*.41&&layer>=b.layer)d=.14;
    if(v>a.water-1||v>192||r(1,100)>density*92*d)continue;
    let height=r(4,8)+round(a.veg*(5+layer*8)*r(42,115)/100);
    let kind=k===9?'autumn':k===4?'umbrella':k===8?'marsh':k===6||k===5?'broadleaf':k===14?'snowpine':'conifers';
    if(k===1||k===2||k===3||k===13)continue;
    if(k===4)height+=3;
    let col=kind==='autumn'?L.clay:kind==='snowpine'?L.ice:L.leaf;
    let tint=col.map((c,q)=>mix(mix(c,B[clamp(q-1,0,2)],.28),M.fog[0],[.49,.31,.19,.06][layer]));
    if(height>8){
     let shade=mix(tint[0],B[1],.51);
     p.oval(u+3,v,Math.floor(height*.49),1,shade)
    }
    const seed=r(1,1e7),depth=root.ScryptureDepth,choices=depth?.pool(k,true);
    if(choices?.length){
     depth.draw(p,choices[seed%choices.length],layer<2?2:1,u,v+1,height+layer*3,seed,c=>grade(c,time),mix,M.fog[0],B[1],[.52,.37,.22,.10][layer]);
    }else ridgeTree(p,u,v,height,tint,seed,kind)
   }
  })
  // Biome-specific low clusters fill the spaces between tree silhouettes and
  // give even arid and glacial slopes a textured, receding scale.
  const depth=root.ScryptureDepth;
  if(depth)cells(base,N,32,64,(x,i)=>{
   const r=random(hash(S,i,8831));
   for(let j=0;j<(layer<2?2:4);j++){
    const u=x+r(0,31);if(u<-48||u>=T+48)continue;
    const a=at(u),k=a.c.index,choices=depth.pool(k,false);
    if(!choices.length||k===0||k===15)continue;
    const v=floor(u)+r(3,layer<2?8:12);
    if(v>=a.water-2||v>=192)continue;
    if(scenes.some(b=>b.layer===layer&&Math.abs(b.u-u)<36))continue;
    const patch=field(S+899,u+base,64,N);
    if(r(0,99)>[52,68,80,88][layer]+patch*25)continue;
    const seed=hash(S,i,j+5671);
    const h=r(3+layer*2,7+layer*4);
    depth.draw(p,choices[seed%choices.length],layer<2?2:1,u,v,h,seed,c=>grade(c,time),mix,M.fog[0],a.colors[1],[.52,.36,.20,.09][layer]);
   }
  });
 }
 for(let x=0;x<T;x++){
  let a=at(x),v=a.water;if(v>=H)continue;
  let ocean=clamp((146-v)/27,0,1),K=M.lake.map((c,j)=>mix(c,L.sea[j],ocean*.95));
  if(a.winter>.05)K=K.map(c=>mix(c,grade(0x89d2ff,time),a.winter*.27));
  let u=base+x;
  for(let y=v;y<H;y++){
   let d=y-v,n=field(s+y,u,16,N)+field(s+y*7,u,4,N)*.47;
   let k=clamp(round(1.72+n*(.72+.7*Math.min(1,d/42))+Math.min(1,d/60)*ocean),0,5),c=K[k],ref=p.get(x,v-1-Math.floor(d*.59));
   if(d<32&&ref)c=mix(c,ref,.56-d*.015);
   if(d===0)c=K[5];
   if(d>3&&d<27&&n>.81)c=mix(c,K[5],.39);
   if(ocean>.4&&y>161){
    let z=mod(y+round(field(s+3,u,32,N)*3+field(s+5,u,8,N)*1.2+field(s+44,u,128,N)*4),14);
    if(z===0&&n>.05)c=K[6];else if(z<=3)c=K[4]
   }
   p.dot(x,y,c)
  }
 }
 for(let b of scenes){
  let v=at(b.u).water;
  if(b.layer!==4&&!((b.t==='waterfall'||natureSpec[b.t]?.base==='cascade')&&b.k===14))continue;
  let boat=b.t==='cutter'||b.t==='schooner';
  let y=v+(boat?11+(b.seed%17):b.t==='berg'?6:1);
  vignette(p,b.t,b.seed,b.u,y,time,M.fog[0],boat?.08:.17,null,true)
 }
 // Sparse rock islets and ice floes sit on the distant sea plane.
 if(root.ScryptureDepth)cells(base,N,256,70,(x,i)=>{
  const r=random(hash(s,i,1983)),u=x+r(36,220);
  if(u<-52||u>=T+52)return;
  const a=at(u),k=a.c.index;
  if(![0,14,15].includes(k)||a.water>158||scenes.some(b=>Math.abs(b.u-u)<85))return;
  const id=r.pick(k===0?['skerry','breaker']:['skerry','ice','slab','breaker']);
  root.ScryptureDepth.draw(p,id,2,u,a.water+r(5,22),r(8,15),hash(s,i,46),c=>grade(c,time),mix,M.fog[0],L.sea[2],.28);
 });
 stillWater(p,s,base,span,N,time,at)
}
const groundRamps={
 pier:'183663 14577b 137f99 269bac 5bc2c9 93e6de c6f8e9 fdfdda',
 sand:'79444c ae6050 c68957 dea869 efbf71 f2d48a ffe2a4 fff4c7',
 dune:'913c32 b5572d d06e30 e0903e f8b44e fac867 fddc8a fff0b7',
 red:'552540 843533 9f3f2b bd542c db7737 eb9d54 f7ba6e ffdf94',
 dry:'502f39 774635 965d32 b47c31 d19934 e5b549 f8cd64 fde69c',
 green:'152e38 254532 427336 629237 9bb832 ced343 ead95c fff39a',
 wood:'162033 163234 235039 427034 6e8f36 99af3b dcce60 f5e088',
 fen:'182b3b 234044 2e5a4e 417457 76a053 a3b854 d1d669 f5ed95',
 rust:'451c39 682939 8d3731 b95222 d47a23 eda734 fcd056 ffed8b',
 heath:'22263b 403448 5d4259 755167 8e6070 b99280 d7ad80 f6cea1',
 earth:'342842 573b4f 744945 925b46 b37444 cc9252 dcaf65 f1d399',
 ice:'204875 3b6291 658dba 85add8 a5cbe9 c0e2f7 e4f7ff ffffff',
 snow:'243a60 435a84 587ba7 819fc9 9bbce2 b7d6f5 d7edfc f9feff'
};
const soils=biomes.map(z=>pal(groundRamps[z.soil]));
const trail=biomes.map(z=>pal(['ice','snow'].includes(z.soil)?'27365e 3f5180 5774a3 7e97bf 9ebcdd bcd9f4 e9f5ff ffffff':['dune','sand','red'].includes(z.soil)?'623037 95412d b85c2b cf803c e69c51 f5b960 ffd684 ffeeaa':'451f34 673039 8b4234 b05b37 d27b3b f09e4b ffc565 ffde84'));
function path(p,s,base){
 const wet=[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],grass=[0,.09,.05,.03,.75,1,1,1,1,.87,.75,.86,.52,0,.04,0];
 let span=ZONE,profiles=Array.from({length:T+136},(_,i)=>{
  let x=base+i-68,c=boundary(x+field(s,x,64,W)*24,span);
  return {c,G:grad(soils,c),D:grad(trail,c),grass:count(grass,c),board:count(wet,c)}
 });
 let at=x=>profiles[x+68];
 for(let x=0;x<T;x++){
  let u=base+x,{G,D,board,c}=at(x),v=round(184+field(s,u,64,W)*4+field(s,u,8,W)*1.5);
  for(let y=v;y<H;y++){
   let n=field(s+y,u,16,W)+.5*field(s+(y>>1),u,4,W)+field(s,u,32,W)*.5;
   let q=Math.floor(3.72+n*1.02+Math.sin(y*.4)*.44);
   if(board>.56){if((y+round(field(s,u,16,W)*2))%8===0&&n>-.32)q=7}
   if((c.index===2||c.index===13)&&y%4===0&&n>.86)q+=2;
   p.dot(x,y,G[clamp(q+(y>229?-1:0),0,7)])
  }
  p.rect(x,v,1,1,G[5]);
  for(let y=ROAD-4;y<ROAD+20;y++){
   let n=field(s+(y>>1),u,16,W)+field(s+y,u,8,W)*.65+field(s+y,u,2,W)*.36;
   let d=Math.min(y-ROAD,ROAD+16-y);
   if(d<0&&d+n*2.5<0)continue;
   let q=4+Math.floor(n*.9+Math.sin(y*1.7)*.35+Math.min(0,d*.6-1));
   p.dot(x,y,D[clamp(q,0,6)])
  }
 }
 cells(base,W,32,32,(x,i)=>{
  let r=random(hash(s,i,202)),{G,D,grass,board}=at(x);
  if(board>.57)return;
  for(let j=0;j<46*grass;j++){
   let a=x+r(0,31),v=r.pick([r(192,204),r(206,210),r(233,241)]),h=r(1,5),q=r(1,5);
   p.line(a,v,a+r(-3,3),v-h,G[q]);p.line(a+1,v,a+r(-1,3),v-r(1,h),G[q+1])
  }
  for(let j=0;j<17;j++){
   let a=x+r(0,31),v=r(212,226),w=r(1,6),q=r(2,5);
   p.rect(a,v,w,1,D[q]);if(!(j%4))p.rect(a-1,v-1,w-1,1,D[q+1])
  }
  if(r(0,1)){
   let a=x+r(0,31),v=r(214,226);p.rect(a-1,v,7,1,D[1]);p.rect(a,v-1,5,1,D[3]);p.rect(a+1,v-2,3,1,D[6])
  }
 });
 cells(base,W,16,16,(x,i)=>{
  let {board}=at(x);if(board<.52)return;
  let r=random(hash(s,i,221)),q=r(3,4);
  p.rect(x,202,16,31,bark[0]);p.rect(x,203,15,25,bark[q]);p.rect(x+1,203,1,24,bark[5]);p.rect(x,203,15,2,bark[5]);p.rect(x,227,15,2,bark[2]);p.rect(x,230,16,1,bark[4]);
  for(let j=0;j<6;j++)p.rect(x+r(3,14),r(205,219),1,r(2,8),bark[r(2,5)]);
  for(let y of [206,224])for(let u of [3,11]){p.rect(x+u,y,2,2,bark[1]);p.dot(x+u,y,stone[5])}
  if(i%4===0){p.rect(x+1,232,9,8,bark[1]);p.rect(x+2,232,3,8,bark[3])}
 })
}
// The level travel corridor is implicit in this view. The land falls away
// towards open water instead of leaving a cropped boardwalk or an orange path.
function unbuiltGround(p,s,base){
 const lush=[0,.13,.02,.035,.66,1,.87,.87,.96,.80,.73,.66,.58,0,.04,0];
 // At the two coastlines the surf runs up into sand or snow. Leave the
 // open ocean transparent to reveal the existing animated parallax water.
 function profile(x){
  let u=mod(base+x,W),c=boundary(u+field(s,u,64,W)*24,ZONE);
  let inland=Math.min(u-ZONE,15*ZONE-u),z=round(184+field(s,u,64,W)*4+field(s,u,8,W)*1.5);
  let depth=Math.max(0,-inland-14),beach=depth/196;
  let v=z+round(beach*beach*72),green=count(lush,c);
  let G=grad(soils,c);
  if(inland<255){
   let edge=soils[u<W/2?1:14];
   G=G.map((a,j)=>mix(a,edge[j],clamp((230-inland)/230,0,1)))
  }
  return {u,v,G,green,depth}
 }
 const profiles=Array.from({length:T+96},(_,i)=>profile(i-48)),at=x=>profiles[x+48];
 for(let x=0;x<T;x++){
  let {u,v,G,depth}=at(x);if(v>=H+7)continue;
  for(let y=v;y<H;y++){
   let slope=field(s+18,u,32,W)*3+field(s+19,u,8,W);
   let patch=Math.floor((y+slope)/5);
   let n=field(s+patch,u,32,W)*.83+field(s+y,u,8,W)*.55+field(s+53,u,128,W)*.35;
   let stripe=field(s+(y>>1),u,4,W);
   let q=Math.floor(3.92+n+stripe*.44+Math.sin((y+slope)*.51)*.28-(y-v)*.021);
   if(y===v)q=5;
   if(depth>12&&y-v<5)q-=1;
   p.dot(x,y,G[clamp(q,0,6)])
  }
  if(depth>5){
   let swell=round(1.4*field(s+81,u,4,W)+field(s+84,u,16,W)*2);
   p.rect(x,v-3+swell,1,5,0x86cecf);p.rect(x,v-1+swell,1,2,0xfff3cf);
   if(depth>30&&field(s+91,u,8,W)>.1)p.rect(x,v-6+swell,1,2,0xd9f0d9)
  }
 }
 cells(base,W,32,32,(x,i)=>{
  let r=random(hash(s,i,991)),{green}=at(x);
  for(let j=0;j<46*green;j++){
   let a=x+r(0,31),{G,v}=at(a),y=r.pick([r(193,207),r(203,213),r(232,243)]),h=r(1,5),q=r(1,5);
   if(y<v+6)continue;
   p.line(a,y,a+r(-3,3),y-h,G[q]);p.line(a+1,y,a+r(-1,3),y-r(1,h),G[q+1])
  }
  for(let j=0;j<11;j++){
   let a=x+r(0,31),{G,v}=at(a),y=r(194,239);
   if(y<v+6)continue;
   let w=r(1,6),q=r(1,4);p.rect(a,y,w,1,G[q]);if(j%4===0)p.rect(a+1,y-1,w-1,1,G[q+1])
  }
 })
}


function foreground(p,data,base,time){
 if(globalThis.VALE_GROUND_ONLY)data={...data,objects:[]};   // (the pen's own sprites stand on it: only the ground and the path are wanted)
 (data.structures?path:unbuiltGround)(p,key(data.seed),base);
 let local=[];
 for(let obj of data.objects){
  let x=mod(obj.x-base+W/2,W)-W/2;if(x<-128||x>=T+128)continue;
  local.push([x,obj]);
  if(obj.z>=6||obj.z===0||obj.type==='skerry'||obj.type==='breaker')continue;
  if(['mooring','buoy','beachsign','fishrack'].includes(obj.type))continue;
  let y=obj.y-3,w=houses.includes(obj.type)||newSites.includes(obj.type)?49:trees.includes(obj.type)||newTrees.includes(obj.type)?26:14;
  p.oval(x+5,y,w,3,0x293134);p.oval(x,y,w-4,2,0x241a32)
 }
 for(let [x,o] of local){
  let img=sprite(o.form||o.type,o.seed,'full',o.color);
  p.paste(img,x-(img.w>>1),o.y-img.h+1)
 }
 if(!time||time===2){
  // A low, stepped pool of light on the path and nearby foliage.
  let power=new Uint8Array(T*H);
  for(let [x,o] of local){
   if(!houses.includes(o.type)&&!['snowhut','tent','igloo','pavilion','lighthouse'].includes(o.type)&&o.type!=='lamp')continue;
   let rune=o.type==='rune',post=o.type==='lamp',cx=x+(post?16:0),cy=o.y-(post?42:23),extent=post?28:rune?24:44;
   for(let u=Math.max(0,cx-extent);u<Math.min(T,cx+extent);u++){
    for(let v=cy-extent;v<Math.min(H,cy+extent+18);v++){
     let dx=(u-cx)/extent,dy=(v-cy)/extent,k=u+v*T;
     let q=Math.max(0,Math.floor(4.5-4.5*(dx*dx+dy*dy)),Math.floor(5-5*(dx*dx+((v-212)/10)**2)));
     if(q>0&&q>power[k])power[k]=q+(rune?8:0)
    }
   }
  }
  for(let k=0;k<p.buf.length;k++)if(p.buf[k]){
   let c=p.buf[k],q=power[k],v=time?tone(c,time):c;
   if(q&&!glow.has(c)&&c!==0x6ffde1)v=mix(v,q>7?0x38c1b6:0xff9235,(q%8)*(time?.074:.025));
   p.buf[k]=v
  }
 }
}
// Fixed-size LRU cache. Each strip has a whole-pixel offset, including on reversal.
const planes=[sky,ranges,landscape,foreground],ratios=[8,4,2,1];
function create(seed='Bracken',time=0,factory){
 const original=plan(seed),s=key(seed),cache=new Map();
 let data=original,wild=null,count=0,distanceOnly=false;
 function setStructures(show){
  if(data.structures===Boolean(show))return;
  data=show?original:(wild??=naturalLayout(original));
  // Sky and mountains are identical. Discard all changed terrain and object
  // strips, both parallax and panorama, without growing the cache.
  for(const id of cache.keys())if(id%4000>=2000)cache.delete(id)
 }
 const make=factory||((w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c});
 function chunk(i,n,full=false){
  let locked=full&&(i===1||i===2);
  n=mod(n,W/T/(locked?1:ratios[i]));let id=i*1000+n+(locked?4000:0);
  if(cache.has(id)){let out=cache.get(id);cache.delete(id);cache.set(id,out);return out}
  let p=new Pixels(T,H);
  if(i===3)foreground(p,data,n*T,time);else planes[i](p,s,n*T,time,full,data.structures);
  let out=p.canvas(make,i===3&&time===1?time:0);
  cache.set(id,out);count++;
  if(cache.size>64)cache.delete(cache.keys().next().value);
  return out
 }
 function draw(ctx,origin,frame=0,width=ctx.canvas.width,flatExport=false){
  ctx.imageSmoothingEnabled=false;origin=Math.floor(mod(origin,W));
  for(let i=0;i<(distanceOnly?3:4);i++){
   let z=flatExport?origin:mod(Math.floor((origin+width*.5)/ratios[i]-width*.5),W/ratios[i]),a=Math.floor(z/T);
   for(let x=-(z%T);x<width;x+=T)ctx.drawImage(chunk(i,a++,flatExport),x,0);
   if(i===1){
    // A small flock with a shared flight path. The wing hinge never moves vertically.
    let phase=Math.floor(frame/4),offset=Math.floor(frame*.48);
    ctx.fillStyle=time===2?'#96abe4':'#373052';
    for(let k=0;k<5;k++){
     let x=mod(168+offset-z-Math.abs(k-2)*11,1024)-4,y=38+(k-2)*4+round(3*Math.sin((offset+22)/33)),d=[-2,-1,0,1,0,-1][mod(phase+k,6)];
     for(;x<width;x+=1024){ctx.fillRect(x-1,y,3,1);for(let sign of [-1,1]){ctx.fillRect(x+sign*2,y+Math.sign(d),1,1);ctx.fillRect(x+sign*3,y+d,1,1)}}
    }
   }
   if(i===2){
    // Reflected highlights stay under the sky disc even though the water scrolls faster.
    let skyX=flatExport?origin:mod(Math.floor((origin+width*.5)/8-width*.5),W/8);
    for(let a=Math.floor((skyX-60)/1024);a<=Math.floor((skyX+width+60)/1024);a++){
     let n=mod(a,4),r=random(hash(s,n,381)),sun=a*1024+(n?r(190,820):326)-skyX;
     if(sun<-60||sun>=width+60)continue;
     let M=moods[time],level=waterLine(z+sun,flatExport?ZONE:ZONE/2);
     if(level>165)continue;
     let y0=Math.max(level+4,118);
     for(let j=0;j<186-y0;j++){
      let q=random(hash(s,j,Math.floor(frame/6)%12)),t=j*.43+4;
      ctx.fillStyle='#'+M.lake[j%4===0?5:4].toString(16).padStart(6,'0');
      ctx.fillRect(sun-round(t)-q(1,8),y0+j,round(t*2)+q(4,16),1);
      ctx.fillStyle='#'+M.lake[j%3===1?5:6].toString(16).padStart(6,'0');
      ctx.fillRect(sun+q(-9,6),y0+j,q(4,Math.floor(t+6)),1)
     }
    }
   }
   if(i===2&&frame){
    ctx.fillStyle=time===2?'#91c5f3':'#ffdf94';
    for(let j=-256;j<width+256;j+=256){
     let r=random(hash(s,mod((z>>8)+(j>>8),64),912));
     for(let h=0;h<24;h++){
      let u=j-(z%256)+r(0,255),v=r(149,178),a=mod(frame+r(0,71),72);
      if(a<=12&&v>waterLine(u+z,flatExport?ZONE:ZONE/2))ctx.fillRect(u,v,1+Math.floor((6-Math.abs(a-6))*.7),1)
     }
    }
   }
  }
 }
 function prepare(origin,width,dir){
  for(let i=distanceOnly?2:3;i>=0;i--){
   let n=Math.floor((Math.floor((mod(origin,W)+width*.5)/ratios[i]-width*.5)+(dir>0?width-1:0))/T)+dir;
   let id=i*1000+mod(n,W/T/ratios[i]);
   if(!cache.has(id)){chunk(i,n);return true}
  }
  return false
 }
 return {get data(){return data},setStructures,get structures(){return data.structures},draw,chunk,prepare,setDistanceOnly(value){distanceOnly=Boolean(value)},get distanceOnly(){return distanceOnly},get cacheSize(){return cache.size},get built(){return count},get time(){return time},setTime(t){if(t!==time){time=t;cache.clear()}}}
}

// V2.4. Forms and species have stable IDs, independent of the placement RNG.
// The older base recipes remain callable so existing scenes still match.
const natureSpec={},families={};
function forms(base,group,w,h,labels){
 families[base]=Object.keys(labels);
 for(let [form,name] of Object.entries(labels)){
  natureSpec[form]={form,name,base,group,w,h,variant:families[base].indexOf(form)};
  if(group==='distance')distantSize[form]=[w,h]
 }
}
forms('grass','meadow',76,44,{mat:'Creeping bent',tufted:'Tufted hairgrass',foxtail:'Meadow foxtail',windgrass:'Windswept grass'});
forms('drygrass','meadow',76,44,{stubble:'Parched tussock',oats:'Wild oats',fescue:'Golden fescue',plume:'Silver plume grass'});
forms('fern','meadow',68,52,{fiddle:'Fiddleheads',hart:'Hart’s tongue fern',bracken:'Arching bracken',shield:'Shield fern'});
forms('flowers','meadow',78,44,{daisy:'Oxeye daisies',poppy:'Field poppies',bluebell:'Bluebells',clover:'White clover',buttercup:'Buttercups'});
forms('birch','woodland',144,166,{birchYoung:'Young birch',birchCrown:'Silver birch',birchOld:'Twin birch',birchLean:'Bending birch',birchBroken:'Storm birch'});
forms('oak','woodland',212,174,{oakYoung:'Young oak',oakCrown:'Meadow oak',oakOld:'Ancient hollow oak',oakLean:'Wind-shaped oak',oakBroken:'Lightning oak'});
forms('fir','woodland',140,186,{firYoung:'Young fir',firCrown:'Mountain silver fir',firOld:'Old growth fir',firLean:'Leaning fir',firBroken:'Broken fir'});
forms('snowfir','woodland',140,186,{firFrost:'Snowy young fir',firMantle:'Snow-laden fir',firWinter:'Winter veteran fir',firGale:'Windswept snow fir',firSnag:'Broken snow fir'});
forms('ice','winter',96,98,{needle:'Glacial needle',slab:'Split ice slab',fissure:'Blue crevasse',spindrift:'Wind-scoured ice'});
forms('snowdrift','winter',76,36,{cornice:'Wind lip',swell:'Snow pillow',taildrift:'Trailing drift',ripple:'Snow ripples'});
forms('driftwood','shore',88,54,{trunk:'Bleached log',tangle:'Uprooted driftwood',antler:'Forked driftwood',stump:'Exposed roots'});
forms('reeds','shore',62,58,{reedhead:'Greater reedmace',reedlean:'Bending reedmace',reedburst:'Burst reedmace'});
forms('reedbloom','shore',64,56,{iris:'Yellow flag iris',irisbud:'Flag iris buds',marigold:'Marsh marigold'});
forms('rush','shore',60,40,{sedge:'Shore sedge',softrush:'Soft rush',marram:'Marram grass'});
forms('lily','shore',80,34,{pad:'Notched lily pads',bud:'Water-lily buds',lily:'White water-lily'});
forms('agave','desert',84,60,{agaveLow:'Low agave',agaveBlue:'Blue agave',agaveBloom:'Flowering agave',yucca:'Narrow-leaf yucca'});
forms('cactus','desert',90,108,{sentinel:'Column cactus',arm:'One-armed saguaro',fork:'Candelabra cactus',pear:'Prickly pear',barrel:'Barrel cacti'});
forms('outcrop','desert',158,136,{blade:'Leaning sandstone fin',mushroomRock:'Caprock hoodoo',shelf:'Broken sandstone shelf',twins:'Twin pinnacles'});
forms('coast','distance',178,68,{cape:'Pine headland',reef:'Tidal reef',stacks:'Sea stacks'});
forms('cascade','distance',174,86,{braid:'Split cascade',ravine:'Ravine falls',steps:'Terraced falls'});
const herbGreen=pal('14303b 1a4b42 307043 5c9838 9ec945 d5e966 f5f7ac'),
 meadowGold=pal('482939 79402e b86b36 d88f38 eebc52 f7df87 fff5ba'),
 waterGreen=pal('122e43 145052 1d715c 329264 72ba61 b7dd76 eef8ae'),
 driftBark=pal('252037 463445 665064 97736e be946f ddb87c f9dfa6'),
 blueIce=pal('172f61 275387 397bb4 4d9cd0 74c5e5 a4e9ef d5faf8 fffef1'),
 duneRock=pal('522539 803536 9d4936 c15d35 df813f f3a74d fbd079 ffeeac');
function natureSprite(t,s,part,color){
 const d=natureSpec[t],p=new Pixels(d.w,d.h),r=random(s),x=p.w>>1,y=p.h-3;
 if(d.group==='woodland')return wildTree(d,s,part,color);
 if(d.group==='distance')return wildDistance(p,d,r,color<0?1:color);
 if(d.group==='meadow')botany(p,d,r,x,y);
 if(d.group==='winter')iceField(p,d,r,x,y);
 if(d.group==='shore')shorePlant(p,d,r,x,y);
 if(d.group==='desert')desertPlant(p,d,r,x,y);
 return p
}
// Variable-width blades follow an arc. The light edge follows the upper left.
function blade(p,x,y,dx,h,bend,w,L,q=3){
 let n=Math.max(5,Math.ceil(Math.abs(dx)*2+Math.abs(h)+Math.abs(bend)*4));
 for(let j=0;j<=n;j++){
  let a=j/n,u=x+dx*(a*.38+a*a*.62),v=y-a*h-bend*4*a*(1-a),b=Math.max(0,round(w*Math.pow(1-a,.57)));
  p.rect(u-b,v,b*2+1,1,L[clamp(q-2+round(a),0,5)]);
  p.rect(u-b,v,b+1,1,L[clamp(q+round(a),0,6)]);
  if(b&&a>.24)p.dot(u-b,v,L[Math.min(6,q+2)])
 }
}
function blossom(p,x,y,C,kind){
 let [shadow,mid,hi]=C;
 if(kind==='daisy'||kind==='buttercup'||kind==='poppy'){
  let pop=kind==='poppy',w=pop?3:2;
  p.oval(x,y,w+1,2,shadow);
  for(let [u,v] of [[0,-2],[2,-1],[2,1],[-2,1],[-2,-1],[0,2]]){
   p.rect(x+u-1,y+v-1,pop?4:2,pop?3:2,v>0?mid:hi)
  }
  p.rect(x-1,y-1,3,2,pop?0x442039:0xec9123);p.rect(x-1,y-1,2,1,pop?0x742346:0xffed74)
 }else{
  p.oval(x,y,2,2,shadow);p.rect(x-2,y-1,4,2,mid);p.rect(x-1,y-2,2,2,hi)
 }
}
function botany(p,d,r,x,y){
 let {variant:k,base,form:t}=d,arid=base==='drygrass',L=arid?meadowGold:herbGreen;
 function grass(u,v,w,h,n,bias=0){
  for(let i=0;i<n;i++){
   let z=r(-w,w),a=u+round(z*.56),b=v-r(0,2);
   let len=Math.max(3,round(r(4,h)*(1-.34*Math.abs(z)/w)));
   blade(p,a,b,round(z*.55)+r(-3,3)+bias,len,r(-1,3),r(0,1),L,r(1,4))
  }
 }
 if(base==='grass'||arid){
  let h=[7,16,14,13][k],bias=k===3?5:r(-3,2);
  for(let j=-1;j<=1;j++)grass(x+j*(k?8:14),y-r(0,2),9,j?h-2:h+2,k===0?9:13,bias);
  if(k===0)return;
  let n=[0,4,6,3][k];
  for(let i=0;i<n;i++){
   let a=x+r(-11,10),u=a+r(-6,6)+bias,v=y-r(12,k===3?23:arid?29:24);
   p.line(a,y,u,v,L[3]);p.line(a+1,y-2,u+1,v+2,L[2]);
   if(t==='oats'||t==='tufted'){
    for(let j=0;j<4;j++){let g=(j%2?1:-1)*r(2,5),b=v+j*2;p.line(u,b+2,u+g,b-2,L[4]);p.rect(u+g-1,b-2,2,4,L[4]);p.dot(u+g-1,b-2,L[6])}
   }else if(t==='plume'||t==='windgrass'){
    for(let j=0;j<8;j++){let b=u+Math.floor(j*.8);p.line(b,v-j,b+r(2,5),v-j-2,L[j%3?5:4]);p.line(b,v-j,b+1,v-j-3,L[6])}
   }else{
    p.line(u,v,u-2,v-7,L[2],3);p.line(u,v,u-2,v-7,L[5],2);
    for(let j=0;j<4;j++)p.rect(u-2+(j>>1),v-7+2*j,2,1,L[6])
   }
  }
  return
 }
 if(base==='fern'){
  L=k===1?waterGreen:herbGreen;
  if(k===0){
   grass(x,y,12,8,14);
   for(let j=-1;j<=1;j++){
    let u=x+9*j,v=y-(j===0?25:15)+r(-3,1);
    p.line(x+j*2,y,u,v,L[1],3);p.line(x+j*2,y,u,v,L[4]);
    const side=j===1?-1:1;
    p.oval(u+side*2,v,3,3,L[2]);p.oval(u+side*2,v-1,2,2,L[4]);
    p.rect(u+side*2,v-1,2,2,L[1]);p.dot(u+side*2,v,L[3]);
    for(let m=0;m<4;m++){
     let a=(m%2?1:-1)*side,b=v+4+m*3,c=u-round(j*m*.74);
     p.line(c,b,c+a*(m+1),b-2,L[3],2);p.dot(c+a*(m+1),b-2,L[5])
    }
   }
   return
  }
  for(let j=-3;j<=3;j++){
   let u=x+r(-4,4),dx=round(j*(k===1?6:7.3)),h=(k===2?30:35)-Math.abs(j)*r(6,9),curl=Math.abs(j)*r(2,4);
   if(k===1){blade(p,u,y,dx,h,curl,3,L,r(2,4));continue}
   let point=a=>[u+dx*a*.75+dx*.25*a*a,y-h*a-4*curl*a*(1-a)];
   let prev=point(0);
   for(let n=1;n<=15;n++){
    let a=n/15,z=point(a);p.line(...prev,...z,L[1],2);p.line(...prev,...z,L[4]);prev=z;
    if(n<3)continue;
    let v=round((k===3?6:5)*Math.sin(a*PI)**.72);
    for(let side of [-1,1]){
     let [b,c]=point(a-.024*side),d=b+side*v+dx*.12,e=c-v*.46+side*dx*.14;
     let q=clamp((side===1?1:2)+round(a*2)+r(0,1),1,5);
     p.line(b,c,d,e,L[q-1],2);p.line(b,c,d,e-1,L[q]);if(v>3)p.dot(d,e-1,L[q+1])
    }
   }
  }
  return
 }
 let C=[pal('ad87ad ffe2ce fffff1'),pal('8a1f3a e53d3f ff7252'),pal('423a93 7970e8 c19dff'),pal('b58caf ffe3d4 fffff1'),pal('e17225 ffb932 ffff75')][k];
 grass(x,y,19,10,17);
 for(let j=0;j<(k===3?8:k===2?3:5);j++){
  let u=x-19+j*(k===3?5:k===2?15:9)+r(-2,2),v=y-r(k===3?7:k===2?21:12,k===3?15:31),a=u+r(-4,4);
  p.line(a,y,u,v,L[1],2);p.line(a,y,u,v,L[4]);
  for(let z of [-1,1])blade(p,a,y-3,z*r(3,7),r(2,5),1,1,L,r(2,4));
  if(k===2){
   p.line(u,v,u+4,v-3,L[4]);p.line(u+4,v-3,u+7,v,L[3]);
   for(let i=0;i<4;i++){
    let b=u+5+(i%2?-6:2),c=v+4*i;
    p.line(u,c,b,c-1,L[4]);p.rect(b-1,c-1,4,5,C[0]);p.rect(b-1,c,3,3,C[1]);p.rect(b-2,c+3,6,1,C[2]);p.dot(b-1,c+4,C[1])
   }
  }else blossom(p,u,v,C,t)
 }
}


// Foliage is never written to the wood canvas. Both parts use the same seed,
// base pixel and dimensions. The branch paths also place the leaf clusters.
function wildTree(d,s,part,color){
 const r=random(s),wood=new Pixels(d.w,d.h),crown=new Pixels(d.w,d.h);
 const {base,variant:k}=d,birch=base==='birch',oak=base==='oak',snow=base==='snowfir',fir=snow||base==='fir';
 const B=birch?silver:bark,cx=d.w>>1,bot=d.h-4,dir=r(0,1)?1:-1;
 const L=fir?leaves[3]:leaves[color>=0?color:birch?5:0];
 function branch(x,y,u,v,a,b){
  let n=Math.max(1,round(Math.max(Math.abs(v-y),Math.abs(u-x)))),vertical=Math.abs(v-y)>=Math.abs(u-x);
  for(let j=0;j<=n;j++){
   let f=j/n,w=Math.max(1,round(a+(b-a)*f)),xx=round(x+(u-x)*f),yy=round(y+(v-y)*f);
   for(let i=0;i<w;i++){
    let pos=i-(w>>1),t=i/w;
    let q=w<3?1:i===0||i===w-1?0:t<.32?4:t<.62?3:1;
    if(birch&&q>0)q=Math.min(6,q+2);
    if(w>=7){
     if(birch){
      if((yy+Math.floor(xx*.27))%8<2&&i<w*.55)q=1;
      if(yy%13<2&&t>.55)q=2
     }else if(i>1&&i<w-1){
      let groove=mod(i+round(1.4*Math.sin(yy*.22+xx*.13)),5);
      if(groove===0)q--;
      if(groove===2&&t<.49)q++;
     }
    }
    wood.dot(xx+(vertical?pos:0),yy+(vertical?0:pos),B[q])
   }
  }
 }
 function path(pts){for(let i=1;i<pts.length;i++)branch(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1],pts[i-1][2],pts[i][2])}
 const girth=(oak?[8,18,27,17,22]:birch?[4,8,9,7,10]:[5,9,14,10,12])[k];
 for(let side of [-1,1])for(let z=0;z<3;z++){
  const len=round(girth*r(90,164)/100),foot=cx+side*len;
  path([[cx,bot-r(7,15),girth*.63],[cx+side*round(len*.38),bot-3,girth*.38],[foot,bot+r(0,1),1]])
 }
 if(fir){
  const high=[87,149,162,142,128][k]+r(-5,4),broad=[21,35,47,30,38][k];
  const xAt=f=>round(cx+dir*(k===3?31*f**1.46:k===2?6*Math.sin(f*4.9):k===4?9*f:4*f));
  let points=[];
  for(let j=0;j<=9;j++)points.push([xAt(j/9),bot-round(high*j/9),girth*(1-j/9)+(k===4?5:1)]);
  path(points);
  if(k===4)for(let q=-2;q<=2;q++)branch(xAt(1)+q,bot-high,xAt(1)+q,bot-high-r(2,9),2,1);
  const layers=[10,16,17,14,11][k];
  for(let i=layers-1;i>=0;i--){
   const f=.15+i/(layers-1)*(k===4?.66:.84),u=xAt(f),v=bot-round(high*f);
   for(let sign of [-1,1]){
    let l=round(broad*(1.13-f)*r(83,115)/100*(k===3&&sign===dir?1.15:1));
    if(k===2&&i<3)l=round(l*.47);
    let drop=round(l*.28)+r(-1,5);
    let start=v+(sign>0?2:0);
    path([[u,start,3],[u+sign*l*.56,start+drop*.67,2],[u+sign*l,start+drop-2,1]]);
    if((k===4&&sign===dir&&[2,4,6,9].includes(i))||(k===2&&i<3))continue;
    let dy=Math.min(8,l*.55);
    crown.poly([u,start-dy,u+sign*l,start+drop-2,u+sign*l*.58,start+drop,u,start+4],L[1]);
    for(let j=l;j>=0;j--){
     let t=j/l,a=u+sign*j,b=round(start-dy+(dy+drop-1)*t**.85+1.65*Math.sin(j*.30+i*.51)*t);
     let len=round((1-t)*9)+r(2,6),q=clamp((sign<0?3:2)+r(-1,1),2,4);
     crown.line(a,b,a+sign*3,b+len,L[1],2);
     crown.line(a,b,a+sign*3,b+len*.5,L[q]);
     crown.line(a,b-1,a+sign*2,b+1,L[sign<0?4:3]);
     if(j%4<2)crown.line(a,b+2,a+sign*3,b+4,L[q+1]);
     if(j%5===1)crown.line(a,b+4,a+sign*3,b+len-1,L[sign<0?4:3]);
     if(snow&&j<l-1&&!(j>5&&mod(j+i*7,21)<3)){
      let pile=round((1-t)*3)+1+(j%7<3?1:0);
      crown.rect(a,b-pile,1,pile+2,blueIce[3]);
      crown.rect(a,b-pile,1,pile,blueIce[sign<0?6:5]);crown.dot(a,b-pile,blueIce[7])
     }
    }
   }
  }
  if(k!==4){
   let u=xAt(1),y=bot-high;crown.line(u,y+4,u,y-6,L[5]);
   for(let n=0;n<7;n++)crown.rect(u-(n>>1),y-4+n,1+(n&~1),1,snow?blueIce[6]:L[n%2?4:3])
  }
 }else{
  const top=bot-(birch?[86,125,130,118,107]:[87,123,129,118,109])[k]+r(-4,4);
  const spread=(oak?[38,67,72,56,58]:[21,31,46,30,36])[k],clouds=[];
  const width=birch?(k===0?8:11):(k===0?13:18);
  function leavesAt(x,y,sz=1){
   let a=round(width*sz*r(83,115)/100),b=round(a*(birch?1.2:.67));
   clouds.push({x:clamp(round(x),a+8,d.w-a-9),y:clamp(round(y),b+5,bot-b-4),a,b})
  }
  const forks=birch&&k===2?2:1;
  for(let f=0;f<forks;f++){
   let high=bot-top-(f?17:0),joints=[];
   for(let i=0;i<=7;i++){
    let t=i/7,lean=dir*(k===3?30*t**1.4:k===2&&birch?(f?-27:19)*t:k===4?9*t:5*t);
    joints.push([round(cx+lean)+(i&&i<7?r(-4,4):0),bot-round(high*t),Math.max(2,girth*(1-t*.95))+(k===4?3:0)])
   }
   path(joints);
   if(k===4){
    let [a,b]=joints[7];path([[a,b,5],[a-5,b-10,1]]);path([[a,b,3],[a+1,b-7,1]]);
    branch(a+1,b,a+3,b-5,2,1)
   }else leavesAt(joints[7][0],joints[7][1],1.04);
   for(let j=2;j<=6;j++)for(let side of [-1,1]){
    let [a,b]=joints[j],stretch=k===3?(side===dir?1.16:.57):1;
    let span=round(spread*stretch*(1-(j-2)*.128)*r(74,104)/100/(forks===2?1.85:1));
    if(birch&&j===2&&side===dir&&k!==2)continue;
    if(k===4&&(j>=6||j>=4&&side===dir)){
     path([[a,b,girth*.35],[a+side*12,b-6,4],[a+side*18,b-r(12,19),1]]);continue
    }
    let tx=clamp(a+side*span,width+4,d.w-width-5),ty=Math.max(top+3,b-r(13,29));
    if(k===2&&oak&&j===2)ty=b-r(3,9);
    let mx=a+round((tx-a)*.47),my=b-r(2,10),q=round(girth*(.76-j*.073));
    path([[a,b,q],[mx,my,q*.74],[tx-side*4,ty+8,3],[tx,ty,1]]);
    let bx=mx+side*r(-4,8),by=Math.max(top,my-r(11,24));
    branch(mx,my,bx,by,3,1);
    leavesAt(tx,ty,k===4?.84:1);leavesAt(bx,by,.96);
    if(!birch&&j>=3)leavesAt(a+side*r(0,14),b-14,.84);
    if(birch&&j>2)leavesAt(mx,my-5,.7)
   }
  }
  if(oak&&k===2){
   wood.oval(cx-2,bot-22,6,11,B[4]);wood.oval(cx-1,bot-21,5,11,B[1]);wood.oval(cx,bot-20,4,10,B[0]);
   wood.line(cx+2,bot-12,cx+4,bot-20,B[3]);wood.rect(cx-4,bot-32,4,1,B[5])
  }
  // Cluster broad planes of colour into separate shaded leaf masses.
  clouds.sort((a,b)=>b.y-a.y);
  for(let {x,y,a,b} of clouds){
   let q=clamp(round((bot-y)/(bot-top)*2)-(x>cx+12?1:0),0,2);
   crown.oval(x,y,a,b,L[q]);
   for(let j=0;j<15;j++){
    let phase=j*2*PI/15,dx=Math.cos(phase),dy=Math.sin(phase),u=x+round(dx*a*.78),v=y+round(dy*b*.77);
    let w=r(3,Math.max(4,round(a*.45))),h=round(w*.75);
    let col=clamp(q+round(1.1-dy-dx*.72),0,5);
    crown.oval(u,v,w,h,L[col]);
    if(col>1){
     crown.oval(u-1,v-1,Math.max(1,w-2),Math.max(1,h-2),L[col+1]);
     crown.rect(u-2,v-h,3,1,L[Math.min(6,col+2)])
    }
    if(birch&&dy>.32)for(let z=0;z<2;z++){
     let m=u+r(-w,w),end=v+r(5,16);
     crown.line(m,v,m-1,end,L[q+1]);
     for(let h=v;h<end;h+=3)crown.rect(m-r(0,2),h,2,2,L[r(1,4)])
    }
   }
   for(let j=0;j<23;j++){
    let dx=r(-a+2,a-2),dy=r(-b+1,b-1);
    if(dx*dx/(a*a)+dy*dy/(b*b)>.94)continue;
    let u=x+dx,v=y+dy,z=clamp(q+round(1.35-dx/a-.9*dy/b)+r(-1,1),0,5);
    crown.oval(u,v,r(2,4),r(1,3),L[z]);crown.rect(u-2,v-2,3,1,L[z+1]);
    if(z>2)crown.rect(u-3,v-1,2,1,L[z+1])
   }
  }
 }
 if(part==='wood')return wood;
 if(part==='leaves')return crown;
 wood.paste(crown,0,0);return wood
}


// Polar forms. Sculpt the snow line from overlapping windward and leeward
// profiles, then cut a few cool facets into the shaded slope.
function iceField(p,d,r,x,y){
 const L=blueIce,k=d.variant;
 function snow(u,v,w,h,lean){
  let phase=r(1,18);
  for(let j=-w;j<=w;j++){
   let f=j/w,t=Math.abs(f-lean)/(1-(f<lean?-lean:lean));
   let z=Math.max(0,1-Math.min(1,t)**(lean<0?1.54:2.4));
   let n=round(h*z**(f<lean?.66:1.31)+Math.cos(j*.33+phase)*.64);
   let a=v-n;
   for(let i=a;i<=v;i++){
    let q=i-a<n*.3?7:6;
    let edge=round(n*.56+2*Math.sin(j*.22+phase));
    if(i-a>edge&&f>lean-.23)q=5;
    if(i>=v-1)q=4;
    if(i===a)q=7;
    p.dot(u+j,i,L[q])
   }
  }
 }
 if(d.base==='snowdrift'){
  if(!k){snow(x+2,y-1,31,r(14,21),-.38);snow(x-14,y,18,7,.21)}
  if(k===1){snow(x+13,y-1,19,10,-.21);snow(x-7,y,19,r(10,15),-.04)}
  if(k===2){snow(x,y,34,r(6,10),-.64);snow(x-22,y,12,7,-.1)}
  if(k===3)for(let j=0;j<4;j++)snow(x-23+15*j,y-r(0,1),11,r(4,9),.42);
  return
 }
 function slab(u,base,w,h,lean,notch=0){
  const tip=u+lean;
  let m=draw=>p.poly(draw,L[1]);
  let left=u-w,right=u+w,hi=base-h,l=tip-round(w*.58),a=tip+round(w*.6),z=hi+round(w*.52);
  m([left,base,l,z,tip,hi,a,hi+4,right,base]);
  p.poly([left,base,l,z,tip,hi,tip-2,hi+11,u-2,base],L[4]);
  p.poly([l,z,tip,hi,a,hi+4,tip-1,hi+12],L[7]);
  p.poly([u-2,base,tip-1,hi+12,a,hi+4,right,base],L[2]);
  p.poly([left,base,l,z,tip-1,hi+12,u-6,base],L[5]);
  p.poly([tip,hi+12,tip+2,hi+12,u+4,base],L[3]);
  for(let i=0;i<10;i++){
   let b=r(-w+2,w-2),f=r(20,72)*.01,u1=u+b+lean*f,v1=base-h*f;
   let c=p.get(u1,v1);if(!c)continue;
   let q=clamp(L.indexOf(c)+(i%3?1:-1),1,6);
   p.line(u1,v1,u1-lean*.13,v1+h*.13,L[q],i%3?1:2)
  }
  // Thin transverse bedding, internal slivers and bright shear edges.
  for(let b=0;b<4;b++){
   let v=base-round(h*(.16+b*.17)),offset=r(-3,3);
   for(let a=left;a<right;a++){
    let j=v+Math.floor((a-u)*.24)+offset;
    let q=L.indexOf(p.get(a,j));if(q>0&&q<6&&mod(a+offset,11)<8)p.dot(a,j,L[q+1])
   }
  }
  for(let j of [-1,1]){
   let m=tip+j*3,b=hi+14;
   for(let a=0;a<h*.62;a++){
    let z=round(m-a*lean/h+j*a*.065),q=L.indexOf(p.get(z,b+a));
    if(q>0&&q<6)p.dot(z,b+a,L[Math.min(6,q+2)])
   }
  }
  p.line(l,z,left+2,base-5,L[6]);p.line(tip-1,hi+12,u-3,base-2,L[6]);
  if(notch){
   let v=hi+4;
   p.poly([tip+1,v,tip+5,v,tip+3,v+notch*.4,tip+6,v+notch*.54,u,v+notch,tip+2,v+notch*.49,tip,v+notch*.4],L[0]);
   p.line(tip+4,v+notch*.52,u+1,v+notch,L[4])
  }
 }
 if(k===0){
  slab(x+15,y-2,10,r(22,39),5);slab(x-6,y,17,r(72,89),r(2,10),28);
 }else if(k===1){
  slab(x+13,y-3,25,54,3,33);slab(x-14,y,22,66,-7,47);
  slab(x+14,y,16,34,12)
 }else if(k===2){
  slab(x-23,y-1,19,38,-4,22);slab(x+19,y,23,43,5,27);
  p.poly([x-14,y-25,x-1,y-9,x+15,y-28,x+10,y,x-15,y],L[1]);
  p.line(x-11,y-24,x-1,y-8,L[5],2);p.line(x+16,y-27,x+1,y-9,L[4])
 }else{
  slab(x+13,y,22,25,9);slab(x-16,y,23,r(32,44),14,20);
  snow(x-6,y-15,19,9,-.46)
 }
 snow(x-20,y,24,r(4,9),-.35);snow(x+22,y,20,r(3,8),.19)
}
// Shores and still water. Pad shadows, notches and the waterline stay on
// integer rows. Flowers use short pixel clusters instead of single dots.
function shorePlant(p,d,r,x,y){
 const L=waterGreen,{variant:k,base}=d;
 if(base==='driftwood'){
  const B=driftBark;
  function stick(ax,ay,bx,by,w,v){
   let n=Math.max(Math.abs(bx-ax),Math.abs(by-ay),1);
   for(let j=0;j<=n;j++){
    let f=j/n,s=round(w*(1-f)+v*f),a=round(ax+(bx-ax)*f),b=round(ay+(by-ay)*f);
    for(let h=0;h<s;h++){
     let q=h===0?6:h<s*.26?5:h<s*.57?4:h===s-1?0:2;
     if(h>1&&h<s-1&&mod(h*13+Math.floor(j*.23),6)<2)q--;
     let off=h-(s>>1);p.dot(a+(Math.abs(ax-bx)<Math.abs(ay-by)?off:0),b+(Math.abs(ax-bx)>=Math.abs(ay-by)?off:0),B[q])
    }
   }
  }
  const v=y-6;
  if(k<3){
   let h=[7,12,17][k];stick(x-29,v,x+1,v-3,10,9);stick(x,v-3,x+31,v-h,9,5);
   p.oval(x-29,v,4,5,B[1]);p.oval(x-29,v,3,4,B[5]);p.oval(x-29,v+1,2,3,B[3]);p.dot(x-29,v,B[6]);
   if(k===0){
    stick(x-4,v-5,x+7,v-14,6,2);stick(x+18,v-h+1,x+29,v+1,4,1)
   }else if(k===1){
    for(let i=0;i<10;i++){
     let m=x+r(16,37),w=v-r(6,29);
     stick(x+19,v-9,m,w,4,2);stick(m,w,clamp(m+r(-11,10),x+4,x+41),w+r(-6,3),2,1)
    }
   }else{
    stick(x-4,v-4,x-13,v-21,6,3);stick(x-13,v-21,x-9,v-34,4,1);
    stick(x-12,v-20,x-25,v-25,3,1);stick(x+13,v-9,x+15,v-26,4,2);
    stick(x+26,v-15,x+38,v-14,4,2)
   }
  }else{
   stick(x,v,x-3,v-27,25,16);
   for(let j=0;j<9;j++)stick(x+r(-9,8),v-20,x+r(-10,7),v-r(28,39),4,1);
   for(let i of [-1,1])for(let j=0;j<3;j++){
    let a=x+i*r(14,23),w=v+r(-5,2);
    stick(x,v-r(5,13),a,w,9,4);stick(a,w,x+i*r(27,39),v+4,5,1)
   }
  }
  return
 }
 if(base==='lily'){
  const M=waterGreen;
  for(let j=0;j<6;j++){
   let u=13+j*10+r(-1,1),v=y-r(1,7),w=r(6,10);
   p.oval(u,v,w,3,0x17415b);p.oval(u,v-1,w,3,M[1]);p.oval(u-1,v-2,w-1,2,M[r(3,4)]);
   p.rect(u-4,v-4,5,1,M[5]);p.poly([u,v-2,u+w+1,v-1,u+w,v+2],0x17415b);
   p.rect(u-3,v+2,6,1,0x75c6cd)
  }
  if(k===1)for(let [u,v] of [[x-11,y-14],[x+14,y-18]]){
   p.line(u,y-6,u+1,v,M[3],2);p.oval(u+1,v,3,5,0xb380bb);p.oval(u,v-1,2,4,0xfce1f4);p.dot(u,v-5,0xfffbe9)
  }
  if(k===2)for(let [u,v] of [[x-12,y-7],[x+14,y-10]]){
   for(let i=-2;i<=2;i++){
    let a=u+i*4,b=v-10+Math.abs(i)*3;
    p.poly([u-3,v,a,b,u+3,v],0xc490c5);p.line(u,v-2,a,b,0xffefed,2)
   }
   p.rect(u-4,v-3,8,3,0xffb846);p.rect(u-2,v-4,4,2,0xfff38b);
   p.line(u-8,v-2,u,v+1,0xfff6fc,2);p.line(u,v+1,u+7,v-1,0xffdff0,2)
  }
  return
 }
 let reed=base==='reeds',iris=base==='reedbloom',a=base==='rush'&&k===2?meadowGold:L;
 for(let j=0;j<17;j++){
  let h=r(5,reed?30:iris?29:22),m=r(-9,9);
  blade(p,x+m,y-r(0,1),r(-15,15),h,k===0?4:0,iris?2:1,a,r(2,4))
 }
 if(base==='rush'){
  for(let j=0;j<7;j++){
   let dx=r(-15,15),h=r(15,30);
   blade(p,x,y,dx,h,k===0?6:1,0,a,4);
   if(k!==0)for(let n=0;n<3;n++)p.rect(x+dx+r(-1,2),y-h+n*2,2,2,meadowGold[k===1?2:5])
  }
 }else if(reed){
  for(let j=0;j<5;j++){
   let u=x-13+j*6,v=y-r(24,39),dx=k===1?r(5,10):r(-4,4);
   p.line(u,y,u+dx,v,L[1],2);p.line(u,y,u+dx,v,L[4]);p.line(u+dx,v,u+dx+1,v-12,driftBark[5]);
   p.line(u+dx-1,v,u+dx,v-9,driftBark[1],3);p.line(u+dx-1,v-1,u+dx,v-8,driftBark[3]);
   if(k===2)for(let i=0;i<7;i++)p.oval(u+dx+r(-2,2),v-r(0,7),1,2,driftBark[r(4,6)])
  }
 }else{
  for(let j=0;j<3;j++){
   let u=x+r(-3,2)+(j-1)*11,v=y-r(26,39);
   p.line(x+(j-1)*6,y,u,v,L[2],2);p.line(x+(j-1)*6,y,u,v,L[5]);
   if(k===2)blossom(p,u,v,pal('d46725 f7aa2c ffe967'),'buttercup');
   else if(k===1||j===2){
    p.oval(u,v-2,2,5,L[3]);p.line(u,v-6,u,v-1,0xf5ce30,2)
   }else{
    for(let i of [-1,1]){
     p.poly([u,v,u+i*4,v-6,u+i*3,v+1,u+i*9,v+4,u+i*5,v+7],0xf4991c);
     p.line(u,v,u+i*6,v+2,0xffdf24,3);p.line(u+i*5,v+1,u+i*6,v+5,0xfff568,2);
    }
    p.oval(u,v-3,2,5,0xffde39);p.line(u-1,v-6,u-1,v-2,0xfff9a2);p.rect(u-1,v+1,3,3,0xd26318)
   }
  }
 }
}


// Sandstone has continuous bedding planes across each fin. The broad shaded
// side is interrupted by small ledges and recesses at different depths.
function mesa(p,r,x,y,w,h,lean,shape,B=duneRock){
 let seed=r(0,1e7),phase=r(0,6),top=round(w*(shape==='fin'?.3:shape==='hoodoo'?.91:.67)),last=-1;
 for(let j=0;j<=h;j++){
  let a=j/h,q=y-h+j,mid=round(x+lean*(1-a)),shift=field(seed,j,8,256);
  let ledge=mod(j+phase,17),rib=mod(j+phase,7);
  let half=round(top+(w-top)*a+shift*2+(ledge<3?1:0));
  if(shape==='hoodoo'&&j>10&&a<.79)half=round(half*(.36+.31*a)+shift*3);
  if(shape==='shelf')half+=round(w*.05*Math.sin(a*11));
  if(j<3)half-=3-j;
  if(j===0)last=half;
  let l=mid-half,b=mid+half+round(shift*2),m=mid+round(half*.04+field(seed+3,j,16,256)*half*.16);
  for(let u=l;u<=b;u++){
   let z=u-l,d=b-u,f=mod(u+Math.floor((h-j)*.16),11);
   let col=u<m?4:2;
   if(z<half*.34)col++;
   if(ledge<2||rib===1)col++;
   if(ledge===3||rib===2)col--;
   if(mod(u+round(j*.16)+Math.floor(j/13)*2,17)<2&&j>5)col--;
   if(f<2&&u>m&&d>half*.4)col--;
   if(d<2)col=2;
   if(j<2||z===0||half>last+2&&z<3)col=6;
   if(shape==='hoodoo'&&j>=10&&j<15)col=1;
   p.dot(u,q,B[clamp(col,0,7)])
  }
  if((j===1||ledge===0)&&half>6)p.rect(l+1,q,half-4,1,B[7]);
  last=half
 }
}
function desertPlant(p,d,r,x,y){
 let {base,variant:k,form:t}=d;
 if(base==='outcrop'){
  const stack=(a,w,h,l,shape)=>mesa(p,r,x+a,y-2,w,h,l,shape);
  if(k===0){stack(29,24,55,8,'fin');stack(-20,32,r(92,118),32,'fin');stack(-40,16,33,9,'fin')}
  if(k===1){stack(28,22,68,-7,'hoodoo');stack(-16,32,r(91,115),-9,'hoodoo');stack(12,20,20,0,'shelf')}
  if(k===2){stack(28,33,33,0,'shelf');stack(-13,30,r(45,69),-6,'shelf');stack(-45,21,24,3,'shelf')}
  if(k===3){stack(-27,24,r(86,103),-5,'fin');stack(23,27,r(102,122),-15,'fin');stack(1,19,41,3,'shelf')}
  for(let j=0;j<11;j++)mesa(p,r,x+r(-57,57),y,r(4,12),r(3,10),0,'shelf');
  return
 }
 const L=k===1&&base==='agave'?pal('132d48 14506a 247587 47a494 86cb9d bfe3a2 fcf4bf'):pal('142937 184840 26704a 51933d 94b948 cfe068 f6ed95');
 if(base==='agave'){
  if(k===2){
   p.line(x,y,x+1,6,L[1],3);p.line(x,y-1,x+1,5,L[4]);
   for(let j=0;j<6;j++)for(let n of [-1,1]){
    let v=7+4*j,u=x+1+n*(3+round(j*1.1));p.line(x+1,v+2,u,v,L[3]);p.rect(u-1,v-3,3,4,0xe77c24);p.rect(u-1,v-3,3,2,0xffd749)
   }
  }
  for(let j=0;j<(k===3?28:15);j++){
   let dir=j%2?1:-1,f=r(4,100)*.01,dx=dir*round(f*(k===0?32:26)),v=round((1-f*.72)*r(22,42)*(k===0?.65:1));
   let a=x+r(-4,4),b=a+dx,c=y-v,w=k===3?1:r(3,6),q=r(1,3);
   p.poly([a-w,y-1,a+dx*.43-w,y-v*.41,b,c,a+dx*.54+w,y-v*.53,a+w,y],L[q-1]);
   p.poly([a-w+1,y-1,b,c,a+1,y-1],L[q+1]);p.line(a-w,y-1,b,c,L[q+2]);p.dot(b,c,L[6])
  }
  p.rect(x-5,y-1,12,2,L[1]);return
 }
 const C=pal('91294e e84052 ff8b67');
 function pad(u,v,w,h,bloom){
  p.oval(u,v,w,h,L[0]);p.oval(u-1,v-1,w-1,h-1,L[2]);p.oval(u-2,v-2,w-3,h-3,L[3]);
  for(let i=-w+3;i<w-2;i+=4)for(let j=-h+3;j<h-2;j+=5){
   if(i*i/(w*w)+j*j/(h*h)>.7)continue;
   p.rect(u+i,v+j,2,1,L[1]);p.dot(u+i,v+j-1,L[5])
  }
  if(bloom)blossom(p,u,v-h-1,C,'poppy')
 }
 if(k===3){
  p.line(x-3,y-8,x-16,y-25,L[1],6);p.line(x-14,y-26,x-19,y-42,L[1],5);
  p.line(x+6,y-27,x+1,y-9,L[1],5);
  for(let [a,b,w,h] of [[-4,12,10,13],[-16,25,12,9],[10,30,10,14],[23,41,8,11],[-21,43,8,12],[-9,49,8,10],[1,57,7,8]]){
   pad(x+a,y-b,w,h,b>38)
  }
  return
 }
 function stalk(u,v,end,w,flowers){
  for(let j=v-w;j<=end;j++){
   let wl=round(j<v?Math.sqrt(Math.max(0,w*w-(v-j)**2)):w);
   for(let b=-wl;b<=wl;b++){
    let q=b<0?4:2,groove=mod(b+wl,4);
    if(groove===0)q--;
    if(groove===1)q++;
    if(b===wl||b===-wl)q=b<0?5:0;
    if(mod(j+Math.floor((b+wl)/4)*2,6)===0&&groove===1)q=6;
    p.dot(u+b,j,L[q])
   }
  }
  if(flowers)for(let i=0;i<2;i++)blossom(p,u+(i?2:-2),v-w-i*3,C,'bud')
 }
 if(k===4){stalk(x+21,y-10,y,10,1);stalk(x-15,y-13,y,13,0);stalk(x+3,y-23,y-1,17,1);return}
 let top=y-r(72,88);
 for(let i=0;i<k;i++){
  let sign=(i===0?1:-1)*(r(0,1)?1:-1),u=x+sign*r(18,28),bottom=y-r(19,38);
  if(k===2)u=x+(i?25:-21);
  let v=bottom-r(16,34);
  p.oval(u,bottom,6,6,L[0]);p.oval(u-1,bottom,5,5,L[3]);
  p.rect(Math.min(x,u),bottom-6,Math.abs(x-u)+1,13,L[1]);p.rect(Math.min(x,u),bottom-5,Math.abs(x-u)+1,7,L[3]);
  p.rect(Math.min(x,u),bottom-5,Math.abs(x-u)+1,2,L[5]);stalk(u,v,bottom,6,r(0,1))
 }
 stalk(x,top,y,k===0?10:8,k!==1);
 if(k===0)stalk(x+13,y-17,y,6,1)
}



// Six natural horizon subjects with palette-independent geometry.
function wildDistance(p,d,r,time){
 const D=air[time],R=D.rock,O=D.sea,F=D.wood,I=D.ice;
 const x=p.w>>1,y=p.h-3,k=d.variant,land=d.base==='coast';
 const seed=r(1,1e8);
 function wall(cx,base,w,h,style,evergreen=false){
  let ridges=new Int16Array(w*2+1),jitter=r(1,999),a=r(-12,12);
  for(let u=-w;u<=w;u++){
   let f=u/w,z=Math.abs(f),l=Math.max(0,1-z);
   let t=style==='cape'?Math.min(1,(1+f)*2.5)*Math.pow(l+(f<0?.46:0),.68):
         style==='stack'?Math.min(1,Math.pow(l,.63)*1.48):style==='reef'?Math.max(.06,l**.65):
         Math.min(1,l*2.3)*(.91+Math.sin(f*4)*.09);
   let b=field(jitter,u,8,256)*5+field(seed,u,4,256)*2.6;
   let v=clamp(round(base-(t*h+Math.floor(b*.6)*2)),4,base);
   ridges[u+w]=v;
   for(let yy=v;yy<=base;yy++){
    let z=round(u+(yy-v)*.14+Math.floor(yy/9));
    let q=2+round(field(jitter+17,z,8,256)*1.84+field(seed+1,z,4,256)*.91);
    if(mod(z,11)===0)q++;
    if(yy<v+4)q+=1;
    if(yy===v)q+=2;
    if(yy>base-4)q--;
    if(yy>v+6&&mod(yy+round(u*.18),13)===0)q--;
    if(evergreen&&yy<v+3)p.dot(cx+u,yy,F[yy===v?5:2]);
    else p.dot(cx+u,yy,R[clamp(q,0,6)])
   }
  }
  if(evergreen){
   for(let j=0;j<w*.58;j++){
    let u=r(-w+3,w-3),v=ridges[u+w];if(v>=base-4||v<10)continue;
    ridgeTree(p,cx+u,v+1,Math.min(r(6,17),v-2),F,r(0,1e6),'conifers')
   }
  }
 }
 function foam(u,v,w,n){
  for(let j=0;j<n;j++){
   let xx=u+r(-w,w),yy=v+r(-2,1);
   p.rect(xx,yy,r(2,7),1,O[r(4,7)])
  }
 }
 if(land){
  if(k===0){
   wall(x-4,y,72,35,'cape',true);wall(x+38,y,35,13,'reef',false);
   wall(x-57,y,19,17,'stack')
  }else if(k===1){
   for(let j=0;j<6;j++)wall(x-56+22*j,y-r(0,3),r(12,24),r(6,17),'reef');
   foam(x,y,66,33)
  }else{
   for(let [a,b,h] of [[-56,14,17],[-28,18,40],[11,15,51],[38,9,22],[62,12,13]])wall(x+a,y,b,h+r(-4,4),'stack')
  }
  for(let u=2;u<p.w-2;u++){
   if(p.get(u,y)||p.get(u,y-1)){
    p.dot(u,y,O[1]);if(r(0,2))p.dot(u,y+1,O[r(4,6)])
   }
  }
  foam(x,y,66,16);return p
 }
 wall(x,y,78,k===2?48:56,'cliff',true);
 wall(x-44,y,35,k===1?55:31,'cliff',true);wall(x+39,y,39,k===1?64:36,'cliff',true);
 function fall(u,v,to,w,shift){
  let n=r(0,500);
  for(let j=v;j<to;j++){
   let t=(j-v)/(to-v),a=u+round(shift*t*t),width=round(w*(1+t*t*.42));
   p.rect(a-width-3,j,width*2+6,1,R[0]);
   for(let m=-width;m<=width;m++){
    let q=clamp(round(4.6+field(n,m,2,256)*2+field(n+31+m,j,8,128)*.9),2,7);
    if(t<.08||t>.86)q=Math.max(q,6);
    if(m===-width||m===width)q=3;
    p.dot(a+m,j,I[q])
   }
  }
  for(let j=0;j<18;j++){
   let l=r(-w-7,w+7),q=r(2,4);
   p.oval(u+shift+l,to-r(1,3),q,r(1,3),I[r(4,6)])
  }
  foam(u+shift,to,w+8,13)
 }
 let top=k===2?46:37;
 if(k===0){fall(x-10,top,y-1,5,-6);fall(x+9,top-1,y-1,4,6)}
 if(k===1){fall(x-3,top-2,y-1,3,4);wall(x+27,y,19,41,'stack',true)}
 if(k===2){
  fall(x-20,top,top+14,5,4);foam(x-7,top+14,14,21);
  fall(x-2,top+15,top+24,8,2);foam(x+12,top+24,17,24);fall(x+18,top+25,y-1,9,4)
 }
 for(let j=0;j<28;j++){
  let a=r.pick([-1,1])*r(32,70);ridgeTree(p,x+a,y,r(5,19),F,r(1,40000),'conifers')
 }
 return p
}


// Keep the original RNG and every constructed object intact. Choose a form
// only after all positions have been resolved, using a separate seed per type.
function dressNature(objects){
 const byType={};
 for(let o of objects){
  if(o.form||!families[o.type])continue;
  (byType[o.type]??=[]).push(o)
 }
 for(let [base,list] of Object.entries(byType)){
  const n=families[base].length;
  let last=-1,bag=[],oceanGrass=false;
  list.sort((a,b)=>a.x-b.x);
  for(let o of list){
   let zone=Math.floor(o.x/ZONE),beach=base==='rush'&&zone===1;
   // A shuffled cycle guarantees coverage within sparse groups. Avoid
   // immediate repeats where two cycles touch, even with only two choices.
   if(!bag.length||oceanGrass!==beach){
    oceanGrass=beach;
    bag=base==='rush'?(beach?[0,2]:[0,1]):base==='outcrop'?[0,1,3]:Array.from({length:n},(_,i)=>i);
    const pick=random(hash(o.seed,559,zone));
    for(let j=bag.length-1;j>0;j--){let b=pick(0,j);[bag[b],bag[j]]=[bag[j],bag[b]]}
    let m=bag.length-1;if(bag[m]===last)[bag[0],bag[m]]=[bag[m],bag[0]]
   }
   let index=base==='outcrop'&&zone===4?2:bag.pop();
   last=index;o.form=families[base][index];
   if(o.z===6){
    let img=sprite(o.form,o.seed,'full',o.color);
    let visible=img.h-Math.floor(img.buf.findIndex(c=>c!==0)/img.w);
    o.y=Math.max(ROAD+17+visible-1,237+hash(o.seed,904)%6)
   }
  }
 }
}
function stillWater(p,s,base,span,N,time,at){
 cells(base,N,128,44,(x,i)=>{
  let r=random(hash(s,i,868)),u=x+r(27,101);
  if(u<-40||u>=T+40)return;
  let zone=Math.floor(mod(u+base,N)/span);
  if(zone!==7&&zone!==8)return;
  let y=r(169,183);
  if(at(u).water>y-8||at(u-39).water>y-5||at(u+39).water>y-5)return;
  let t=families.lily[mod(i+(s%3),3)],a=natureSprite(t,hash(s,i,213),'full',-1);
  if(time!==1)for(let j=0;j<a.buf.length;j++){
   let c=a.buf[j];if(c)a.buf[j]=time===0?mix(c,0xab5271,.27):tone(c,2)
  }
  p.paste(a,u-(a.w>>1),y-a.h+3)
 })
}


const api={natureSpec,families,isStructure,miniature,distantKinds,distantSize,create,plan,sprite,trees,houses,extras,plants,Pixels,key,biomes,W,H,T,ROAD,ZONE,newTrees,newPlants,newProps,newSites,vistas:[0,1,0,0,1,0,1,1,2,1,0,0,0,1,1,1]};
root.ScryptureWorld=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api
})(globalThis);
