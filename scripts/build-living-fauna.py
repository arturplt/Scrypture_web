"""Build review strips for checklist fauna, leaving the live Pen originals untouched."""
import ast,csv,json,re,runpy
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
assets=root/'public/assets'
out=assets/'terrain/fauna-review'
out.mkdir(exist_ok=True)
world=runpy.run_path(str(root/'scripts/build-living-world.py'))
check=root/'docs/living-pen-checklist.csv'
rows=list(csv.DictReader(check.open(newline='')))
birds={}
for args in re.findall(r"mk(\([^()]+\))", (root/"src/domain/birds.ts").read_text()):
    key,name,latin,group,*dims=ast.literal_eval(args)
    birds[name]=(key,latin,group,*(dims or [32,27]))
insects={r['name']:(i,r) for i,r in enumerate(json.loads((assets/'lepidoptera/species.json').read_text()))}
atlas=Image.open(assets/'lepidoptera/lepidoptera.png').convert('RGBA')
entries=[]
for row in rows:
    if row['catalogue']!='Fauna' or row['reuse_source'] not in ('REPO-birds','REPO-lepidoptera'): continue
    key=row['planning_id']
    name=row['canonical_asset_id']
    bird=row['reuse_source']=='REPO-birds'
    if bird:
        code,latin,group,side,ground=birds[name]
        original=Image.open(assets/f'birds/{code}.png').convert('RGBA')
        assert original.size==(side*5,side)
        poses=['idle','eat','flight1','flight2','flight3']
    else:
        idx,data=insects[name]
        code,latin,group=data['id'],data['scientificName'],data['group']
        poses=['spread','raised']
    entry=dict(planning_id=key,name=row['name'],source=code,scientificName=latin,group=group,
               habitats=row['notes'].split(','),poses=poses,lods=[])
    for level in range(3):
        size=(side*2,side,side//2)[level] if bird else 18
        strips=[Image.new('RGBA',(size*len(poses),size)) for ch in world['channels']]
        for j in range(len(poses)):
            if bird:
                frame=original.crop((j*side,0,(j+1)*side,side)).resize((size,size),Image.Resampling.NEAREST)
            else:
                cell=(level*len(insects)+idx)*2+j
                x,y=cell%14*18,cell//14*18
                frame=atlas.crop((x,y,x+18,y+18))
            assert frame.getbbox(),(key,j,level)
            maps=world['material'](np.pad(np.asarray(frame),((2,2),(2,2),(0,0))),False,.8)
            for strip,m in zip(strips,maps):
                tile=Image.fromarray(m[2:-2,2:-2])
                assert tile.getchannel('A').tobytes()==frame.getchannel('A').tobytes()
                strip.paste(tile,(j*size,0))
        for ch,strip in zip(world['channels'],strips):
            path=out/f'LOD{level}'/ch/(key+'.png')
            path.parent.mkdir(parents=True,exist_ok=True)
            strip.save(path)
            assert Image.open(path).tobytes()==strip.tobytes()
        entry['lods'].append(dict(side=size,pivot=[size//2,round(ground*size/side) if bird else 9]))
    entries.append(entry)
    for field in ('lod0','lod1','lod2','normals','height','habitat_or_metadata'):
        row[field]='Done'
assert len(entries)==99,len(entries)
(out/'manifest.json').write_text(json.dumps(dict(entries=entries,channels=world['channels'],pattern='LOD{level}/{channel}/{planning_id}.png'),indent=1))
with check.open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)
print(len(entries),sum(len(r['poses']) for r in entries))
