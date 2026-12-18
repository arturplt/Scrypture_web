"""Compile fishing art, atlas strips, frame files and maps."""
from pathlib import Path
import csv,json,sys,runpy,io,zipfile
import numpy as np
from PIL import Image
src=Path('art/fishing')
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
plan=json.loads((src/'plan.json').read_text())
material=runpy.run_path('scripts/build-living-world.py')['material']
entries=[]
def cuts(m,n):
    size=len(m)/n
    result=[0]
    for i in range(1,n):
        x=np.arange(round((i-.44)*size),round((i+.44)*size))
        result.append(int(x[np.argmin(m[x]+.16*(x/size-i)**2)]))
    return result+[len(m)]
def split(path,n,m):
    a=np.array(Image.open(path).convert('RGB')).astype(int)
    r,g,b=a.transpose(2,0,1)
    mask=~((np.minimum(r,b)-g>97)&(r>161)&(b>161))
    spill=np.maximum(0,np.minimum(r,b)-g-47)
    r-=spill;b-=spill;a[~mask]=0
    sheet=Image.fromarray(np.dstack([a,mask*255]).astype('uint8'))
    ys=cuts(mask.mean(1),m)
    for t,u in zip(ys,ys[1:]):
        xs=cuts(mask[t:u].mean(0),n)
        cells=[]
        for l,h in zip(xs,xs[1:]):
            tile=sheet.crop((l,t,h,u))
            assert tile.getbbox(),(path,t,l)
            cells.append(tile.crop(tile.getbbox()))
        yield cells
def fit(tile,w,h,k,align,offset=0):
    W,H=[max(1,min(round(v*k),lim-2)) for v,lim in zip(tile.size,(w,h))]
    im=tile.resize((W,H),Image.Resampling.BOX)
    a=np.array(im.convert('RGB').quantize(32,dither=Image.Dither.NONE).convert('RGBA'))
    alpha=np.array(im.getchannel('A'))
    a[alpha<max(1,min(95,alpha.max()*.45))]=0
    canvas=np.zeros((h,w,4),dtype='uint8')
    x=(w-W)//2;y=(h-H)//2 if align=='center' else h-H-1
    y=max(0,min(h-H,y+offset))
    canvas[y:y+H,x:x+W]=a
    return canvas
def add(key,name,group,tiles,wh,align='center',poses=None,rig=None):
    folder=Path('fishing')/group
    (out/folder).mkdir(exist_ok=True,parents=True)
    levels=[]
    for level in range(3):
        w,h=[v>>level for v in wh]
        k=min((w-2)/max(t.width for t in tiles),(h-2)/max(t.height for t in tiles))
        parts=[]
        for i,t in enumerate(tiles):
            dy=round(h*vjump[i]) if key=='WFX-05' else 0
            a=np.array(t) if rig and not level else fit(t,w,h,k,align,dy)
            if rig and level:
                im=t.resize((w,h),Image.Resampling.BOX)
                a=np.array(im);a[a[:,:,3]<28]=0;a[a[:,:,3]>0,3]=255
            assert a[:,:,3].any(),(key,i)
            parts.append(material(np.pad(a,((2,2),(2,2),(0,0))),False,.35 if key.startswith(('FISH','WFX')) else .78))
        files={}
        for ch,channel in enumerate(('albedo','normal','height','orm')):
            frames=[p[ch][2:-2,2:-2] for p in parts]
            strip=np.concatenate(frames,1)
            if not ch:mask=strip[:,:,3]
            else:assert np.array_equal(mask,strip[:,:,3])
            path=folder/f'{key}_L{level}_{channel}.png'
            Image.fromarray(strip).save(out/path,compress_level=2)
            files[channel]=path.as_posix()
            d=out/'frames'/key/f'L{level}'
            d.mkdir(exist_ok=True,parents=True)
            for i,f in enumerate(frames):
                Image.fromarray(f).save(d/f'{i+1}-{channel}.png',compress_level=2)
        pivot=[v>>level for v in rig['pivot']] if rig else [w//2,h//2 if align=='center' else h-1]
        levels.append(dict(w=w,h=h,pivot=pivot,maps=files))
    entries.append(dict(id=key,name=name,section='Fishing',subject=group,source='Fishing',pack='fishing',category=group,group=group,tags=group,flag='',shared='',poses=poses or ['Static'],levels=levels,rig=rig))
vjump=[.16,.04,-.13,-.25,-.24,-.12,.05,.15]
for j,path in enumerate((src/'sheets.txt').read_text().splitlines()):
    if j<6:
        for i,tiles in enumerate(split(path,4,8)):
            add(f'FISH-{8*j+i+1:03}',plan['fish'][j][i].split(',')[0],('Freshwater and migratory fish' if j<3 else 'Coastal fish'),tiles,(112,64),poses=['Swim '+str(f+1) for f in range(4)])
    elif j<8:
        for y,tiles in enumerate(split(path,6,6)):
            for x,t in enumerate(tiles):
                i=y*6+x;name=plan['gear'][j-6][i]
                group=(['Rod icons','Reels and line','Floats','Hooks and weights','Rigging','Bank equipment'] if j==6 else ['Bait','Bait','Flies','Lures','Lures','Bank equipment'])[y]
                add(f'TACKLE-{(j-6)*36+i+1:03}',name[0].upper()+name[1:],group,[t],(96,96) if group=='Rod icons' else (56,56))
    else:
        labels=['Float dip','Ripple','Splash','Bubbles','Trout jump','Foam'] if j==8 else ['Wait','Cast','Reel','Show catch']
        for i,tiles in enumerate(split(path,8,len(labels))):
            add(('WFX-' if j==8 else 'ANGLER-')+f'{i+1:02}',labels[i] if j==8 else 'Beaver · '+labels[i], 'Water effects' if j==8 else 'Beaver angler',tiles,(96,96) if j==8 else (112,112),'center' if j==8 else 'base',[labels[i]+' '+str(f+1) for f in range(8)])
    print(j,len(entries),flush=True)
for spec in json.load((src/'rods.json').open()):
    frames=[Image.frombytes('RGBA',(192,160),bytes.fromhex(h)) for h in spec.pop('pixels')]
    add(spec['id'],spec['name'],'Rod animations',frames,(192,160),poses=spec['poses'],rig=spec)
(out/'fishing/manifest.json').write_text(json.dumps(entries,indent=1,ensure_ascii=False))
print(len(entries),sum(len(i['poses']) for i in entries))
