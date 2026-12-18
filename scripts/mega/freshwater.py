"""Compile freshwater cutouts, periodic surfaces and parallax backgrounds."""
from pathlib import Path
import sys,json,runpy,csv,io
from PIL import Image,ImageDraw,ImageFont
import numpy as np
source=Path('art/freshwater')
out=Path(sys.argv[1]);dest=out/'freshwater';dest.mkdir(parents=True,exist_ok=True)
plan=json.loads((source/'plan.json').read_text())
material=runpy.run_path('scripts/build-living-world.py')['material']
channels=('albedo','normal','height','orm')
# Import just the sprite grid splitter.
from freshwater_grid import parts
def palette(im,n):
 return im.convert('RGB').quantize(n,dither=Image.Dither.NONE).convert('RGBA')
def periodic(im,both):
 # Make the original edge wrap fall in the overlap. Use a smooth ramp within that band.
 a=np.array(im).astype(float)
 for axis in ([1,0] if both else [1]):
  a=np.swapaxes(a,0,axis)
  n=len(a)//7
  t=np.linspace(0,1,n)[:,None,None]
  t=t*t*(3-2*t)
  a=np.concatenate([a[-n:]*(1-t)+a[:n]*t,a[n:-n]])
  a=np.swapaxes(a,0,axis)
 return Image.fromarray(a.round().astype('uint8'))
def art(im,g,l,hang):
 s=96>>l
 if g>=4:
  size=(128>>l,128>>l) if g==4 else (640>>l,160>>l)
  a=np.array(palette(periodic(im,g==4).resize(size,Image.Resampling.BOX),48 if g==4 else 96))
  a[:,-1]=a[:,0]
  if g==4:a[-1]=a[0]
  return Image.fromarray(a)
 scale=(s-2*max(1,s//24))/max(im.size)
 w,h=[max(1,round(v*scale)) for v in im.size]
 t=im.resize((w,h),Image.Resampling.BOX)
 a=np.array(palette(t,28));a[np.array(t.getchannel('A'))<90]=0
 pad=np.pad(a[:,:,3]>0,1)
 count=sum(pad[y:y+h,x:x+w].astype(int) for y in range(3) for x in range(3))
 a[count<2]=0
 p=Image.fromarray(a);p=p.crop(p.getbbox())
 sheet=Image.new('RGBA',(s,s));sheet.paste(p,((s-p.width)//2,s//24 if hang else s-s//24-p.height))
 return sheet
rows=[];pages={}
for g,(info,file) in enumerate(zip(plan,(source/'sheets.txt').read_text().splitlines(),strict=True)):
 group=info['group'];folder=dest/group;folder.mkdir(exist_ok=True)
 if g<4:ims=parts(file)
 else:
  master=Image.open(file).convert('RGB')
  W,H=master.size;nx=4 if g==4 else 1
  ims=[master.crop((round(x*W/nx)+9,round(y*H/4)+9,round((x+1)*W/nx)-9,round((y+1)*H/4)-9)) for y in range(4) for x in range(nx)]
 for k,(tile,(name,desc)) in enumerate(zip(ims,info['items'],strict=True)):
  i=16*g+k;key=f'BECK-{i+1:03}';hang=28<=i<=31
  mode='repeat-x' if g==5 else 'repeat-xy' if g==4 else 'hanging' if hang else 'rooted' if g<2 else 'fixed'
  levels=[]
  for l in range(3):
   im=art(tile,g,l,hang);w,h=im.size;bounds=im.getbbox();rgba=np.asarray(im)
   if g<4:
    assert min(bounds[:2])>0 and bounds[2]<w and bounds[3]<h
    assert set(np.unique(rgba[:,:,3]))=={0,255}
    edge=bounds[1] if hang else bounds[3]-1
    xx=np.flatnonzero(rgba[edge,:,3]);root=int(xx[len(xx)//2])
    pivot=[root,edge];layers=[a[2:-2,2:-2] for a in material(np.pad(rgba,((2,2),(2,2),(0,0))),False,.53 if g<2 else .79)]
   elif g==4:
    pivot=[0,0];layers=material(rgba,True,.7)
   else:pivot=[0,0];layers=[rgba]
   grid=8 if g<4 else 4 if g==4 else 1
   x=(i%grid)*(w+4)+2;y=((i if g<4 else k)//grid)*(h+4)+2
   page='cutouts' if g<4 else 'tiles' if g==4 else 'backgrounds'
   maps={}
   for c,a in zip(channels,layers):
    if g>=4:
     a=a.copy();a[:,-1]=a[:,0]
     if g==4:a[-1]=a[0]
    assert np.array_equal(a[:,:,3],rgba[:,:,3])
    p=Image.fromarray(a)
    path=folder/f'{key}_L{l}_{c}.png';p.save(path);maps[c]=path.relative_to(out).as_posix()
    key2=(page,l,c)
    if key2 not in pages:pages[key2]=Image.new('RGBA',((w+4)*grid,(h+4)*(4 if g==5 else grid)))
    pages[key2].paste(Image.fromarray(np.pad(a,((2,2),(2,2),(0,0)),mode='edge')),(x-2,y-2))
   levels.append(dict(w=w,h=h,pivot=pivot,bounds=bounds,rect=[x,y,w,h],maps=maps))
  rows.append(dict(id=key,name=name,group=group,subject=group,source='Freshwater',section='Underwater',category=group,pack='beck',poses=['Still'],flag='',tags=f'{mode} {desc}',levels=levels,shared='',lodNote=mode,mode=mode,page=page))
assert len(rows)==84
for (page,l,c),im in pages.items():im.save(dest/f'{page}_L{l}_{c}.png')
(dest/'manifest.json').write_text(json.dumps(dict(pages={p:[{c:f'freshwater/{p}_L{l}_{c}.png' for c in channels if (p,l,c) in pages} for l in range(3)] for p in ['cutouts','tiles','backgrounds']},entries=rows),indent=1,ensure_ascii=False))
(dest/'data.js').write_text('const beck='+json.dumps(rows,ensure_ascii=False)+';')
print(len(rows),'entries',len(pages),'atlas pages')

