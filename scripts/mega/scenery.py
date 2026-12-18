"""Apply the scenery revision and complete the staged Collections LOD sets."""
from pathlib import Path
import csv,io,json,sys,runpy,subprocess
import numpy as np
from PIL import Image
root=Path(sys.argv[1])
data=json.loads((root/'catalogue.js').read_text().split('=',1)[1][:-1])
material=runpy.run_path('scripts/build-living-world.py')['material']
sheets=[Image.open(next(Path('generated_images').glob('exec-'+k+'*.png'))).convert('RGB') for k in ('82b40308','5171df40','3b62f70c','a999bf3c')]
ys=[[0,170,343,515,679,851,1024],[0,176,352,519,697,861,1024],[0,99,205,312,394,496,584,683,780,887]]
props='01-01 01-02 01-03 01-04 05-01 05-02 06-01 06-02 06-03 07-01 07-02 07-03 08-01 08-02 08-03 09-01 09-02 09-03'.split()
art='ICEVIEW ARCHIVEVIEW CAVEVIEW GLADEVIEW HOLLOWVIEW CIRCLEVIEW SUMMITVIEW FALLSVIEW JETTYVIEW'.split()
def extract(key,night):
    if '-ART-' in key:
        j=art.index(key.split('-')[-1])
        return sheets[3].crop((night*512+3,round(j*1536/9)+4,(night+1)*512-3,round((j+1)*1536/9)-4)).convert('RGBA')
    code=key.split('LAN-')[1]
    if code in props:
        k=night;j,col=divmod(props.index(code),3)
        xs=[0,508,1020,1536]
    else:
        k=2;j=(int(code[:2])-2)*3+int(code[-1])-1;col=night
        xs=[0,887,1774]
    tile=sheets[k].crop((xs[col],ys[k][j],xs[col+1],ys[k][j+1]))
    a=np.array(tile).astype(int)
    r,g,b=a.transpose(2,0,1)
    mask=~((np.minimum(r,b)-g>95)&(r>164)&(b>164))
    # Reject slivers from adjacent cells before fitting the art to its pivot.
    for axis in (0,1):
        occupied=np.where(mask.any(axis=axis))[0]
        for run in np.split(occupied,np.where(np.diff(occupied)>1)[0]+1):
            part=mask[run,:] if axis else mask[:,run]
            if part.sum()<mask.sum()*.012:
                if axis:mask[run,:]=False
                else:mask[:,run]=False
    spill=np.maximum(0,np.minimum(r,b)-g-75)
    r-=spill;b-=spill
    a[~mask]=0
    im=Image.fromarray(np.dstack([a,mask*255]).astype('uint8'))
    return im.crop(im.getbbox())
def render(src,w,h,full,emits):
    im=src.resize((w,h),Image.Resampling.BOX)
    mask=np.asarray(im.getchannel('A'))>=105
    a=np.asarray(im.convert('RGB').quantize(64 if full else 32,dither=Image.Dither.NONE).convert('RGBA')).copy()
    a[~mask]=0
    n=material(np.pad(a,((2,2),(2,2),(0,0))),False,.7)[1][2:-2,2:-2]
    e=a.copy()
    if not emits:e[:]=0
    else:e[e[:,:,:3].max(2)<195]=0
    return dict(albedo=Image.fromarray(a),normal=Image.fromarray(n),emissive=Image.fromarray(e))
catalog=root/'assets/catalog'
pages={}
index={}
for p in ['pack2','studiov2']:
    f=catalog/(p+'.json')
    meta=json.load(f.open())
    index.update({i['id']:i for i in meta['entries']})
    meta['revision']='distant-scenery-4'
    f.write_text(json.dumps(meta,ensure_ascii=False))
def store(r,level,maps,pivot):
    d=root/'sprites'/r['section']/r['subject']
    if r['id'].startswith('file/'):
        d=d/'Source LODs'/Path(r['id']).parent.relative_to('file')
    d.mkdir(parents=True,exist_ok=True)
    paths={}
    for ch,im in maps.items():
        f=d/f"{Path(r['id']).name}_L{level}_{ch}.png"
        im.save(f,compress_level=2)
        paths[ch]=f.relative_to(root).as_posix()
    w,h=maps['albedo'].size
    return dict(w=w//len(r['poses']),h=h,pivot=pivot,maps=paths)
def pivot(base,w,h):
    if not base.get('pivot'):return None
    return [round(base['pivot'][0]*w/base['w']),round(base['pivot'][1]*h/base['h'])]
def scenery(r):
    k=r['id'];night=int(r['pack']=='studiov2')
    src=extract(k,night);e=index[k]
    page,x,y,w,h=(e['page'],*e['rect']) if night else e['frames'][0]
    base=r['levels'][0]
    outputs=[]
    scale=4 if w<40 else 2 if w<=112 else 1
    for level in range(3):
        W,H=max(1,round(w*scale/2**level)),max(1,round(h*scale/2**level))
        maps=render(src,W,H,'ART-' in k,e.get('emits',False))
        if night:maps.pop('emissive')
        if (W,H)==(w,h):
            for c,im in maps.items():
                suffix=dict(albedo='',normal='-n',emissive='-e')[c]
                f=catalog/f"{r['pack']}-{page}{suffix}.png"
                if f not in pages:pages[f]=Image.open(f).convert('RGBA')
                pages[f].paste(im,(x,y))
        outputs.append(store(r,level,maps,pivot(base,W,H)))
    r['levels']=outputs
    r['variant']='Twilight' if night else 'Daylight'
    r['name']=r['name']+' · '+r['variant']
    r['source']='Studio · Twilight scenery' if night else 'Pack 2 · New artwork'
def shrink(im,size):
    if im.size==size:return im.copy()
    out=im.resize(size,Image.Resampling.NEAREST)
    if im.getbbox() and (not out.getbbox() or np.array(out.getchannel('A')).mean()<.5*np.array(im.getchannel('A')).mean()):
        out=im.resize(size,Image.Resampling.BOX)
        threshold=max(1,min(100,out.getchannel('A').getextrema()[1]//2))
        out.putalpha(out.getchannel('A').point(lambda x:255 if x>=threshold else 0))
    return out
def levels(r):
    base=r['levels'][0]
    w,h=base['w'],base['h']
    bird=r['group']=='birds'
    if bird:
        r['poses']=['Idle','Feed','Flight 1','Flight 2','Flight 3']
        w=base['w']=w//5
    original={c:root/p for c,p in base['maps'].items()}
    maps={}
    for ch,path in original.items():
        if path.suffix=='.svg':
            path=io.BytesIO(subprocess.check_output(['rsvg-convert','-w',str(w),'-h',str(h),str(path)]))
        maps[ch]=Image.open(path).convert('RGBA')
    # Keep native as the distant or middle tier for small icons and plants.
    factor=4 if max(w,h)<=10 else 2 if max(w,h)<=20 else 1
    if bird:factor=2
    if factor>1:r['lodNote']='Integer enlargement · native at LOD '+str(2 if factor==4 else 1)
    output=[]
    for level in range(3):
        W,H=max(1,round(w*factor/2**level)),max(1,round(h*factor/2**level))
        if (W,H)==(w,h) and level==0:output.append(base);continue
        result={}
        for ch,im in maps.items():
            strip=Image.new('RGBA',(W*len(r['poses']),H))
            for i in range(len(r['poses'])):
                tile=im.crop((w*i,0,w*i+w,h))
                strip.paste(shrink(tile,(W,H)),(i*W,0))
            result[ch]=strip
        if 'normal' in result:result['normal'].putalpha(result['albedo'].getchannel('A'))
        output.append(store(r,level,result,pivot(base,W,H)))
    r['levels']=output
changed=0
for r in data:
    if r['subject']=='Distant scenery':scenery(r)
    elif len(r['levels'])==1 or max(r['levels'][0]['w'],r['levels'][0]['h'])<=16:
        levels(r);changed+=1
    if r['id']=='sv2-SKY-02-01' or r['id'] in ['file/vale/r00_ranges.png','file/bobr-rig/young/front.png'] or (r['id'].startswith('file/entrances/') and r['id'].endswith('_emissive.png') and not Image.open(root/r['levels'][0]['maps']['albedo']).getbbox()):
        r['lodNote']='Transparent source layer · no visible pixels'
    assert len(r['levels'])==3
for path,im in pages.items():im.save(path)
(root/'catalogue.js').write_text('const sprites='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
with (root/'catalogue.csv').open('w',newline='') as f:
    w=csv.writer(f);w.writerow(['Subject','Collection','Name','ID','Group','Source','Pack ID','Frames','LOD count','LOD0','LOD1','LOD2','Shared source','QA hint','Sizing'])
    for r in data:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],len(r['poses']),len(r['levels']),*[l['maps']['albedo'] for l in r['levels']],r['shared'],r['flag'],r.get('lodNote','')])
print(changed,'plus scenery',sum('variant' in r for r in data),sum('lodNote' in r for r in data))
