from pathlib import Path
import sys,json,zipfile,subprocess,io,csv,shutil
d=Path(sys.argv[1])
base='Scrypture_Living_World_Gaits_V2.zip'
standalone='Scrypture_Below_The_Tide.zip'
rows=json.loads((d/'marine/manifest.json').read_text())['entries']
def read(k):return subprocess.check_output(['unzip','-p',base,'Scrypture/'+k])
def js(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
viewer=read('viewer.js').decode().replace("$('pack').value='Animal movement'","$('pack').value='Marine expansion'")
link='<a href="fishing.html">Go fishing ↗</a>'
index=read('index.html').decode().replace(link,'<a href="marine.html">Below the tide ↗</a>'+link)
shutil.copy('scripts/mega/marine.html',d)
with zipfile.ZipFile(base) as prev:
 data0=json.loads(prev.read('Scrypture/catalogue.js')[14:-1])
 for j,k in enumerate(['FISH-030','FISH-035','FISH-038']):
  r=next(r for r in data0 if r['id']==k)
  (d/f'marine/swimmer{j}.png').write_bytes(prev.read('Scrypture/'+r['levels'][1]['maps']['albedo']))
del prev
about="""BELOW THE TIDE
Extract the whole folder and open marine.html. Choose a habitat and click a specimen.
Depth controls light, current bends soft tips and Pause freezes motion.
Open index.html for the art desk with corrections, maps and LOD comparison.
The 64 new assets are individual stills. Three existing fish strips provide movement
in the preview. Species labels are illustrative and require regional review.
See PEN_MARINE_ROADMAP.md for the integration plan and marine/manifest.json
for sprite and texture page data. The live Pen is unchanged.

"""
for full,name in enumerate([standalone,'Scrypture_Living_World_Marine.zip']):
 data=(data0 if full else [])+rows
 assert len(set(r['id'] for r in data))==len(data)
 buf=io.StringIO();w=csv.writer(buf);reader=csv.reader(io.StringIO(read('catalogue.csv').decode()));w.writerow(next(reader))
 if full:w.writerows(reader)
 for r in rows:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],1,3,*[l['maps']['albedo'] for l in r['levels']],'','Art review pending',r['lodNote']])
 extra={'catalogue.csv':buf.getvalue(),'catalogue.js':'const sprites='+js(data)+';','README.txt':about+(read('README.txt').decode() if full else ''),'viewer.js':viewer if full else viewer.replace('scrypture-art-desk-v1','scrypture-marine-v1'),'index.html':index if full else index.replace(link,'')}
 if not full:
  with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED) as archive:
   font='assets/fonts/press_start_2p.ttf'
   archive.writestr('Scrypture/'+font,read(font))
   for path in d.rglob('*'):
    if path.is_file():archive.write(path,'Scrypture/'+path.relative_to(d).as_posix())
   for k,v in extra.items():archive.writestr('Scrypture/'+k,v)
   archive.write('docs/PEN_MARINE_ROADMAP.md','Scrypture/PEN_MARINE_ROADMAP.md')
   archive.write('Marine_Field_Sheet.png','Scrypture/Marine_Field_Sheet.png')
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
