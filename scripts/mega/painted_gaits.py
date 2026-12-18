"""Painted parts and species-specific masks for the ground animation renderer."""
import json,math,shutil
from pathlib import Path
from math import sin,cos,tau
from PIL import Image,ImageDraw,ImageOps
import numpy as np
from functools import lru_cache
parts=[10,9,12,15,13,13,0,5,3,12,12,12,14,14,13,13,12,11,4,14,9,15,16,16,15,17,1,6,7,8,6,7,15,2]
@lru_cache(None)
def art():
 im=Image.open('generated_images/exec-899ae684-70df-4e57-8667-3c56194dbb52.png').convert('RGB')
 xs=[0,203,365,600,795,1000,1254];ys=[0,212,428,674,872,1035,1254]
 out=[]
 for t,b in zip(ys,ys[1:]):
  for l,r in zip(xs,xs[1:]):
   a=np.array(im.crop((l,t,r,b)),dtype='int16');R,G,B=a.transpose(2,0,1)
   m=(np.minimum(R,B)-G<85)|(R<155)|(B<155)
   spill=np.maximum(0,np.minimum(R,B)-G-32);R-=spill;B-=spill;a[~m]=0
   p=Image.fromarray(np.dstack([a,m*255]).astype('uint8'))
   out.append(p.crop(p.getbbox()))
 return out
@lru_cache(None)
def fur(i,front,base):
 src=art()[2*parts[i]+front]
 a=np.array(src);rgb=a[:,:,:3].astype(float)
 m=(a[:,:,3]>0)&(np.arange(a.shape[0])[:,None]<a.shape[0]*.49)
 avg=np.median(rgb[m],axis=0)
 gain=np.clip((np.array(base)+4)/(avg+4),.45,1.65)
 a[:,:,:3]=np.clip(rgb*gain,0,255)
 return Image.fromarray(a)
def painted(canvas,im,i,front,near,x,b,tx,ty,lift,R,cut):
 # Skin a painted limb along the hip, knee, hock and toe, retaining the fur pattern.
 sx=x-16
 patch=np.asarray(im)[cut-2*R-3:cut-2,sx-R:sx+R+1]
 tone=tuple(np.median(patch[:,:,:3][patch[:,:,3]>0],axis=0).astype(int))
 piece=fur(i,front,tone)
 w=max(5,round(R*(1.58 if front else 2.52)))
 if i in (6,26,33) and not front:w+=3
 hoof=27<=i<=31
 y0=b-round(R*(1.9 if front else 2.3))
 h=ty-y0+1
 if h<6:y0=ty-5;h=6
 # Render at twice native density before thresholding, with a level foot.
 a=np.array(piece.resize((2*w,2*h),Image.Resampling.BOX))
 if not near:a[:,:,:3]=(a[:,:,:3]*np.array([.66,.62,.68])).astype('uint8')
 dx=tx-x
 canvaspart=Image.new('RGBA',(2*(w+abs(dx)+18),2*h))
 draw=ImageDraw.Draw(canvaspart)
 offset=9+max(0,-dx)
 for j in range(2*h):
  q=j/(2*h-1)
  progress=min(1,max(0,(q-.18)/.70))
  swing=sin(progress*math.pi)*((1+lift*3)*(-1 if front else 1))
  left=round(2*(offset+progress*dx+swing))
  canvaspart.paste(Image.fromarray(a[j:j+1]),(left,j))
 bmap=np.array(canvaspart.resize((canvaspart.width//2,h),Image.Resampling.BOX))
 bmap[bmap[:,:,3]<85]=0;bmap[bmap[:,:,3]>0,3]=255
 canvas.alpha_composite(Image.fromarray(bmap),(x-offset-w//2,y0))
# Removed rows at the original trim scale. These are per drawing, not per species.
cuts=[
 5,6,5,5,4,4,4,6,8,8,
 7,8,8,6,10,7,9,8,8,9,
 8,8,6,7,9,10,10,8,10,7,
 7,10,8,9,7,8,8,8,8,7,
 7,10,6,8,10,9,8,9,9,7,
 6,7,7,10,8,6,6,10,7,7,
 8,6,7,9,1,13,14,6,16,1,
 14,12,19,10,10,20,13,20,12,13,
 1,14,15,13,10,14,7,7,7,6,
 6,7,7,8,9,10,12,14,14,14,
 13,13,14,9,9,10,8,11,13,12,
 12,23,10,16,12,7,9,10,10,9,
 10,6,8,7,7,6,7,7,7,10,
 5,6,6,8,8,9,8,10,8,10,
 7,9,9,10,10,8,10,13,13,7,
 7,8,8,8,7,8,10,10,7,5,
 4,4,4,5,6,10,8,20,20,13,
 13,12,12,11,12,14,14,13,13,16,
 14,10,12,10,17,14,8,8,8,7,
 9,9,8,8,8,6,10,8,7,9,
 15,20,15,12,9,10]
def bird(im,i,kind,fast,p):
 im=im.crop(im.getbbox());im.thumbnail((62,54),0)
 w,h=im.size;remove=cuts[i]
 body=im.crop((0,0,w,h-remove))
 a=np.array(body);a[a[:,:,3]<100]=0
 a[a[:,:,3]>0,3]=255
 mask=a[:,:,3]>0
 # Keep the belly curved where the static ankles used to connect.
 last=np.where(mask[-1])[0]
 mid=int(np.median(last)) if len(last) else w//2
 mid=min(round(w*.72),max(round(w*.35),mid))
 leg=max(6,remove-1) if kind!='Wade' else max(14,remove-1)
 t=p*tau;hop=fast and kind=='Hop'
 lift=round(max(0,sin(t-.75))*10) if hop else round((1-cos(2*t))*(1.25 if fast else .65))
 x=48-w//2;y=82-leg-lift
 canvas=Image.new('RGBA',(96,96));d=ImageDraw.Draw(canvas)
 for side in [0,1]:
  q=(p+(.08 if hop else .5)*side)%1
  stance=.42 if fast else .61
  u=1-2*q/stance if q<stance else -cos(math.pi*(q-stance)/(1-stance))
  v=0 if q<stance else sin(math.pi*(q-stance)/(1-stance))
  root=x+mid+side*3-2
  toe=root+round(u*(.87 if fast else .6)*leg)
  ty=82-round(v*leg*(.56 if fast else .38))-(lift if hop else 0)
  joint=(round((root+toe)*.5-2),round((y+ty)*.5-v))
  color=('#50372b','#a97140')[side] if kind!='Wade' else ('#352f31','#685450')[side]
  d.line([(root,y-5),joint,(toe,ty-1)],fill=color,width=2)
  d.line([(toe-1,ty),(toe+4,ty)],fill=color,width=2 if kind=='Waddle' else 1)
  if side:d.point((toe+2,ty-1),'#ce965a')
 body=ImageOps.expand(Image.fromarray(a),4).rotate(round(sin(t)*(3 if fast else 2)),center=(mid+4,body.height+4),resample=0)
 canvas.alpha_composite(body,(x-4,y-body.height+4))
 return canvas
def bobr(stage,fast,p,out):
 path=Path('public/assets/bobr-rig')/stage
 spec=json.loads(Path('src/domain/rig/data',stage+'.json').read_text())
 w,h=spec['canvas'];s=w/96
 dest=out/'gaits'/'Bóbr layers'/stage;dest.mkdir(parents=True,exist_ok=True)
 ps=sorted([r for r in spec['parts'] if r.get('view')=='walk'],key=lambda r:r['z'])
 canvas=Image.new('RGBA',(w+24,h+20))
 bob=round((-3.5 if fast else -1.5)*s*abs(sin(2*tau*p)))
 transforms=[]
 for r in ps:
  key=r['id'];layer=Image.open(path/r['file']).convert('RGBA')
  if not (dest/r['file']).exists():shutil.copy(path/r['file'],dest)
  x=0;y=bob;angle=0
  if 'foot' in key or 'far' in key:
   t=tau*(p+int(key[-1])*.5+.5*('far' in key))
   x=round((6 if fast else 4)*s*cos(t));y=round((-6 if fast else -4)*s*max(0,-sin(t)))
  if 'tail' in key:angle=3+(7 if fast else 4)*sin(tau*p)
  layer=ImageOps.expand(layer,12)
  if angle:layer=layer.rotate(-angle,center=tuple(v+12 for v in r['pivot_world']),resample=0)
  canvas.alpha_composite(layer,(x,y+4))
  transforms.append(dict(id=key,file=r['file'],z=r['z'],offset=[12+x,16+y],pivot=r['pivot_world'],clockwise=angle))
 (dest/(('run' if fast else 'walk')+'-%02d.json'%round(p*(10 if fast else 8)))).write_text(json.dumps(transforms,indent=1))
 return canvas
# Additional toe and spur pixels on raptors, corvids and woodpeckers.
adjust={13:5,17:2,18:2,19:2,26:2,28:2,30:2,32:3,33:2,35:4,37:2,43:2,47:2,51:4,66:2,68:3,73:2,110:4,112:4,118:2,128:4,137:2,138:4,139:2,141:2,145:2,149:2,150:2,151:3,179:3,180:2,183:2,190:2,192:2,199:2,203:4}
for idx,extra in adjust.items():cuts[idx]+=extra
def classic(fast,j):
 pose=(0,1,2,3,3,4,5,6,7,7)[j] if fast else j
 raw=Image.open('public/assets/beavers/male_walk%d.png'%(pose+1)).convert('RGBA')
 result=Image.new('RGBA',(124,116))
 y=100-raw.getbbox()[3]-(0,2,5,6,3,0,2,6,5,2)[j] if fast else 100-raw.getbbox()[3]
 result.alpha_composite(raw,(8,y))
 return result
def puppet(im,key,fast,p):
 # x limits, crop height and leg socket of each painted paw in the source pose
 tracks={'t-fox':[(36,54,20,44)],'t-hare':[(9,20,6,16),(20,32,6,22)],
 't-hedgehog':[(14,26,6,21),(32,44,6,35)],'t-owl':[(18,29,7,26),(29,40,7,31)],
 't-pip':[(29,43,7,34),(43,54,7,44)],'t-squirrel':[(27,43,6,36),(43,56,7,45)]}
 pieces=tracks.get(key,[(0,14,10,7),(14,28,7,21),(37,54,12,43),(54,69,10,56)])
 body=im.copy();w,h=im.size
 for l,r,n,_ in pieces:body.paste((0,0,0,0),(l,h-n,r,h))
 if key=='t-fox':pieces=pieces*2
 frame=Image.new('RGBA',(96,96));x=48-w//2
 bob=round((1-cos(tau*p*2))*(1.6 if fast else .7))
 for i,(l,r,n,root) in enumerate(pieces):
  paw=im.crop((l,h-n,r,h))
  if key=='t-fox' and i==0:
   a=np.array(paw);a[:,:,:3]=a[:,:,:3]*.64;paw=Image.fromarray(a)
  q=(p+(0,.5,.28,.78)[i])%1
  dx=round((6 if fast else 4)*cos(tau*q))
  dy=round(max(0,-sin(tau*q))*(5 if fast else 3))
  # Fixed root, moving toe. Preserve the hand painted sole.
  for j in range(n):
   f=min(1,(j+1)/(.7*n))
   frame.alpha_composite(paw.crop((0,j,r-l,j+1)),(x+l+round(dx*f),83-n+j-round(dy*f)))
 frame.alpha_composite(body,(x,83-h-bob))
 return frame
