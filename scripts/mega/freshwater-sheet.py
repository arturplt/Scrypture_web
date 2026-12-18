from PIL import Image,ImageFont,ImageDraw
import json,sys
from pathlib import Path
d=Path(sys.argv[1])
rows=json.loads((d/'freshwater/manifest.json').read_text())['entries']
im=Image.new('RGB',(1584,2250),'#091922')
p=ImageDraw.Draw(im)
def label(x,y,t,size=16,bold=False,c='#dceee0',anchor='mm'):
 p.text((x,y),t,font=ImageFont.truetype('DejaVuSans'+('-Bold' if bold else '')+'.ttf',size),anchor=anchor,fill=c)
label(26,40,'SCRYPTURE    /    BELOW THE BECK',27,True,'#ffcd8d','lm')
label(1554,40,'FRESHWATER     •     84 ASSETS     /     3 LOD',17,True,'#83d3c5','rm')
for g in range(6):
 y=87+g*342
 label(26,y+12,'0'+str(g+1)+'     '+rows[g*16]['group'].upper(),19,True,'#83d3c5','lm')
 for i,r in enumerate(rows[g*16:g*16+16]):
  x=20+(i%(8 if g!=5 else 2))*(193 if g!=5 else 772)
  top=y+37+(i//(8 if g!=5 else 2))*(152 if g!=5 else 200)
  w,h=(187,146) if g!=5 else (764,194)
  p.rectangle((x,top,x+w,top+h),fill=['#142d38','#183643'][(i+i//8)%2])
  tile=Image.open(d/r['levels'][0]['maps']['albedo'])
  if g==4:
   tile=tile.crop((0,0,128,106))
  if g==5:
   im.paste(tile,(x+62,top),tile)
  else: im.paste(tile,(x+(w-tile.width)//2,top+(111-tile.height)//2),tile)
  label(x+w//2,top+h-20,r['name'],14 if len(r['name'])>20 else 16)
im.save('Freshwater_Field_Sheet.png')
