// Units are cells. Coordinates and collision are independent of texture resolution.
const directions = [[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]]
const profiles = [
  [2,3,4,10,16,17], [7,8,15,9,16,18], [1,11,12,6,16,19], [14,14,6,10,16,20]
]
export function createGround(profile=0, width=18, height=10) {
  const p=profiles[profile]
  const cells=new Uint8Array(width*height), decals=cells.slice(), shapes=cells.slice()
  const field={width,height,cells,decals,shapes,edge:p[5]}
  for(let y=1;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x
    const d=(y+.58*Math.sin(x*.56)+.24*Math.cos(x*1.34))/height
    cells[i]=p[d<.24?0:d<.45?1:d<.65?2:d<.83?3:4]
    if(y>1 && (x*17+y*37)%9===0) decals[i]=[29,30,31,32,33,34,36,37,38][(x*3+5*y)%9]
    // An entrance, descending passage and two chambers.
    if((x===3 && y<=3) || (y===3 && x>=3 && x<=7) ||
       ((x-7)**2/5+(y-4)**2/2.6<1) || (x===8 && y>=4 && y<=6) ||
       (y===6 && x>=8 && x<=13) || ((x-13)**2/5+(y-6)**2/2.5<1))
      paint(field,x,y,0)
  }
  return field
}
export function paint(f,x,y,id) {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=f.width||y>=f.height) return
  const i=x+y*f.width
  if(id>=17 && id<=22) {f.edge=id;return}
  if(id>=29 && id<=38) {if(f.cells[i])f.decals[i]=id;return}
  if(id>=47 && id<=54) {f.shapes[i]=id;if(!f.cells[i])f.cells[i]=3;return}
  if(!Number.isInteger(id)||id<0||id>28)return
  f.cells[i]=id
  f.decals[i]=f.shapes[i]=0
}
export function maskAt(f,meta,x,y){
  const i=y*f.width+x
  if(!f.cells[i])return -1
  if(f.shapes[i])return f.shapes[i]
  let bits=0
  for(let k=0;k<8;k++){
    const a=x+directions[k][0], b=y+directions[k][1]
    if(a<0||a>=f.width||b>=f.height||(b>=0&&f.cells[b*f.width+a]))bits|=1<<k
  }
  return meta.lookup[bits]
}
// Each plane is an 8-bit RGBA buffer except masks, which use one byte per pixel.
export function sliceAtlas(meta,lod,planes){
  const {size:n,rects,edgeRow}=meta.levels[lod]
  const tiles={}
  for(const [key,bytes] of Object.entries(planes)){
    const masks=key==='masks', c=masks?1:4, stride=c*8*(masks?n:n+4)
    if(bytes.length!==stride*(masks?7*n:5*(n+4)))throw Error('Unexpected terrain atlas size '+key)
    tiles[key]=(masks?meta.masks:rects).map((r,i)=>{
      const [u,v]=masks?[i%8*n,Math.floor(i/8)*n]:r
      const out=new Uint8Array(n*n*c)
      for(let y=0;y<n;y++){
        const offset=(v+y)*stride+u*c
        out.set(bytes.subarray(offset,offset+n*c),y*n*c)
      }
      return out
    })
  }
  return {n,tiles,edgeRow}
}
export function solidAt(f,meta,collision,x,y){
  if(x<0||x>=f.width||y<0||y>=f.height)return false
  const mask=maskAt(f,meta,Math.floor(x),Math.floor(y)),{tiles,n}=collision
  return mask>=0 && tiles.masks[mask][Math.floor(y*n)%n*n+Math.floor(x*n)%n]!==0
}
export function renderGround(f,meta,atlas,mode='albedo'){
  const {n,tiles,edgeRow}=atlas, width=n*f.width, height=n*f.height
  const pixels=new Uint8ClampedArray(width*height*4)
  const collision=mode==='collision', surface=collision?tiles.albedo:tiles[mode]
  const displace=Int16Array.from({length:width},(_,x)=>Math.round(n*(.16*Math.sin(x/n*1.6)+.075*Math.sin(x/n*3.9)+.03*Math.sin(x/n*11))))
  for(let y=0;y<height;y++){
    const d=y/height
    const color=y<n?[133,188,193]:[43-25*d,31-17*d,39-13*d]
    for(let x=0;x<width;x++){
      let j=4*(y*width+x)
      const rock=tiles.albedo[1][4*((y%n)*n+x%n)]
      const tint=y<n||mode!=='albedo'?0:(rock-50)*.19
      pixels[j]=color[0]+tint;pixels[j+1]=color[1]+tint;pixels[j+2]=color[2]+tint;pixels[j+3]=255
    }
  }
  function draw(id,x,y,mask,depth) {
    const tile=surface[id-1]
    for(let b=0;b<n;b++)for(let a=0;a<n;a++){
      const p=b*n+a,t=p*4
      let tex=tile
      if(id<=16 && mode!=='collision'){
        const adj=y+b+displace[x+a]
        if(adj<y||adj>=y+n){
          const other=f.cells[Math.floor(adj/n)*f.width+Math.floor(x/n)]
          if(other && other<=16)tex=surface[other-1]
        }
      }
      if(!tile[t+3] || (mask&&!mask[p]) || y+b<0)continue
      const j=((y+b)*width+x+a)*4
      if(collision){pixels[j]=115;pixels[j+1]=204;pixels[j+2]=158;continue}
      const rim=mask && (a>0&&!mask[p-1]||a<n-1&&!mask[p+1]||b>0&&!mask[p-n]||b<n-1&&!mask[p+n])
      const light=mode==='albedo'?(1-.36*depth)*(rim?.63:1):1
      for(let c=0;c<3;c++)pixels[j+c]=tex[t+c]*light
    }
  }
  for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
    const i=y*f.width+x, idx=maskAt(f,meta,x,y)
    if(idx<0)continue
    const mask=tiles.masks[idx]
    draw(f.cells[i],x*n,y*n,mask,y/f.height)
    if(!collision&&f.decals[i])draw(f.decals[i],x*n,y*n,mask,y/f.height)
  }
  if(!collision)for(let x=0;x<f.width;x++){
    const i=x+f.width
    if(f.cells[i]&&!f.cells[x]&&!f.shapes[i])draw(f.edge,x*n,n-edgeRow,null,0)
  }
  return {width,height,pixels}
}
