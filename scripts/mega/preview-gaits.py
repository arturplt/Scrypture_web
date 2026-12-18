from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,sys
d=Path(sys.argv[1]);rows=json.loads((d/'gaits/manifest.json').read_text())
ids=[8,27,6,0,1,17]
font=ImageFont.truetype('DejaVuSans-Bold.ttf',16)
bg=Image.new('RGB',(638,76+186*len(ids)),'#101c20');pen=ImageDraw.Draw(bg)
for x,title in [(18,'SCRYPTURE'),(232,'WALK'),(475,'RUN  /  BOUND')]:pen.text((x,24),title,font=font,fill='#ffd598')
anim=[]
for j,i in enumerate(ids):
 y=64+186*j
 pen.rectangle((9,y,628,y+181),fill=['#1e353b','#192b32'][j%2])
 pen.text((20,y+94),rows[2*i]['name'].split(' · ')[0],font=font,fill='#d1e6db',anchor='lm')
 for col in range(2):
  x=160+232*col
  pen.line((x,y+166,x+213,y+166),fill='#4b696a',width=2)
  r=rows[2*i+col];strip=Image.open(d/r['levels'][0]['maps']['albedo']);n=len(r['poses'])
  anim.append((x,y-4,[strip.crop((f*112,0,(f+1)*112,96)).resize((224,192),0) for f in range(n)]))
images=[]
for t in range(100):
 im=bg.copy()
 for x,y,seq in anim:
  f=seq[t*len(seq)*(5 if len(seq)==8 else 7)//100%len(seq)]
  im.paste(f,(x,y),f)
 images.append(im)
images[0].save('Animal_Gaits.gif',save_all=True,append_images=images[1:],duration=40,loop=0,optimize=False)

