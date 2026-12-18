import csv,io,json,sys,shutil,zipfile
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
base=Path(sys.argv[1]);d=Path(sys.argv[2])
rows=json.loads((d/'expansion/manifest.json').read_text())
art=d/'art-previews/Cycles'
art.mkdir(exist_ok=True,parents=True)
font=ImageFont.truetype('DejaVuSans.ttf',14)
bold=ImageFont.truetype('DejaVuSans-Bold.ttf',18)
def preview(entries,file,title):
    out=Image.new('RGB',(1140,75+110*len(entries)),'#121d20')
    pen=ImageDraw.Draw(out)
    pen.text((20,22),'SCRYPTURE    /    '+title,fill='#f4c589',font=bold)
    for j,r in enumerate(entries):
        y=65+j*110
        pen.rectangle((14,y,1125,y+105),fill='#203236' if j%2 else '#1a2a30')
        pen.text((26,y+24),r['name'],font=font,fill='white')
        pen.text((26,y+52),r['id'],font=font,fill='#90c8b0')
        l=r['levels'][0];w=l['w']
        img=Image.open(d/l['maps']['albedo'])
        for i,label in enumerate(r['poses']):
            x=int(315+(i+.5)*810/len(r['poses']))
            tile=img.crop((w*i,0,w*i+w,w))
            if tile.width>80:tile.thumbnail((80,80),Image.Resampling.NEAREST)
            out.paste(tile,(x-tile.width//2,y+42-tile.height//2),tile)
            pen.text((x,y+92),label,font=font,fill='#bdd4d3',anchor='mm')
    out.save(file)
for i in range(0,len(rows),12):
    preview(rows[i:i+12],art/f'Series-{i//12+1:02}.png','LIVING CYCLES   /   '+str(i//12+1))
preview([rows[i] for i in (0,5,40,165,169,181,197,213,215,229,244,250)],Path('Living_Cycles_Preview.png'),'LIVING CYCLES')
for r in rows:
    for j,l in enumerate(r['levels']):
        w=l['w'];dest=d/'frames'/r['id']/f'L{j}'
        dest.mkdir(parents=True,exist_ok=True)
        for c,path in l['maps'].items():
            im=Image.open(d/path)
            assert im.size==(w*len(r['poses']),w)
            for i in range(len(r['poses'])):
                tile=im.crop((w*i,0,w*i+w,w))
                assert tile.getbbox()
                tile.save(dest/f'{i+1}-{c}.png',compress_level=2)
print('Frame checks passed',flush=True)
readme="""LIVING CYCLES
Extract the entire folder and open index.html. Choose All sources to browse everything.
The viewer starts with Wildlife actions. Search for a species, ID or stage such as tadpole.
Use the pose selector, or Play poses. Frame PNG saves the selected LOD, pose and material.
Expansion includes 165 four-pose studies, 48 life cycles, 16 plant series, 16 habitat
series and eight motion studies. Static actions and stages are separate states, not walk
cycles. Labels are intended states. Species markings, anatomy, poses and animation
continuity need visual review before use. Dimensions are local to each strip.
The expansion has no effect on live game logic.

expansion/manifest.json holds paths, pivots, frame widths, states and parent IDs.
expansion/frames.csv lists frames with zero-based indices. Loose files in frames/
are numbered from 1 in display order. Preview sheets are in art-previews/Cycles.
Normal, height and ORM maps are derived. Use Save review JSON to move reviews to the full pack.
"""
def encode(data):return 'const sprites='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';'
def appendcsv(full):
    f=io.StringIO();w=csv.writer(f)
    with (base/'catalogue.csv').open() as src:
        reader=csv.reader(src);w.writerow(next(reader))
        if full:w.writerows(reader)
    for r in rows:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],len(r['poses']),3,*[l['maps']['albedo'] for l in r['levels']],r['parent'],'Visual review pending',r['lodNote']])
    return f.getvalue()
def pack(full):
    data=rows
    if full:data=json.loads((base/'catalogue.js').read_text()[14:-1])+rows
    assert len(set(r['id'] for r in data))==len(data)
    files={'index.html':Path('scripts/mega/index.html').read_text(),'viewer.js':Path('scripts/mega/viewer.js').read_text(),
           'catalogue.js':encode(data),'catalogue.csv':appendcsv(full),'README.txt':readme+('\n'+(base/'README.txt').read_text() if full else '')}
    if not full:files['viewer.js']=files['viewer.js'].replace('scrypture-art-desk-v1','scrypture-cycle-review')
    name='Scrypture_Living_World_Full.zip' if full else 'Scrypture_Living_Cycles.zip'
    with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        if full:
            with zipfile.ZipFile('Scrypture_Collections_LOD.zip') as prev:
                for path in prev.namelist():
                    if path.removeprefix('Scrypture/') not in files:z.writestr(path,prev.read(path))
        else:z.write(base/'assets/fonts/press_start_2p.ttf','Scrypture/assets/fonts/press_start_2p.ttf')
        for f,s in files.items():z.writestr('Scrypture/'+f,s)
        for folder in ['expansion','frames','art-previews']:
            for f in sorted((d/folder).rglob('*')):
                if f.is_file():z.write(f,'Scrypture/'+f.relative_to(d).as_posix())
    with zipfile.ZipFile(name) as z:
        assert z.testzip() is None
        paths=set(z.namelist())
        for r in data:
            for l in r['levels']:
                for path in l['maps'].values():assert 'Scrypture/'+path in paths,path
        print(name,len(data),len(paths),Path(name).stat().st_size,flush=True)
pack(False)
pack(True)
