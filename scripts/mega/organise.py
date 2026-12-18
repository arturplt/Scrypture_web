"""Apply subject hierarchy and remove cutout debris in staged sprites and atlases."""
import sys,csv,json
from pathlib import Path
from PIL import Image
import numpy as np

root=Path(sys.argv[1])
data=json.loads((root/'catalogue.js').read_text().split('=',1)[1][:-1])
topics={}
def group(section,**sub):
    for k,v in sub.items():topics[k]=section,v
group('Plants',TRC='Trees',SHR='Shrubs and vines',GCV='Ground cover',FLW='Flowers',AQU='Water plants',ROT='Roots',FUN='Fungi',DWD='Deadwood',AGR='Crops and gardens',VEG='Vegetation',trees='Trees',plants='Flowers and grasses',flora='Flowers and grasses')
group('Wildlife',HAB='Dams and nests',TRK='Tracks and signs',friends='Companions',birds='Birds',beavers='Beavers',lepidoptera='Butterflies and moths')
group('Terrain',GEO='Rocks',SOI='Soil',GND='Ground surfaces',BUR='Burrows',LND='Mountains and hills',LAN='Distant scenery',KIT='Biome kits',RCK='Rocks',rocks='Rocks',ground='Ground surfaces',lakedistrict='Lake District')
group('Water',WAT='Rivers and ponds',WTR='Water and ice',MAR='Coast and seabed',ponds='Ponds')
group('Sky and effects',SKY='Sky and stars',WEA='Weather',FX='Particles',VFX='Effects',Clouds='Clouds',Fire='Fire',Skybox='Sky')
group('Buildings',HOM='Home and furniture',STR='Structures and paths',buildings='Architecture',structure='Architecture',entrances='Entrances')
group('Objects',RES='Resources',DSC='Discoveries',OBS='Observation',LGT='Lighting',PRP='Props',lights='Lighting',props='Props',items='Items',binoculars='Binoculars')
group('Interface',raw='UI icons and controls',atlas='Sprite sheets')
group('Terrain',vale='Valley layers')
group('Vehicles',maluch='Cars and track')
topics.update({'ARC-W':('Buildings','Timber'),'ARC-S':('Buildings','Stone'),'bobr-rig':('Wildlife','Beaver rig')})
fauna=dict(M='Mammals',B='Birds',N='Invertebrates',A='Amphibians',R='Reptiles',I='Insects',F='Fish')
labels={'pack2':'Pack 2 · New artwork','studio':'Studio · Props','studiov2':'Studio · Legacy scenery','vale':'Vale','tales':'Tales','Fauna strips':'Wildlife poses'}
def classify(r):
    p=r['pack'];k=r['id'].split('-')[0] if p.startswith('living') or p=='Fauna strips' else r['group']
    if k=='AGR' and r['group'] in ('Tools','Infrastructure','Irrigation compost'):return 'Objects','Garden equipment'
    if k in topics:return topics[k]
    if len(k)==3 and k[1:].isdigit() and k[0] in fauna:return 'Wildlife',fauna[k[0]]
    if k.startswith('frames'):return 'Interface','Frames'
    if k in ['ticks','symbols_svg']:return 'Interface','Symbols'
    return 'Other assets',k
def tidy(im,protect):
    a=np.array(im.convert('RGBA'))
    rgb=a[:,:,:3].astype(int)
    solid=a[:,:,3]>0
    pale=(rgb.min(2)>174)&(np.ptp(rgb,axis=2)<48)&solid
    if not pale.any():return None
    h,w=solid.shape
    erased=changed=0
    for y,x in zip(*np.where(pale)):
        region=np.s_[max(0,y-1):y+2,max(0,x-1):x+2]
        count=solid[region].sum()
        if count==1:
            a[y,x]=0;erased+=1
        elif not protect and count<9 and pale[region].sum()==1:
            around=rgb[region][solid[region]&~pale[region]]
            if np.median(around.max(1))<162 and rgb[y,x].mean()-around.mean()>86:
                a[y,x,:3]=around[np.argmax(around.sum(1))]
                changed+=1
    if (erased or changed) and a[:,:,3].any():return Image.fromarray(a),erased,changed

catalog=root/'assets/catalog'
terrain=root/'assets/terrain'
atlases={}
def sync(r,l,mask,im):
    p=r['pack']
    if p.startswith('Files'):return
    if p.startswith('living') and int(p[-2:])>=8:
        f=terrain/p
        if p not in indexes:indexes[p]={e['planning_id']:e for e in json.load((f/'manifest.json').open())['entries']}
        x,y,w,h=indexes[p][r['id']]['lod'][l]['rect']
        files={ch:f/f'{ch}-{l}.png' for ch in r['levels'][l]['maps']}
    else:
        if p not in indexes:
            indexes[p]={k:e for e in json.load((catalog/(p+'.json')).open())['entries'] for k in e.get('planningIds',[e['id']])}
        e=indexes[p][r['id']]
        page,x,y,w,h=e[f'lod{l}'] if l else (e['page'],*e['rect'])
        stem=f'{p}-lod{l}-{page}' if l and p in ['vale','studio'] else f'studio-{page:02}' if p=='studio' else f'{p}-{page}'
        files={ch:catalog/(stem+suffix+'.png') for ch,suffix in dict(albedo='',normal='-n',height='-h',occlusion='-ao',emissive='-e').items() if ch in r['levels'][l]['maps']}
    for ch,f in files.items():
        if f not in atlases:atlases[f]=Image.open(f).convert('RGBA')
        tile=im if ch=='albedo' else Image.open(root/r['levels'][l]['maps'][ch]).convert('RGBA')
        atlases[f].paste(tile,(x,y))

indexes={}
log=[]
for r in data:
    p=r['pack']
    section,sub=classify(r)
    r.update(section=section,subject=sub,source=labels.get(p,'Living Pen' if p.startswith('living') else 'Source files'))
    if p.startswith('Files'):
        r['name']=r['name'].replace('_',' ').title()
        if r['group'] in ('trees','flora'):r['name']=r['id'].split('/')[2].replace('_',' ').title()+' · '+r['name']
    if section=='Plants':
        protect=any(t in (r['name']+r['id']).lower() for t in ['snow','winter','frost','birch','cotton','daisy','lily','white','seed','blossom','flower','pollen','spore'])
        for l,level in enumerate(r['levels']):
            if r['id'] in ('FLW-159','FLW-168') or 'particle' in r['name'].lower():continue
            if l and (protect or r['id'].startswith(('FLW','AGR','AQU','SHR','FUN'))):continue
            path=root/level['maps']['albedo']
            res=tidy(Image.open(path),protect)
            if not res:continue
            im,erased,changed=res
            im.save(path)
            mask=np.array(im)[:,:,3]==0
            if erased:
                for ch,f in level['maps'].items():
                    if ch=='albedo':continue
                    a=np.array(Image.open(root/f).convert('RGBA'));a[mask]=0;Image.fromarray(a).save(root/f)
            sync(r,l,mask,im)
            log.append([r['id'],r['name'],l,erased,changed])
    if p=='pack2' and len(r['levels'])==1:
        base=r['levels'][0]
        w,h=base['w'],base['h']
        for lod in (1,2):
            width,height=max(1,round(w/2**lod)),max(1,round(h/2**lod))
            maps={}
            for ch,source in base['maps'].items():
                f=root/source
                strip=Image.open(f).convert('RGBA')
                out=Image.new('RGBA',(width*len(r['poses']),height))
                for j in range(len(r['poses'])):
                    tile=strip.crop((w*j,0,w*j+w,h))
                    thumb=tile.resize((width,height),Image.Resampling.NEAREST)
                    if not thumb.getbbox() and tile.getbbox():
                        thumb=tile.resize((width,height),Image.Resampling.BOX)
                        thumb.putalpha(thumb.getchannel('A').point(lambda x:255 if x else 0))
                    out.paste(thumb,(j*width,0))
                new=f.with_name(f.name.replace('_L0_',f'_L{lod}_'))
                out.save(new);maps[ch]=new.relative_to(root).as_posix()
            r['levels'].append(dict(w=width,h=height,maps=maps,pivot=[min(width-1,round(base['pivot'][0]*width/w)),min(height-1,round(base['pivot'][1]*height/h))]))
    for level in r['levels']:
        for ch,f in level['maps'].items():
            if not f.startswith('sprites/'):continue
            path=root/f
            dest=root/'sprites'/section/sub/path.name
            dest.parent.mkdir(exist_ok=True,parents=True)
            if path!=dest:path.rename(dest)
            level['maps'][ch]=dest.relative_to(root).as_posix()
for f,im in atlases.items():im.save(f)
for f in (root/'sprites').iterdir():
    if f.is_dir() and not any(f.iterdir()):f.rmdir()
data.sort(key=lambda r:(r['section'],r['subject'],r['group'],r['name'],r['id']))
(root/'catalogue.js').write_text('const sprites='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
with (root/'catalogue.csv').open('w',newline='') as f:
    w=csv.writer(f);w.writerow(['Subject','Collection','Name','ID','Group','Source','Pack ID','Frames','LOD count','First file','Shared source','QA hint'])
    for r in data:w.writerow([r['section'],r['subject'],r['name'],r['id'],r['group'],r['source'],r['pack'],len(r['poses']),len(r['levels']),r['levels'][0]['maps']['albedo'],r['shared'],r['flag']])
with (root/'plant-cleanup.csv').open('w',newline='') as f:
    w=csv.writer(f);w.writerow(['ID','Name','LOD','Removed','Recoloured']);w.writerows(log)
print('Cleaned',len(set(r[0] for r in log)),sum(r[3] for r in log),sum(r[4] for r in log))
print('Other',set(r['subject'] for r in data if r['section']=='Other assets'))
