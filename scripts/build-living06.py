"""Build the Living Pen cutaway tile set. Python 3, Pillow, NumPy. Optional loose PNG directory."""
from pathlib import Path
import sys,json
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
src=root/'art/living06'
out=root/'public/assets/terrain/living06'
out.mkdir(exist_ok=True,parents=True)
loose=Path(sys.argv[1]) if len(sys.argv)>1 else None
names=json.loads((src/'names.json').read_text())
targets=[7,5,9,16,12,11]
def sid(i):return f'SOI-{i:03}'
def read(i):return np.array(Image.open(src/(sid(i)+'.png')).convert('RGBA'))
def stitch(a):
    # Find a low-error vertical cut in the 16px overlap. Keep the original pixel palette.
    left,right=a[:,:16],a[:,64:]
    cost=np.square(left.astype(float)-right).sum(2)
    cost[:,[0,-1]]=1e10
    prev=[]
    for y in range(1,len(a)):
        v=np.pad(cost[y-1],1,constant_values=np.inf)
        options=np.stack([v[:-2],v[1:-1],v[2:]])
        prev.append(options.argmin(0)-1)
        cost[y]+=options.min(0)
    result=a[:,:64].copy()
    x=int(cost[-1].argmin())
    for y in reversed(range(len(a))):
        result[y,:x]=right[y,:x]
        if y:x+=prev[y-1][x]
    return np.roll(result,24,axis=1)
def repeat(a,x=True,y=True):
    if x:a[:,-1]=a[:,0]
    if y:a[-1]=a[0]
    return a
def scale(a,n):
    return np.array(Image.fromarray(a).resize((n,n),Image.Resampling.NEAREST))
def tile(i):
    if i<=16:return stitch(stitch(read(i)).transpose(1,0,2)).transpose(1,0,2).copy()
    a=read(i)
    b=np.zeros((64,64,4),np.uint8)
    h,w=a.shape[:2]
    y=22-[18,4,12,4,4,4][i-17] if i<=22 else (64-h)//2
    b[y:y+h,(64-w)//2:(64-w)//2+w]=a
    if i<=22:
        # Solid attachment band at row 22 with a short overlap either side.
        b[22:26]=np.where(b[22:26,:,3:]>0,b[22:26],read(3)[10:14,:64])
        b[:,:2]=b[:,2:4];b[:,-2:]=b[:,:2]
    return b
def smooth(a):
    return sum(np.roll(a,j,d) for j in (-1,1) for d in (0,1))/4
def material(a,i):
    opaque=a[:,:,3]>0
    lum=a[:,:,:3].astype(float)@[.21,.72,.07]/255
    # Model rounded aggregate volume and occlusion with nested erosion fronts.
    solid=opaque & (lum>np.percentile(lum[opaque],32) if i<=16 else True)
    depth=np.zeros_like(lum)
    for j in range(max(2,len(a)//10)):
        depth+=solid
        solid=solid & (smooth(solid.astype(float))==1)
    depth/=max(1,depth.max())
    relief=.22+depth*.48+.16*lum+.14*smooth(lum)
    if i in (7,15):relief=.45+.32*(relief-.45)
    relief=np.where(opaque,relief,0)
    dx,dy=[(np.roll(relief,-1,d)-np.roll(relief,1,d)) for d in (1,0)]
    normal=np.stack([-dx,dy,np.ones_like(dx)],axis=2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    ao=1-np.clip((smooth(relief)-relief)*1.5,0,.6)
    rough={12:.31,14:.4,34:.29,33:.47}.get(i,.87)
    orm=np.stack([ao,np.full_like(ao,rough),np.zeros_like(ao)],2)
    def pack(v):
        if v.ndim==2:v=np.repeat(v[:,:,None],3,axis=2)
        return np.dstack([np.where(opaque[:,:,None],v,0)*255,a[:,:,3]]).round().astype(np.uint8)
    return [a,pack((normal+1)/2),pack(relief),pack(orm)]
def canonical(m):
    for j in range(4):
        if not (m&(1<<j) and m&(1<<((j+1)%4))):m&=~(16<<j)
    return m
def mask(m,n):
    y,x=(np.indices((n,n))+.5)/n
    d=[y,1-x,1-y,x]
    v=np.ones_like(x,dtype=bool)
    for j,a in enumerate(d):
        b=d[(j+1)%4]
        if not m&(1<<j):v&=a>=.11+.024*np.sin(13*b+1.2)+.014*np.sin(29*b)
        if not (m&(1<<j) or m&(1<<((j+1)%4))):v&=(np.maximum(0,.51-a)**2+np.maximum(0,.51-b)**2)<.4**2
        if m&(1<<j) and m&(1<<((j+1)%4)) and not m&(16<<j):v&=a*a+b*b>.135**2
    return v
def save(a,name):
    Image.fromarray(a).save(out/name)
base={i:tile(i) for i in range(1,39) if i not in range(23,29)}
channels=['albedo','normal','height','orm']
meta=dict(version=1,channels=channels,entries=[],maskBits=['N','E','S','W','NE','SE','SW','NW'],levels=[])
for i,name in enumerate(names,1):
    e=dict(id=sid(i),name=name,kind='fill' if i<=16 else 'edge' if i<=22 else 'transition' if i<=28 else 'overlay')
    if e['kind']=='transition':e.update(source=sid(3),target=sid(targets[i-23]))
    meta['entries'].append(e)
keys=sorted(set(map(canonical,range(256))))
assert len(keys)==47
meta['lookup']=[keys.index(canonical(m)) for m in range(256)]
meta['masks']=keys+[f'{side}-{grade}' for side in ['rise','fall'] for grade in [1,2,3]]+['crumble','overhang']
for lod,n in enumerate([64,32,16]):
    pitch=n+4
    pages=[np.zeros((5*pitch,8*pitch,4),np.uint8) for _ in channels]
    tiles={}
    y,x=np.indices((n,n))
    coords=(np.arange(n)+.5)/n
    rows=[]
    for i in range(1,39):
        if 23<=i<=28:
            boundary=.5+.084*np.sin(coords*np.pi*2)+.045*np.cos(coords*np.pi*6)+.027*np.sin(coords*np.pi*14)
            cut=coords[None,:]>=boundary[:,None]
            cut[-1]=cut[0]
            layers=[np.where(cut[:,:,None],b,a) for a,b in zip(tiles[3],tiles[targets[i-23]])]
        else:
            a=scale(base[i],n)
            if i<=16:repeat(a)
            elif i<=22:repeat(a,True,False)
            layers=material(a,i)
            if i<=22:
                for layer in layers:repeat(layer,True,i<=16)
        tiles[i]=layers
        u,v=(i-1)%8*pitch,(i-1)//8*pitch
        rows.append([u+2,v+2,n,n])
        for ch,(page,layer) in enumerate(zip(pages,layers)):
            page[v:v+pitch,u:u+pitch]=np.pad(layer,((2,2),(2,2),(0,0)),mode='edge')
            if loose:
                folder=loose/sid(i)/f'lod{lod}'
                folder.mkdir(parents=True,exist_ok=True)
                Image.fromarray(layer).save(folder/(channels[ch]+'.png'))
    masks=[mask(k,n) for k in keys]
    for sign in (-1,1):
        for grade in (1/3,2/3,1):masks.append((y+.5)/n>=.5+sign*grade*((x+.5)/n-.5))
    masks+=[y/n>.19+.06*np.sin(23*x/n)+.04*np.cos(41*x/n), (y/n<.32)|(x/n<.8-.65*y/n)]
    atlas=np.zeros((7*n,8*n),np.uint8)
    for j,m in enumerate(masks):
        u,v=j%8*n,j//8*n
        atlas[v:v+n,u:u+n]=m*255
    save(atlas,f'lod{lod}-masks.png')
    for ch,page in zip(channels,pages):save(page,f'lod{lod}-{ch}.png')
    meta['levels'].append(dict(size=n,rects=rows,edgeRow=int(22*n/64)))
(out/'terrain.json').write_text(json.dumps(meta,indent=2)+'\n')
import base64
urls=[{key:'data:image/png;base64,'+base64.b64encode((out/f'lod{i}-{key}.png').read_bytes()).decode() for key in channels+['masks']} for i in range(3)]
page=(src/'workshop.html').read_text().replace('/*MODULE*/',(out/'terrain.mjs').read_text()).replace('/*META*/',json.dumps(meta)).replace('/*PNGS*/',json.dumps(urls))
(root/'public/Ground_06.html').write_text(page)
