import sys,json
from PIL import Image,ImageDraw,ImageFont,GifImagePlugin
from pathlib import Path
d=Path(sys.argv[1]);a=json.loads((d/'gaits/manifest.json').read_text())
bg=Image.new('RGB',(664,1036),'#146025')
pen=ImageDraw.Draw(bg)
font=ImageFont.truetype('DejaVuSans-Bold.ttf',15)
for x,t in [(18,'SCRYPTURE'),(248,'WALK'),(473,'RUN  /  BOUND')]:pen.text((x,24),t,font=font,fill='#ffc684')
cells=[]
for j,(key,label,h) in enumerate([('ACT-M03-10','Brown hare',184),('ACT-M02-04','Red fox',124),('B01-05','Blue tit',146),('bobr-rig-young','Bóbr · Young',138),('bobr-rig-adult','Bóbr · Adult',182),('bobr-rig-ancient','Bóbr · Ancient',164)]):
 if not j:y=64
 pen.rectangle((10,y,653,y+h-4),fill=['#22393f','#1b3036'][j%2])
 pen.text((24,y+h//2),label,font=font,anchor='lm',fill='#def4dc')
 for k in range(2):
  r=next(r for r in a if key in r['id'] and r['mode']==('walk','run')[k])
  l=r['levels'][0];w=l['w'];im=Image.open(d/l['maps']['albedo']);n=len(r['poses'])
  cells.append((y,h,280+245*k,[im.crop((w*i,0,w*(i+1),l['h'])) for i in range(n)]))
 y+=h
def draw(t):
 im=bg.copy()
 for y,h,x,seq in cells:
  n=len(seq);f=seq[t*n*(5 if n==8 else 9)//100%n]
  k=3 if h==146 else 1 if h==164 else 2
  f=f.resize((f.width*k,f.height*k),0)
  im.paste(f,(x-f.width//2,y+h-12-f.height+(11 if h in [184,124] else 5 if h in [138,182,164] else 13)*k),f)
 return im
draw(0).save('/tmp/atest.png')
if len(sys.argv)>2:
 with open('Animal_Gaits_V2.gif','wb') as file:
  pal=draw(0).quantize(256)
  for chunk in GifImagePlugin.getheader(pal,info={'loop':0})[0]:file.write(chunk)
  for t in range(100):
   frame=draw(t).quantize(palette=pal,dither=Image.Dither.NONE)
   for chunk in GifImagePlugin.getdata(frame,duration=40):file.write(chunk)
  file.write(b';')
