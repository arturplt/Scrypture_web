// Native-size finishing pass. Geometry, palette source and pivots come from LOD0.
export function finish(s, layers, palettes) {
 const {a,id,kind}=s, l=layers.indexOf(s.layer), v=Number(id.at(-1))||0
 const {round,abs,min,max,cos,sin,PI,hypot,floor}=Math
 const ramp=palettes[l]
 const rgb=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16))
 const accent=['a3bd57','e9ae65','d1904c','8ca6b9','ffd997','b9dced','7ff8f6','fff2da','ffceff','e6bec5','ffb641','dae76a','ff9377','ffce66','fff78b','fffde2'].map(rgb)[l]
 const shadow=['332028','3d2027','331d28','202134','572334','152039','0b2437','2a213e','281348','211c30','241326','29222c','421932','4b1428','82251c','9b451a'].map(rgb)[l]
 const at=(x,y)=>4*(32*y+x)
 const put=(x,y,c)=>{
  x=round(x);y=round(y)
  if(x>=0&&y>=0&&x<32&&y<32)a.set([...(typeof c==='number'?ramp[c]:c),255],at(x,y))
 }
 const segment=(x,y,X,Y,c)=>{
  const n=max(1,abs(X-x),abs(Y-y))
  for(let j=0;j<=n;j++)put(x+(X-x)*j/n,y+(Y-y)*j/n,c)
 }
 const original=Buffer.from(a)
 const lum=k=>original[k]+original[k+1]*2+original[k+2]
 const solid=(x,y)=>x>=0&&y>=0&&x<32&&y<32&&original[at(x,y)+3]===255
 const grid=fn=>{for(let y=0;y<32;y++)for(let x=0;x<32;x++)fn(x,y)}
 if(['fill','floor','ceiling','outcrop','prop','cluster'].includes(kind)){
  // Consolidate isolated midtones with the nearest adjacent cluster.
  grid((x,y)=>{
   if(!solid(x,y))return
   const k=at(x,y),ns=[]
   for(let [u,w] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
    if(s.repeat.includes('x'))u=(u+32)%32
    if(s.repeat.includes('y'))w=(w+32)%32
    if(solid(u,w))ns.push(at(u,w))
   }
   if(!ns.length){a.fill(0,k,k+4);return}
   if(ns.length===4&&ns.every(n=>abs(lum(n)-lum(k))>50)){
    ns.sort((b,c)=>lum(b)-lum(c))
    if(lum(ns[3])-lum(ns[0])<102&&abs(lum(ns[2])-lum(k))<242)original.copy(a,k,ns[1],ns[1]+4)
   }
   if(kind==='prop'){
    if(!solid(x,y+1)&&lum(k)<380&&lum(k)>100)put(x,y,[0,1,2].map(j=>round(original[k+j]*.78)))
    if(!solid(x,y-1)&&lum(k)>560)put(x,y,[0,1,2].map(j=>min(255,original[k+j]+[22,17,10][j])))
   }
   if(kind==='outcrop'||kind==='cluster'){
    if(!solid(x,y+1))put(x,y,shadow)
    else if(!solid(x,y-1)&&solid(x+1,y)&&solid(x+1,y+1))put(x,y,l===0?accent:5)
    else if(!solid(x+1,y)&&solid(x-1,y))put(x,y,0)
    if(kind==="cluster"&&x>0&&x<31&&solid(x,y-1)&&solid(x,y+1)&&lum(k)>lum(k-4)+100&&lum(k)>lum(k+4)+120&&y<18)put(x,y,accent)
   }
  })
 }
 if(kind==='vein'){
  // Thin branching seam set into a dark fissure, with little pockets of ore.
  const path=[]
  grid((x,y)=>{if(solid(x,y))path.push([x,y,lum(at(x,y))])})
  a.fill(0)
  for(const [x,y] of path){put(x+1,y+1,0);put(x,y+1,shadow);put(x,y,shadow)}
  for(const [x,y,b] of path)if(b>lumRamp(2))put(x,y,b>lumRamp(4)?4:2)
  function lumRamp(i){return ramp[i][0]+ramp[i][1]*2+ramp[i][2]}
  for(const frac of [.19,.5,.78]){
   const [x,y]=path[floor(path.length*frac)]
   put(x-1,y,3);put(x,y+1,1);put(x+1,y,2);put(x,y,accent);put(x,y-1,5)
  }
 }
 if(kind==='pendants'||kind==='spires'){
  const inv=kind==='spires'
  const mark=(x,y,c)=>put(x,inv?31-y:y,c)
  // Scalloped limestone lips, thick fluted bases, tapering mineral tips.
  a.fill(0)
  const groups=v===0?[[4,4,9],[10,5,23],[16,3,12],[22,5,17],[28,3,7]]:
   v===1?[[4,4,7],[10,5,15],[17,6,26],[23,3,9],[27,4,16]]:
   [[5,5,17],[12,4,11],[18,5,22],[23,3,8],[27,4,14]]
  for(const [x,w,H] of groups){
   const h=H+(x+l*5)%5-2
   for(let y=0;y<h;y++){
    const r=floor(w*(1-y/h)**1.45+.25),cx=x+round(y/h*sin(l+x)*1.5)
    for(let d=-r;d<=r;d++){
     const tone=d===r?0:d===-r?4:d<0?3:d>0?1:2
     mark(cx+d,y,tone)
    }
    if(r===0)mark(cx,y,y===h-1?accent:3)
    if(r>1&&y%6<2)mark(cx-r+1,y,5)
   }
  }
  for(let x=0;x<32;x++){
   const h=round(2+sin(x*.67+l)+.7*sin(x*1.25))
   for(let y=0;y<=h;y++)mark(x,y,y===h?(inv?4:1):2)
  }
 }
 if(kind==='pendants'&&l<3){
  a.fill(0)
  const roots=[]
  for(let i=0;i<4;i++){
   const h=9+(i*11+l*3+v*5)%18
   const x=4+i*7
   const xs=Array.from({length:h},(_,y)=>round(x+sin(y*.32+i+l)*1.7+sin(y*.17+v)))
   for(let y=0;y<h;y++){
    const r=y<h*.34?1:0
    if(y%6===4){
     const sign=(i+y+l)%3?1:-1
     const u=xs[y]+3*sign
     segment(xs[y],y,u,y+2,1);segment(u,y+2,u+sign,y+5,2)
     put(u,y+2,3)
    }
    roots.push([xs[y],y,r])
   }
  }
  for(const [x,y,r] of roots){
   put(x+1,y,0);put(x,y,2);put(x-r,y,y%5<2?4:3)
  }
  for(let x=0;x<32;x++){
   const h=round(2+sin(x*.54+l)+sin(x*1.4))
   for(let y=0;y<=h;y++)put(x,y,y===0?3:y===h?0:1)
  }
 }
 if((kind==='pendants'||kind==='spires')&&[3,4,9,10].includes(l)){
  a.fill(0)
  const mark=(x,y,c)=>put(x,kind==='spires'?31-y:y,c)
  for(let x=0;x<32;){
   const w=4+(x+l+v)%6,h=7+(x*3+v*7+l*2)%16
   for(let i=0;i<w&&x+i<32;i++){
    const depth=h-floor(i*.44)-Number(i===0)
    for(let j=0;j<depth;j++){
     let c=i===0?0:i===1?4:i>w*.6?1:2
     if(l===4||l===3)c=max(0,min(4,c+round(sin(j*1.2+i*.4))))
     if(j===depth-1)c=kind==='spires'?5:0
     if(l===10&&i===1&&j>depth*.6)c=j===depth-2?accent:5
     mark(x+i,j,c)
    }
   }
   x+=w
  }
 }
 if(kind==='outcrop'&&l<3){
  const moss=['484325','758338','aeae46','e1d875'].map(rgb)
  for(let x=1;x<31;x++){
   let y=0
   while(y<32&&!solid(x,y))y++
   if(y>=31||sin(x*.52+v)<-.45+l*.4)continue
   put(x,y,moss[2]);put(x,y+1,moss[0])
   if(sin(x*1.3+v)>.25){put(x,y-1,moss[3]);put(x,y,moss[1])}
  }
 }
 if(id==='heart'){
  // Inscribed diamond stays centred on the faceted shell.
  grid((x,y)=>{
   const d=abs(x-15.5)*1.4+abs(y-16)
   if(d<=9)put(x,y,d>7?rgb('fff6ca'):d>4?rgb('ed961f'):d>2?rgb('ffec81'):rgb('fffef3'))
  })
 }
 if(kind==='effect'){
  const name=id.split('_')[1],t=v*PI/3
  if(name==='falls'||name==='lavafall'){
   const lava=name==='lavafall'
   const water=['144863','206a87','319fb7','70d8de','c6ffff'].map(rgb)
   const fire=['9e271a','dc4617','ff8515','ffd33e','fff5a1'].map(rgb)
   a.fill(0)
   grid((x,y)=>{
    const u=y*PI/16-t,dx=x-16,w=sin(u+floor(x/3)*2)+.4*cos(3*u+x)
    if(abs(dx)>7+round(sin(u*2+x*.4)))return
    const k=abs(dx)>6?0:round(1.9+.75*cos(x*1.3)+w)
    put(x,y,(lava?fire:water)[max(0,min(4,k))])
   })
  }
  if(name==='steam'||name==='bubbles'){
   a.fill(0)
   for(let i=0;i<4;i++){
    const u=(i*.25+v/6)%1,y=27-22*u,x=6+i*6+round(2*sin(6.28*u+i))
    const r=name==='steam'?round(1+u*3):[2,1,3,2][i]
    if(name==='steam'){
     for(let j=-r;j<=r;j++){
      const cx=x+round(sin(j*.65+u*6)*r*.56)
      put(cx,y+j,3-floor(u*2));if(j<=0)put(cx-1,y+j,4-floor(u*3))
     }
    }else{
     for(let k=0;k<30;k++)put(x+r*cos(k*.21),y+r*sin(k*.21),k<12?2:4)
     put(x-1,y-r,accent)
    }
   }
  }
  if(name==='glint'){
   a.fill(0)
   const r=[1,4,8,11,7,3][v]
   segment(16,16-r,16,16+r,4);segment(16-floor(r*.7),16,16+floor(r*.7),16,4)
   grid((x,y)=>{if(abs(x-16)+abs(y-16)<r*.36)put(x,y,accent)})
   put(16,16,rgb('fffaf5'))
  }
 }
 return s
}
