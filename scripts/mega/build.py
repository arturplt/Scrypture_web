"""Build from repo root with python3 scripts/mega/build.py <empty staging directory>."""
import subprocess,sys,json,csv,shutil,collections,zipfile,functools
from pathlib import Path
from PIL import Image

target=Path(sys.argv[1]).resolve()
target.mkdir(exist_ok=True)
assert not any(target.iterdir())
assets=Path('public/assets')
shutil.copytree(assets,target/'assets')
terrain=assets/'terrain'
catalog=assets/'catalog'
check=Path('docs/living-pen-checklist.csv')
shutil.copy(check,target/check.name)
review={r['planning_id']:r for r in csv.DictReader((terrain/'review.csv').open())}
rows={r['planning_id']:r for r in csv.DictReader(check.open()) if r['status']!='Not sprite work'}
entries={}
@functools.lru_cache(32)
def sheet(p):
    with Image.open(p) as im:return im.convert('RGBA')

def cut(path,rect):
    x,y,w,h=rect
    im=sheet(path)
    assert 0<=x<x+w<=im.width and 0<=y<y+h<=im.height,(path,rect)
    return im.crop((x,y,x+w,y+h))

def add(key,pack,levels,poses=None,alias='',name='',group=''):
    assert key not in entries,key
    row=rows.get(key,{})
    info=review.get(key,{})
    entries[key]=dict(id=key,name=row.get('name',name),group=row.get('group',group),
        category=row.get('category_title',group),pack=pack,tags=info.get('tags',''),
        flag=info.get('visual_review_hints',''),levels=levels,poses=poses or ['Static'],shared=alias)

def save(key,lod,maps,pivot=None,poses=1):
    dst=target/'sprites'/key.split('-')[0]
    dst.mkdir(exist_ok=True,parents=True)
    paths={}
    w,h=maps['albedo'].size
    assert w%poses==0
    for channel,im in maps.items():
        assert im.size==(w,h)
        p=dst/f'{key}_L{lod}_{channel}.png'
        im.save(p,compress_level=2)
        paths[channel]=p.relative_to(target).as_posix()
    return dict(w=w//poses,h=h,maps=paths,pivot=pivot)

world=json.loads((terrain/'world-index.js').read_text().split('=',1)[1].strip().rstrip(';'))
for pack in world['packs']:
    folder=terrain/pack['folder']
    for r in pack['entries']:
        k=r['planning_id']
        lv=[]
        for l,meta in enumerate(r['lod']):
            lv.append(save(k,l,{c:cut(folder/f'{c}-{l}.png',meta['rect']) for c in ['albedo','normal','height','orm']},meta['pivot']))
        add(k,folder.name,lv)
print('Workshop',len(entries),flush=True)
for n in range(1,6):
    pack=f'living{n:02}'
    data=json.load((catalog/f'{pack}.json').open())
    for r in data['entries']:
        for k in r['planningIds']:
            if k in entries:continue
            lv=[]
            for l,(page,*rect) in enumerate([r['frames'][0],r['lod1'],r['lod2']]):
                maps={c:cut(catalog/f'{pack}-{page}{suffix}.png',rect) for c,suffix in data['suffixes'].items()}
                lv.append(save(k,l,maps,r['lodPivots'][l]))
            add(k,pack,lv,alias=r['id'] if len(r['planningIds'])>1 else '')
subprocess.run(['node','scripts/mega/habitats.mjs',str(target)],check=True)
for pack,manifest in [('living06','terrain'),('living07','burrows')]:
    data=json.load((terrain/pack/f'{manifest}.json').open())
    for i,r in enumerate(data['entries']):
        lv=[]
        for l,level in enumerate(data['levels']):
            if r['kind']=='preset':
                path=target/f"{r['id']}-{l}.png"
                lv.append(save(r['id'],l,{'albedo':sheet(path)}))
                path.unlink()
                continue
            lv.append(save(r['id'],l,{c:cut(terrain/pack/f'lod{l}-{c}.png',level['rects'][i]) for c in data['channels']}))
        add(r['id'],pack,lv)
fauna=terrain/'fauna-review'
for r in json.load((fauna/'manifest.json').open())['entries']:
    k=r['planning_id']
    lv=[]
    for l,meta in enumerate(r['lods']):
        maps={p.parent.name:sheet(p) for p in (fauna/f'LOD{l}').glob(f'*/{k}.png')}
        lv.append(save(k,l,maps,meta['pivot'],len(r['poses'])))
    add(k,'Fauna strips',lv,r['poses'])
assert entries.keys()==rows.keys(),(rows.keys()-entries.keys(),entries.keys()-rows.keys())
print('Checklist',len(entries),flush=True)
for pack in ['studio','studiov2','pack2','vale','tales']:
    for r in json.load((catalog/f'{pack}.json').open())['entries']:
        k=r['id']
        frames=r['frames'] if 'frames' in r else [[r['page'],*r['rect']]]
        lv=[]
        for l in range(3):
            if l and not r.get(f'lod{l}'):break
            seq=[r[f'lod{l}']] if l else frames
            maps={}
            for c,suffix in [('albedo',''),('normal','-n'),('emissive','-e')]:
                tiles=[]
                for pg,*rect in seq:
                    stem=f'{pack}-lod{l}-{pg}' if l else f'studio-{pg:02}' if pack=='studio' else f'{pack}-{pg}'
                    path=catalog/f'{stem}{suffix}.png'
                    if not path.exists():break
                    tiles.append(cut(path,rect))
                if len(tiles)!=len(seq):continue
                w,h=tiles[0].size
                strip=Image.new('RGBA',(w*len(tiles),h))
                for j,t in enumerate(tiles):
                    assert t.size==(w,h)
                    strip.paste(t,(w*j,0))
                maps[c]=strip
            lv.append(save(k,l,maps,None if l else r.get('pivot'),len(seq)))
        add(k,pack,lv,[f'Frame {j+1}' for j in range(len(frames))],name=r['name'],group=r['cat'])
print('All catalogues',len(entries),flush=True)
for p in sorted(assets.rglob('*')):
    rel=p.relative_to(assets)
    if rel.parts[0] in ['terrain','catalog'] or p.suffix.lower() not in ['.png','.svg']:continue
    if p.suffix=='.svg':w=h=128
    else:
        with Image.open(p) as im:w,h=im.size
    add('file/'+rel.as_posix(),'Files · '+rel.parts[0],[dict(w=w,h=h,maps=dict(albedo=p.relative_to('public').as_posix()))],name=p.stem,group=rel.parts[0])
data=list(entries.values())
(target/'catalogue.js').write_text('const sprites='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
with (target/'catalogue.csv').open('w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['ID','Name','Collection','Group','Frames','LOD count','First file','Shared source','QA hint'])
    for r in data:
        w.writerow([r['id'],r['name'],r['pack'],r['group'],len(r['poses']),len(r['levels']),r['levels'][0]['maps']['albedo'],r['shared'],r['flag']])
print('Total',len(entries))
