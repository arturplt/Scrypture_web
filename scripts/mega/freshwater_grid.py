import numpy as np
from PIL import Image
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
