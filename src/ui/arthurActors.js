// Arthur, the crate and Bóbr: software-rendered models. Generated from Arthur_Bobr_Torchlight_v3 (source/: model, cargo, wardrobe, pair, render; Bobr/stages.js: Bóbr's six looks). Marked "added here": Bóbr's resting poses, more torch gaits, and the pictures the Pen lights.
import {anyCanvas} from './anyCanvas'
const boberNames=['Hatchling','Baby','Young','Adult M','Adult F','Ancient'];export function createBober(stage,star=false){
// Bóbr. Right-handed Y-up model. A unit is approximately one sprite pixel.
const ramps={
 pine:'162632 254031 396135 619136 9ab943',leaf:'22322c 395523 5d8527 89ab34 c9dc64',
 gold:'733725 b96629 eba635 ffd55a fff39c',brass:'532934 925023 c47c31 f8b94d ffe39a',
 leather:'341e29 5b2d28 924830 bc663a e19249',hide:'241a27 40202b 67372b 8e4830 b66331',
 boot:'291b29 432333 713633 9e4e2d ce7340',sole:'171624 251929 38212e 593434 743e32',
 red:'581d32 942139 c43532 eb5033 ff8251',wine:'481e34 791c32 98283a bb322c e0523a',
 skin:'a54836 d97146 f3a160 ffc482 ffdf9d',peach:'ae4438 d85c42 ed7750 ff935a ffa272',
 hair:'301726 59202a 883729 b8552b db7534',bang:'4a1c22 76222a a64325 ce652e f1933f',
 cream:'854637 b07145 d99857 f5cb86 ffeaa5',bark:'251828 422534 5c3436 814432 995739',
 ink:'171222 171222 1c1321 261b2b 2e1d2a',eye:'151520 161427 211930 2c1b2b 372137',
 snow:'ffe8bc fff1cf fffbe4 ffffff ffffff',roll:'663130 994325 c16c33 e29548 fcc071'
}
const PI=Math.PI,TAU=2*PI,{sin,cos,sqrt,abs,pow}=Math
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=a=>mul(a,1/(Math.hypot(...a)||1)),sp=(x,p)=>Math.sign(x)*abs(x)**p
const bones=[],pieces=[]
let parent
function bone(name,pivot,up=-1){parent=bones.length;bones.push({name,pivot,up});return parent}
function surface(name,mat,rings,reverse=false){
 const n=rings[0].length,P=rings.flat(),N=P.map(()=>[0,0,0]),I=[]
 function tri(a,b,c){
 if(reverse)[b,c]=[c,b]
 let u=cross(sub(P[b],P[a]),sub(P[c],P[a]));if(dot(u,u)<1e-11)return
 I.push(a,b,c);for(let j of [a,b,c])N[j]=add(N[j],u)
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
 let a=j*n+i,b=j*n+(i+1)%n;tri(a,b,b+n);tri(a,b+n,a+n)
 }
 pieces.push({name,mat,parent,P,N:N.map(unit),I})
}
const ring=(n,fn)=>Array.from({length:n},(_,i)=>fn(TAU*i/n,i))
function orb(name,mat,o,r,p=1,n=16,m=10,rot=0){
 let list=[]
 for(let j=0;j<=m;j++){
 let t=PI*(j/m-.5)
 list.push(ring(n,a=>{
 let x=r[0]*sp(cos(t)*cos(a),p),y=r[1]*sp(sin(t),p),z=r[2]*sp(cos(t)*sin(a),p)
 return add(o,[x*cos(rot)-y*sin(rot),x*sin(rot)+y*cos(rot),z])
 }))
 }
 surface(name,mat,list,true)
}
function lathe(name,mat,levels,p=.86,n=20){
 surface(name,mat,levels.map(([y,x,z,d=0])=>ring(n,t=>[x*sp(cos(t),p),y,d+z*sp(sin(t),p)])),true)
}
function sweep(name,mat,coords,n=10,axis=[0,0,1],p=1){
 let rows=coords.map((q,i)=>{
 let t=unit(sub(coords[Math.min(coords.length-1,i+1)].slice(0,3),coords[Math.max(0,i-1)].slice(0,3)))
 let a=unit(cross(t,axis));if(!dot(a,a))a=[1,0,0]
 let b=cross(t,a)
 return ring(n,u=>add(q.slice(0,3),add(mul(a,sp(cos(u),p)*q[3]),mul(b,sp(sin(u),p)*(q[4]??q[3])))))
 })
 surface(name,mat,rows)
}
Object.assign(ramps,{
 fur:'392034 66302c 974125 c45d2d e98a44',
 rust:'481e29 7d3524 ac4b25 d46c30 f79b49',
 caramel:'7d3226 b1542d de8946 fcb766 ffda90',
 paw:'22192b 41202a 622e28 87432e b36338',
 fin:'18172a 2b1d32 442839 674044 92574b',
 teal:'122738 16424a 16706a 31aa89 7adaac'
})
const root=bone('Body',[0,10,0])
orb('Coat','fur',[0,11,-2],[10.8,9,13.8],.91,24,16)
orb('Bib','caramel',[0,9,5],[7.9,6.7,6.7])
const tail=bone('Tail',[0,5,-12],root)
sweep('Paddle','fin',[[0,6,-10,.01],[0,5,-12,2.4,3.4],[0,3.3,-15,1.9,4],[0,2.4,-19,1.8,5.6],[0,2,-23,1.7,6],[0,1.8,-26,1.5,5.4],[0,1.7,-28,1.15,4.1],[0,1.6,-29,.85,2.5],[0,1.6,-29.5,.01,.01]],18,[1,0,0])
for(let j=0;j<4;j++)for(let i=-1;i<=1;i++){
 let z=-18-j*2.6,x=i*3+(j%2?.65:-.65)
 orb('Scale','hide',[x,4.35-j*.35-x*x*.03,z],[1.12,.19,.94],1.5,8,6)
}
for(let side of [-1,1])for(let front of [true,false]){
 let id=(front?'Front':'Hind')+(side===1?'R':'L'),x=side*(front?6.9:7.7),z=front?7:-8
 let leg=bone(id,[x,10,z],root)
 orb('Haunch','fur',[x,7,z],[front?2.8:3.95,front?4.1:5.2,front?3:4.9])
 orb('Wrist','paw',[x,4,z],[2.35,2.7,2.3])
 bone('Foot'+id,[x,2,z],leg)
 orb('Paw','paw',[x,1.65,z+1],[2.85,1.58,front?3.65:4.5],.77)
 for(let k=-1;k<=1;k++)orb('Toe','hide',[x+1.56*k,1.43,z+(front?3.7:4.6)-.46*abs(k)],[.91,1.1,1.36])
}
const bag=bone('Neckerchief',[0,12,7],root)
orb('Kerchief','teal',[0,12,7],[11.55,4.2,7.8])
sweep('Fold','teal',[[0,4.8,11.3,.15],[0,7.7,12,3.6,1.1],[0,11,10,8,3]],14)
orb('Brooch','brass',[0,7.85,13.1],[1.72,1.72,.6],.35,12,8,PI/4)
orb('Gem','gold',[0,7.85,13.65],[1,1,.32],.38,12,8,PI/4)
sweep('Knot','teal',[[8,12,5,.1],[10,13,2,2],[12,12,-2,1.65],[12,11,-5,.1]],10,[1,0,0])
const face=bone('Head',[0,16,10],root)
orb('Crown','rust',[0,20,10],[12.3,10.25,10.2],.91,28,18)
orb('Chin','caramel',[0,14.8,16],[7.5,3.95,5.1])
orb('Smile','ink',[0,15.6,20.85],[3.9,2.25,1.1])
for(let s of [-1,1]){
 orb('Ear','paw',[9*s,27,8],[3.85,3.95,2.33])
 orb('Inner ear','leather',[9.45*s,27.35,9.55],[2.56,2.58,1.18])
 orb('Cheek','fur',[8.25*s,17.4,13],[5,4.8,5.75])
 orb('Tooth','snow',[1.36*s,15.12,22],[.91,1.66,.84],.35)
 orb('Muzzle','caramel',[3.44*s,17.8,19],[4.93,3.22,3.48])
 orb('Brow','caramel',[6*s,25.75,16.05],[1.83,.7,.75],1,14,8,-s*.25)
 orb('Lid','eye',[6.55*s,21.76,18.34],[2.21,.42,1.03],1,12,6,s*.06)
 for(let i of [0,1,2])orb('Freckle','leather',[(4+i*1.2)*s,17.7+(i%2)*.98,22.43-.32*i],[.31,.34,.33])
}
orb('Nose','ink',[0,20,22.14],[3.3,1.96,1.8],.78)
orb('Nose glint','fin',[-.67,20.92,23.53],[1.4,.44,.37])
for(let j=0;j<3;j++)sweep('Cowlick','rust',[[j*2-4,28,10,1.8],[j*2-3,30,10,1.55],[j*2-.9,32.9-abs(j-1)*1.45,9.4,.05]])
for(let s of [-1,1]){
 bone('Eye'+s,[6.55*s,22,18.4],face)
 orb('Eye','eye',[6.55*s,22,18.4],[2.06,2.62,1.53])
 orb('Catchlight','snow',[6.55*s-.46,22.97,19.64],[.77,.86,.55])
}

const egg=stage===0,baby=stage===1,young=stage===2,doe=stage===4,elder=stage===5
const size=[.59,.655,.84,1,.95,1.08][stage]
const headRatio=[1.09,1.22,1.09,1,1.03,.98][stage]
const lengthRatio=[.55,.74,.91,1,.98,1.025][stage]
const tailRatio=[0,.57,.83,1,.97,.93][stage]
const silk='433244 785663 bba18a ead6ae fff2ce'
if(egg||baby)Object.assign(ramps,{fur:'482137 863933 b45c33 eb8d4d ffbd74',rust:'5e2d32 9f472a cb6c32 ed994e ffd58a',caramel:'96452f c26f3c f0a358 ffd190 fff3c7'})
if(young)ramps.teal='162135 29374b 365a72 3c90a5 94e6d8'
if(doe)Object.assign(ramps,{teal:'331735 60213a 9a2f49 d34e5c ff9a74',rust:'50213a 873433 b84e30 e67440 ffac69'})
if(elder)Object.assign(ramps,{fur:'291d33 4c303d 704537 99684d c59269',rust:'382236 614044 89604d b78358 dba877',caramel:silk,teal:'211930 39304c 58436a 76567c c39db0',silver:silk})
for(let i=pieces.length-1;i>=0;i--){
 const p=pieces[i]
 if((egg&&p.parent<face)||(baby&&p.parent===bag)||(young&&['Brooch','Gem','Knot'].includes(p.name))||((egg||baby)&&p.name==='Freckle')||(elder&&p.name==='Brow')){pieces.splice(i,1);continue}
 if(elder&&['Cowlick','Muzzle','Inner ear'].includes(p.name))p.mat='silver'
 if(egg&&p.name==='Tooth')pieces.splice(i,1)
}
parent=face
if(elder){
 for(let s of [-1,1]){
 orb('Silver brow','silver',[6.1*s,26,16.6],[3.8,1.45,1.5],.83,14,8,-s*.19)
 let path=Array.from({length:33},(_,i)=>[s*6.35+4.23*cos(i*TAU/32),22.1+3.96*sin(i*TAU/32),20.44,.49])
 sweep('Round spectacles','brass',path,8)
 sweep('Temple','brass',[[s*10.5,22,20.4,.46],[s*12,22.3,15,.47],[s*11,24,10,.46]],8,[0,1,0])
 sweep('Sideburn','silver',[[s*10,19,15,2.7],[s*11,16,16,2],[s*11.8,13,15,.1]],10)
 }
 sweep('Bridge','brass',[[-2.3,22,20.5,.47],[0,22.65,21,.48],[2.3,22,20.5,.47]],8)
 for(let s=-1;s<=1;s++)sweep('Beard','silver',[[s*3.4,14,19,2.5],[s*3,12.4,19,2.1],[s*2.5,8+2*abs(s),17,.1]])
}
// The Starwatcher's night cloak (added here; worn by the Ancient alone): a shell of cloth over his back, a silver hem and a few stars.
if(star){
 Object.assign(ramps,{night:'0c1028 141a3c 1c2858 2e3e7c 4a5ea0',star:'cfc58a e6dca0 fffad6 fffad6 ffffff',hem:'5c6888 8c98b8 aab4d0 ced6ec f4f6ff',teal:'0c1028 182048 26346c 3e5092 687ab6'})
 parent=root
 const spots=[9,5,0,-5,-10,-14,-17.5],over=(z,a,k)=>{const f=sqrt(Math.max(.2,1-((z+2)/19)**2)),low=z<-9?1.1:1;return [12.9*k*f*sin(a),11+11.2*k*f*cos(a)*(cos(a)<0?low:1),z]}
 const A=1.86,M=14,rows=spots.map(z=>[...Array.from({length:M+1},(_,i)=>over(z,A*(2*i/M-1),1)),...Array.from({length:M+1},(_,i)=>over(z,A*(1-2*i/M),.9))])
 surface('Cloak','night',rows,true)
 for(let s of [-1,1])sweep('Hem','hem',spots.map(z=>[...over(z,s*A,1),.62]),8)
 sweep('Hem','hem',Array.from({length:M+1},(_,i)=>[...over(-17.5,A*(2*i/M-1),1),.62]),8)
 for(let [z,a] of [[4,.5],[4,-.75],[-1,1.1],[-2,-.2],[-5,.62],[-7,-1.05],[-9,.1],[-11,1.2],[-13,-.55],[-14,.7]])orb('Star','star',over(z,a,1.02),[.72,.72,.72],1,8,6)
}
if(doe){
 for(let j=0;j<3;j++)sweep('Fringe','fur',[[-6+j*2,29,14,1.65],[-3+j*2,28.6,16,1.55],[j*2,26.6,17,.1]])
 orb('Hair clasp','brass',[-8,28,13],[1.7,1.7,.86],.38,12,6,PI/4)
 orb('Inlay','gold',[-8,28,14],[.9,.9,.5],.36,12,6,PI/4)
}
if(baby||egg){
 for(let p of pieces)if(p.name==='Eye'||p.name==='Catchlight'){
 let [x,y,z]=bones[p.parent].pivot
 p.P=p.P.map(([a,b,c])=>[x+1.14*(a-x),y+1.13*(b-y),z+1.14*(c-z)])
 }
}
function resizePart([x,y,z],i,normal=false){
 let sx=1,sy=1,sz=lengthRatio,oy=0,oz=0
 if(i>=face){sx=sy=sz=headRatio;oy=(egg?20.8:baby?15.4:16)-16*sy;oz=(egg?0:10*lengthRatio)-10*sz}
 else if(i===tail){sx=sy=sz=tailRatio;oy=2-2*sy;oz=-12*lengthRatio+12*sz}
 else if(i===root){sx=elder?1.09:baby?.96:1}
 if(normal)return unit([x/sx,y/sy,z/sz])
 return mul([x*sx,y*sy+oy,z*sz+oz],size)
}
for(let p of pieces){p.P=p.P.map(v=>resizePart(v,p.parent));p.N=p.N.map(v=>resizePart(v,p.parent,true))}
bones.forEach((b,i)=>b.pivot=resizePart(b.pivot,i))
if(egg){
 parent=root
 const start=pieces.length
 ramps.shell='633d4a a06b5e d79f72 f7d39c fff2ce'
 const shellRing=(r,y,tooth=0)=>ring(24,(a,i)=>[r*cos(a),y+tooth*(i%2),r*sin(a)])
 surface('Broken shell','shell',[shellRing(.1,0),shellRing(6,0),shellRing(10,3),shellRing(13,8),shellRing(14.2,14,4.8),shellRing(13,14,4.8),shellRing(11,8),shellRing(.1,5)],true)
 for(let j=0;j<10;j++){let a=j*TAU/10;orb('Shell fleck','caramel',[12.7*cos(a),8.2+sin(4*a),12.7*sin(a)],[1.25,1.12,1.24],1,8,6)}
 for(let s of [-1,1])orb('Tiny paw','paw',[s*7.5,15,11.4],[3.3,2.16,2.6])
 for(let p of pieces.slice(start))p.P=p.P.map(v=>mul(v,size))
}
const rates=[.77,.82,.91,1,1,1.22],stride=[10,13,17,21,20,20][stage]
const clips={Idle:Math.round(60*rates[stage]),Walk:Math.round(24*rates[stage]),Run:Math.round(14*rates[stage]),Sniff:42,Cheer:36,Sleep:84}
function pose(name,act,t){
 let r=t*TAU,run=act==='Run',move=run||act==='Walk',a=sin(r),b=cos(r),sleep=act==='Sleep',sniff=act==='Sniff',joy=act==='Cheer'
 let x=0,y=0,z=0,u=0,v=0,w=0
 const hop=joy?(elder?2:5)*Math.max(0,sin(r))**2:0
 const lift=egg?(move?(run?5:2)*(1-b)/2:0):move?(run?1.04:.42)*sin(2*r):sleep?-1.68+.19*a:.11*a
 if(name==='Body'){v=lift+hop;u=move?.32*a:0;z=egg&&move?.13*a:0}
 if(name==='Head'){
 x=sleep?(egg?.21:.26)+.014*a:sniff?.23+.115*cos(3*r):joy?-.26*sin(PI*t):move?.058*cos(2*r):.035*a
 y=sleep?.08:sniff?.27*a:move?-.04*a:.119*a
 z=sleep?.12:joy?.095*sin(2*r):move?-.025*a:.045*b
 v=sleep?(egg?-1.6:-3.35):sniff?-1.25+.42*cos(3*r):egg?1.02*a:move?0:.28*sin(r*2)
 w=sleep&&!egg?2:sniff?1.3:0
 }
 if(name==='Tail'){y=(move?.135:joy?.39:sleep?.02:.088)*sin(r-.6);x=(move?.04:.012)-lift/17;z=-.03*a}
 if(name.startsWith('Eye')){let blink=sleep?1:Math.min(1,Math.max(0,2-abs(t-.65)*40));w=-5*blink;u=(name.endsWith('-1')?1:-1)*2*blink}
 if(!egg&&/Front|Hind/.test(name)){
 const front=name.includes('Front'),f=(t+(name.endsWith('R')?.5:0)+(front?0:run?.44:.39))%1
 const stance=run?.37:.59,k=Math.max(0,(f-stance)/(1-stance))
 const dz=move?stride*(run?1.45:1)/size*(stance/2-f+k*k*(3-2*k)):sleep?(front?4:-2.6):0
 let rise=move?(run?2.8:1.75)*sin(PI*k)**2:joy&&front?hop*.76:0
 let ang=Math.atan2(-dz,8)
 if(name.startsWith('Foot')){
 x=-ang
 let dy=-8+rise-lift
 v=8+dy*cos(ang)+dz*sin(ang);w=dz*cos(ang)-dy*sin(ang)
 }else x=ang
 }
 return [x,y,z,u*size,v*size,w*size]
}

function matrix(x,y,z,u,v,w){
 let a=cos(x),b=sin(x),c=cos(y),d=sin(y),e=cos(z),f=sin(z)
 return [c*e,-c*f,d,u,a*f+b*d*e,a*e-b*d*f,-b*c,v,b*f-a*d*e,b*e+a*d*f,a*c,w]
}
function mm(A,B){let C=[];for(let i=0;i<12;i+=4)for(let j=0;j<4;j++)C.push(A[i]*B[j]+A[i+1]*B[j+4]+A[i+2]*B[j+8]+(j===3?A[i+3]:0));return C}
let colors=Object.fromEntries(Object.entries(ramps).map(([k,s])=>[k,s.split(' ').map(x=>parseInt('ff'+x.slice(4)+x.slice(2,4)+x.slice(0,2),16)>>>0)]))
for(let p of pieces){
 let o=bones[p.parent].pivot
 p.V=new Float32Array(p.P.flatMap((v,i)=>[...sub(v,o),...p.N[i]]))
 p.S=new Float32Array(p.V.length/6*4)
}
const buffers={}
function render(canvas,n,yaw,tilt,action,t,_unused=false,bagOn=true,zoom=1){
 if(canvas.width!==n){canvas.width=canvas.height=n}
 let ctx=canvas.getContext('2d')
 let buf=buffers[n]??={pic:ctx.createImageData(n,n),depth:new Float32Array(n*n)}
 const Z=buf.depth,C=new Uint32Array(buf.pic.data.buffer),s=n*zoom/64
 Z.fill(-1000);C.fill(0);const normals=ctx.normals,emit=ctx.emit;if(normals)normals.fill(0) // (kept at hand: looking them up on the canvas for every pixel is slow in Firefox)
 const view=mm(matrix(-tilt,yaw,0,0,0,0),matrix(0,0,0,0,-15,2)),M=[]
 bones.forEach(({name,pivot,up},i)=>{
 let a=pose(name,action,t),q=up<0?pivot:sub(pivot,bones[up].pivot)
 M.push(mm(up<0?view:M[up],matrix(a[0],a[1],a[2],a[3]+q[0],a[4]+q[1],a[5]+q[2])))
 })
 for(let piece of pieces){
 let {parent,V,S,I,mat}=piece
 if(!bagOn&&(parent===bag||piece.name==='Harness'||piece.name==='Stud'))continue
 const m=M[parent],ramp=colors[mat],lx=-.47*m[0]+.68*m[4]+.56*m[8],ly=-.47*m[1]+.68*m[5]+.56*m[9],lz=-.47*m[2]+.68*m[6]+.56*m[10]
 for(let i=0,k=0;i<V.length;i+=6,k+=4){
 let x=V[i],y=V[i+1],z=V[i+2]
 S[k]=(x*m[0]+y*m[1]+z*m[2]+m[3])*s+n*.5
 S[k+1]=n*.5-(x*m[4]+y*m[5]+z*m[6]+m[7])*s
 S[k+2]=x*m[8]+y*m[9]+z*m[10]+m[11]
 S[k+3]=V[i+3]*lx+V[i+4]*ly+V[i+5]*lz
 }
 for(let j=0;j<I.length;j+=3){
 let a=I[j]*4,b=I[j+1]*4,c=I[j+2]*4
 let ax=S[a],ay=S[a+1],bx=S[b],by=S[b+1],cx=S[c],cy=S[c+1],dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,D=dx*ey-ex*dy
 if(D>=-.000001)continue
 let x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)-.5)),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(n-1,Math.floor(Math.max(ay,by,cy)-.5))
 if(x1<x0||y1<y0)continue
 let z=S[a+2],uz=S[b+2]-z,vz=S[c+2]-z,l=S[a+3],ul=S[b+3]-l,vl=S[c+3]-l
 for(let y=y0;y<=y1;y++){const ue=(y+.5-ay)*ex,ve=(y+.5-ay)*dx;for(let x=x0;x<=x1;x++){
 let u=((x+.5-ax)*ey-ue)/D,v=(ve-(x+.5-ax)*dy)/D
 if(u<-.000001||v<-.000001||u+v>1.000001)continue
 let k=y*n+x,zz=z+u*uz+v*vz;if(zz<=Z[k])continue
 if(normals){
 const h=1-u-v,A=a*1.5+3,B=b*1.5+3,F=c*1.5+3
 const nx=V[A]*h+V[B]*u+V[F]*v,ny=V[A+1]*h+V[B+1]*u+V[F+1]*v,nz=V[A+2]*h+V[B+2]*u+V[F+2]*v
 const X=nx*m[0]+ny*m[1]+nz*m[2],Y=nx*m[4]+ny*m[5]+nz*m[6],Q=nx*m[8]+ny*m[9]+nz*m[10],e=126/(Math.sqrt(X*X+Y*Y+Q*Q)||1)
 normals[k]=128+Math.round(X*e)|128+Math.round(Y*e)<<8|128+Math.round(Q*e)<<16
 }
 let light=l+ul*u+vl*v
 Z[k]=zz;C[k]=ramp[light<.26?2:light<.81?3:4]
 }}
 }
 }
 ctx.putImageData(buf.pic,0,0)
}

// Resting with Arthur (added here, not in the Bóbr pack, which only has Sleep). `sit`: how far down on his haunches; `lie`: how far from there into the pack's sleeping pose. An egg has nothing to fold.
const awake0=pose,awake=(name,act,t)=>{
 if(act!=='Talk')return awake0(name,act,t)
 const v=awake0(name,'Idle',t) // (added here: he nods and turns to whoever he talks to)
 if(name==='Head'){v[0]+=.1*sin(3*t*TAU)-.05;v[1]+=.1*sin(t*TAU)}
 return v
},RESTS={'Sit down':t=>[t,0],Sit:()=>[1,0],'Lie down':t=>[1,t],'Wake up':t=>[1,1-t],'Stand up':t=>[1-t,0]}
pose=(name,act,t)=>{
 if(!RESTS[act])return awake(name,act,t)
 const ease=v=>v*v*(3-2*v),[s0,l0]=RESTS[act](Math.min(1,Math.max(0,t))),s=egg?0:ease(s0),l=ease(l0),front=name.startsWith('Front')
 const sit=name==='Body'?[-.5,0,0,0,-2*size,0]:name==='Head'?[.42,0,0,0,0,0]:name==='Tail'?[-.45,0,0,0,0,0]:name.startsWith('Foot')?[front?0:-.9,0,0,0,0,0]:/^(Front|Hind)/.test(name)?[front?.5:-.4,0,0,0,0,0]:[0,0,0,0,0,0]
 const idle=awake(name,'Idle',0),down=awake(name,'Sleep',0)
 return idle.map((v,i)=>{const up=v+sit[i]*s;return up+(down[i]-up)*l})
}
return {bones,pieces,ramps,pose,clips,stride,size,render,buffers}}

// Arthur, the crate and one stage of Bóbr, built together (petting and hugging draw the two as one).
export const OUTFITS=['Chef', 'Baker', 'Miner', 'Angler', 'Gardener', 'Shepherd', 'Aviator', 'Monarch', 'Bard', 'Dandy', 'Cub', 'Mariner', 'Ranger', 'Courier', 'Scout', 'Highland', 'Knight', 'Sailor'];

export function createActors(stage){
const companion=createBober(stage)
// Arthur. Right-handed Y-up model. A unit is approximately one sprite pixel.
const ramps={
 pine:'162632 254031 396135 619136 9ab943',leaf:'22322c 395523 5d8527 89ab34 c9dc64',
 gold:'733725 b96629 eba635 ffd55a fff39c',brass:'532934 925023 c47c31 f8b94d ffe39a',
 leather:'341e29 5b2d28 924830 bc663a e19249',hide:'241a27 40202b 67372b 8e4830 b66331',
 boot:'291b29 432333 713633 9e4e2d ce7340',sole:'171624 251929 38212e 593434 743e32',
 red:'581d32 942139 c43532 eb5033 ff8251',wine:'481e34 791c32 98283a bb322c e0523a',
 skin:'a54836 d97146 f3a160 ffc482 ffdf9d',peach:'ae4438 d85c42 ed7750 ff935a ffa272',
 hair:'301726 59202a 883729 b8552b db7534',bang:'4a1c22 76222a a64325 ce652e f1933f',
 cream:'854637 b07145 d99857 f5cb86 ffeaa5',bark:'251828 422534 5c3436 814432 995739',
 ink:'171222 171222 1c1321 261b2b 2e1d2a',eye:'151520 161427 211930 2c1b2b 372137',
 snow:'ffe8bc fff1cf fffbe4 ffffff ffffff',roll:'663130 994325 c16c33 e29548 fcc071'
}
const PI=Math.PI,TAU=2*PI,{sin,cos,sqrt,abs,pow}=Math
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=a=>mul(a,1/(Math.hypot(...a)||1)),sp=(x,p)=>Math.sign(x)*abs(x)**p
const bones=[],pieces=[]
let parent
function bone(name,pivot,up=-1){parent=bones.length;bones.push({name,pivot,up});return parent}
function surface(name,mat,rings,reverse=false){
 const n=rings[0].length,P=rings.flat(),N=P.map(()=>[0,0,0]),I=[]
 function tri(a,b,c){
 if(reverse)[b,c]=[c,b]
 let u=cross(sub(P[b],P[a]),sub(P[c],P[a]));if(dot(u,u)<1e-11)return
 I.push(a,b,c);for(let j of [a,b,c])N[j]=add(N[j],u)
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
 let a=j*n+i,b=j*n+(i+1)%n;tri(a,b,b+n);tri(a,b+n,a+n)
 }
 pieces.push({name,mat,parent,P,N:N.map(unit),I})
}
const ring=(n,fn)=>Array.from({length:n},(_,i)=>fn(TAU*i/n))
function orb(name,mat,o,r,p=1,n=16,m=10,rot=0){
 let list=[]
 for(let j=0;j<=m;j++){
 let t=PI*(j/m-.5)
 list.push(ring(n,a=>{
 let x=r[0]*sp(cos(t)*cos(a),p),y=r[1]*sp(sin(t),p),z=r[2]*sp(cos(t)*sin(a),p)
 return add(o,[x*cos(rot)-y*sin(rot),x*sin(rot)+y*cos(rot),z])
 }))
 }
 surface(name,mat,list,true)
}
function lathe(name,mat,levels,p=.86,n=20){
 surface(name,mat,levels.map(([y,x,z,d=0])=>ring(n,t=>[x*sp(cos(t),p),y,d+z*sp(sin(t),p)])),true)
}
function sweep(name,mat,coords,n=10,axis=[0,0,1],p=1){
 let rows=coords.map((q,i)=>{
 let t=unit(sub(coords[Math.min(coords.length-1,i+1)].slice(0,3),coords[Math.max(0,i-1)].slice(0,3)))
 let a=unit(cross(t,axis));if(!dot(a,a))a=[1,0,0]
 let b=cross(t,a)
 return ring(n,u=>add(q.slice(0,3),add(mul(a,sp(cos(u),p)*q[3]),mul(b,sp(sin(u),p)*(q[4]??q[3])))))
 })
 surface(name,mat,rows)
}
const body=bone('Torso',[0,12,0])
orb('Pants','bark',[0,12.7,0],[6.5,3.6,4.6],.75)
lathe('Tunic','pine',[[10,0,0],[10.2,7.4,5.6],[11.2,7.8,5.8],[14.7,6.8,5.4],[19,7.1,5.4],[23,7.8,5.8],[25,6.7,5],[26,0,0]])
lathe('Hem','leaf',[[10,0,0],[10,7.5,5.7],[10.8,7.9,6],[11.2,7.8,5.9],[11.2,0,0]])
lathe('Belt','hide',[[13,0,0],[13,7.6,6],[15.6,7.35,5.9],[15.6,0,0]])
orb('Buckle','gold',[0,14.3,6],[2.35,1.95,.62],.35)
orb('Buckle inset','hide',[0,14.3,6.62],[1.48,1.14,.18],.35)
orb('Buckle pin','brass',[.99,14.3,6.9],[1,.25,.2],.5)
for(let s of [-1,1]){
 sweep('Harness','leather',[[s*5,15,4,.15],[s*5.8,20,4,.87,.58],[s*5.7,24,4.5,1,.72],[s*5.1,26,0,1.1],[s*5,23,-7,.5]],8)
 orb('Stud','brass',[s*5.8,20,4.7],[.65,.7,.45])
}
orb('Neckerchief','wine',[0,25.7,0],[8.9,3.7,7.8],.85)
orb('Fold','red',[0,26.6,1],[9.2,3.15,7.7],.84,20,12,-.09)
sweep('Scarf point','red',[[0,20.3,5.6,.1],[0,23.5,6,4.2,1.6],[0,26,6,6.9,2.2],[0,27,6,0]],14)
sweep("Scarf tail","red",[[6,26,0,.2],[8.4,26,-3,1.9,1.7],[10,24,-6,1.85,1.1],[11,23,-10,1.6,.9],[12,21.5,-14,.1]],12,[1,0,0])
const cape=bone('Cloak',[0,24,-4],body)
lathe('Short cloak','pine',[[11,0,0,-7.6],[11,9,2,-7.6],[13,9.8,2.3,-7],[21,8.8,3,-5],[26,6,2,-4],[26,0,0,-4]])
lathe('Cloak braid','gold',[[11,0,0,-7.6],[11,9.1,2.1,-7.6],[11.9,9.6,2.3,-7.4],[12,0,0,-7.5]])
const bag=bone('Pack',[0,21,-7],body)
orb('Backpack','leather',[0,18.3,-9],[7.3,6.3,4.35],.48)
orb('Pocket','hide',[0,16.8,-13],[6.55,3.75,1.4],.45)
orb('Pocket flap','leather',[0,18.4,-14.2],[6.4,1.85,.75],.5)
orb('Tab','hide',[0,17.5,-15],[1.4,2,.36],.45)
orb('Clasp','brass',[0,17.2,-15.4],[1.25,1,.34],.45)
orb('Roll','roll',[0,24,-10.3],[9.35,3.8,3.8],.78,24,14)
for(let s of [-1,1]){
 orb('Strap','hide',[s*5.2,24,-10.3],[.85,3.95,3.95],.77)
 orb('End grain','cream',[s*9.18,24,-10.3],[.4,3.05,3.05])
 let path=[]
 for(let j=0;j<31;j++){let a=j*.33,r=.18+.24*a;path.push([s*9.57,24+cos(a)*r,-10.3+sin(a)*r,.32])}
 sweep('Rolled edge','leather',path,6,[1,0,0])
}
for(let s of [-1,1]){
 let x=s*4.46
 let leg=bone('Leg'+s,[x,12,0],body)
 orb('Trousers','bark',[x,8.7,0],[3.15,4.2,3.45],.76)
 let boot=bone('Boot'+s,[x,6,.1],leg)
 orb('Boot shaft','boot',[x,4.65,0],[3.38,2.94,3.6],.65)
 orb('Cuff','leather',[x,6.15,0],[3.65,1.1,3.91],.53)
 orb('Toe','boot',[x,2.52,1.6],[3.7,2.46,5.4],.68)
 orb('Sole','sole',[x,.79,1.65],[3.8,.79,5.5],.52)
 let a=bone('Arm'+s,[s*7.4,23,0],body)
 orb('Sleeve','leaf',[s*8.25,21.9,.1],[3.28,3.48,3.78],.83)
 orb('Sleeve trim','pine',[s*8.7,20.2,.1],[3.24,1.2,3.73],.82)
 bone('Glove'+s,[s*8.7,19.5,0],a)
 orb('Linen','cream',[s*9,17.8,.45],[2.7,2.98,2.88],.8)
 orb('Wrist','hide',[s*9.3,16.1,.8],[2.81,1.15,2.96],.75)
 orb('Fist','skin',[s*9.45,14.1,1.2],[2.85,2.75,2.96],.79)
 orb('Thumb','skin',[s*8.9,14.45,3.52],[1.5,1.55,1.47])
}
const gloveIndex=bones.findIndex(b=>b.name==='Glove-1')
bone('Fingers',[-9.45,14.1,1.2],gloveIndex)
for(let i=-1;i<=1;i++)orb('Fingertip','skin',[-9.45,14.1+i*.18,1.2+1.08*i],[.68,1.55-.22*Math.abs(i),.62],.73,10,6)
const head=bone('Head',[0,28,1],body)
function hood(name,mat,levels){
 surface(name,mat,levels.map(([z,y,x,h,s=0])=>ring(32,t=>[s+x*sp(cos(t),.91),y+h*sp(sin(t),.91),z+Math.sin(t)*Math.min(2.5,x*.2)])))
}
hood('Hood','leaf',[[-21,32,.1,.1,-4],[-20,33.2,2.9,2.25,-4],[-18,35.4,5.1,3.45,-3.8],[-14,39.8,8.8,6.2,-2.7],[-10,41,11,9,-1.5],[-5,40.2,13.9,12.7,-.3],[0,39.4,14.7,13.7],[4,39.4,14.6,13.35],[6,39,13.9,12.6],[6,39,0,0]])
hood('Gold hood binding','gold',[[4.4,39.4,14.73,13.5],[6.2,39.35,14.6,13.25],[7.5,39.3,13.65,12.5],[7.6,39.2,12.3,11.45],[6.2,39.3,11.9,11.1]])
hood('Lining','hide',[[5.9,39.2,12.6,11.7],[7.4,39,12.6,11.8],[7.7,39,11.8,11.35],[7.2,39,0,0]])
orb('Hair base','hair',[0,39.9,6.1],[11.95,10.9,5.95],.96,24,16)
orb('Face','skin',[0,37.8,6.7],[10.35,9.7,7.05],.94,32,20)
for(let s of [-1,1]){
 orb('Ear','skin',[s*10.2,36.6,8.25],[1.55,2.34,1.15])
 orb('Ear detail','peach',[s*10.48,36.6,9],[.81,1.35,.5])
 orb('Sideburn','hair',[s*9.12,40.6,9.47],[1.63,4.97,1.35],.89,16,12,-s*.15)
 orb('Blush','peach',[s*6.58,35.27,12.02],[1.66,.84,.59],.94)
 orb('Eye','eye',[s*4.92,38.48,12.96],[1.27,2.28,.68],.76)
 orb('Catchlight','snow',[s*4.92-.27,39.62,13.56],[.51,.64,.22])
 orb('Brow','hair',[s*5.3,41.69,12.65],[1.92,.44,.47],.83,12,8,-s*.11)
}
sweep('Smile','hide',[[-1.93,34.69,13.49,.43],[-1.35,34.04,13.54,.51],[0,33.63,13.54,.52],[1.35,34.04,13.54,.5],[1.93,34.69,13.49,.44]],8)
orb('Nose','skin',[0,36,13.72],[.7,.54,.39])
sweep('Fringe','hair',[[-10.5,39,9,.18],[-9,43,10.7,2,1.5],[-5,46,11.2,2.64,1.7],[-1,47.55,10.6,2.5,2],[3,47.6,9.6,1.9,1.9],[6,47,9,.2]],14)
sweep('Forelock','bang',[[-6.6,41.4,12.6,.15],[-5.7,43.45,13.3,1.4,1.25],[-2,45.9,12.5,2.65,2.05],[1.95,46.95,12,2.36,1.8],[5.1,46,10,1.6,1.5],[7,45,10,.1]],14)
sweep('Bangs','hair',[[-1.6,41.1,14,.06],[-.05,42.8,13.9,1.55,1.2],[2.55,45.35,12.55,2.58,2.24],[6,45,11.7,2.63,1.86],[8.25,43.2,10.4,2,1.75],[10.2,40,9.8,.13]],14)
sweep('Tuft','bang',[[5.1,42.3,12.7,.1],[6.2,44.1,12.5,1.39,1.5],[9.35,45,11.4,1.6,1.48],[11.8,46.4,9,.08]],12)
function basePose(name,action,t){
 const r=t*TAU,a=sin(r),b=cos(r),run=action==='Run',walk=action==='Walk',move=run||walk,k=move?(run?1:.58):.06
 const side=name.endsWith('-1')?-1:1
 let x=0,y=0,z=0,u=0,v=0,w=0
 if(name==='Torso'){x=run?.24:walk?.1:0;y=move?b*.09:.015*a;v=move?(run?2.15:1)*(1-cos(r*2))*.5:.28*a}
 if(name==='Head'){x=move?(run?-.2:-.08)+.025*sin(2*r):.03*a;y=move?-b*.095:.08*a}
 if(name==='Pack'){v=move?.47*sin(2*r-1):.19*sin(r-.8);x=.042*sin(r-.42)}
 if(name==='Cloak')x=move?(run?.14:.08)+.045*b:.025*b
 if(name.startsWith('Arm')){x=k*side*a;z=side*(.08+k*.085)}
 if(name.startsWith('Glove'))x=move?(run?-1:-.46)+side*.18*b:-.11
 if(name.startsWith('Leg'))x=move?k*(-side*a-.28):0
 if(name.startsWith('Boot'))x=move?k*(.17+Math.max(0,-side*b)*1.12):0
 return [x,y,z,u,v,w]
}
const sat=x=>Math.max(0,Math.min(1,x)),ease=x=>sat(x)**2*(3-2*sat(x))
// +Z is forward. The boot travels backwards at ground speed during stance.
const stride={'Crouch walk':[24,1.2,.55,2],Walk:[32,1.5,.50,3],Run:[54,24/9,.30,5.4],Carry:[24,24/28,.53,2.4]}
function footPath(act,t,s){
 const [length,rate,stance,h]=stride[act],f=(t+(s<0?.5:0))%1,u=sat((f-stance)/(1-stance))
 let z=length*(stance/2-f+ease(u)),lift=h*sin(PI*u)**2
 return {z,lift,swing:u}
}
function gait(name,act,t){
 let run=act==='Run',carry=act==='Carry',s=name.endsWith('-1')?-1:1
 let {z,lift,swing}=footPath(act,t,s)
 let lean=carry?.065:run?.23:.075,r=TAU*t,bob=(carry?.76:run?1.45:.68)*sin(r)**2
 let thigh=Math.atan2(.76*z+lift*.91,7),ankle=.12*lift*(1-swing)
 let dy=-6-bob+lift
 if(name==='Torso')return [lean,0,0,0,bob,0]
 if(name.startsWith('Leg'))return [-thigh-lean,0,0,0,0,0]
 if(name.startsWith('Boot'))return [thigh+ankle,0,0,0,6+dy*cos(thigh)-z*sin(thigh),dy*sin(thigh)+z*cos(thigh)-.1]
 if(name.startsWith('Arm'))return [(run?.87:.54)*z/9,s*.03,s*.16,0,0,0]
 if(name.startsWith('Glove'))return [run?-.97:-.43,0,0,0,0,0]
 return basePose(name,act,t)
}
function joint(name,act,t){
 if(name==='Fingers'){
 let q=act==='Think'?ease((t-.09)/.28)*ease((.94-t)/.25):0
 return [0,0,.48*q,-1.1*q,-2.29*q,.65*q]
 }
 if(social[act])return expression(name,act,t)
 if(['Eyes','Lids','Mouth','Brows','Yawn'].includes(name))return expression(name,'Idle',t)
 let s=name.endsWith('-1')?-1:1,r=TAU*t
 if(act==='Walk'||act==='Run')return gait(name,act,t)
 if(act==='Idle'){
 let p=basePose(name,act,t)
 if(name==='Torso')p[4]=0
 return p
 }
 let pitch=0,head=0,arm=0,elbow=-.42,leg=0,knee=0,spread=.15,up=0,forward=0,fold=0
 switch(act){
 case 'Jump':{
 let k=ease(t*3),h=sin(PI*t)
 pitch=.14+.12*h;head=-.21;arm=s*(.52+.68*k);elbow=-.89;leg=-.52-s*(.52+.51*h);knee=.3+(1.08-.24*s)*k;spread=.22;break}
 case 'Fall':
 pitch=.12;head=.06;arm=.43+s*.35;spread=1.05+.17*cos(r);leg=-.46-s*.51;knee=.57+.21*s;break
 case 'Hang':case 'Climb':{
 let c=act==='Climb'?ease(t):0
 pitch=-.13+.69*c;head=.025-.43*c;arm=-1.82+1.42*c;elbow=.05-.59*c;spread=.05
 leg=-.72-.49*s-.64*c;knee=1.05+.15*s;up=act==='Hang'?.36*sin(r):0;break}
 case 'Vault':{
 let k=sin(PI*t)
 pitch=.22+.81*k;head=-pitch*.68;arm=s*.5-k*.63;elbow=-.49;leg=-.36-1.85*k+s*.56;knee=.3+1.26*k;spread=.32;break}
 case 'Land':case 'Roll':{
 let roll=act==='Roll',v=roll?ease((t-.12)/.76):0,k=roll?ease(t/.18)*ease((1-t)/.18):sin(PI*t)
 pitch=TAU*v+.72*k;head=roll?.72*k:-.44*k
 arm=-1.6*k;elbow=-.15-1.32*k;spread=.11+.15*k;leg=-(roll?2.48:1.85)*k;knee=(roll?1.97:1.26)*k;fold=k
 if(roll){forward=-11*sin(pitch);up=10*(1-cos(pitch))}
 break}
 }
 if(name==='Torso')return [pitch,0,0,0,up,forward]
 if(name==='Head')return [head,0,0,0,-fold*1.25,fold]
 if(name==='Pack')return [-.1*fold,0,0,0,0,0]
 if(name==='Cloak')return [act==='Fall'?.34:.08,0,0,0,0,0]
 if(name.startsWith('Arm'))return [arm,0,s*spread,0,0,0]
 if(name.startsWith('Glove'))return [elbow,0,0,0,act==='Hang'?-5:act==='Climb'?-5*(1-ease(t)):0,0]
 if(name.startsWith('Leg'))return [leg,0,0,0,0,0]
 return [knee,0,0,0,0,0]
}
// Measure the lowest vertex in the articulated pose to keep rolls on the ground.
const floorCache=new Map()
function floorOffset(act,t){
 let id=act+Math.round(t*240)
 if(floorCache.has(id))return floorCache.get(id)
 let m=[],lo=Infinity
 bones.forEach(({name,pivot,up},i)=>{
 let [x,y,z,u,v,w]=joint(name,act,t),[a,b,c,h]=up<0?[0,1,0,0]:m[up],q=up<0?pivot:sub(pivot,bones[up].pivot)
 h+=a*(q[0]+u)+b*(q[1]+v)+c*(q[2]+w)
 let j=b*cos(x)+c*sin(x),k=c*cos(x)-b*sin(x),l=a*cos(y)-k*sin(y)
 m.push([l*cos(z)+j*sin(z),j*cos(z)-l*sin(z),a*sin(y)+k*cos(y),h])
 })
 for(let p of pieces){
 if(p.parent>head||p.extra)continue
 let [a,b,c,h]=m[p.parent],o=bones[p.parent].pivot
 h-=a*o[0]+b*o[1]+c*o[2]
 for(let v of p.P)lo=Math.min(lo,h+a*v[0]+b*v[1]+c*v[2])
 }
 floorCache.set(id,-lo);return -lo
}
function pose(name,act,t){
 if(act==='Show catch')act='Hold' // (added here: his arms out for a fish, without the crate)
 if(nightClips[act])return nightPose(name,act,t)
 if(name.startsWith('Gear '))return name==='Gear '+act?fieldPose(name,act,t):[0,0,0,0,0,0]
 if(fieldClips[act]&&name!=='Fingers')return fieldPose(name,act,t)
 if(name==='Fingers')return joint(name,act,t)
 if(['Eyes','Lids','Mouth','Brows','Yawn'].includes(name))return expression(name,act,t)
 if(["Lift","Hold","Carry","Lower"].includes(act)&&typeof cargoPose==="function")return cargoPose(name,act,t)
 let p=joint(name,act,t)
 if(name==='Torso'&&(['Roll','Land','Vault'].includes(act)||social[act]&&!workClips[act]))p[4]+=floorOffset(act,t)+(act==='Celebrate'?p[4]:0)
 return p
}
// Duration in 24 Hz ticks. Rest transitions share exact boundary poses.
const lowClips={'Crouch down':8,Crouch:48,'Crouch walk':20,'Rise':10,Slide:18}
function lowPose(n,A,t){
 const s=n.endsWith('-1')?-1:1,walk=A==='Crouch walk',slide=A==='Slide',r=TAU*t
 const q=A==='Crouch down'?ease(t):A==='Rise'?ease(1-t):slide?ease(t/.23):1
 const glide=slide?ease(t/.28)*ease((1-t)/.32):0
 const breath=A==='Crouch'?sin(r):0
 const {z,lift}=walk?footPath(A,t,s):{z:0,lift:0}
 const bend=q*(.94+.022*breath+(walk?.04*sin(r)**2:0))+.23*glide
 const dip=q*(4.25+.18*breath-(walk?.5*sin(r)**2:0))+glide*1.5
 const thigh=q*1.15+.06*z+glide*(s>0?.34:-.85)
 const dz=.1+z+q*(walk?0:s*1.6)+glide*(s>0?15:-2)
 const dy=-6+dip+lift
 if(n==='Torso')return [bend,0,0,0,-dip,-q*3.4+3.4*glide]
 if(n==='Head')return [-.73*q+.02*breath-.12*glide,0,0,0,0,0]
 if(n.startsWith('Leg'))return [-thigh-bend,0,0,0,0,0]
 if(n.startsWith('Boot'))return [thigh-glide*(s>0?.87:0),0,0,0,6+dy*cos(thigh)-dz*sin(thigh),dy*sin(thigh)+dz*cos(thigh)-.1]
 if(n.startsWith('Arm'))return [-.42*q+.18*s*q+z*.125+glide*(s>0?1.08:-.48),0,s*(.085+.24*q+.25*glide),0,0,0]
 if(n.startsWith('Glove'))return [-.11-.97*q+.72*glide,0,0,0,0,0]
 if(n==='Pack')return [-.09*q,0,0,0,0,0]
 if(n==='Brows')return [0,0,0,0,-.35*q,0]
 return expression(n,'Idle',t)
}
// World contacts in the sagittal plane. One step cycle covers two rungs.
const workClips={Push:24,Pull:28,Drag:30,'Ladder up':24,'Ladder down':24,'Pick low':26,'Pick middle':22,'Pick high':28,'Open door':32}
const workLoops=Object.keys(workClips).slice(0,5)
Object.assign(stride,{Push:[24,1,.58,2.5],Pull:[-24,24/28,.58,2.2],Drag:[20,.8,.62,2.1]})
function workPose(n,A,t){
 const s=n.endsWith('-1')?-1:1,push=A==='Push',pull=A==='Pull',drag=A==='Drag',lad=A.startsWith('Ladder')
 const moving=push||pull||drag,low=A==='Pick low',high=A==='Pick high',door=A==='Open door'
 const q=moving||lad?1:ease(t/.41)*ease((1-t)/.35),r=TAU*t
 const a=sin(r),b=sin(r)**2
 const h=lad?(A==='Ladder up'?t:1-t):t
 const step=(side)=>{let f=(h+(side===1?0:.5))%1,u=sat((f-.55)/.45);return [20*(.275-f+ease(u)),sin(u*PI)**2]}
 const pitch=push?.36:pull?-.27:drag?.32:lad?.09:(low?.72:high?.22:.28)*q
 let bob=moving?.55*b-.85:lad?0:low?-5*q:high?1.2*q:0
 const shift=low?-2.6*q:0
 if(n==='Torso')return [pitch,0,0,0,bob,shift]
 if(n==='Pack')return [-pitch*.24,0,0,0,.24*b,0]
 if(n==='Head')return [lad?(A==='Ladder up'?-.38:.28):drag?-.21:low?-.34*q:high?-.49*q:-pitch*.78,drag?-.32:0,0,0,0,0]
 if(/^(Leg|Boot)/.test(n)){
 let {z,lift}=moving?footPath(A,t,s):{z:0,lift:0}
 if(lad){let [dy,off]=step(s);lift=dy+2;z=5-4*off}
 let thigh=lad?.6+.09*lift:moving?.27+z*.11:low?1.19*q:.12*q
 let y=-6+lift-bob,d=.1+z-shift
 if(n.startsWith('Leg'))return [-thigh-pitch,0,0,0,0,0]
 return [thigh,0,0,0,6+y*cos(thigh)-d*sin(thigh),y*sin(thigh)+d*cos(thigh)-.1]
 }
 if(/^(Arm|Glove)/.test(n)){
 if((!moving&&!lad&&s<0)||(drag&&s>0))return n.startsWith('Arm')?[drag?.82*a:.56*q,0,s*(.085+.27*q),0,0,0]:[drag?-.9:-.11-.32*q,0,0,0,0,0]
 let y=push?20:pull?19:drag?14:high?32:low?6:door?19-2*ease((t-.36)/.15):19
 let z=push?13:pull?8:drag?-4:high?12:door?12+3*ease((t-.48)/.24):12
 if(lad){let [dy,off]=step(-s);y=27.5+dy;z=9-3*off}
 let Y=12+bob+11*cos(pitch)-y,Z=z-shift-11*sin(pitch)
 const L=Math.hypot(Y,Z),fore=Math.hypot(5.4,1.2),upper=Math.max(4,L-fore+.02)
 const alpha=Math.atan2(Z,Y)-Math.acos(limitUnit((L*L+upper*upper-fore*fore)/(2*L*upper)))
 let beta=Math.atan2(Z-upper*sin(alpha),Y-upper*cos(alpha))-Math.atan2(1.2,5.4)
 if(beta-alpha>PI)beta-=TAU
 if(n.startsWith('Arm'))return [(-alpha-pitch)*q,0,.085*s*(1-q),0,0,0]
 return [(alpha-beta)*q-.11*(1-q),0,0,0,(3.5-upper)*q,0]
 }
 return expression(n,'Idle',t)
}
function limitUnit(x){return Math.min(1,Math.max(-1,x))}
const fieldClips={Chop:32,Mine:34,Dig:40,Plant:34,Water:50,Fish:96,Eat:48,Drink:44}
const fieldNames=Object.keys(fieldClips)
ramps.steel='192337 334760 65839a b2cfd1 f4fff0'
ramps.copper='481e31 8b3d28 c75f36 f5a44d ffe383'
ramps.aqua='143245 165668 198681 4fc7aa aaffd5'
ramps.fruit='4e1f35 9d2834 d4432b ff6742 ffd088'
for(let A of fieldNames){
 let i=pieces.length
 bone('Gear '+A,[0,0,0])
 const part=(m,y,z,a,b,c)=>orb(A+' detail',m,[0,y,z],[a,b,c],.56,10,6)
 const shaft=(m,y,z,v,w,r)=>sweep(A+' grip',m,[[0,y,z,r],[0,v,w,r]],8,[1,0,0])
 if(['Chop','Mine','Dig','Fish'].includes(A)){
 shaft('leather',-4,0,13,0,.88);shaft('copper',-3,0,3,0,1.12)
 for(let y of [-3,3,10])part('gold',y,0,1,.48,1.1)
 }
 if(A==='Chop'){
 part('steel',12,1,1.5,2.6,2.75);part('steel',11.6,3.6,.88,3.8,1.3);part('snow',11.6,4.7,.45,3.6,.45);part('brass',12,0,1.8,1.2,.98)
 }
 if(A==='Mine'){
 sweep('Pick','steel',[[0,9,-6,.25],[0,11,-4,1],[0,12,0,1.7],[0,11,4,1],[0,9,6,.25]],10,[1,0,0]);part('copper',12,0,1.8,1.65,1.6)
 }
 if(A==='Dig'){part('steel',13,0,2.7,3.4,2.2);part('steel',15,0,1.9,2.2,1.55);part('snow',16,0,1.55,.65,1)}
 if(A==='Plant'){part('gold',0,2.8,1,1.3,.8);part('leaf',1,3.4,.88,1.5,.65)}
 if(A==='Water'){
 part('aqua',-4,1,3.3,3.8,4.1);part('brass',-1,1,3.48,.57,4.25)
 shaft('aqua',-5,4,-.6,10,.93);part('gold',-.5,10,1.55,1.35,1.2)
 shaft('aqua',-1,-2,2,-2,.63);shaft('aqua',2,-2,2,4,.63);shaft('aqua',2,4,-1,4,.63)
 }
 if(A==='Fish'){
 shaft('brass',12,0,23,0,.62);part('gold',23,0,1,.7,.7);part('steel',-2,1.8,1.5,1.9,1.8)
 }
 if(A==='Eat'){orb('Apple','fruit',[0,2,1],[3,3,3],.81);shaft('bark',4,1,6,1,.55);part('leaf',5,2.5,.8,.7,1.65)}
 if(A==='Drink'){part('aqua',-.5,0,2.85,3.25,2.55);part('brass',2.7,0,1.3,1.55,1.35);part('gold',4,0,1.55,.65,1.55)}
 for(let p of pieces.slice(i))p.gear=A
}
// Return pitch, knee compression, grip height, forward reach and shaft angle.
function fieldKey(A,t){
 const arc=(a,b,c,d)=>ease((t-a)/(b-a))*ease((d-t)/(d-c))
 let up=arc(0,.31,.36,.57),hit=arc(.34,.56,.62,1),q=arc(0,.32,.7,1),r=sin(TAU*t)
 if(A==='Chop'||A==='Mine'){
 let m=A==='Mine'
 return [.12-.26*up+(m?.58:.36)*hit,1.5-1.3*up+3*hit,16+12*up-(m?5:1)*hit,9+2*up+4*hit,.46-.66*up+(m?1.58:1.12)*hit]
 }
 if(A==='Dig'){
 let sink=arc(.1,.39,.53,.74),throwing=arc(.53,.77,.79,1)
 return [.25+.48*sink-.36*throwing,1+4*sink,17-5*sink+4*throwing,11+2*sink,1.74+.64*sink-.7*throwing]
 }
 if(A==='Plant')return [.12+.62*q,5.5*q,15-10*q,8+6*q,1.22*q]
 if(A==='Water')return [.08+.29*q,1+1.7*q,16+2*q,9+4*q,.1+.85*q+.045*r]
 if(A==='Fish'){
 let cast=arc(0,.13,.14,.26),wait=arc(.14,.26,.76,.86),catching=arc(.76,.87,.9,1)
 return [.13-.34*cast+.12*wait-.33*catching,1+wait,18+6*cast+5*catching,9-5*cast+3*wait,.39-1.09*cast+.71*wait-.61*catching+.03*sin(6*TAU*t)]
 }
 let sip=A==='Drink',chew=sin(3*TAU*t)**2*q
 return [.04-.12*q,0,15+(sip?15:13)*q-.9*chew,7+6*q,(sip?-.87:-.53)*q]
}
function fieldPose(n,A,t){
 if(!fieldClips[A])return [0,0,0,0,0,0]
 let [pitch,dip,y,z,angle]=fieldKey(A,t),s=n.endsWith('-1')?-1:1
 let meal=A==='Eat'||A==='Drink',q=ease(t/.32)*ease((1-t)/.3)
 let x=meal?8-6*q:A==="Chop"||A==="Mine"?11.5:8
 if(n.startsWith('Gear '))return [angle,0,0,-x,y,z]
 if(n==='Torso')return [pitch,0,0,0,-dip,0]
 if(n==='Head')return [meal?(A==='Drink'?-.24:.12)*q+.035*sin(6*TAU*t):-.53*pitch,0,0,0,0,0]
 if(n==='Pack')return [-.18*pitch,0,0,0,0,0]
 if(n.startsWith('Leg')||n.startsWith('Boot')){
 let thigh=.21*dip,d=-6+dip,h=.1+s*2*dip/5
 return n.startsWith('Leg')?[-pitch-thigh,0,0,0,0,0]:[thigh,0,0,0,6+d*cos(thigh)-h*sin(thigh),d*sin(thigh)+h*cos(thigh)-.1]
 }
 if(/^(Arm|Glove)/.test(n)){
 if(s>0)return n.startsWith('Arm')?[.58*pitch+.21,0,.32,0,0,0]:[-.67,0,0,0,0,0]
 let Y=23-dip+11*(cos(pitch)-1)-y,Z=z-11*sin(pitch)
 const L=Math.hypot(Y,Z),fore=Math.hypot(5.4,1.2),upper=Math.max(4,L-fore+.02)
 const a=Math.atan2(Z,Y)-Math.acos(limitUnit((L*L+upper*upper-fore*fore)/(2*L*upper)))
 let b=Math.atan2(Z-upper*sin(a),Y-upper*cos(a))-Math.atan2(1.2,5.4)
 if(b-a>PI)b-=TAU
 if(n.startsWith('Arm'))return [-a-pitch,0,0,9.45-(meal?8:x),0,0]
 return [a-b,0,0,meal?8-x:0,3.5-upper,0]
 }
 if(meal&&n==='Mouth')return [0,0,0,0,0,-3.5*q]
 if(meal&&n==='Yawn')return [0,0,0,0,0,-3.5*(1-q)]
 return expression(n,'Idle',t)
}
const social={...fieldClips,...workClips,...lowClips,Blink:12,'Look around':66,'Look up':34,'Look down':34,'Foot tap':36,Examine:50,Stretch:52,Yawn:64,'Sit down':22,Sit:60,'Stand up':24,'Lie down':48,Sleep:96,'Wake up':60,Wave:40,Bow:36,Celebrate:45,Sad:56,Surprised:27,Think:72,'Pet Bóbr':60,'Hug Bóbr':72}
const duo=act=>act==='Pet Bóbr'||act==='Hug Bóbr'
const socialOnce=Object.keys(social).filter(a=>!workLoops.includes(a)&&!['Crouch','Crouch walk','Sit','Sleep','Foot tap'].includes(a))
// Separate animated face parts. Closed lids, mouth and brows move independently.
function groupFace(n,match){
 let k=bone(n,[0,38,12],head)
 for(let p of pieces)if(p.parent===head&&match.includes(p.name))p.parent=k
}
groupFace('Eyes',['Eye','Catchlight'])
groupFace('Brows',['Brow'])
groupFace('Mouth',['Smile'])
bone('Lids',[0,38,12],head)
for(let s of [-1,1])sweep('Closed lid','eye',[[s*3.24,38.26,13.64,.21],[s*4.77,38.05,13.38,.42],[s*6.33,38.42,12.7,.25]],8)
bone('Yawn',[0,34,13],head)
orb('Open mouth','ink',[0,34.1,13.8],[1.73,1.56,.6])
orb('Lip','peach',[0,33.48,14.28],[1,.53,.24])
parent=head
// Pose in torso space. Aim each sleeve and forearm independently, then
// convert the forearm direction into its sleeve's local frame.
function chinPose(n,s,t){
 const q=ease((t-(s>0?0:.09))/.28)*ease((1-t-(s>0?0:.06))/.25)
 const U=s>0?[5.5,22.5,3.1]:[-6.3,21.9,3.25]
 const E=s>0?[4.05,20.75,9.45]:[-4.65,18.4,8.5]
 const F=s>0?[-.32,27.3,11.4]:[2.08,19.16,10.25]
 function aim(v,lat,down,depth){
 const length=Math.hypot(lat,down,depth),h=Math.hypot(lat,down)
 const ratio=Math.max(-1,Math.min(1,length*unit(v)[0]/h))
 const rad=Math.asin(ratio)
 return [Math.atan2(depth,h*cos(rad))-Math.atan2(v[2],-v[1]),rad-Math.atan2(lat,down)]
 }
 let [ax,az]=aim(sub(E,U),1.3*s,3.5,0)
 if(n.startsWith('Arm'))return [ax*q,0,s*.085*(1-q)+az*q,(U[0]-7.4*s)*q,(U[1]-23)*q,U[2]*q]
 const local=([x,y,z])=>{let h=y*cos(ax)+z*sin(ax);return [x*cos(az)+h*sin(az),-x*sin(az)+h*cos(az),z*cos(ax)-y*sin(ax)]}
 const [gx,gz]=aim(local(sub(F,E)),.75*s,5.4,1.2)
 const u=.75*s*cos(gz)+5.4*sin(gz),v=.75*s*sin(gz)-5.4*cos(gz)
 const hand=[u,v*cos(gx)-1.2*sin(gx),v*sin(gx)+1.2*cos(gx)]
 const off=sub(sub(local(sub(F,U)),hand),[s*1.3,-3.5,0])
 return [-.11*(1-q)+gx*q,0,gz*q,off[0]*q,off[1]*q,off[2]*q]
}
function restPose(n,A,t){
 const s=n.endsWith('-1')?-1:1,down=A==='Lie down',wake=A==='Wake up'
 let f=down?ease((t-.08)/.78):wake?1-ease((t-.29)/.55):1
 let breathe=A==='Sleep'?sin(TAU*t):0
 let brace=down?ease(t/.25)*ease((.94-t)/.27):wake?ease((t-.15)/.22)*ease((.91-t)/.27):0
 let settle=down?sin(PI*sat((t-.7)/.3)):0
 let stretch=wake?ease((t-.07)/.19)*ease((.6-t)/.3):0
 let rub=wake?ease((t-.59)/.16)*ease((.96-t)/.12):0
 let close=down?ease((t-.57)/.18):wake?1-ease((t-.08)/.07)+ease((t-.19)/.06)*ease((.37-t)/.06):1
 let tilt=-1.50*f-.035*settle+.018*breathe
 if(n==='Torso')return [-.13+.17*f+.15*brace,-.12*f,tilt,-8*ease((f-.1)/.9),0,0]
 if(n==='Head')return [.14+.115*f+.025*breathe+.12*rub-.18*stretch,-.12*f,.245*f+.21*brace-.12*stretch,0,0,0]
 if(n==='Pack')return [.025*breathe,0,0,0,0,0]
 if(n==='Cloak')return [0,0,0,0,0,0]
 if(n.startsWith('Leg'))return [-1.39+f*(s>0?.96:.65)-.21*brace+.16*stretch,0,(s>0?.112:.38)*f,0,0,0]
 if(n.startsWith('Boot'))return [.23+f*(s>0?.63:.96)-.24*stretch,0,0,0,0,0]
 if(n.startsWith('Arm')){
 if(s>0)return [-.82-.82*f+.97*brace,0,.205-.54*f+.58*brace,0,0,0]
 return [-.82-.18*f-.15*stretch-.25*rub+.055*breathe,0,-.205+.48*f-1.56*stretch,-1.1*stretch,0,0]
 }
 if(n.startsWith('Glove'))return [s>0?-.45-1.18*f+1.04*brace:-.45-1.18*f+.84*stretch-1.24*rub,0,s>0?-.27*f:.46*f,0,-f*.9-rub,0]
 const hide=n==='Lids'?1-close:n==='Eyes'?close:n==='Mouth'?stretch:n==='Yawn'?1-stretch:0
 return [0,0,0,0,0,-3.5*hide]
}
function expression(n,A,t){
 if(workClips[A])return workPose(n,A,t)
 if(lowClips[A])return lowPose(n,A,t)
 if(['Lie down','Sleep','Wake up'].includes(A))return restPose(n,A,t)
 const s=n.endsWith('-1')?-1:1,r=t*TAU,a=sin(r),b=cos(r)
 const windowed=(start,peak,end,off)=>ease((t-start)/(peak-start))*(1-ease((t-end)/(off-end)))
 let q=windowed(0,.28,.72,1),k=sin(PI*t)**2,shut=0,open=0,brow=0
 let lean=0,twist=0,tilt=0,nod=.022*a,look=0,ear=0,arm=.04*s*a,spread=.085,elbow=-.11,leg=0,boot=0,up=0,z=0,pack=0,extend=0
 switch(A){
 case 'Blink':shut=windowed(.22,.38,.6,.78);nod=.05*shut;break
 case 'Look around':{
 let turn=windowed(.02,.14,.32,.46)-windowed(.46,.63,.81,.98)
 look=.91*turn;twist=.28*turn;ear=.085*turn;nod=-.09*k;shut=windowed(.38,.416,.44,.49);break}
 case 'Look up':case 'Look down':{
 let sign=A==='Look up'?-1:1;nod=.55*sign*q;lean=.095*q*sign;arm=.13*q*sign;brow=.65*q;break}
 case 'Foot tap':
 if(s===1){let f=(1-cos(2*r))/2;boot=-.45*f;leg=-.11*f}
 tilt=.04*a;nod=.056*sin(2*r);arm=.14*a*s;break
 case 'Examine':lean=.43*q;nod=.19*q;ear=-.21*q;look=.29*a*q;leg=-.81*q;boot=.4*q;arm=s>0?-.25*q:.38*q;elbow=-.11-(s>0?1.48:.42)*q;break
 case 'Stretch':case 'Yawn':{
 let y=A==='Yawn';q=windowed(.04,.32,.65,.97)
 lean=-.14*q;nod=-.19*q;ear=.11*a*q;shut=y?windowed(.13,.23,.68,.82):0;open=y?windowed(.11,.28,.62,.84):0
 spread+=(y&&s<0?.15:2.11)*q;arm=(y&&s<0?-1.47:-.22)*q;elbow-=q*(y&&s<0?1.38:.27);extend=1.4*q;break}
 case 'Sit down':case 'Sit':case 'Stand up':{
 let sit=A==='Sit down'?ease(t):A==='Stand up'?ease(1-t):1
 let lie=0
 let flex=(A==='Sit down'||A==='Stand up')?k:0
 lean=.48*flex-.13*sit+.13*lie;tilt=-1.44*lie;nod=-.23*flex+.14*sit+.22*lie
 leg=-1.39*sit-.93*flex+.69*lie;boot=.23*sit+1.15*flex+.79*lie
 arm=-.82*sit+.29*lie+.47*flex;elbow-=.34*sit+.13*lie;spread+=.12*sit
 z=0;ear=.16*lie;shut=ease((lie-.35)/.4)
 if(A==='Sleep'){nod+=.05*a;arm+=.07*a;pack=.045*a}
 if(A==='Sit'){look=.21*a;nod+=.035*sin(2*r);shut=windowed(.63,.67,.7,.74)}
 if(A==='Wake up'){let rub=windowed(.6,.75,.86,1);nod+=.34*rub;arm-=.73*rub;elbow-=1.05*rub}
 break}
 case 'Wave':{
 let f=windowed(.02,.22,.79,1);ear=.17*f;tilt=-.08*f;look=-.14*f
 if(s<0){spread+=f*(2.08+.37*sin(3*r));arm=.14*f;elbow-=.54*f;extend=2.1*f}
 break}
 case 'Bow':lean=.86*q;nod=.21*q;arm=.57*q;elbow-=.4*q;shut=q;leg=-.95*q;boot=.11*q;break
 case 'Celebrate':{
 let f=windowed(.12,.28,.69,.95),spring=windowed(.02,.11,.14,.26)+windowed(.64,.73,.77,.95)
 up=9*Math.max(0,1-((t-.45)/.23)**2)
 lean=.28*spring;spread+=2.08*f;arm=-.18*f;elbow-=.38*f;ear=.19*sin(r*2)*f
 leg=-1.5*spring-(s<0?.89:.2)*f;boot=1.17*spring+(s<0?.22:1.18)*f;open=f;break}
 case 'Sad':lean=.25*q;nod=.34*q;ear=-.11*q;arm=-.41*q;shut=windowed(.23,.34,.69,.82);brow=-.5*q;leg=-.46*q;boot=.18*q;break
 case 'Surprised':q=windowed(.02,.13,.56,1);lean=-.22*q;nod=.11*q;arm=-.95*q;spread+=.78*q;elbow-=.61*q;brow=1.4*q;open=q;break
 case 'Think':{
 if(n.startsWith('Arm')||n.startsWith('Glove'))return chinPose(n,s,t)
 lean=.064*q;look=-.095*q+.078*a*q;ear=.09*q;nod=.03*q;brow=.38*q;shut=windowed(.54,.57,.59,.63);break}
 case 'Pet Bóbr':case 'Hug Bóbr':{
 let hug=A==='Hug Bóbr';q=windowed(.01,.26,.76,1);let pat=sin(3*r)*q
 lean=(hug?.31:.25)*q;leg=-1.73*q;boot=1.27*q;nod=.09*q;ear=(hug?.28:.09)*q
 arm=(hug?-1.09:s<0?-1.67+.18*pat:.03)*q;elbow-=(hug?.61:s<0?.36:.55)*q;spread+=hug?.08*q:-.18*q
 extend=(hug?2.1:s<0?2.2:0)*q;shut=hug?windowed(.26,.35,.68,.79):0;break}
 }
 if(n==='Torso')return [lean,twist,tilt,-10*ease((-tilt-.06)/1.38),up,z]
 if(n==='Head')return [nod,look,ear,0,0,0]
 if(n==='Pack')return [pack,0,0,0,0,0]
 if(n==='Cloak')return [0,0,0,0,0,0]
 if(n.startsWith('Arm'))return [arm,0,s*spread,s*3.3*ease((spread-.54)/1.3),0,0]
 if(n.startsWith('Glove'))return [elbow,0,0,0,-extend,0]
 if(n.startsWith('Leg'))return [leg,0,0,0,0,0]
 if(n.startsWith('Boot'))return [boot,0,0,0,0,0]
 let off= n==='Eyes'?shut:n==='Lids'?1-shut:n==='Mouth'?open:n==='Yawn'?1-open:0
 return [0,0,0,0,n==='Brows'?brow:0,-3.5*off]
}

if(typeof module!=='undefined')module.exports={bones,pieces,ramps,pose,social}

const nightClips={'Hold torch':48,'Torch walk':16,'Torch run':9,'Torch crouch':48,'Raise torch':16,'Lower torch':16,'Torch sweep':60,'Torch inspect':48,Point:32,Beckon:40,'Shield eyes':42,Shiver:32}
// (added here: the torch stays in his hand through these too)
for(let [k,v] of [['Crouch walk',20],['Crouch down',8],['Rise',10],['Jump',10],['Land',6]])nightClips['Torch '+k.toLowerCase()]=v
const torchAction=a=>!!nightClips[a]&&a.toLowerCase().includes('torch')
const nightOnce=['Raise torch','Lower torch','Torch inspect','Point','Beckon','Shield eyes']
const gaitFor={'Torch walk':'Walk','Torch run':'Run','Torch crouch':'Crouch','Torch crouch walk':'Crouch walk','Torch crouch down':'Crouch down','Torch rise':'Rise','Torch jump':'Jump','Torch land':'Land'}
function nightPose(n,a,t){
 const r=TAU*t,q=ease(t/.28)*ease((1-t)/.27),s=n.endsWith('-1')?-1:1
 let p=pose(n,gaitFor[a]||'Idle',t)
 if(torchAction(a)){
 const sweep=a==='Torch sweep'?sin(r):0,low=a==='Raise torch'?1-ease(t):a==='Lower torch'?ease(t):0
 const search=a==='Torch inspect'?q:0,walk=a==='Torch walk'||a==='Torch run'
 if(n==='Arm-1')return [-.87+.96*low+.43*search+.14*sweep+(walk?.11:.035)*sin(r),.07,-.76-.23*sweep,0,0,0]
 if(n==='Glove-1')return [-1.06+.35*low+.32*search+.06*cos(r),0,-.1,0,0,0]
 if(n==='Head'){p[1]+=-.22-.54*sweep;p[0]+=.48*search+.14*low-.05}
 if(n==='Arm1'&&!walk)p[0]+=.22*search
 return p
 }
 if(a==='Shiver'){
 if(n.startsWith('Arm'))return [-.68+.09*sin(4*r),0,s*.32,0,.4*cos(4*r),0]
 if(n.startsWith('Glove'))return [-1.42,0,-s*1.28,0,0,0]
 if(n==='Head'){p[0]+=.23;p[2]+=.052*sin(4*r)}
 if(n==='Torso')p[3]+=.38*sin(4*r)
 return p
 }
 const pointing=a==='Point',beckon=a==='Beckon'
 if(n==='Arm-1'){p[0]+=q*((pointing?-1.52:beckon?-1.06:-1.92)-p[0]);p[2]-=.21*q}
 if(n==='Glove-1'){p[0]+=q*((pointing?.14:beckon?-.92+.68*cos(3*r):-.89)-p[0]);p[2]+=(pointing?0:.6)*q}
 if(n==='Head'){p[1]-=.47*q;p[0]+=(pointing?-.08:beckon?.15*sin(3*r):-.28)*q}
 return p
}

const crate=bone('Crate',[0,6,14])
Object.assign(ramps,{oak:'502531 813c2a ae582d d9853c ffba5b',rim:'683025 99532f cb793f f4ac54 ffdd83'})
function plank(name,m,x,y,z,a,b,c,angle=0){
 const P=[],N=[],I=[]
 for(let k=0;k<3;k++)for(let side of [-1,1]){
 let start=P.length
 for(let [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
 let q=[0,0,0],nor=[0,0,0];nor[k]=q[k]=side;q[(k+1)%3]=i;q[(k+2)%3]=j*side
 const rot=([u,v,w])=>[u*cos(angle)-v*sin(angle),v*cos(angle)+u*sin(angle),w]
 P.push(add(rot([q[0]*a/2,q[1]*b/2,q[2]*c/2]),[x,y+6,z+14]));N.push(rot(nor))
 }
 I.push(start,start+1,start+2,start,start+2,start+3)
 }
 pieces.push({name,mat:m,parent:crate,P,N,I})
}
plank('Box','hide',0,0,0,13.7,11.7,10.6)
for(let s of [-1,1]){
 for(let k=-1;k<=1;k++){
 plank('Panel',k?'oak':'leather',4.1*k,0,s*5.34,3.8,10,.45)
 plank('Slat','oak',s*7.32,3.06*k,0,.47,2.77,10)
 }
 plank('Post','rim',s*6.4,0,0,1.85,12,11.6)
 for(let j of [-1,1]){
 plank('Rail','rim',0,5.08*j,s*5.67,14.7,1.84,.95)
 orb('Pin','sole',[s*6.25,6+j*5.03,20.16],[.49,.48,.25],1,8,6)
 }
 plank('Brace','rim',0,0,5.84,13.2,1.37,.81,s*.63)
 plank('Lid','rim',0,5.79,2.63*s,10.6,.42,4.91)
}
plank('Seal','teal',0,0,6.36,3.8,3.8,.53,PI/4)
plank('Stamp','gold',0,0,6.7,1.9,1.9,.36,PI/4)
ramps.teal='122738 16424a 16706a 31aa89 7adaac'
function cargoPose(name,act,t){
 const carry=act==='Carry',hold=act==='Hold',q=carry||hold?1:act==='Lift'?t:act==='Lower'?1-t:0
 if(!q)return name==='Crate'?[0,0,0,0,0,0]:basePose(name,act,t)
 const g=ease(q/.40),rise=ease((q-.4)/.53),bend=g-rise,r=t*TAU,a=sin(r),b=cos(r),side=name.endsWith('-1')?-1:1
 const pitch=.51*bend+.065*rise,drop=5.2*bend,shift=-1.45*bend
 const bob=carry?.76*a*a:hold?.20*a:0
 const cy=6+11.7*rise+bob,cz=14-2.2*rise
 if(name==='Crate')return [0,0,0,0,cy-6,cz-14]
 if(carry&&/^(Leg|Boot)/.test(name))return gait(name,act,t)
 if(name==='Torso')return [pitch,0,0,0,bob-drop,shift]
 if(name==='Head')return [-.16*bend+.09*g-.09*rise,carry?.046*a:0,0,0,.5*bend,0]
 if(name==='Pack')return [-pitch*.26,0,0,0,carry?.34*sin(2*r):0,-.3*bend]
 if(name==='Cloak')return [.1*g,0,0,0,0,0]
 if(name.startsWith('Leg'))return [-pitch-1.06*bend-(carry?.48*side*a:0),0,0,0,0,0]
 if(name.startsWith('Boot')){
 let k=1.06*bend+(carry?.48*side*a:0),dy=-6+drop-bob+(carry?1.55*Math.max(0,-side*b):0),dz=.1-shift+(carry?5.7*side*a:0)
 return [k,0,0,0,6+dy*cos(k)-dz*sin(k),dy*sin(k)+dz*cos(k)-.1]
 }
 // Solve a planar elbow bend, then place the glove so its palm meets the rail.
 const sy=12+bob-drop+11*cos(pitch),sz=shift+11*sin(pitch)
 const dy=sy-(cy+1.9*(1-rise)-.25*rise),dz=cz-2.05-sz
 const dist=Math.hypot(dy,dz),fore=Math.hypot(5.4,1.2),upper=Math.max(4.65,dist-fore+.03)
 const elbow=Math.acos(Math.min(1,(dist*dist+upper*upper-fore*fore)/(2*dist*upper)))
 const ang=Math.atan2(dz,dy)-elbow
 const wrist=Math.atan2(dz-upper*sin(ang),dy-upper*cos(ang))-Math.atan2(1.2,5.4)
 if(name.startsWith('Arm'))return [(-ang-pitch)*g,0,.0851*side*(1-g),side*.53*g,0,0]
 if(name.startsWith('Glove'))return [(ang-wrist)*g-.11*(1-g),0,0,0,(3.5-upper)*g,0]
 return [0,0,0,0,0,0]
}

const shades={
 Pearl:['555472 9191ac bfc4d0 e4e6e4 fffbee','3e405e 666d89 9099ae bdc8d6 edeade'],
 Rose:['562542 9c3459 d35376 f28694 ffc2b1','40203b 732848 a2385c ca5173 f28a99'],
 Ice:['203460 315896 5197c8 86cce0 d0fff5','1b294a 243f74 386aa2 539dc8 89d7eb'],
 Mint:['123839 206254 439c73 77d890 c8f3ae','10273a 194441 28765c 50ab77 93de92'],
 Moss:['22322c 395523 5d8527 89ab34 c9dc64','162632 254031 396135 619136 9ab943'],
 Fjord:['142639 1c4858 20777a 34aaa1 7cdebb','151f32 213752 315471 438091 66bea6'],
 Ember:['491d30 882337 be3936 eb5941 ff975b','34192b 5e2237 8a303a c34336 e97543'],
 Honey:['5e2733 a14a2c d5832e f4b348 ffe18b','4b232c 853e2d b96429 dc9132 fbc45a'],
 Dusk:['2b2042 443365 7353a4 9b78ce d0b3ff','211c3d 302853 503f85 715bb1 a289db'],
 Slate:['141a29 242c41 39465f 536680 8b9db2','111424 1c2336 2c384c 46516a 687b96'],
 Linen:['6e4440 aa7161 d8a387 ffe1b4 fff3d5','522f34 7d504d b7826b e2b790 ffe0af'],
 Hide:[ramps.leather,ramps.boot]
}
const looks={
 Chef:['Toque','Pearl','Pearl','Ember','Slate',false,false,false,'Chef jacket','Pearl'],
 Baker:['Beret','Ember','Linen','Honey','Hide',false,false,false,'Apron','Pearl'],
 Miner:['Lamp','Honey','Slate','Ember','Hide',false,false,true,'Bib','Hide'],
 Angler:['Angler','Moss','Linen','Honey','Hide',true,false,false,'Bib','Fjord'],
 Gardener:['Straw','Honey','Mint','Ember','Hide',false,false,false,'Bib','Ice'],
 Shepherd:['Bobble','Fjord','Slate','Pearl','Hide',true,false,true,'Knit','Pearl'],
 Aviator:['Pilot','Hide','Honey','Pearl','Hide',false,true,true,'Waistcoat','Hide'],
 Monarch:['Crown','Ember','Ember','Pearl','Slate',false,true,true,'Armour','Pearl'],
 Bard:['Plume','Mint','Dusk','Rose','Hide',false,true,false,'Waistcoat','Honey'],
 Dandy:['Top hat','Slate','Pearl','Rose','Slate',false,false,false,'Waistcoat','Slate'],
 Cub:['Bear','Hide','Rose','Linen','Hide',false,false,true,'Knit','Linen'],
 Mariner:['Rain','Honey','Honey','Ice','Slate',false,false,true,'Knit','Fjord'],
 Ranger:['Hood','Moss','Moss','Ember','Hide',true,true,true],
 Courier:['Cap','Honey','Fjord','Honey','Slate',true,false,true],
 Scout:['Hair','Moss','Slate','Fjord','Hide',false,false,true],
 Highland:['Cap','Ember','Dusk','Linen','Slate',true,true,true],
 Knight:['Hood','Slate','Slate','Ember','Slate',false,true,true],
 Sailor:['Hair','Honey','Fjord','Ember','Hide',false,false,false]
}
for(const a of Object.values(looks))if(a.length===8)a.push('Plain','Hide')
const fields=['hat','hoodColour','tunic','scarfColour','boots','pack','cloak','scarf','layer','trim']
const outfitOf=k=>Object.fromEntries(fields.map((f,i)=>[f,looks[k][i]]))
let outfit=outfitOf('Ranger')
for(let [k,a] of Object.entries(shades))a.forEach((v,i)=>ramps[k+i]=v)
const normalCount=pieces.length
parent=head
orb('Back hair','hair',[0,40.5,-1],[13.45,10.5,11.7],.88,22,16)
for(let s of [-1,1]){
 orb('Side curls','bang',[s*10.7,39,4.1],[2.42,6.45,5.8],.92,14,10,-s*.19)
 sweep('Lock','hair',[[s*11,39,1,2.6],[s*11.2,35,.5,2.15],[s*10.7,31,1,.1]])
}
sweep('Quiff','bang',[[-8,46,4,.1],[-4,49,4,3.6],[2,51,3.1,2.3],[6,54,3,.1]])
orb('Cap','leaf',[0,47,-1],[14.5,7.7,13.6],.83,24,12)
orb('Cap band','pine',[0,45.4,.2],[14.96,2.31,14.1],.6,24,10)
orb('Cap pin','gold',[-8.6,46,11.9],[1.63,1.63,.8],.6)
for(let p of pieces.slice(normalCount))p.extra=true
const layers=['Plain','Apron','Bib','Chef jacket','Armour','Waistcoat','Knit']
const hats=['Hood','Cap','Hair']
function sew(slot,style,fn){
 const start=pieces.length
 if(slot==='hat')hats.push(style)
 fn()
 for(const p of pieces.slice(start))Object.assign(p,{slot,style,extra:true})
}
parent=head
const hatStyle=(s,f)=>sew('hat',s,f)
const dome=()=>orb('Crown','H',[0,47,0],[14.4,7.7,13.9],.79,24)
const band=(m='D',y=46)=>orb('Ribbon',m,[0,y,0],[14.95,2,14.55],.42,24)
const brim=(w,m='H')=>orb('Brim',m,[0,45,0],[w,1.24,w-.6],.78,32)
hatStyle('Toque',()=>{
 lathe('Pleats','D',[[44,0,0],[44,14.4,14],[51,14,13],[51,0,0]])
 for(let i=0;i<8;i++)orb('Puff','H',[10*cos(i*PI/4),51.6,9*sin(i*PI/4)],[6.9,4.7,6.9],.85)
 orb('Puff','H',[0,53,0],[11,4.4,11])
})
hatStyle('Angler',()=>{
 dome();brim(18);band('A',47)
 for(let i=-1;i<=1;i++)orb('Fly',i?'cream':'red',[-8+i*2,47,12+i*1.3],[.8,1.9,.8],.8)
})
hatStyle('Lamp',()=>{
 dome();brim(15.8);band('hide',47)
 for(let [z,r,m] of [[14,4.3,'brass'],[15,3.35,'ink'],[16,2.65,'gold'],[16.7,1.85,'snow']])orb('Lamp',m,[0,48,z],[r,r,1])
})
hatStyle('Bobble',()=>{
 dome();band('A');band('D',49);orb('Pom','A',[0,54,-1],[3.8,3.6,3.8])
})
hatStyle('Straw',()=>{
 dome();brim(21,'D');brim(20.5);band('A',47)
 for(let i=0;i<6;i++)orb('Petal','snow',[-9+2*cos(i*PI/3),47+2*sin(i*PI/3),12-cos(i*PI/3)],[1.2,1.2,1])
 orb('Centre','gold',[-9,47,13.3],[1.3,1.3,1])
})
hatStyle('Top hat',()=>{
 brim(17);lathe('Silk','H',[[45,14,14],[50,13,13],[56,14.5,14.5],[56,0,0]],1,28);band('A',47)
 orb('Pin','gold',[-9,47,12],[1.7,1.7,1])
})
hatStyle('Crown',()=>{
 band('gold')
 for(let i=0;i<10;i++){
 let a=i*PI/5,x=14*sin(a),z=14*cos(a)
 sweep('Point','gold',[[x,45,z,3],[x,48,z,3],[x*1.07,i%2?52:55,z*1.07,.2]])
 orb('Gem','H',[x*1.18,47,z*1.18],[1.35,1.8,1.35],.65)
 }
})
hatStyle('Pilot',()=>{
 dome();band('hide',47)
 for(let s of [-1,1]){
 orb('Flap','D',[14*s,40,1],[2,7,5])
 for(let [z,r,m] of [[13,4.7,'brass'],[14,3.8,'hide'],[15,3.1,'Fjord0']])orb('Goggles',m,[5*s,47,z],[r,r,1.6])
 orb('Glint','snow',[s*5-1,48,16.4],[1,.8,.45])
 }
})
hatStyle('Plume',()=>{
 dome();band('gold')
 sweep('Feather','A',[[-10,45,11,.2],[-13,49,9,2],[-16,53,6,2.8],[-21,56,3,.1]])
 orb('Brooch','brass',[-11,46,10],[2,2,2])
})
hatStyle('Bear',()=>{
 dome();band('D')
 for(let s of [-1,1]){
 orb('Ear','H',[11*s,52,0],[4.7,4.7,3.6])
 orb('Ear lining','A',[11*s,52,2.6],[2.9,2.9,1.5])
 }
})
hatStyle('Rain',()=>{
 dome();lathe('Storm brim','H',[[43,18,17,-2],[44,18,17,-2],[48,13,13],[48,0,0]])
 band('D',48)
})
hatStyle('Beret',()=>{
 band('D');orb('Beret','H',[-2,49,0],[16,5.5,14.6],.78,24,12,-.16)
 orb('Button','D',[-3,54,0],[1.6,1.3,1.6])
})
parent=body
orb('Neck','skin',[0,27,1],[3.8,4.7,3.7],.68)
orb('Collar','pine',[0,25.4,0],[6.2,1.8,5.4],.63)
const layer=(s,f)=>sew('layer',s,f)
const panel=(m,w,y,h,z)=>orb('Panel',m,[0,y,z],[w,h,.86],.34)
const buttons=(m,x)=>{for(let s of [-1,1])for(let y of [17,20,23])orb('Button',m,[x*s,y,6.85],[.86,.86,.5])}
for(let bib of [false,true])layer(bib?'Bib':'Apron',()=>{
 panel('L',6.6,12.3,4.6,6.8);panel('S',6.7,15.3,.8,7.3)
 panel('S',3.7,12,1.8,7.2)
 if(bib){
 panel('L',4.6,20,4.8,5.9)
 for(let s of [-1,1]){orb('Tie','S',[s*3.7,23,5.7],[1,3,1]);orb('Rivet','gold',[s*3.7,21.6,6.9],[.8,.8,.45])}
 }
})
layer('Chef jacket',()=>{panel('L',5.6,20,4.6,5.6);buttons('ink',2.9)})
layer('Armour',()=>{
 lathe('Mail','L',[[15,7.5,6],[18,8,6.5],[23,8.6,7],[25,7,5.8],[25,0,0]])
 orb('Badge','gold',[0,20,6.9],[2,2,.65],.4,12,8,.78)
 for(let p of pieces.filter(p=>p.name==='Sleeve')){parent=p.parent;let s=Math.sign(bones[parent].pivot[0]);orb('Pauldron','S',[9*s,23,0],[4.7,3.55,4.6],.6)}
 parent=body
})
layer('Waistcoat',()=>{
 for(let s of [-1,1])orb('Lapel','L',[3.1*s,20,5.6],[2.7,5.1,.93],.45,16,10,-s*.31)
 for(let y of [17,20,23])orb('Button','gold',[0,y,6.4],[.85,.85,.5])
})
layer('Knit',()=>{
 for(let y of [17,21])lathe('Stripe','L',[[y,7.5,5.9],[y+1.75,7.75,6.1]])
})

function dress(p,action){
 if(p.torch)return torchAction(action)?p.mat:null
 if(p.gear)return p.gear===action?p.mat:null
 let n=p.name,m=p.mat,o=outfit
 if(p.slot){
 if(o[p.slot]!==p.style)return null
 return m==='H'?o.hoodColour+'0':m==='D'?o.hoodColour+'1':m==='A'?o.scarfColour+'0':m==='L'?o.trim+'0':m==='S'?o.trim+'1':m
 }
 if(p.parent===crate)return ['Lift','Hold','Carry','Lower'].includes(action)?m:null
 if(!o.cloak&&p.parent===cape||!o.pack&&(p.parent===bag||n==='Harness'||n==='Stud'))return null
 if(p.extra){
 if(o.hat==='Hood'||n==='Quiff'&&o.hat!=='Hair'||n.startsWith('Cap')&&o.hat!=='Cap')return null
 if(n==='Cap'||n==='Cap band')return o.hoodColour+(n==='Cap'?0:1)
 }
 if(['Hood','Gold hood binding','Lining'].includes(n)){
 if(o.hat!=='Hood')return null
 return n==='Hood'?o.hoodColour+'0':m
 }
 if(m==='wine'||m==='red')return o.scarf?o.scarfColour+(m==='wine'?1:0):null
 if(m==='leaf'||m==='pine')return o.tunic+(m==='pine'?1:0)
 if(n==='Sole')return o.boots+'1'
 if(m==='boot'||n==='Cuff')return o.boots+(n==='Cuff'?0:1)
 return m
}

Object.assign(ramps,{fire:'ff641c ff641c ff7020 ff9d27 ffd340',heart:'ffdc52 ffda50 ffea72 fff39b fffcd0'})
{
 const start=pieces.length
 parent=gloveIndex
 lathe('Torch handle','leather',[[-3.35,0,0],[-3.25,1.1,1.1],[9,1.25,1.25],[9,0,0]])
 for(let y of [-2.8,3,8])orb('Binding','brass',[0,y,0],[1.5,.64,1.5],.5)
 lathe('Basket','hide',[[8,1,1],[10,2.5,2.5],[13,2.9,2.9],[13,0,0]])
 for(let y of [10,12])orb('Band','gold',[0,y,0],[2.95,.47,2.95],.5)
 const wick=pieces.length
 sweep('Flame','fire',[[0,12,0,1.8],[0,14,0,3.15],[.7,17,0,2.1],[-.35,19,0,1.1],[.8,22,0,.05]])
 for(let i of [-1,1]){
 sweep('Lick','fire',[[i*2,13,0,.75],[i*2.6,15,0,1.25],[i*3.5,18,0,.05]])
 orb('Core','heart',[0,14.7,2*i],[1.75,2.4,1.4])
 orb('Core','heart',[2*i,14.7,0],[1.4,2.4,1.75])
 }
 for(let i=start;i<pieces.length;i++)Object.assign(pieces[i],{torch:true,flame:i>=wick,extra:true})
}

const petOffset=bones.length
for(let [k,v] of Object.entries(companion.ramps))ramps['pet'+k]=v
for(let part of companion.pieces){
 pieces.push({...part,P:part.P.map(p=>mul(p,.60)),mat:'pet'+part.mat,parent:part.parent+petOffset,pet:true,extra:true})
}
function companionMatrices(M,view,action,t){
 const hug=action==='Hug Bóbr',q=ease(t/.26)*ease((1-t)/.24),root=mm(view,matrix(0,PI,0,0,0,24-(hug?3:0)*q))
 companion.bones.forEach(({name,pivot,up},i)=>{
  let p=companion.pose(name,'Idle',t),a=up<0?pivot:sub(pivot,companion.bones[up].pivot)
  if(name==='Head'){p[0]-=hug?.19*q:.08*cos(TAU*t*3)*q;p[1]*=.45}
  if(name.startsWith('Eye')&&hug)p[5]-=4*q
  if(name==='Tail')p[1]+=.19*sin(3*TAU*t)*q
  M.push(mm(up<0?root:M[up+petOffset],matrix(p[0],p[1],p[2],...a.map((v,k)=>(v+p[k+3])*.60))))
 })
}

function matrix(x,y,z,u,v,w){
 let a=cos(x),b=sin(x),c=cos(y),d=sin(y),e=cos(z),f=sin(z)
 return [c*e,-c*f,d,u,a*f+b*d*e,a*e-b*d*f,-b*c,v,b*f-a*d*e,b*e+a*d*f,a*c,w]
}
function mm(A,B){let C=[];for(let i=0;i<12;i+=4)for(let j=0;j<4;j++)C.push(A[i]*B[j]+A[i+1]*B[j+4]+A[i+2]*B[j+8]+(j===3?A[i+3]:0));return C}
let colors=Object.fromEntries(Object.entries(ramps).map(([k,s])=>[k,s.split(' ').map(x=>parseInt('ff'+x.slice(4)+x.slice(2,4)+x.slice(0,2),16)>>>0)]))
for(let p of pieces){
 let o=p.torch?[0,0,0]:p.pet?mul(companion.bones[p.parent-petOffset].pivot,.60):bones[p.parent].pivot
 p.V=new Float32Array(p.P.flatMap((v,i)=>[...sub(v,o),...p.N[i]]))
 p.S=new Float32Array(p.V.length/6*4)
}
const buffers={}
function render(canvas,n,yaw,tilt,action,t,_unused=false,bagOn=true,zoom=1,onlyBox=false){
 if(canvas.width!==n){canvas.width=canvas.height=n}
 let ctx=canvas.getContext('2d')
 let buf=buffers[n]??={pic:ctx.createImageData(n,n),depth:new Float32Array(n*n)}
 const Z=buf.depth,C=new Uint32Array(buf.pic.data.buffer),s=n*zoom/64
 Z.fill(-1000);C.fill(0);const normals=ctx.normals,emit=ctx.emit;if(normals)normals.fill(0) // (kept at hand: looking them up on the canvas for every pixel is slow in Firefox)
 const view=mm(matrix(-tilt,yaw,0,0,0,0),matrix(0,0,0,["Lie down","Sleep","Wake up"].includes(action)?-6:0,action==='Celebrate'?-33:-27,duo(action)?-10:action==='Bow'?-6:0)),M=[]
 bones.forEach(({name,pivot,up},i)=>{
 let a=pose(name,action,t),q=up<0?pivot:sub(pivot,bones[up].pivot)
 M.push(mm(up<0?view:M[up],matrix(a[0],a[1],a[2],a[3]+q[0],a[4]+q[1],a[5]+q[2])))
 })
 canvas.foot=[n/2+s*view[3],n/2-s*view[7]] // (added here: where the ground under him is in the picture)
 canvas.tip=null
 if(action==='Fish'){const m=M[bones.findIndex(b=>b.name==='Gear Fish')];canvas.tip=[Math.round(n/2+s*(m[1]*23+m[3])),Math.round(n/2-s*(m[5]*23+m[7]))]} // (added here: the end of his rod, for the line)
 if(duo(action))companionMatrices(M,view,action,t)
 let stick,flame
 if(emit)emit.fill(0)
 canvas.lamp=null
 if(torchAction(action)){
 const hand=mm(M[gloveIndex],matrix(0,0,0,-.75,-5.4,1.2))
 let phase=t*TAU,f=.55*sin(phase*3)+.32*sin(phase*5)+.13*cos(phase*7)
 stick=mm(view,matrix(.81+(action==='Torch inspect'?.4*sin(phase/2)**2:0),0,.56,0,0,0))
 for(let i of [3,7,11])stick[i]=hand[i]
 for(let j of [1,5,9])stick[j]*=1.55
 const wick=mm(stick,matrix(0,0,0,0,12,0))
 flame=mm(view,matrix(-.07+.1*sin(phase*2),0,.14*f,0,0,0))
 for(let i of [3,7,11]){flame[i-2]*=1+.13*f;flame[i]=wick[i]-12*flame[i-2]}
 const center=mm(flame,matrix(0,0,0,0,16,0))
 canvas.lamp=[Math.round(n/2+s*center[3]),Math.round(n/2-s*center[7]),Math.round(center[11]),Math.round(100+10*f)]
 }
 for(let piece of pieces){
 if(piece.pet&&!duo(action))continue
 let {parent,V,S,I,mat}=piece
 if(onlyBox&&parent!==crate)continue
 if(!piece.pet)mat=dress(piece,action);if(!mat)continue
 if(!bagOn&&(parent===bag||piece.name==='Harness'||piece.name==='Stud'))continue
 const m=piece.torch?(piece.flame?flame:stick):M[parent],ramp=colors[mat],lx=-.47*m[0]+.68*m[4]+.56*m[8],ly=-.47*m[1]+.68*m[5]+.56*m[9],lz=-.47*m[2]+.68*m[6]+.56*m[10]
 for(let i=0,k=0;i<V.length;i+=6,k+=4){
 let x=V[i],y=V[i+1],z=V[i+2]
 S[k]=(x*m[0]+y*m[1]+z*m[2]+m[3])*s+n*.5
 S[k+1]=n*.5-(x*m[4]+y*m[5]+z*m[6]+m[7])*s
 S[k+2]=x*m[8]+y*m[9]+z*m[10]+m[11]
 S[k+3]=V[i+3]*lx+V[i+4]*ly+V[i+5]*lz
 }
 for(let j=0;j<I.length;j+=3){
 let a=I[j]*4,b=I[j+1]*4,c=I[j+2]*4
 let ax=S[a],ay=S[a+1],bx=S[b],by=S[b+1],cx=S[c],cy=S[c+1],dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,D=dx*ey-ex*dy
 if(D>=-.000001)continue
 let x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)-.5)),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(n-1,Math.floor(Math.max(ay,by,cy)-.5))
 if(x1<x0||y1<y0)continue
 let z=S[a+2],uz=S[b+2]-z,vz=S[c+2]-z,l=S[a+3],ul=S[b+3]-l,vl=S[c+3]-l
 for(let y=y0;y<=y1;y++){const ue=(y+.5-ay)*ex,ve=(y+.5-ay)*dx;for(let x=x0;x<=x1;x++){
 let u=((x+.5-ax)*ey-ue)/D,v=(ve-(x+.5-ax)*dy)/D
 if(u<-.000001||v<-.000001||u+v>1.000001)continue
 let k=y*n+x,zz=z+u*uz+v*vz;if(zz<=Z[k])continue
 if(normals){
 const h=1-u-v,A=a*1.5+3,B=b*1.5+3,F=c*1.5+3
 const nx=V[A]*h+V[B]*u+V[F]*v,ny=V[A+1]*h+V[B+1]*u+V[F+1]*v,nz=V[A+2]*h+V[B+2]*u+V[F+2]*v
 const X=nx*m[0]+ny*m[1]+nz*m[2],Y=nx*m[4]+ny*m[5]+nz*m[6],Q=nx*m[8]+ny*m[9]+nz*m[10],e=126/(Math.sqrt(X*X+Y*Y+Q*Q)||1)
 normals[k]=128+Math.round(X*e)|128+Math.round(Y*e)<<8|128+Math.round(Q*e)<<16
 }
 if(emit)emit[k]=piece.flame?255:0
 let light=l+ul*u+vl*v
 Z[k]=zz;C[k]=ramp[light<.26?2:light<.81?3:4]
 }}
 }
 }
 ctx.putImageData(buf.pic,0,0)
}

// A pose for the Pen to light (added here): its colours, and for each pixel the way it faces and how near it is, packed as x, y, z, depth (each + 128).
// A pixel of the torch's flame, which gives light and takes none, has 255 for its z. (ui/actorLight.ts)
const byte=v=>Math.max(0,Math.min(255,128+Math.round(v)))
function scan(kind,yaw,tilt,action,t){
 const n=kind==='bobr'?64:80,canvas=anyCanvas(n,n)
 const g=canvas.getContext('2d'),normal=g.normals=new Uint32Array(n*n),emit=g.emit=new Uint8Array(n*n)
 if(kind==='bobr')companion.render(canvas,n,yaw,tilt,action,t,false,true,.8)
 else render(canvas,n,yaw,tilt,action,t,false,true,.8,kind==='crate')
 const buf=(kind==='bobr'?companion.buffers:buffers)[n],colour=new Uint32Array(buf.pic.data.buffer.slice(0))
 for(let i=0;i<normal.length;i++)if(colour[i])normal[i]=(normal[i]&0xffffff|(emit[i]?0xff0000:0)|byte(buf.depth[i])<<24)>>>0
 delete g.normals;delete g.emit
 return {canvas,colour,normal,foot:canvas.foot??[32,44],lamp:canvas.lamp??null,tip:canvas.tip??null}
}

return {drawArthur:render,drawCompanion:companion.render,scan,stride:companion.stride,wear(name){if(looks[name])outfit=outfitOf(name)}}
}
