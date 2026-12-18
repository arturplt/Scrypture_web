// Atlas images are tightly packed RGBA arrays. Crops use the same grid for all layers.
export const columns=16, rows=9
export function loadTiles(meta,level,bytes){
  const {size:n,rects}=meta.levels[level]
  const stride=(n+4)*8
  return [null,...rects.map(([x,y])=>{
    const tile=new Uint8Array(n*n*4)
    for(let j=0;j<n;j++)tile.set(bytes.subarray(((y+j)*stride+x)*4,((y+j)*stride+x+n)*4),j*n*4)
    return tile
  })]
}
export function buildWorld(plan,n,masks){
  const w=n*columns,h=n*rows,open=new Uint8Array(w*h)
  for(const [cx,cy,id,turn] of plan.tiles){
    const src=masks[id]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const last=n-1
      const j=turn===0?y*n+x:turn===1?(last-x)*n+y:turn===2?(last-y)*n+last-x:x*n+last-y
      if(src[j*4+3])open[(cy*n+y)*w+cx*n+x]=1
    }
  }
  // The bank den has an open inlet on the left, separate from the water table.
  const bank=plan.id==='BUR-054',line=Math.round(n*plan.water)
  const wet=new Uint8Array(w*h)
  for(let i=w*n;i<open.length;i++){
    const y=Math.floor(i/w),x=i%w
    if(bank&&x<n*4&&y<5*n)open[i]=Number(y>=line)
    if(open[i]&&y>=line)wet[i]=1
  }
  for(const [x,,id] of plan.entrances){
    if(id===36)for(let y=n;y<2*n;y++){
      open.fill(0,w*y+x*n,w*y+(x+1)*n)
      wet.fill(0,w*y+x*n,w*y+(x+1)*n)
    }
  }
  return {n,w,h,open,wet,bank,line}
}
// Four-connected breadth-first search through the actual fill pixels. Returns pixel indices.
export function route(world,start,goal,swim){
  const {w,n,open,wet}=world
  const center=([x,y])=>(y*n+n/2)*w+x*n+n/2
  const a=center(start),b=center(goal)
  const traversable=i=>open[i]&&(swim||!wet[i])
  if(!traversable(a)||!traversable(b))return []
  const prev=new Int32Array(open.length).fill(-1),queue=new Int32Array(open.length)
  prev[a]=a;queue[0]=a
  let tail=1
  for(let j=0;j<tail;j++){
    const p=queue[j]
    if(p===b){
      const result=[]
      for(let v=b;v!==a;v=prev[v])result.push(v)
      result.push(a);return result.reverse()
    }
    for(const d of [1,-1,w,-w]){
      const q=p+d
      if((d===1&&q%w===0)||(d===-1&&p%w===0))continue
      if(prev[q]===-1&&traversable(q)){prev[q]=p;queue[tail++]=q}
    }
  }
  return []
}
export function render(plan,world,tiles,soils,mode='scene',path=[]){
  const {n,w,h,open,wet,bank,line}=world
  const dst=new Uint8ClampedArray(w*h*4)
  function stamp(id,cx,cy,turn=0,skipBackground=false){
    const src=tiles[id]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const last=n-1
      const s=(turn===0?y*n+x:turn===1?(last-x)*n+y:turn===2?(last-y)*n+last-x:x*n+last-y)*4
      const p=((cy*n|0)+y)*w+cx*n+x
      if(!src[s+3]||(skipBackground&&open[p]&&src[s]<60&&src[s+1]<40&&src[s+2]<55))continue
      dst.set(src.subarray(s,s+4),p*4)
    }
  }
  for(let x=0;x<w;x++){
    const d=.34*Math.sin(x/n)+.2*Math.cos(x/n*2.2)
    for(let y=0;y<h;y++){
      const i=y*w+x,a=i*4,t=y/n+d
      dst[a+3]=255
      if(mode==='occupancy'){
        dst[a]=open[i]?wet[i]?61:237:31;dst[a+1]=open[i]?wet[i]?157:190:41;dst[a+2]=open[i]?wet[i]?212:119:47;continue
      }
      const k=(Math.floor(y*64/n)%64*64+Math.floor(x*64/n)%64)*4
      if(y<n || (bank&&x<4*n&&y<Math.min(5*n,line))){
        dst[a]=153;dst[a+1]=198;dst[a+2]=202;
        const turf=(Math.floor((y-n)*64/n)+22)*256+k%256
        if((!bank||x>=4*n)&&turf>=0&&soils[17][turf+3])dst.set(soils[17].subarray(turf,turf+4),a)
        continue
      }
      const soil=soils[t<2.4?2:t<4.6?3:t<6?4:t<7.6?10:16]
      const empty=open[i]
      for(let c=0;c<3;c++)dst[a+c]=empty?soils[3][k+c]*.17+[12,10,19][c]:soil[k+c]*(1-.4*y/h)
      const grass=((y-n+Math.floor(22*n/64))*64/n|0)*64*4+k%256
      if((!bank||x>=4*n)&&y<1.5*n&&soils[17][grass+3]&&!empty)dst.set(soils[17].subarray(grass,grass+4),a)
    }
  }
  if(mode!=='occupancy'){
    for(const [x,y,id,r,p] of plan.tiles){
      if((bank&&x<4&&y<5)||(y===1&&plan.entrances.some(e=>e[0]===x&&e[2]===36)))continue
      stamp(id,x,y,r,true)
      if(p)stamp(p,x,y)
    }
    for(const [x,,id] of plan.entrances)stamp(id,x,id===33?4.06:.06)
    for(let i=0;i<wet.length;i++)if(wet[i]){
      const a=i*4
      if(Math.floor(i/w)===line)dst.set([120,218,207,255],a)
      else {dst[a]=dst[a]*.35+12;dst[a+1]=dst[a+1]*.42+65;dst[a+2]=dst[a+2]*.5+85}
    }
  }
  for(let j=0;j<path.length;j++){
    if(j%Math.max(4,n/5|0)>n/11)continue
    const p=path[j]
    for(let dy=0;dy<Math.max(1,n/18);dy++)for(let dx=0;dx<Math.max(1,n/18);dx++)
      if(open[p+dy*w+dx])dst.set([255,241,157,255],(p+dy*w+dx)*4)
  }
  return dst
}
