"""Compile keyed source sheets into native workshop candidates, in checklist order."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
src=root/'art/world-sources'
requests=json.loads((src/'requests.json').read_text())

def cuts(density, n, radius):
    length=len(density)
    pitch=length/n
    edges=[0]
    for i in range(1,n):
        pos=np.arange(round((i-radius)*pitch),round((i+radius)*pitch))
        cost=density[pos]+.16*((pos-i*pitch)/pitch)**2
        edges.append(int(pos[cost.argmin()]))
    return edges+[length]

def split(path, pack, start, n, height=None):
    rgb=np.asarray(Image.open(path).convert('RGB')).astype('int16')
    r,g,b=rgb.transpose(2,0,1)
    mask=(np.minimum(r,b)-g<92)|(r<155)|(b<155)
    # Remove magenta spill in mixed edge pixels.
    spill=np.maximum(0,np.minimum(r,b)-g-32)
    rgb[:,:,0]-=spill
    rgb[:,:,2]-=spill
    rgb[~mask]=0
    img=Image.fromarray(np.dstack([rgb,mask*255]).astype('uint8'))
    folder=root/f'art/living{pack}'
    if pack: folder.mkdir(exist_ok=True)
    rows=requests[start:start+n*(height or n)] if pack else [r for k in (1264,1364,1764) for r in requests[k:k+10]]
    ys=cuts(mask.mean(1),height or n,.47)
    if pack==38:
        ys=[round(v*img.height/100) for v in (0,11,23,33,44,56,67,76,84,91,100)]
    for j,(t,u) in enumerate(zip(ys,ys[1:])):
        xs=cuts(mask[t:u].mean(0),n,.28)
        for i,(l,h) in enumerate(zip(xs,xs[1:])):
            if j*n+i>=len(rows): break
            record=rows[j*n+i]
            name=record['planning_id']
            cell=img.crop((l,t,h,u))
            box=cell.getbbox()
            if not box: raise ValueError(name)
            cell=cell.crop(box)
            # Keep a common density within each sheet.
            factor=min(88/max(cell.size),64*n/img.width)
            cell=cell.resize(tuple(max(1,round(d*factor)) for d in cell.size),Image.Resampling.BOX)
            alpha=cell.getchannel('A').point(lambda v:255 if v>=115 else 0)
            cell=cell.convert('RGB').quantize(17,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).convert('RGBA')
            cell.putalpha(alpha)
            cell.paste((0,0,0,0),mask=alpha.point(lambda v:255-v))
            assert cell.getbbox(),name
            dest=folder if pack else root/f'art/living{(44,45,49)[(j*n+i)//10]}'
            if pack or not sys.argv[1:] or dest.name[-2:] in sys.argv[1:]:
                cell.crop(cell.getbbox()).save(dest/(name+'.png'))
    if height: return
    (folder/'items.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1))
    print(pack,ys,flush=True)

for j,p in enumerate((src/'sheets.txt').read_text().splitlines()):
    if not sys.argv[1:] or str(31+j) in sys.argv[1:]:
        split(root/p,31+j,0 if not j else 64+100*(j-1),8 if not j else 10)

if not sys.argv[1:] or '40' in sys.argv[1:]:
    split(root/'generated_images/exec-d27295bc-6e0f-4a84-841e-da26298195cf.png',40,903,6,5)

if not sys.argv[1:] or set(sys.argv[1:]) & {'44','45','49'}:
    split(root/'generated_images/exec-aeae2669-f599-46ca-83b8-fb603a43c643.png',0,0,6,5)

if not sys.argv[1:] or '50' in sys.argv[1:]:
    requests=json.loads((root/'art/living50/items.json').read_text())
    split(root/'generated_images/exec-188ef560-1ff1-4861-9527-7f94e109a2b9.png',50,0,10,9)

for pack,cols,count,sheet in [
    (20,9,8,'a784e847-a55f-4c4d-bcfa-9f793f73896e'),
    (22,8,8,'e85040b7-dc7b-4204-9a25-63878840abbe'),
    (28,7,7,'09fdc05d-4698-4b8a-afdc-f6ee07aef275')]:
    if not sys.argv[1:] or str(pack) in sys.argv[1:]:
        requests=json.loads((root/f'art/living{pack}/items.json').read_text())
        split(root/f'generated_images/exec-{sheet}.png',pack,0,cols,count)
