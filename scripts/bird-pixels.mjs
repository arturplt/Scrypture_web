import sharp from 'sharp';
import { strict as assert } from 'node:assert';

const rgb = hex => [...Buffer.from(hex, 'hex')];
const ramp = str => str.split(' ').map(rgb);
const tile = (w=96,h=96) => ({ w, h, data: Buffer.alloc(w*h*4) });
const png = a => sharp(a.data, { raw:{width:a.w,height:a.h,channels:4} }).png({compressionLevel:9});
const pixel = (a,x,y) => 4*(y*a.w+x);
const solid = (a,x,y) => x>=0 && x<a.w && y>=0 && y<a.h && a.data[pixel(a,x,y)+3]===255;
function put(a,x,y,c) {
  const i = pixel(a,x,y);
  assert(x>=0 && x<a.w && y>=0 && y<a.h, 'outside tile '+[x,y]);
  a.data.set(c,i);
  a.data[i+3]=255;
}
function each(a,fn) {
  for(let y=0;y<a.h;y++) for(let x=0;x<a.w;x++) if(solid(a,x,y)) fn(x,y,pixel(a,x,y));
}
function paste(a,b,dx=0,dy=0) {
  each(b,(x,y,i)=>put(a,x+dx,y+dy,b.data.subarray(i,i+3)));
}
function stroke(a,c,x,y,u,v) {
  const n=Math.max(1,Math.abs(u-x),Math.abs(v-y));
  for(let i=0;i<=n;i++) put(a,Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n),c);
}

// Bake each part in isolation. Rounded forms from the interior distance, local eye
// relief and a shallow feather texture. Normal Y is positive down, like pen-materials.
function surface(a,pose,[ex,ey],rig,d){
  const {w,h,data}=a, z=new Float32Array(w*h), dist=new Float32Array(w*h);
  const normal=tile(w,h),height=tile(w,h),orm=tile(w,h),shadow=tile(w,h);
  const foot=pose<0, air=pose>=2;
  each(a,(x,y)=>{dist[y*w+x]=100});
  for(const d of [1,-1]) for(let j=0;j<h*w;j++){
    const i=d===1?j:h*w-1-j;
    if(!dist[i]) continue;
    dist[i]=Math.min(dist[i],dist[i-d]+1,dist[i-d*w]+1,dist[i-d*(w+1)]+1.414,dist[i-d*(w-1)]+1.414);
  }
  each(a,(x,y,p)=>{
    const i=y*w+x,edge=dist[i]*(foot?1:d);
    const eye=!foot && Math.hypot(x-ex,y-ey)<=2.25/d;
    const beak=!foot && (pose===1 ? y>ey+5/d && x>=ex : x>ex+6/d && Math.abs(y-ey)<5/d);
    const luma=(data[p]*.3+data[p+1]*.6+data[p+2]*.1)/255;
    const round=1-Math.exp(-edge/(air?6:9));
    const cheek=foot?0:Math.max(0,1-(((x-ex)*d+3)**2+((y-ey)*d-1)**2)/169);
    const relief=foot?54+edge*36+luma*21:28+round*171+cheek*25+luma*14+(eye?10:0);
    const v=z[i]=Math.round(relief);
    put(height,x,y,[v,v,v]);
    put(orm,x,y,[Math.round(210+45*round),eye?36:beak?102:foot?149:Math.round(224-24*luma),0]);
    // Project onto the ground plane, separately from albedo. Preserve toe contact.
    const line=rig.pivot[1]-1-(foot?rig.legOrigin[1]:0), rise=air?Math.max(0,93/d-y):line-y;
    const sx=x+Math.round(rise*(air?.17:rig.shadowSlope??.17))-(air?Math.round(9/d):0), sy=line+Math.round(rise*.15);
    put(shadow,sx,sy,[30,23,40]);
  });
  each(a,(x,y)=>{
    const i=y*w+x, nx=((z[i-1]||z[i]*.63)-(z[i+1]||z[i]*.63))/54;
    const ny=((z[i-w]||z[i]*.63)-(z[i+w]||z[i]*.63))/54;
    const k=127/Math.hypot(nx,ny,1);
    put(normal,x,y,[Math.round(128+k*nx),Math.round(128+k*ny),Math.round(128+k)]);
  });
  return {albedo:a,normal,height,orm,shadow};
}

export { rgb, ramp, tile, png, pixel, solid, put, each, paste, stroke, surface };

// Rounded primary tips, staggered secondaries, shorter overlapping coverts.
// Each pair describes the trailing and leading edge at a single feather.
const outlines = [
  [[28,55],[25,60],[22,64],[20,68],[18,73],[18,80],[20,86],[25,90],[32,92],[39,90],[47,83],[54,72],[59,57]],
  [[29,49],[24,48],[19,46],[14,44],[10,42],[7,39],[5,36],[6,33],[10,31],[17,31],[26,32],[38,35],[50,40]],
  [[25,45],[22,40],[19,34],[16,28],[14,22],[13,16],[15,11],[18,7],[23,5],[29,6],[36,10],[44,18],[51,30]],
];
export function wing(pose,far,id,col,style={}) {
  const a=tile(), s=id==='b09'?.86:id==='b05'?.91:style.scale??1;
  const sweep=style.shape&&pose===1?-.34:-.74;
  const map=([x,y])=>[Math.round((far?54:53)+(x-53)*s*(far?sweep:1)),Math.round(47+(y-47)*s*(far?.83:1))];
  const poly=(ink,pts)=>{
    const p=pts.map(map);
    for(let y=0;y<96;y++){
      const hits=[];
      for(let j=0;j<p.length;j++){
        const [x1,y1]=p[j], [x2,y2]=p[(j+1)%p.length];
        if((y1>y)!==(y2>y)) hits.push(x1+(x2-x1)*(y-y1)/(y2-y1));
      }
      hits.sort((a,b)=>a-b);
      for(let j=0;j<hits.length;j+=2) for(let x=Math.round(hits[j]);x<=Math.round(hits[j+1]);x++)put(a,x,y,ink);
    }
  };
  const ink=i=>col[Math.max(0,i-(far?1:0))];
  const edges={
    pointed:[
      [[30,54],[28,59],[26,64],[25,69],[24,74],[22,80],[19,85],[15,92],[25,88],[36,81],[46,72],[55,63],[60,55]],
      [[28,48],[26,45],[24,41],[22,38],[19,35],[15,32],[10,29],[4,25],[15,24],[27,26],[40,30],[49,35],[55,41]],
      [[27,45],[25,40],[24,36],[23,31],[21,26],[18,21],[14,15],[7,5],[18,8],[29,13],[39,18],[47,25],[53,33]]
    ],
    broad:[
      [[27,54],[21,59],[16,64],[12,69],[9,75],[9,82],[13,89],[21,92],[31,92],[42,90],[52,84],[59,75],[62,58]],
      [[29,50],[23,51],[18,51],[12,50],[8,48],[5,44],[4,39],[5,33],[9,28],[17,25],[30,26],[44,31],[55,40]],
      [[27,45],[22,41],[17,37],[12,32],[9,26],[7,19],[8,13],[12,7],[20,4],[30,5],[40,11],[49,21],[55,33]]
    ]
  };
  const edge=(edges[style.shape]??outlines)[pose], lead=pose===0?[60,50]:[57,43];
  const mix=([x,y],[u,v],k)=>[x+(u-x)*k,y+(v-y)*k];
  const roots=edge.map((_,i)=>mix([32,48],lead,i/12));
  // The fan is closed at its root. Feather shafts radiate outward from the wrist.
  poly(ink(1),[[32,48],...edge.map((e,j)=>mix(roots[j],e,.78)),lead]);
  for(const [h,base] of [[1,2],[.64,3],[.40,4]]){
    const points=edge.map((e,j)=>mix(roots[j],e,h));
    for(let j=0;j<12;j++){
      const u=roots[j],v=roots[j+1],a=points[j],b=points[j+1],m=mix(a,b,.55);
      const inset=mix(a,u,h===1&&style.fingers&&j>=4?.29:h===1?.106:.10), end=mix(b,v,h===1&&style.fingers&&j>=4?.23:h===1?.055:.04);
      poly(ink(base),[u,inset,mix(a,m,.63),m,end,v]);
      poly(ink(base+1),[mix(u,v,.65),mix(m,u,.14),end,v]);
      poly(ink(base-1),[u,inset,mix(inset,m,.28),mix(u,v,.22)]);
      if (h===.64 && j<8 && ['b02','b03','b04','b06','b07'].includes(id))
        poly(far?col[4]:rgb('f1dcc1'),[inset,m,end,mix(b,v,.14),mix(a,u,.22)]);
      if(style.bar && h===.64 && j<9)
        poly(far?col[3]:rgb(style.bar),[inset,m,end,mix(b,v,.22),mix(a,u,.32)]);
      if(style.tip && h===1 && j>4)
        poly(far?col[2]:rgb(style.tip),[inset,m,end,mix(b,v,.12),mix(a,u,.18)]);
      if((id==='b09'||style.bars) && h===1) for (const t of [.19,.38]) poly(ink(1),[mix(a,u,t),mix(b,v,t),mix(b,v,t+.05),mix(a,u,t+.05)]);
    }
  }
  poly(ink(3),[roots[0],lead,[55,49],[48,52],[39,51]]);
  poly(ink(4),[roots[1],lead,[49,48],[42,49]]);
  return a;
}

// Reuse a local feather shade on dark rims before downsampling. Sample only
// surrounded pixels so thin bills and feather tips retain their own colours.
export function softenRim(a,[ex,ey]) {
  const source=Buffer.from(a.data);
  const light=i=>(source[i]+2*source[i+1]+source[i+2])/4;
  const interior=(x,y)=>solid(a,x,y)&&solid(a,x-1,y)&&solid(a,x+1,y)&&solid(a,x,y-1)&&solid(a,x,y+1);
  each(a,(x,y,i)=>{
    if(light(i)>105 || interior(x,y) || Math.hypot(x-ex,y-ey)<3) return;
    const nearby=[];
    for(let v=y-1;v<=y+1;v++) for(let u=x-1;u<=x+1;u++)
      if(interior(u,v)) nearby.push(pixel(a,u,v));
    if(nearby.length<2) return;
    nearby.sort((p,q)=>light(p)-light(q));
    const shade=nearby[Math.floor(nearby.length/2)];
    if(light(shade)>light(i)+7) put(a,x,y,source.subarray(shade,shade+3));
  });
}
