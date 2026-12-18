"""Compile the burrow module and offline workshop. Optional argument exports loose tiles."""
import json,sys,base64
from pathlib import Path
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1]
src=R/'art/living07'
out=R/'public/assets/terrain/living07'
out.mkdir(parents=True,exist_ok=True)
names=json.loads((src/'names.json').read_text())
def key(i):return f'BUR-{i:03}'
def read(s):return Image.open(src/(s+'.png')).convert('RGBA')
def prop(i):
    return read(key(i) if i!=0 else 'rubble')
y,x=np.indices((64,64))+.5
rock=np.array(read('SOI-010'))
soil=np.array(read('SOI-003'))
def tube(points,r=10,end=None):
    a=np.zeros((64,64),bool)
    for (u,v),(p,q) in zip(points,points[1:]):
        dx,dy=p-u,q-v
        t=np.clip(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy),0,1)
        a|=(x-u-t*dx)**2+(y-v-t*dy)**2<=(r+(end-r)*t if end else r)**2
    return a
L=(0,32);C=(32,32);U=(32,0);D=(32,64);E=(64,32)
spec=[
 [L,E],[U,D],[(0,48),(64,16)],[(16,64),(48,0)],
 [L,(19,32),(32,29),(43,19),(48,0)],[L,(19,32),(32,35),(43,45),(48,64)],
 [L,(24,32),(30,29),(32,24),U],[L,E],[D,C,(0,0)],[L,E],[L,C],[L,E],[L,E],[L,E]]
props={12:0,19:39,20:47,21:42,22:41,24:51,25:44,26:0}
def dilate(mask,r):
    p=np.pad(mask,r)
    return np.logical_or.reduce([p[r+j:r+j+64,r+k:r+k+64] for j in range(-r,r+1) for k in range(-r,r+1) if j*j+k*k<=r*r])
def rgba(rgb,m):
    return np.dstack([np.where(m[:,:,None],np.clip(rgb,0,255),0),m*255]).astype('uint8')
def stamp(i):
    z=np.zeros((64,64,4),np.uint8)
    if i>26:
        a=Image.fromarray(z);b=prop(i)
        anchor=4 if i in (44,51) else 60-b.height
        a.alpha_composite(b,((64-b.width)//2,anchor))
        return [z,z,np.array(a),z]
    if i<=14:
        m=tube(spec[i-1],6 if i==13 else 10,19 if i==14 else None)
        if i in (8,10):m|=tube([C,U if i==8 else D])
        if i==9:m|=tube([C,(64,0)])
        if i==10:m|=tube([C,U])
        if i==12:m&=abs(x-32)>10
    else:
        w,h=[(16,15),(23,20),(28,25),(28,14),(26,20),(24,20),(25,22),(22,19),(22,17),(26,21),(27,21),(27,22)][i-15]
        m=((x-32)/w)**2+((y-32)/h)**2<=(1+.09*np.sin(.35*x)*np.cos(.27*y) if i in (17,26) else 1)
        m|=tube([L,E])
        if i==23:m|=tube([U,C],5)
    shell=dilate(m,4)&~m
    lip=dilate(m,2)&~m
    wall=rgba((rock if i==26 else soil)[:,:,:3]*.89,shell)
    bg=rgba(soil[:,:,:3]*[.22,.25,.34]+[9,8,16],m)
    fore=Image.fromarray(rgba(soil[:,:,:3]*.46,lip))
    if i in props:
        a=prop(props[i]);a.thumbnail((42,25),0)
        fore.alpha_composite(a,((64-a.width)//2,10 if i in (24,25) else (46 if i==12 else 51)-a.height))
    if i==24:bg[m&(y>37)]=[38,101,122,255]
    return [wall,bg,np.array(fore),rgba([255,255,255],m)]
channels=['wall','interior','foreground','fill','albedo','normal','height','orm']
def maps(i,n):
    layers=[Image.fromarray(p).resize((n,n),0) for p in stamp(i)]
    merged=Image.alpha_composite(Image.alpha_composite(layers[0],layers[1]),layers[2])
    a=np.array(merged);solid=a[:,:,3]>0
    h=np.zeros((n,n))
    for layer,d in zip(layers,[.65,.15,.88]):
        h[np.asarray(layer)[:,:,3]>0]=d
    inner=solid
    for _ in range(3):
        p=np.pad(inner,1)
        inner=inner&p[:-2,1:-1]&p[2:,1:-1]&p[1:-1,:-2]&p[1:-1,2:]
        h+=.03*inner
    h+=.03*a[:,:,1]/255
    dy,dx=np.gradient(h)
    normal=np.stack([-2*dx,2*dy,np.ones_like(h)],2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    return layers+[merged]+[Image.fromarray(rgba(p,solid)) for p in [(normal+1)*127.5,np.repeat((255*h)[:,:,None],3,2),np.stack([150+100*h,np.full_like(h,215),np.zeros_like(h)],2)]]
meta=dict(names=names,channels=channels,levels=[],entries=[])
for i in range(1,66):
    entry=dict(id=key(i),name=names[i-1],kind='segment' if i<=14 else 'chamber' if i<=26 else 'entrance' if i<=38 else 'decoration' if i<=53 else 'preset')
    if i<=26:
        m=stamp(i)[3][:,:,3]
        entry['ports']={side:[int(v[0]),int(v[-1])+1] for side,row in zip('NESW',[m[0],m[:,-1],m[-1],m[:,0]]) if len(v:=np.flatnonzero(row))}
    meta['entries'].append(entry)
for lod,n in enumerate([64,32,16]):
    step=n+4
    pages=[Image.new('RGBA',(step*8,step*7)) for _ in channels]
    rects=[]
    for i in range(1,54):
        u,v=(i-1)%8*step,(i-1)//8*step
        rects.append([u+2,v+2,n,n])
        for ch,page,a in zip(channels,pages,maps(i,n)):
            page.paste(Image.fromarray(np.pad(np.array(a),((2,2),(2,2),(0,0)),mode='edge')),(u,v))
            if len(sys.argv)>1 and (i<=26 or ch not in ('wall','interior','fill')):
                d=Path(sys.argv[1])/key(i)/f'lod{lod}'
                d.mkdir(parents=True,exist_ok=True)
                a.save(d/(ch+'.png'))
    for page,ch in zip(pages,channels):page.save(out/f'lod{lod}-{ch}.png')
    meta['levels'].append(dict(size=n,rects=rects))
(out/'burrows.json').write_text(json.dumps(meta,indent=2)+'\n')
for k in [2,3,4,10,16,17]:read(f'SOI-{k:03}').save(out/f'soil{k}.png')
if (src/'workshop.html').exists():
    urls={f.stem:'data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode() for f in out.glob('*.png') if f.stem.startswith('soil') or f.stem.endswith(('albedo','fill','foreground','wall','interior'))}
    page=(src/'workshop.html').read_text().replace('/*ENGINE*/',(out/'burrows.mjs').read_text()).replace('/*DATA*/',json.dumps(meta)).replace('/*ART*/',json.dumps(urls)).replace('/*PRESETS*/',(out/'habitats.json').read_text())
    (R/'public/Burrows_07.html').write_text(page)
