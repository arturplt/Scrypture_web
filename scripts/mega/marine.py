"""Build the marine expansion with native cuts and matched atlas pages."""
import sys,json,runpy,csv
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont
source=Path('art/marine')
out=Path(sys.argv[1]);dest=out/'marine';dest.mkdir(parents=True,exist_ok=True)
plan=json.loads((source/'plan.json').read_text())
material=runpy.run_path('scripts/build-living-world.py')['material']
channels=('albedo','normal','height','orm')
pages={(l,c):Image.new('RGBA',((96//2**l+4)*8,)*2) for l in range(3) for c in channels}
def boundaries(v):
 n=len(v)
 cuts=[0]
 for k in (1,2,3):
  x=np.arange(int(n*(k-.39)/4),int(n*(k+.39)/4))
  cuts.append(x[np.argmin(v[x]+.22*(x*4/n-k)**2)])
 return cuts+[n]
def parts(path):
 a=np.array(Image.open(path).convert('RGB'),dtype=int);r,g,b=a.transpose(2,0,1)
 m=~((np.minimum(r,b)-g>98)&(r>158)&(b>158))
 excess=np.maximum(0,np.minimum(r,b)-g-43)
 r-=excess;b-=excess;a[~m]=0
 im=Image.fromarray(np.dstack([a,m*255]).astype('uint8'))
 ys=boundaries(m.mean(1))
 for t,u in zip(ys,ys[1:]):
  xs=boundaries(m[t:u].mean(0))
  for l,h in zip(xs,xs[1:]):
   p=im.crop((l,t,h,u));assert p.getbbox(),(path,l,t)
   yield p.crop(p.getbbox())
def render(tile,size):
 scale=(size-2*max(1,size//24))/max(tile.size)
 w,h=[max(1,round(v*scale)) for v in tile.size]
 im=tile.resize((w,h),Image.Resampling.BOX)
 a=np.array(im.convert('RGB').quantize(24,dither=Image.Dither.NONE).convert('RGBA'))
 a[np.array(im.getchannel('A'))<95]=0
 mask=a[:,:,3]>0
 pad=np.pad(mask,1)
 count=sum(pad[y:y+h,x:x+w].astype(int) for y in range(3) for x in range(3))
 a[count<2]=0
 p=Image.fromarray(a);p=p.crop(p.getbbox())
 sheet=Image.new('RGBA',(size,size));sheet.paste(p,((size-p.width)//2,size-size//24-p.height))
 return sheet
rows=[]
for g,(info,file) in enumerate(zip(plan,(source/'sheets.txt').read_text().splitlines(),strict=True)):
 group=info['group'];folder=dest/group;folder.mkdir(exist_ok=True)
 for k,(tile,(name,desc)) in enumerate(zip(parts(file),info['items'],strict=True)):
  i=16*g+k;key=f'REEF-{i+1:03}'
  substrate=['rock','sediment','reef','seabed'][g]
  if i==31:substrate='drift'
  motion='frond' if i<28 else 'tentacles' if 44<=i<48 or 58<=i<60 else 'static'
  levels=[]
  for l in range(3):
   s=96>>l
   im=render(tile,s)
   x=(i%8)*(s+4)+2;y=(i//8)*(s+4)+2
   bounds=im.getbbox();assert bounds and min(bounds[:2])>0 and max(bounds[2:])<s
   rgba=np.asarray(im);m=rgba[:,:,3]>0
   assert set(np.unique(rgba[:,:,3]))=={0,255}
   assert not np.any((rgba[:,:,0]>210)&(rgba[:,:,1]<55)&(rgba[:,:,2]>210))
   bottom=bounds[3]
   root=round(float(np.median(np.where(m[bottom-max(2,s//8):bottom])[1])))
   maps={}
   for c,a in zip(channels,material(np.pad(rgba,((2,2),(2,2),(0,0))),False,.5 if g<3 else .75)):
    p=Image.fromarray(a[2:-2,2:-2]);assert p.getchannel('A').tobytes()==im.getchannel('A').tobytes()
    path=folder/f'{key}_L{l}_{c}.png';p.save(path);maps[c]=path.relative_to(out).as_posix()
    pages[l,c].paste(p,(x,y))
   levels.append(dict(w=s,h=s,pivot=[root,bottom-1],bounds=bounds,rect=[x,y,s,s],maps=maps))
  rows.append(dict(id=key,name=name,group=group,subject=group,source='Marine expansion',section='Marine',category=group,pack='marine',poses=['Still'],flag='',tags=f'{substrate} {motion} {desc}',levels=levels,shared='',lodNote='Base pivot in local pixels',substrate=substrate,motion=motion))
assert len(rows)==64
for (l,c),im in pages.items():im.save(dest/f'atlas_L{l}_{c}.png')
(dest/'manifest.json').write_text(json.dumps(dict(pages=[{c:f'marine/atlas_L{l}_{c}.png' for c in channels} for l in range(3)],entries=rows),indent=1,ensure_ascii=False))
(dest/'data.js').write_text('const reef='+json.dumps(rows,ensure_ascii=False)+';')
font=ImageFont.truetype('DejaVuSans.ttf',15);bold=ImageFont.truetype('DejaVuSans-Bold.ttf',18)
preview=Image.new('RGB',(1600,4*425+76),'#091b25');d=ImageDraw.Draw(preview)
d.text((26,25),'SCRYPTURE     /     BELOW THE TIDE                                          MARINE FIELD SHEET     •     64 CUTOUTS',fill='#f5cc91',font=ImageFont.truetype('DejaVuSans-Bold.ttf',22))
for i,r in enumerate(rows):
 g=i//16;x=16+i%8*196;y=76+g*425
 if i%16==0:d.text((25,y+8),f"0{g+1}    {r['group'].upper()}",font=bold,fill='#8de2c7')
 y+=42+((i%16)//8)*188
 d.rectangle((x,y,x+191,y+183),fill=['#15323c','#122c38'][(i+i//8)%2])
 im=Image.open(out/r['levels'][0]['maps']['albedo']);im=im.crop(im.getbbox())
 preview.paste(im,(x+96-im.width//2,y+66-im.height//2),im)
 f=font if d.textlength(r['name'],font=font)<184 else ImageFont.truetype('DejaVuSans.ttf',12)
 d.text((x+96,y+135),r['name'],anchor='mm',font=f,fill='#f0eee2')
 d.text((x+96,y+161),r['id'],anchor='mm',font=font,fill='#74b4b3')
preview.save('Marine_Field_Sheet.png')
print(len(rows),'entries',len(pages),'atlas pages')
