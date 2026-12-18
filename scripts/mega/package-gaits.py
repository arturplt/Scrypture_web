from pathlib import Path
import sys,zipfile,json,io,csv
from PIL import Image,ImageDraw,ImageFont
d=Path(sys.argv[1]);rows=json.loads((d/'gaits/manifest.json').read_text())
import subprocess
base='Scrypture_Living_World_Fishing.zip'
def read(k):return subprocess.check_output(['unzip','-p',base,'Scrypture/'+k])
viewer=read('viewer.js').decode().replace("$('pack').value='Fishing'","$('pack').value='Animal movement'").replace("current.pack==='fishing'?125:","current.fps?1000/current.fps:current.pack==='fishing'?125:")
viewer=viewer.replace("$('single').hidden=", """$('single').onclick=null
 if(r.pack==='gaits'){
 $('single').hidden=false
 $('single').href='#'
 $('single').onclick=e=>{
 e.preventDefault()
 const a=document.createElement('a')
 a.href='frames/'+r.id+'/L'+level+'/'+(pose+1)+'-albedo.png'
 a.download=r.id+'-L'+level+'-'+(pose+1)+'.png'
 a.click()
 }
 $('single').textContent='Art frame PNG'
 }else{
 $('single').textContent='Frame PNG'
 $('single').hidden=""").replace("$('art').href=l.maps[ch]","}\n $('art').href=l.maps[ch]")
viewer=viewer.replace("$('title').textContent=r.name","""$('title').textContent=r.name
 $('gaitSwitch').hidden=!r.fps
 if(r.fps){
 $('gaitSwitch').textContent=r.mode==='walk'?'Fast gait':'Slow gait'
 $('gaitSwitch').onclick=()=>{const playing=!!timer;select(byId.get(r.id.slice(0,-1)+(r.mode==='walk'?'F':'S')));if(playing)$('play').onclick()}
 }""")
viewer=viewer.replace("select(keep&&visible.includes(current)?current:visible[0])","select(keep && current?.pack==='gaits' && results.includes(current) ? current : keep && visible.includes(current) ? current : visible[0])")
index=read('index.html').decode().replace('<button id="play"', '<button hidden id="gaitSwitch"></button><button id="play"')
assert 'id="gaitSwitch"' in index
(d/'viewer.js').write_text(viewer)
(d/'index.html').write_text(index)
about="""SCRYPTURE / GROUND MOVEMENT
Extract the entire pack and open index.html. Select Play poses, then Fast gait
or Slow gait to compare the two loops. Search walk or run for speed groups.
Each parent has an eight-frame slow loop at 10 fps and ten-frame fast loop
at 18 fps. Advance frame index modulo frame count. Do not repeat the first
frame at the end. Gaits are in-place. Apply world movement separately.
Manifest in gaits/manifest.json gives parent, mode, style, fps, frame labels,
orientation, paths and pivot for each LOD. Frame files are one-based.
Materials are generated. Loose PNGs contain albedo. Strips contain all maps.
Painted pass 2. Mammal movement uses textured legs. Bird masks are specific
to each artwork. Bóbr layers/ inside gaits/ contains separate PNGs and ordered
frame recipes for young, adult and ancient. Frame numbers there start at 00.
Rotate clockwise around each local pivot, then place at the specified offset.
The rig uses the original walk cycle and a faster custom run.
Other movement is animated from the source artwork. Check foot sliding, anatomical accuracy, seams and small details before
release. Birds include alternate versions of the same species. Crawlers,
hoppers and legless animals use movement appropriate to the sprite type.
The fishing scene and previous collections are in the full version only.

"""

assert len(set(r['id'] for r in rows))==len(rows)
standalone='Scrypture_Animal_Gaits_V2.zip'
archive=zipfile.ZipFile(standalone,'w',zipfile.ZIP_DEFLATED,compresslevel=1)
num=0
for r in rows:
 for l,m in enumerate(r['levels']):
  w,h=m['w'],m['h']
  strip=Image.open(d/m['maps']['albedo'])
  assert strip.size==(w*len(r['poses']),h)
  seen=set()
  for i in range(len(r['poses'])):
   f=strip.crop((i*w,0,i*w+w,h))
   assert f.getbbox() and len(f.getchannel('A').getcolors())==2
   seen.add(f.tobytes())
   buf=io.BytesIO();f.save(buf,'PNG',compress_level=1)
   archive.writestr(f"Scrypture/frames/{r['id']}/L{l}/{i+1}-albedo.png",buf.getvalue(),compress_type=zipfile.ZIP_STORED)
   num+=1
  assert len(seen)==len(r['poses']),(r['id'],l)
print(num,'frames checked',flush=True)
for full,name in enumerate([standalone,'Scrypture_Living_World_Gaits_V2.zip']):
 data=(json.loads(read('catalogue.js')[14:-1]) if full else [])+rows
 assert len(set(r['id'] for r in data))==len(data)
 buf=io.StringIO();w=csv.writer(buf);reader=csv.reader(io.StringIO(read('catalogue.csv').decode()));w.writerow(next(reader))
 if full:w.writerows(reader)
 for r in rows:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],len(r['poses']),3,*[l['maps']['albedo'] for l in r['levels']],r['parent'],'Visual review pending',r['lodNote']])
 extra={'catalogue.csv':buf.getvalue(),'catalogue.js':'const sprites='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';','README.txt':about+(read('README.txt').decode() if full else ''),'viewer.js':viewer if full else viewer.replace('scrypture-art-desk-v1','scrypture-gaits-v1'),'index.html':index if full else index.replace('<a href="fishing.html">Go fishing ↗</a>','')}

 if not full:
  font='assets/fonts/press_start_2p.ttf'
  archive.writestr('Scrypture/'+font,read(font))
  for path in (d/'gaits').rglob('*'):
   if path.is_file():archive.write(path,'Scrypture/'+path.relative_to(d).as_posix())
  for k,v in extra.items():archive.writestr('Scrypture/'+k,v)
  archive.close()
  del archive
 else:
  # Reuse compressed bytes and rebuild a single central directory.
  with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED) as dest:
   for src in (base,standalone):
    with zipfile.ZipFile(src) as old:
     for entry in old.infolist():
      if entry.filename[10:] in extra or entry.filename in dest.NameToInfo:continue
      assert not entry.flag_bits & 8
      old.fp.seek(entry.header_offset)
      header=old.fp.read(30)
      size=int.from_bytes(header[26:28],'little')+int.from_bytes(header[28:30],'little')+entry.compress_size
      entry.header_offset=dest.fp.tell()
      dest.fp.write(header);dest.fp.write(old.fp.read(size))
      dest.filelist.append(entry);dest.NameToInfo[entry.filename]=entry
    del old
   dest.start_dir=dest.fp.tell()
   for k,v in extra.items():dest.writestr('Scrypture/'+k,v)
   for r in data:
    for l in r['levels']:
     for path in l['maps'].values():assert 'Scrypture/'+path in dest.NameToInfo
  del dest
 subprocess.run(['unzip','-tqq',name],check=True)
 print(name,len(data),'verified',flush=True)
