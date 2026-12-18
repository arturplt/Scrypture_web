"""Build the isolated Living Pen shelf with Pillow and NumPy. Optional output directory for loose maps."""
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'art/living05'
OUT = ROOT / 'public/assets/catalog'
OUT.mkdir(parents=True, exist_ok=True)
items = json.loads((SRC / 'index.json').read_text())
suffixes = {'albedo':'', 'normal':'-n', 'height':'-h', 'emissive':'-e', 'occlusion':'-ao'}

def materials(sprite, glow_worm):
    rgb = np.asarray(sprite)[:, :, :3].astype(float)
    mask = np.asarray(sprite)[:, :, 3] > 0
    assert mask.any()
    # Estimate relief from silhouette depth and local albedo.
    inside = mask
    depth = np.zeros(mask.shape)
    for _ in range(7):
        depth += inside
        padded = np.pad(inside, 1)
        inside = np.logical_and.reduce([padded[1:-1,:-2], padded[1:-1,2:],
                                        padded[:-2,1:-1], padded[2:,1:-1], inside])
    lum = rgb @ [0.2126,0.7152,0.0722] / 255
    height = mask * (0.65 * np.sqrt(depth / 7) + 0.35 * lum)
    dy, dx = np.gradient(height)
    n = np.stack([-2*dx, 2*dy, np.ones_like(dx)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    def rgba(v):
        if v.ndim == 2:
            v = np.repeat(v[:,:,None],3,axis=2)
        return Image.fromarray(np.dstack([v*mask[:,:,None], mask*255]).round().clip(0,255).astype('uint8'))
    light = np.zeros_like(rgb)
    if glow_worm:
        tail = mask & (np.indices(mask.shape)[0] >= 0.81 * (sprite.height-1)) & (rgb[:,:,1] > 105)
        assert tail.any()
        light[tail] = rgb[tail]
    return dict(albedo=sprite, normal=rgba((n+1)*127.5), height=rgba(height*255),
                emissive=rgba(light), occlusion=rgba(255-65*(1-lum)*depth/7))

def height_of(item):
    with Image.open(SRC / (item['key']+'.png')) as img:
        return img.height

ordered = sorted(items, key=height_of, reverse=True)
entries = {}
for level in range(3):
    side = [640,384,256][level]
    pages = {k:Image.new('RGBA',(side,side)) for k in suffixes}
    x = y = 2
    row = 0
    for item in ordered:
        key = item['key']
        sprite = Image.open(SRC/(key+'.png')).convert('RGBA')
        w,h = [max(3,round(d / (2**level))) for d in sprite.size]
        if level:
            # Preserve fine tails, limbs and antennae when point sampling misses them.
            sampled = np.array(sprite.resize((w,h),Image.Resampling.NEAREST))
            cells = np.array(sprite.resize((w,h),Image.Resampling.BOX))
            recover = (sampled[:,:,3] == 0) & (cells[:,:,3] >= 86)
            sampled[recover] = cells[recover]
            sampled[recover,3] = 255
            sprite = Image.fromarray(sampled)
        if x+w+2 > side:
            x,y,row = 2,y+row+4,0
        assert y+h+2 <= side
        maps = materials(sprite,key=='I04-11')
        for channel, tile in maps.items():
            pages[channel].paste(tile,(x,y))
            assert pages[channel].crop((x,y,x+w,y+h)).tobytes() == tile.tobytes()
            if len(sys.argv)>1:
                folder = Path(sys.argv[1])/key/f'lod{level}'
                folder.mkdir(parents=True,exist_ok=True)
                tile.save(folder/(channel+'.png'))
        pivot = [w//2,h//2 if item['anchor']=='centre' else h-1]
        rect = [level,x,y,w,h]
        if not level:
            entries[key] = dict(id='lp5-'+key,name=item['name'],planningIds=[item['planningId']],
                stage=item['stage'],view=item['view'],facing={'side':'right','front':'forward','dorsal':'up'}[item['view']],anchor=item['anchor'],
                cat=key.split('-')[0],mat=item['mat'],layer='fauna',
                size=[w,h],pivot=pivot,frames=[rect],page=0,rect=rect[1:],emits=key=='I04-11',lodPivots=[pivot])
        else:
            entries[key]['lod'+str(level)] = rect
            entries[key]['lodPivots'].append(pivot)
        x += w+4
        row = max(row,h)
    for k,page in pages.items():
        page.crop((0,0,side,y+row+2)).save(OUT/f'living05-{level}{suffixes[k]}.png')
data = dict(revision='living05-v1',pages=[0,1,2],normals=True,emissive=True,
            suffixes=suffixes,entries=[entries[i['key']] for i in items])
(OUT/'living05.json').write_text(json.dumps(data,indent=2)+'\n')
