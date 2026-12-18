"""Compile the replacement Pack 2 at the registered frame rectangles."""
from pathlib import Path
import json, numpy as np, runpy
from PIL import Image
material=runpy.run_path('scripts/build-living-world.py')['material']
dst=Path('public/assets/catalog')
meta=json.loads((dst/'pack2.json').read_text())
sheets=[Image.open(p).convert('RGB') for p in Path('art/pack2/sheets.txt').read_text().splitlines()]
bounds=[(0,4,8),(32,3,9),(59,6,6),(95,6,8),(138,3,5),(153,3,5),(168,8,3)]
ys={1:[0,13,23.8,35.5,47.4,58.5,68.9,79.4,88.8,100],2:[0,17.7,34,50.2,66.2,82.1,100],3:[0,13.8,26.4,37.3,50,61.9,73.4,86.9,100],4:[0,22.3,42.5,62.6,80.3,100]}
def extract(i,f):
    j=max(j for j,(start,_,_) in enumerate(bounds) if start<=i)
    start,cols,rows=bounds[j]
    im=sheets[j]
    y,x=divmod(i-start,cols) if j!=6 else (i-start,f)
    stops=ys.get(j,np.linspace(0,100,rows+1))
    xs=[0,17.7,33.8,50,66.1,82.2,100] if j==2 else np.linspace(0,100,cols+1)
    cell=im.crop((round(xs[x]*im.width/100),round(stops[y]*im.height/100),round(xs[x+1]*im.width/100),round(stops[y+1]*im.height/100)))
    a=np.array(cell).astype('int16')
    r,g,b=a.transpose(2,0,1)
    mask=(np.minimum(r,b)-g<95)|(r<160)|(b<160)
    if j in (2,4,5):
        col=np.where(mask.mean(0)>.8)[0];row=np.where(mask.mean(1)>.8)[0]
        return cell.crop((col[0]+2,row[0]+2,col[-1]-1,row[-1]-1)).convert('RGBA')
    spill=np.maximum(0,np.minimum(r,b)-g-42)
    r-=spill;b-=spill;a[~mask]=0
    tile=Image.fromarray(np.dstack((a,mask*255)).astype('uint8'))
    return tile.crop(tile.getbbox()) if j!=6 else tile
def raster(tile,w,h,i):
    t=tile.resize((w,h),Image.Resampling.BOX)
    alpha=np.asarray(t.getchannel('A'))
    opaque=alpha>=max(1,min(112,int(alpha.max()*.48)))
    rgb=t.convert('RGB').quantize(48 if w>100 else 24,dither=Image.Dither.NONE).convert('RGB')
    a=np.array(rgb.convert('RGBA'))
    a[~opaque]=0
    if 59<=i<=90:
        a[-1]=a[0];a[:,-1]=a[:,0]
    return a
def motion(a,i,f):
    h,w=a.shape[:2];y,x=np.indices((h,w));theta=f*np.pi/4
    if i in [95,96,121]:
        a=np.roll(a,f*w//8,1)
        a=a[(y+np.rint(np.sin(x*.5+theta)).astype(int))%h,x]
    elif 100<=i<=103:
        a=a[(y-f*h//8)%h,x]
    elif i in [31,113,114,122,126,129,133]:
        rgb=a[:,:,:3].astype(float)
        if i==129:a=np.roll(a,int(round(1.5*np.sin(theta))),axis=1)
        phase=theta+(x*.7+y*.4 if i in (114,126,133) else 0)
        a[:,:,:3]=np.clip(a[:,:,:3]*(.82+.24*np.cos(phase))[...,None],0,255)
        if i==31:
            a=np.roll(a,f-4,1)
            if f<4:a[:,w-4+f:]=0
            if f>4:a[:,:f-4]=0
        if i==113:a=np.roll(a,f*h//8,0)
        if i==122:a=np.roll(a,int(round(2*np.sin(theta))),1)
    return a
pages={(pg,ch):Image.new('RGBA',(1024,1024)) for pg in range(4) for ch in ('','-n','-e')}
for i,r in enumerate(meta['entries']):
    for f,(pg,x,y,w,h) in enumerate(r['frames']):
        a=raster(extract(i,f),w,h,i)
        if len(r['frames'])>1 and i<168:a=motion(a,i,f)
        assert a[:,:,3].any(),(i,f)
        n=material(np.pad(a,((2,2),(2,2),(0,0))),False,.7)[1][2:-2,2:-2]
        if 59<=i<=90:n[-1]=n[0];n[:,-1]=n[:,0]
        e=a.copy()
        if not r.get('emits'):e[:]=0
        else:e[e[:,:,:3].max(2)<150]=0
        for ch,m in zip(('','-n','-e'),(a,n,e)):pages[pg,ch].paste(Image.fromarray(m),(x,y))
for (pg,ch),im in pages.items():im.save(dst/f'pack2-{pg}{ch}.png')
meta['revision']='woodland-repaint-3'
(dst/'pack2.json').write_text(json.dumps(meta,ensure_ascii=False,indent=1))
