"""Add the offline desk and LOD sheets, validate all references, then archive."""
import json,sys,shutil,zipfile,collections
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(sys.argv[1])
src=Path(__file__).resolve().parent
for f in ['viewer.js','index.html','README.txt']:shutil.copy(src/f,root/f)
data=json.loads((root/'catalogue.js').read_text().split('=',1)[1][:-1])
assert len({r['id'] for r in data})==len(data)
packs=collections.defaultdict(list)
paths=set()
for r in data:
    if not r['pack'].startswith('Files · '):packs[r['section']+' / '+r['subject']].append(r)
    for l in r['levels']:
        for ch,path in l['maps'].items():
            file=root/path
            assert file.is_file(),path
            if file.suffix=='.png':
                with Image.open(file) as im:
                    assert im.size==(l['w']*len(r['poses']),l['h']),path
                    im.verify()
            paths.add(path)
print(len(paths),'validated references',flush=True)
pre=root/'art-previews'
pre.mkdir(exist_ok=True)
font=ImageFont.truetype('DejaVuSans.ttf',15)
bold=ImageFont.truetype('DejaVuSans-Bold.ttf',19)
packs['Pack 2 / New artwork']=[r for r in data if r['pack']=='pack2']
for pack,records in packs.items():
    for start in range(0,len(records),36):
        art=Image.new('RGB',(1500,1880),'#101a1e')
        pen=ImageDraw.Draw(art)
        pen.text((30,24),'SCRYPTURE    /    '+pack.upper()+'    /    '+str(start//36+1),fill='#f7c98b',font=bold)
        pen.text((900,25),'FIRST POSE      /      LOD 0     ·     LOD 1     ·     LOD 2',fill='#9bd6bd',font=bold)
        for i,r in enumerate(records[start:start+36]):
            x=22+i%3*488;y=74+i//3*150
            pen.rectangle((x,y,x+476,y+142),fill='#203035')
            pen.text((x+10,y+6),r['id']+'    '+r['name'][:36],fill='#f3e8d2',font=font)
            for j,l in enumerate(r['levels']):
                w,h=l['w'],l['h']
                with Image.open(root/l['maps']['albedo']) as sheet:
                    tile=sheet.crop((0,0,w,h)).convert('RGBA')
                scale=min(148/w,85/h)
                if scale>=1:scale=min(5,int(scale))
                tile=tile.resize((max(1,int(w*scale)),max(1,int(h*scale))),Image.Resampling.NEAREST)
                cx=x+80+158*j
                art.paste(tile,(cx-tile.width//2,y+73-tile.height//2),tile)
                pen.text((cx,y+128),f'L{j}   {w}×{h}',font=font,fill='#90b9bc',anchor='mm')
        section,subject=pack.split(' / ')
        (pre/section).mkdir(exist_ok=True)
        art.save(pre/section/f'{subject}-{start//36+1:02}.png',compress_level=2)
print('Sheets',len(list(pre.rglob('*.png'))),flush=True)
out=Path('Scrypture_Collections_LOD.zip')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    for f in sorted(root.rglob('*')):
        if f.is_file():z.write(f,'Scrypture/'+f.relative_to(root).as_posix())
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    print(len(z.namelist()),out.stat().st_size)
