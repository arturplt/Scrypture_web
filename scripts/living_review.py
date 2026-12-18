"""Placement suggestions and technical review, separate from visual approval."""
import csv, hashlib
from collections import defaultdict
from PIL import Image
import numpy as np

zones=dict(SOI='soil',BUR='underground',GEO='rock',ROT='root zone',WAT='freshwater',
 GCV='ground cover',FLW='meadow',AQU='wetland',TRC='woodland',SHR='scrub',DWD='deadwood',
 FUN='woodland',LND='landscape',SKY='sky',WEA='weather',HAB='shelter',HOM='interior',
 STR='built environment',TRK='surface',RES='resource',SEA='seasonal',KIT='biome kit',
 BIO='biome',ECO='transition',VFX='effect',DSC='underground',MAR='coast',AGR='cultivation',
 OBS='observation',AUD='audio',TEC='technical',PKG='production')
groups={'Caves':'caves','Minerals':'underground','Fossils':'underground','Groundwater':'underground',
 'Shorelines':'shore','Submerged environment':'underwater','Streams and waterfalls':'river',
 'Riparian':'riverbank','Submerged':'underwater','Free floating':'pond','Rooted floating-leaved':'pond',
 'Sedges and rushes':'wetland','Woodland shrubs':'woodland','Grassland fungi':'meadow',
 'Wood-decaying fungi':'deadwood','Mycelium':'soil','Dams':'river','Beaver landscape':'riverbank',
 'Lodges and dens':'bank dens','Bird nests':'nesting','Conifer resources':'woodland',
 'Tree seeds and nuts':'woodland','Cultivated produce':'cultivation','Wetland succession':'wetland',
 'Mountains':'uplands','Lake District':'uplands','Intertidal':'shore','Underground organs':'root zone',
 'Cliffs':'rock','Soil and minerals':'soil','Depth and lighting':'underwater'}

def metadata(row):
    key=row['planning_id'].split('-')[0]
    group=row['group']
    if row['catalogue']=='Fauna':
        return row['notes'].split(' Living Pen')[0].lower().split(','),'catalogue'
    if row['catalogue']=='Habitat reference':
        return [group.lower()],'reference'
    tags=list(dict.fromkeys([groups.get(group,zones[key]),zones[key]]))
    if key=='SEA' and group in ('Spring','Summer','Autumn','Winter'):
        tags.insert(0,group.lower())
    return tags,'group suggestion'

def audit(terrain,packs,rows):
    matches=defaultdict(list)
    items={}
    for pack in packs:
        for level in range(3):
            with Image.open(terrain/pack['folder']/f'albedo-{level}.png') as atlas:
                for r in pack['entries']:
                    key=r['planning_id']
                    x,y,w,h=r['lod'][level]['rect']
                    px,py=r['lod'][level]['pivot']
                    assert 0<=px<w and 0<=py<h,key
                    tile=atlas.crop((x,y,x+w,y+h))
                    a=np.asarray(tile)
                    alpha=a[:,:,3]
                    assert alpha.max()==255 and not ((alpha>0)&(alpha<255)).any(),key
                    mask=alpha>0
                    ratio=round(float(mask.mean()),4)
                    if not level:
                        items[key]=r
                        matches[(tile.size,hashlib.sha256(tile.tobytes()).digest())].append(key)
                        r.update(flags=[],coverage=ratio)
                        for axis in (0,1):
                            counts=mask.sum(axis)
                            pos=np.flatnonzero(counts)
                            for i in np.flatnonzero(np.diff(pos)>=4):
                                left=counts[:pos[i]+1].sum()
                                if min(left,mask.sum()-left)<mask.sum()*.12:
                                    r['flags'].append('detached pixels')
                                    break
                            if r['flags']: break
                        if ratio<.055: r['flags'].append('sparse silhouette')
                    elif ratio<r['coverage']*.45:
                        r['flags'].append(f'LOD {level} coverage loss')
                    if r['repeat']:
                        assert np.array_equal(a[:,0],a[:,-1]) and np.array_equal(a[0],a[-1]),key
    for keys in matches.values():
        if len(keys)>1:
            for key in keys:
                items[key]['flags'].append('identical to '+', '.join(k for k in keys if k!=key))
    with (terrain/'review.csv').open('w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['planning_id','name','tags','basis','technical_checks','visual_review_hints'])
        for row in rows:
            key=row['planning_id']
            tags,basis=metadata(row)
            item=items.get(key)
            if row['catalogue']=='Fauna' and row['habitat_or_metadata']=='Unverified':
                row['habitat_or_metadata']='Done'
            if item:
                item['tags']=tags
                if row['habitat_or_metadata']=='Unverified': row['habitat_or_metadata']='Suggested'
                if row['qa'] in ('Unverified','Technical checks passed','Inspect'):
                    row['qa']='Inspect' if item['flags'] else 'Technical checks passed'
            writer.writerow([key,row['name'],' | '.join(tags),basis,
                             'passed' if item else 'outside workshop',' | '.join(item['flags']) if item else ''])
    print('Flagged',sum(bool(i['flags']) for i in items.values()))
