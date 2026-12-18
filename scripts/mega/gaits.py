"""Render articulated ground movement from Living World sprites."""
from pathlib import Path
from painted_gaits import painted,bird,bobr,classic,puppet
import io,sys,re,json,zipfile,math,runpy,multiprocessing as mp
from math import sin,cos,tau
import numpy as np
from PIL import Image,ImageDraw,ImageOps
base=None
if len(sys.argv)>2:
 data=json.loads(Path(sys.argv[2]).read_text())
else:
 base=zipfile.ZipFile('Scrypture_Living_World_Fishing.zip')
 data=json.loads(base.read('Scrypture/catalogue.js')[14:-1])
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
mat=runpy.run_path('scripts/build-living-world.py')['material']
def get(r,i=0):
 l=r['levels'][0];path=l['maps']['albedo']
 im=Image.open(io.BytesIO(base.read('Scrypture/'+path)) if base else (Path('/tmp/cycles' if path.startswith('expansion/') else '/tmp/scenery4')/path)).convert('RGBA')
 w=l['w'];return im.crop((w*i,0,w*i+w,l['h']))
def clean(im):
 a=np.array(im);a[a[:,:,3]<96]=0;a[a[:,:,3]>0,3]=255
 return Image.fromarray(a)
def trim(im,w,h):
 im=im.crop(im.getbbox());k=min(w/im.width,h/im.height)
 return clean(im.resize((round(im.width*k),round(im.height*k)),Image.Resampling.BOX if k<1 else Image.Resampling.NEAREST))
sheet=Image.open('generated_images/exec-16e06ad2-b392-4845-88a2-e007c2ed1a93.png').convert('RGB')
def ground(i):
 x=i%4;y=i//4
 a=np.array(sheet.crop(tuple(round(k*sheet.width/4) for k in (x,y,x+1,y+1)))).astype(int)
 r,g,b=a.transpose(2,0,1);m=(np.minimum(r,b)-g<96)|(r<164)|(b<164)
 v=np.maximum(0,np.minimum(r,b)-g-35);r-=v;b-=v;a[~m]=0
 return trim(Image.fromarray(np.dstack([a,255*m]).astype('uint8')),72,59)
# Hind socket, shoulder, belly cut, protected tail, upper leg radius, coat and paw.
landmarks=[
(33,54,70,27,6,'8b492e','43232a'),(29,51,69,19,4,'823f32','502329'),(23,49,72,13,4,'97552d','56262b'),(27,48,70,19,4,'70312b','391b22'),
(23,49,72,18,2,'623739','bb7672'),(18,50,71,0,5,'403344','df858b'),(18,51,64,8,6,'b77d50','d2a67b'),(19,42,67,6,5,'50434a','30202a'),
(27,51,64,20,4,'bd5525','321b23'),(25,46,71,18,3,'8e4b2e','ae7055'),(27,51,71,18,3,'9a532e','ae7055'),(31,53,71,25,3,'925e54','c78880'),
(32,53,70,24,3,'a6643b','dda182'),(34,52,71,26,3,'ac6b34','da9369'),(24,48,72,19,2,'683d40','c48079'),(28,51,72,23,2,'674242','be817d'),
(27,50,69,19,4,'805754','d49583'),(20,49,69,10,5,'b5411a','792618'),(25,53,68,13,5,'897979','c6ac9e'),(30,50,68,20,4,'ca7938','ffd295'),
(14,47,69,4,3,'754330','4f2c2b'),(29,50,63,20,4,'6c3425','38202a'),(21,49,70,14,3,'91432a','f6d8b6'),(24,51,70,16,3,'96432b','e8bf99'),
(26,52,66,17,4,'512929','351725'),(30,54,66,19,4,'917057','4c3634'),(19,53,62,8,6,'af7046','d4996c'),(17,46,58,3,5,'87432c','381c23'),
(22,52,56,2,5,'bd6839','542724'),(18,46,56,1,5,'d5854b','fff1d6'),(18,48,58,2,5,'81412e','402123'),(22,50,58,1,5,'a65931','4f2025'),
(15,42,65,3,5,'58362d','2e1c24'),(19,51,60,7,6,'d8c5bd','fff7ea')]
def rgb(c):return bytes.fromhex(c) if isinstance(c,str) else c
def shade(c,k):return tuple(min(255,round(v*k)) for v in rgb(c)[:3])
def line(d,pts,c,width=1):
 d.line([(round(x),round(y)) for x,y in pts],fill=tuple(rgb(c)),width=width,joint='curve')
def disc(d,x,y,r,c):
 x,y,r=round(x),round(y),round(r);d.ellipse((x-r,y-r,x+r,y+r),fill=tuple(rgb(c)))
def foot(q,stance):
 if q<stance:return 1-2*q/stance,0
 a=(q-stance)/(1-stance);return -cos(math.pi*a),sin(math.pi*a)
def mammal(im,i,fast,p):
 x1,x2,cut,tail,R,coat,paw=landmarks[i]
 bound=i in [6,17,18,26,33];hoof=i in range(27,32)
 reach=79-cut
 if i in (5,6,7,20,26,27,28,29,30,31,32,33):tail=0
 body=im.copy();body.paste((0,0,0,0),(tail,cut,80,80))
 if i==26:body.paste((0,0,0,0),(0,56,14,80))
 top=85-reach
 phase=tau*p
 lift=round((4 if not bound else 7)*(1+cos(phase))/2) if fast else round(1.2*(1+cos(2*phase)))
 y=top-cut-lift
 canvas=Image.new('RGBA',(112,96));d=ImageDraw.Draw(canvas)
 # Pitched torso, with a fixed registration point between the hips.
 theta=sin(phase)*(5 if fast else 1.6)
 body=ImageOps.expand(body,8).rotate(theta,center=(48,cut+1),translate=(0,0),resample=0)
 def leg(front,near):
  origin=x2 if front else x1
  x=16+origin
  dy=round((40-origin)*math.sin(math.radians(theta)))
  b=top-lift+dy
  delay=((.45 if front else 0)+(0 if near else (.06 if bound else .14))) if fast else ((.27 if front else 0)+(0 if near else .5))
  u,h=foot((p-delay)%1,.31 if fast else .61)
  stride=(reach*.45+3)*(1.5 if fast else 1)
  tx=x+round(u*stride);ty=84-round(h*(reach*.30+(3 if fast else 1)))
  if fast and h>0:ty-=round(h*lift*.6)
  painted(canvas,im,i,front,near,x,b,tx,ty,h,R,cut)
 for f in [False,True]:leg(f,False)
 canvas.alpha_composite(body,(8,y-8))
 for f in [False,True]:leg(f,True)
 return canvas
def simple(im,kind,fast,p):
 w,h=im.size
 res=Image.new('RGBA',(96,96));d=ImageDraw.Draw(res)
 t=tau*p;X=48-w//2;Y=82
 if kind in ('Slither','Glide','Undulate'):
  amp=(5 if fast else 3) if kind!='Glide' else 1.7
  for x in range(w):
   s=x/w
   dy=round(amp*sin(t+s*7)*(1 if kind!='Glide' else (.9 if s>.68 else .35)))
   res.alpha_composite(im.crop((x,0,x+1,h)),(X+x,Y-h+dy))
  return res
 if kind in ('Tripod','Flutter'):
  # Overhead gait. Alternate opposite sets of three feet.
  y=48-h//2
  for sign in (-1,1):
   for k in range(3):
    u,lift=foot((p+.5*((k+(sign==1))%2))%1,.42 if fast else .63)
    a=y+round(h*(.32+.17*k));b=round(a+(k-1)*7-(9 if fast else 5)*u)
    line(d,[(48+sign*3,a),(48+sign*round(w*.38),a+(k-1)*5),(48+sign*(w//2+6-round(lift*5)),b)],'311f2a',2)
  if kind=='Flutter':
   W=round(w*(.86+.13*cos(t)*(1 if fast else .6)))
   res.alpha_composite(im.resize((W,h),0),(48-W//2,y))
  else:res.alpha_composite(im,(X+round(sin(t)*(2 if fast else 1)),y))
  return res
 bird=kind in ('Step','Wade','Hop','Waddle')
 frog=kind=='Leap'
 small=kind in ('Scuttle','Creep','Skitter','March','Scurry')
 pairs={'Scuttle':4,'Creep':8,'Skitter':3,'March':5,'Scurry':3}.get(kind,1 if bird or kind=='Stroll' else 2)
 # Locate the thin leg rows below the underside.
 mask=np.array(im)[:,:,3]>0
 cut=h
 if bird or small:
  for j in range(h-1,round(h*(.57 if bird else .65)),-1):
   if mask[j].sum()>=w*(.30 if bird else .41):break
   cut=j
  if small:cut=max(cut,round(h*.76))
 else:cut=round(h*(.90 if kind=='Stroll' else .82))
 cut=max(cut,2)
 body=im.crop((0,0,w,cut))
 leg=max(h-cut, (14 if kind=='Wade' else 8) if bird else 4 if small else 6 if kind in ('Leap','Bat crawl','Low crawl','Classic') else 9)
 hop=frog or (fast and kind=='Hop')
 lift=round(max(0,sin(t-.7))*(15 if fast else 6)) if hop else round((1-cos(t*2))*(1.7 if fast else .8))
 sy=Y-leg-lift
 pitch=round((3 if fast else 1.7)*sin(t))
 padded=ImageOps.expand(body,8).rotate(pitch,center=(8+w/2,8+cut),resample=0)
 lower=np.where(mask[cut-2:cut].any(axis=0))[0]
 anchor=int(np.median(lower)) if len(lower) else w//2
 if bird:anchor=max(round(.33*w),min(round(.72*w),anchor))
 for near in (0,1):
  if near:res.alpha_composite(padded,(X-8,sy-cut-8))
  for k in range(pairs):
   if pairs==1:s=anchor
   elif small:s=w*(.31+.43*k/(pairs-1))
   else:s=w*((.29 if kind!='Low crawl' else .37) if not k else .70)
   x=X+round(s);root=sy-2
   ys=np.flatnonzero(mask[:cut,max(0,min(w-1,round(s)))])
   if len(ys):root=sy-cut+ys[-1]-1
   if small:root=min(root,sy-round(.24*cut))
   phase=(p+.5*near+(.5 if small else .26)*k)%1
   if hop:phase=(p+.05*near+.27*k)%1
   u,v=foot(phase,.39 if fast else .61)
   step=(4 if small else 8 if bird else 10)*(1.48 if fast else 1)
   spread=(k-(pairs-1)/2)*(6 if small else 0)
   tx=x+round(step*u+spread);ty=Y-round(v*(4 if not fast else 7))-(lift if hop else 0)
   if small:
    knee=(x+round(spread*1.35+u*4),root-2+round(v*2));tip=(tx,ty)
    line(d,[(x,root),knee,tip,(tx+2,ty)],'301927' if not near else '4e2d2a',2)
    if near:line(d,[(x,root),knee,(tx,ty-1)],'ac6a47')
   else:
    C='bb804c' if bird else '764331' if kind!='Stroll' else '805333'
    if not near:C=shade(C,.58)
    thick=2 if bird else 4
    if kind in ('Leap','Bat crawl','Low crawl','Classic'):
     if frog:
      tx=x+round((u*6 if k else -7+u*8)-(lift if not k else -lift)*.65)
     else:tx=x+round(u*step*.76)+(-3 if not k else 2)
     root=sy-4
     joint=(x+round((1 if k else -1)*(7+v*2)+u*3),sy+1-round(v*3))
     color=shade(im.getpixel((int(s),max(0,cut-6))),1 if near else .65)
     if max(color)<42:color=(114,72,52)
     ankle=(tx,ty-1)
     line(d,[(x,root),joint,ankle],shade(color,.56),5)
     line(d,[(x,root),joint,ankle],color,3)
     line(d,[(x,root-1),(joint[0],joint[1]-1),ankle],shade(color,1.5))
     for toe in (-2,1,4):line(d,[ankle,(tx+toe,ty)],shade(color,1.35))
     continue
    joint=(round((x+tx)/2)+(-3 if bird or k else 4),round((root+ty)/2)-round(v*2))
    line(d,[(x,root),joint,(tx,ty-1),(tx+(6 if kind=='Waddle' else 4),ty-1)],shade(C,.55),thick+1)
    line(d,[(x,root),joint,(tx,ty-1),(tx+4,ty-1)],C,thick-1)
    if bird:line(d,[(tx-2,ty),(tx+4,ty)],C)
 return res
names={k:v for k,v in re.findall(r"mk\('(b\d+)',\s*['\"]([^'\"]+)",Path('src/domain/birds.ts').read_text())}
def jobs():
 for i,r in enumerate([r for r in data if r['id'].startswith('ACT-M')]):
  yield r,get(r,1) if i<34 else ground(i-34),'Quadruped' if i<34 else 'Bat crawl',i
 for i,r in enumerate([r for r in data if r['id'].startswith(('ACT-R','ACT-A'))]):
  im=ground(i+6) if i<10 else trim(get(r,2),68,52)
  yield r,im,'Slither' if 2<=i<6 else 'Leap' if 6<=i<9 else 'Low crawl',i
 for i,r in enumerate([r for r in data if r['id'].startswith(('ACT-N','ACT-I'))]):
  kind='Flutter' if i<13 else 'Tripod' if 26<=i<=37 else 'Scuttle' if 58<=i<=65 else 'Undulate' if i in (66,67,89) else 'Glide' if i in (73,74,75,76,77,85,86,87) else 'Creep' if 68<=i<=71 else 'March' if 78<=i<=80 else 'Skitter'
  if i in (87,88):continue
  yield r,trim(get(r),52,52),kind,i
 bidx=-1
 for r in data:
  if r['subject']=='Insects' and r['source']=='Wildlife poses':yield r,trim(get(r),48,48),'Flutter',0
  if r['subject']=='Birds' and not r['id'].startswith('ACT'):
   if r['id'].startswith('file'):r=dict(r,name=names.get(r['name'].lower(),r['name']))
   name=r['name'].lower()
   kind='Wade' if re.search('heron|egret|curlew|snipe|godwit|redshank|avocet|sandpiper|oystercatcher|stilt|whimbrel',name) else 'Waddle' if re.search('duck|goose|swan|teal|mallard|grebe|pochard|puffin|wigeon',name) else 'Hop' if re.search('tit|robin|sparrow|finch|wren|warbler|chiffchaff|bunting|siskin',name) else 'Step'
   bidx+=1;yield r,get(r),kind,bidx
  if r['subject']=='Companions' or 'walk-body.png' in r['id'] or r['id']=='file/beavers/male_walk1.png':
   im=get(r)
   if r['id'] in ['t-fox','t-hedgehog']:im=ImageOps.mirror(im)
   if 'walk-body' in r['id']:r=dict(r,name='Bóbr · '+r['id'].split('/')[2])
   if r['subject']=='Beavers':r=dict(r,name='Bóbr · classic')
   yield r,trim(im,66,58),'Stroll' if r['subject']!='Beavers' else 'Classic',0
def compile_one(job):
 r,im,kind,i=job
 result=[]
 for fast in (0,1):
  action={'Slither':['Slither','Fast slither'],'Glide':['Glide','Fast glide'],'Undulate':['Wriggle','Fast wriggle'],'Leap':['Hop','Leap'],'Bat crawl':['Crawl','Scramble'],'Low crawl':['Crawl','Dash'],'Hop':['Walk','Hop'],'Flutter':['Crawl','Flutter step'],'Scuttle':['Walk','Scuttle'],'Skitter':['Walk','Skitter'],'Creep':['Crawl','Scurry'],'March':['Walk','Scurry']}.get(kind,['Walk','Run'])[fast]
  if kind=='Quadruped' and fast and i in [6,17,18,26,33]:action='Bound'
  n=10 if fast else 8
  ident='GAIT-'+r['id'].replace('file/','').replace('.png','').replace('/','-')+('-F' if fast else '-S')
  group=r['subject'] if r['subject'] not in ('Beaver rig','Beavers') else 'Companions'
  dest=Path('gaits')/group; (out/dest).mkdir(exist_ok=True,parents=True)
  if kind in ('Stroll','Bat crawl') and 'bobr-rig' not in ident:frames=[puppet(im,r['id'],fast,j/n) for j in range(n)]
  elif kind=='Classic':frames=[clean(classic(fast,j)) for j in range(n)]
  elif group=='Birds':frames=[bird(im,i,kind,fast,j/n) for j in range(n)]
  elif 'bobr-rig' in ident:
   stage=ident.split('-rig-')[1].split('-')[0]
   frames=[clean(bobr(stage,fast,j/n,out)) for j in range(n)]
  else:frames=[mammal(im,i,fast,j/n) if kind=='Quadruped' else simple(im,kind,fast,j/n) for j in range(n)]
  levels=[]
  for level in range(3):
   w,h=(v>>level for v in frames[0].size)
   tiles=[clean(f.resize((w,h),Image.Resampling.BOX)) if level else f for f in frames]
   strip=np.concatenate([np.pad(np.asarray(f),((2,2),(2,2),(0,0))) for f in tiles],1)
   maps={}
   for ch,a in zip(('albedo','normal','height','orm'),mat(strip,False,.78)):
    path=dest/f'{ident}_L{level}_{ch}.png'
    cells=np.split(a,n,axis=1)
    layer=np.concatenate([x[2:-2,2:-2] for x in cells],1)
    Image.fromarray(layer).save(out/path,compress_level=1)
    maps[ch]=path.as_posix()
    if ch=='albedo':
     uniq=len({f.tobytes() for f in tiles})
     if uniq<n or any(not f.getbbox() or min(f.getbbox()[:2])==0 or f.getbbox()[2]>=w or f.getbbox()[3]>=h for f in tiles):print('QA',ident,level,uniq,flush=True)
   levels.append(dict(w=w,h=h,pivot=[w//2,(85 if kind=='Quadruped' else 83)>>level],maps=maps))
  if kind=='Classic':
   for lev,l in enumerate(levels):l['pivot']=[l['w']//2,100>>lev]
  if 'bobr-rig' in ident:
   for lev,l in enumerate(levels):
    l['pivot']=[l['w']//2,(frames[0].height-5)>>lev]
   kind='Bóbr layers/'+stage
  result.append(dict(id=ident,name=r['name']+' · '+action,group=r['group'],subject=group,source='Animal movement',pack='gaits',section='Wildlife',category=group,flag='',shared='',tags=('run fast ' if fast else 'walk slow ')+kind+' '+r['id'],parent=r['id'],levels=levels,poses=[action+' '+str(j+1) for j in range(n)],fps=18 if fast else 10,mode='run' if fast else 'walk',style=kind,lodNote='Overhead · up' if kind in ('Flutter','Tripod') else 'Profile · right'))
 return result
if __name__=='__main__':
 with mp.get_context('fork').Pool(2) as pool:
  items=list(jobs());print('Animals',len(items),flush=True)
  rows=[]
  for j,pair in enumerate(pool.imap(compile_one,items)):
   rows+=pair
   if not j%25:print('Finished',j,flush=True)
 (out/'gaits/manifest.json').write_text(json.dumps(rows,ensure_ascii=False))
