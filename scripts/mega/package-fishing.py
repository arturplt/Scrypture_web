import csv,io,json,zipfile,sys,shutil
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
d=Path(sys.argv[1]);s=Path('scripts/mega')
rows=json.loads((d/'fishing/manifest.json').read_text())
base=zipfile.ZipFile('Scrypture_Living_World_Full.zip')
def get(path):return base.read('Scrypture/'+path)
def js(data):return json.dumps(data,ensure_ascii=False,separators=(',',':'))
(d/'bank').mkdir(exist_ok=True)
for i,key in enumerate(('p2','sv2')):
 (d/f'bank/{i}.png').write_bytes(get('sprites/Terrain/Distant scenery/'+key+'-ART-ICEVIEW_L0_albedo.png'))
(d/'bank/beaver.png').write_bytes(get('frames/ACT-M01-01/L0/1-albedo.png'))
(d/'fish-data.js').write_text('const fishArt='+js(rows)+';')
shutil.copy(s/'fishing.html',d)
(d/'index.html').write_text((s/'index.html').read_text().replace('Collections</strong>','Collections</strong><a href="fishing.html">Go fishing ↗</a>'))
viewer=(s/'viewer.js').read_text().replace("r.pack!=='cycles'","!['cycles','fishing'].includes(r.pack)").replace("if(r.pack==='cycles')","if(['cycles','fishing'].includes(r.pack))").replace("if(sprites.some(r=>r.pack==='cycles')){ $('pack').value='Wildlife actions';categories() }","$('pack').value='Fishing';categories()").replace("current.source==='Movement sequences'?135:","current.pack==='fishing'?125:current.source==='Movement sequences'?135:")
(d/'viewer.js').write_text(viewer)
(d/'art-previews/Fishing').mkdir(exist_ok=True,parents=True)
font=ImageFont.truetype('DejaVuSans.ttf',15)
bold=ImageFont.truetype('DejaVuSans-Bold.ttf',20)
for title,items,n,w,h in [('Fish',rows[:48],4,246,155),('Tackle',rows[48:120],6,205,135),('Motion',rows[120:],1,1130,162)]:
 im=Image.new('RGB',(w*n+24,86+h*((len(items)+n-1)//n)),'#101d24');pen=ImageDraw.Draw(im)
 pen.text((24,24),'SCRYPTURE    /    FISHING     +     '+title.upper(),font=bold,fill='#ffd18a')
 for i,r in enumerate(items):
  x=12+i%n*w;y=70+i//n*h
  pen.rectangle((x,y,x+w-4,y+h-4),fill='#1c333a' if (i//n+i%n)%2 else '#192e35')
  frames=[0] if n>1 else ([0,4,8,12,18] if r['rig'] else range(8))
  for j,f in enumerate(frames):
   tile=Image.open(d/'frames'/r['id']/'L0'/f'{f+1}-albedo.png')
   if n>1:tile=tile.crop(tile.getbbox())
   if n>1 and tile.width*2<w-10 and tile.height*2<h-38:tile=tile.resize((tile.width*2,tile.height*2),Image.Resampling.NEAREST)
   cx=x+int((j+.5)*w/len(frames));cy=y+(h-30)//2
   im.paste(tile,(cx-tile.width//2,cy-tile.height//2),tile)
  pen.text((x+w//2,y+h-21),r['name'],font=font if pen.textlength(r['name'],font)<w-10 else ImageFont.truetype('DejaVuSans.ttf',12),anchor='mm',fill='#cceddd')
 im.save(d/f'art-previews/Fishing/{title}.png')
 if title=='Fish':im.save('Fishing_Preview.png')
about="""SCRYPTURE   /   FISHING BANK
Extract everything. Open fishing.html offline or use Go fishing in index.html.
Select your rod and water. Tap to cast, lift, tap at the bite and hold to reel.
Release to lower tension. Gold shows tension and green shows progress.
Rods are cosmetic. The catch journal uses local browser storage when available.
Each water has 24 fish. Names describe art targets and the pools are fictional.
Review species markings and motion continuity before shipping. Four swim poses
per fish, 72 inventory icons, 6 water sequences and 4 beaver sequences.
Rod strips have 12 cast frames then 8 reel frames. The grip and tips are in
LOD0 pixels, top left origin. Divide tips by 2 or 4 for lower levels.
See fishing/manifest.json for files, poses, pivots and rigs. Loose frames
start at 1. Normal, height and ORM maps are derived from art.
Open index.html to compare LODs, mark Keep, Correct or Redo and save review JSON.
Select All sources to see the entire archive. See art-previews/Fishing for sheets.

"""
files={p.relative_to(d).as_posix():p for p in d.rglob('*') if p.is_file()}
for full,name in enumerate(['Scrypture_Fishing.zip','Scrypture_Living_World_Fishing.zip']):
 data=(json.loads(get('catalogue.js').decode()[14:-1]) if full else [])+rows
 assert len(set(r['id'] for r in data))==len(data)
 buf=io.StringIO();w=csv.writer(buf);reader=csv.reader(io.StringIO(get('catalogue.csv').decode()));w.writerow(next(reader))
 if full:w.writerows(reader)
 for r in rows:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],len(r['poses']),3,*[l['maps']['albedo'] for l in r['levels']],'','Visual review pending',''])
 extra={'catalogue.csv':buf.getvalue(),'catalogue.js':'const sprites='+js(data)+';','README.txt':about+(get('README.txt').decode() if full else ''),'viewer.js':viewer if full else viewer.replace('scrypture-art-desk-v1','scrypture-fishing-v1')}
 with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as z:
  for p in base.namelist():
   k=p[len('Scrypture/'):]
   if (full or k.startswith('assets/fonts/')) and k not in files and k not in extra:z.writestr(p,base.read(p))
  for k,path in files.items():
   if k not in extra:z.write(path,'Scrypture/'+k)
  for k,v in extra.items():z.writestr('Scrypture/'+k,v)
 with zipfile.ZipFile(name) as z:
  assert not z.testzip()
  paths=set(z.namelist())
  for r in data:
   for l in r['levels']:
    for path in l['maps'].values():assert 'Scrypture/'+path in paths,path
 print(name,len(data),len(paths),'verified',flush=True)
