"""Build the Living Pen expansion from keyed source sheets."""
import json,csv,runpy,sys,shutil
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
src=Path('art/living-cycles')
plan=json.loads((src/'plan.json').read_text())
base=Path(sys.argv[1])
dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
old=json.loads((base/'catalogue.js').read_text().split('=',1)[1][:-1])
index={r['id']:r for r in old}
material=runpy.run_path('scripts/build-living-world.py')['material']
names=['At rest|Stride|Forage|Sleep','Alert|Stride|Forage|Rest','Folded|Upstroke|Glide|Downstroke','Rest|Alert|Extended|Low','Swim|Flex A|Flex B|Feed','Open|Half open|Raised|Folded','Rest|Wings up|Wings out|Landing','Rest|Step|Profile|Low','Rest|Lift|Spread|Lower','Rest|Reach|Move|Low','Rest|Extend|Lift|Contract','Rest|Extend|Feed|Tuck']
size=[80,80,80,64,80,48,48,48,56,48,48,48,64,56,72,96,72,96]
def cuts(d,n):
    step=len(d)/n
    vals=[0]
    for i in range(1,n):
        x=np.arange(round((i-.39)*step),round((i+.39)*step))
        vals.append(int(x[np.argmin(d[x]+.13*(x/step-i)**2)]))
    return vals+[len(d)]
def cells(f,j,n):
    a=np.array(Image.open(f).convert('RGB')).astype('int16')
    r,g,b=a.transpose(2,0,1)
    mask=~((np.minimum(r,b)-g>92)&(r>157)&(b>157))
    spill=np.maximum(0,np.minimum(r,b)-g-40)
    r-=spill;b-=spill
    a[~mask]=0
    image=Image.fromarray(np.dstack([a,255*mask]).astype('uint8'))
    ys=cuts(mask.mean(1),8 if j==17 else (n+1)//2)
    cols=10 if j in (12,13,14) else 8
    for t,u in zip(ys,ys[1:]):
        row=mask[t:u]
        xs=cuts(row.mean(0),cols)
        tiles=[]
        for x,y in zip(xs,xs[1:]):
            im=image.crop((x,t,y,u))
            if im.getbbox():
                m=np.asarray(im)[:,:,3]>0
                for axis in (0,1):
                    pos=np.flatnonzero(m.any(axis))
                    for part in np.split(pos,np.where(np.diff(pos)>3)[0]+1):
                        if not len(part):continue
                        s=m[part,:] if axis else m[:,part]
                        if s.sum()<m.sum()*.025:
                            if axis:m[part,:]=False
                            else:m[:,part]=False
                im.putalpha(Image.fromarray(m.astype('uint8')*255))
                im=im.crop(im.getbbox())
            tiles.append(im)
        if j==17:
            yield tiles
            continue
        for seq in (tiles[:cols//2],tiles[cols//2:]):
            yield seq[1:]+seq[:1] if cols==10 else seq

def frame(im,ratio,side,ground):
    w,h=[max(1,min(side-2,round(v*ratio))) for v in im.size]
    tile=im.resize((w,h),Image.Resampling.BOX)
    alpha=np.array(tile.getchannel('A'))
    mask=alpha>=min(108,max(1,alpha.max()*.55))
    a=np.array(tile.convert('RGB').quantize(24,dither=Image.Dither.NONE).convert('RGBA'))
    a[~mask]=0
    canvas=np.zeros((side,side,4),dtype='uint8')
    x=(side-w)//2;y=side-h-1 if ground else (side-h)//2
    canvas[y:y+h,x:x+w]=a
    return canvas

entries=[]
counts=[]
for j,path in enumerate((src/'sheets.txt').read_text().splitlines()):
    if j<12:
        start,end=plan['groups'][j]
        rows=plan['fauna'][start:end]
    elif j==17:
        rows=[plan['fauna'][v] for v in (0,0,1,5,58,52,6,17)]
    else:rows=plan['extra'][j-12]
    for i,(spec,tiles) in enumerate(zip(rows,cells(path,j,len(rows)))):
        if j==17:
            parent,animal=spec
            action=['Walk','Swim','Swim','Dig','Swim','Leap','Hop','Run'][i]
            name=animal+' · '+action
            k=f'MOVE-{i+1:02}'
            labels=[action+' '+str(n+1) for n in range(8)]
            section,sub,group,tags='Wildlife','Movement',animal,index[parent]['tags']
            source='Movement sequences'
        elif j<12:
            parent,name=spec
            k='ACT-'+parent
            original=index[parent]
            section,sub,group,tags='Wildlife',original['subject'],original['group'],original['tags']
            labels=names[j].split('|')
            source='Wildlife actions'
            if 96<=start+i<=98:labels=['Rest','Step','Move','Forage']
            if 48<=start+i<=51:labels=['Coiled','Raised','Extended','Curled']
            if start+i in (158,159,160):labels=['Rest','Open','Extended','Closed']
        else:
            parent=''
            name,*labels=spec
            if len(tiles)==5:labels.append('Adult')
            k=['POND','BUG','YOUNG','SITE','GROW'][j-12]+'-'+str(i+1).zfill(3)
            section=['Wildlife','Wildlife','Wildlife','Habitats','Plants'][j-12]
            sub=['Pond life cycles','Insect development','Nests and young','Changing habitats','Growth stages'][j-12]
            group=sub;tags=['pond · river','meadow · woodland','woodland · bank','habitat states','plant development'][j-12]
            source='Life cycles' if j<15 else 'Habitat changes' if j==15 else 'Plant growth'
        assert len(labels)==len(tiles) and all(t.getbbox() for t in tiles),k
        ground=j in (0,1,3,7,9,10,14,15,16) or (j==17 and i in (0,3,5,6,7))
        folder=Path('expansion')/section/sub
        (dest/folder).mkdir(exist_ok=True,parents=True)
        levels=[]
        for lod in range(3):
            side=size[j]>>lod
            scale=(side-3)/max(max(t.size) for t in tiles)
            frames=[frame(t,scale,side,ground) for t in tiles]
            if j==17 and i in (5,6,7):
                for a,factor in zip(frames,[0,.06,.20,.27,.12,0,0,0] if i!=7 else [0,.04,.11,.15,.04,0,.1,0]):
                    dy=min(round(side*factor),int(np.where(a[:,:,3])[0].min()))
                    a[:]=np.roll(a,-dy,axis=0)
            assert all(a[:,:,3].any() for a in frames),k
            layers=[material(np.pad(a,((2,2),(2,2),(0,0))),False,.79) for a in frames]
            paths={}
            for c,ch in enumerate(['albedo','normal','height','orm']):
                rel=folder/f'{k}_L{lod}_{ch}.png'
                strip=np.concatenate([layer[c][2:-2,2:-2] for layer in layers],axis=1)
                assert np.array_equal(strip[:,:,3],np.concatenate(frames,axis=1)[:,:,3])
                Image.fromarray(strip).save(dest/rel,compress_level=2)
                paths[ch]=rel.as_posix()
            levels.append(dict(w=side,h=side,maps=paths,pivot=[side//2,side-1 if ground else side//2]))
        entries.append(dict(id=k,name=name,group=group,category=sub,pack='cycles',section=section,subject=sub,source=source,tags=tags,shared='',flag='',levels=levels,poses=labels,parent=parent,lodNote='Movement study' if j==17 else 'Action poses' if j<12 else 'State sequence'))
    print(j,len(entries),flush=True)
assert len(entries)==253
(dest/'catalogue.js').write_text('const sprites='+json.dumps(entries,ensure_ascii=False,separators=(',',':'))+';')
(dest/'expansion/manifest.json').write_text(json.dumps(entries,ensure_ascii=False,indent=1))
with (dest/'expansion/frames.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['ID','Name','Original ID','Series','Frame (zero based)','Pose or stage','LOD0','LOD1','LOD2'])
 for r in entries:
    for i,label in enumerate(r['poses']):
        w.writerow([r['id'],r['name'],r['parent'],r['source'],i,label,*[l['maps']['albedo'] for l in r['levels']]])
print(sum(len(r['poses']) for r in entries),'frames')
