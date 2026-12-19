import type {Mix} from './engine'
const tau=2*Math.PI
const {cos,sin,round,exp,min}=Math
export const lengths=[2.2,1.5,1.8,1.2,1.4,1.6,1.55,1.6,1.6,1.5,1.5,1.5,1.5,1.5,1.5]
export const defaults={seed:714,wind:0,gravity:32,radius:55,count:96,trail:48,altitude:78}
const cache=new WeakMap<Mix,Map<number,Float32Array>>()
// Seeded initial velocity vectors. Sample the analytic solution at any time,
// including the thumbnail pose, without stepping through preceding frames.
function vectors(m:Mix,k:number){
  let set=cache.get(m)
  if(!set){set=new Map();cache.set(m,set)}
  const old=set.get(k)
  if(old)return old
  let seed=m.seed+17*k
  const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const count=k===5?Math.ceil(m.count/9):m.count
  const data=new Float32Array(count*5)
  for(let i=0;i<count;i++){
    const a=tau*i/count,z=2*(i+.5)/count-1,r=Math.sqrt(1-z*z)
    let x=cos(i*2.39996)*r,y=sin(i*2.39996)*r,depth=z
    if(k===0||k===2){
      const f=k===2?(i%7-3)/3:z
      x=sin(1.48*f)
      y=-cos(f*1.25)*(.56+.47*rng())
      if(k===2)y=-cos(f*1.25)+.07*rng()
      depth=rng()-.5
    }
    if(k===4){x=cos(a)*.88+sin(a)*.29;y=-cos(a)*.47+sin(a)*.55;depth=sin(a)*.78}
    if(k===5){x=.67*cos(a);y=.67*sin(a)}
    if(k===6){x=sin(a)**3;y=-(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))/16-.13}
    if(k===7){x=cos(a*3)*i/count;y=sin(a*3)*i/count}
    if(k===8){
      const j=i*10/count,l=Math.floor(j),f=j-l
      const vertex=(v:number,fn:(n:number)=>number)=>fn(v*tau/10-Math.PI/2)*(v%2?.46:1)
      x=vertex(l,cos)*(1-f)+vertex(l+1,cos)*f
      y=vertex(l,sin)*(1-f)+vertex(l+1,sin)*f
    }
    // Evenly spaced points along each outline, with a small seeded shimmer.
    if(k===9){x=cos(a);y=sin(a)}
    if(k>=10&&k<=13){
      const sides=[3,4,4,6][k-10],j=i*sides/count,l=Math.floor(j),f=j-l
      const start=k===11?Math.PI/4:-Math.PI/2
      const angle=start+l*tau/sides,next=angle+tau/sides
      x=cos(angle)*(1-f)+cos(next)*f
      y=sin(angle)*(1-f)+sin(next)*f
      if(k===12)x*=.74
    }
    if(k===14){
      const arm=i%4,dist=(Math.floor(i/4)+1)/Math.ceil(count/4)
      x=cos(arm*tau/4)*dist;y=sin(arm*tau/4)*dist
    }
    const scale=1+(rng()-.5)*(k>=9||[4,6,8].includes(k)?.035:.16)
    data.set([x*scale,y*scale,depth,.74+.26*rng(),rng()*tau],i*5)
  }
  set.set(k,data)
  return data
}
export function burst(g:CanvasRenderingContext2D,m:Mix,k:number,t:number,cx:number,cy:number,size:number,colour:string){
  if(t<0||t>=lengths[k])return
  const data=vectors(m,k), drag=k===0?2.8:2.1
  const trail=m.trail/100*[1.32,.74,.9,.08,.12,.34,.09,.26,.1,.1,.1,.1,.1,.1,.1][k]
  const steps=Math.ceil(trail*45)
  const gravity=m.gravity*(k===0||k===2?2.7:1)
  for(let j=steps;j>=0;j--){
    const u=t-j/45
    if(u<0)continue
    const travel=(1-exp(-drag*u))/drag
    const reach=size*travel*drag,fall=gravity*(u-travel)/drag,drift=m.wind*(u-travel)
    const split=k===5&&u>=.65
    const spread=split?size*.34*(1-exp(-5*(u-.65))):0
    const parts=split?4:1
    g.fillStyle=colour
    for(let i=0;i<data.length;i+=5){
      const life=t/(lengths[k]*data[i+3])
      if(life>=1)continue
      const strength=min(1,(1-life)*4)*(1-j/(steps+1))**1.4
      const x=cx+reach*data[i]+drift,y=cy+reach*data[i+1]+fall
      g.globalAlpha=strength*(j?.53:1)
      for(let p=0;p<parts;p++){
        const angle=data[i+4]+p*Math.PI/2
        const px=round(x+(split?cos(angle)*spread:0)),py=round(y+(split?sin(angle)*spread:0))
        if(py>180)continue
        g.fillRect(px,py,1,1)
        if(j===0&&sin(13*t+data[i+4])+.35*data[i+2]>.34){
          g.fillRect(px-1,py,3,1);g.fillRect(px,py-1,1,3)
          g.fillStyle='#fff6d9';g.fillRect(px,py,1,1);g.fillStyle=colour
        }
      }
    }
  }
  g.globalAlpha=1
}
