"""Rebuild Living Pen world atlases from native sprites. Python 3.10+, Pillow and NumPy.
Usage: python3 scripts/build-living-world.py [08 09 ...] [--loose /tmp/export]
"""
from pathlib import Path
from PIL import Image, ImageDraw
import argparse,json,math
import numpy as np

root=Path(__file__).resolve().parents[1]
channels=['albedo','normal','height','orm']
def repeat(a,x=True,y=True):
    if x:a[:,-1]=a[:,0]
    if y:a[-1]=a[0]
    return a
def smooth(a):
    return sum(np.roll(a,j,d) for j in (-1,1) for d in (0,1))/4
def material(a,tile,rough):
    opaque=a[:,:,3]>0
    lum=a[:,:,:3].astype(float)@[.21,.72,.07]/255
    # Model rounded aggregate volume and occlusion with nested erosion fronts.
    solid=opaque & (lum>np.percentile(lum[opaque],32) if tile else True)
    depth=np.zeros_like(lum)
    for j in range(max(2,len(a)//10)):
        depth+=solid
        solid=solid & (smooth(solid.astype(float))==1)
    depth/=max(1,depth.max())
    relief=.22+depth*.48+.16*lum+.14*smooth(lum)
    if rough<.4:relief=.45+.32*(relief-.45)
    relief=np.where(opaque,relief,0)
    dx,dy=[(np.roll(relief,-1,d)-np.roll(relief,1,d)) for d in (1,0)]
    normal=np.stack([-dx,dy,np.ones_like(dx)],axis=2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    ao=1-np.clip((smooth(relief)-relief)*1.5,0,.6)
    orm=np.stack([ao,np.full_like(ao,rough),np.zeros_like(ao)],2)
    def pack(v):
        if v.ndim==2:v=np.repeat(v[:,:,None],3,axis=2)
        return np.dstack([np.where(opaque[:,:,None],v,0)*255,a[:,:,3]]).round().astype(np.uint8)
    return [a,pack((normal+1)/2),pack(relief),pack(orm)]

def build(folder,loose):
    records=json.loads((folder/'items.json').read_text())
    out=root/'public/assets/terrain'/folder.name
    out.mkdir(exist_ok=True,parents=True)
    sheet=Image.new('RGB',(1000,110*math.ceil(len(records)/10)),'#1a242c')
    draw=ImageDraw.Draw(sheet)
    for lod in range(3):
        step=max(96>>lod, (88>>lod)+4)  # keep two pixels of padding per side
        atlases=[Image.new('RGBA',(step*12,step*math.ceil(len(records)/12))) for _ in channels]
        for j,r in enumerate(records):
            key=r['planning_id']
            im=Image.open(folder/(key+'.png')).convert('RGBA')
            assert max(im.size)<=88 and set(np.unique(np.array(im.getchannel(3))))<={0,255},key
            tile=key.startswith('GEO') and int(key[-3:])<=16
            if not lod:
                sx,sy=j%10*100,j//10*110
                if j%2==j//10%2:draw.rectangle((sx,sy,sx+99,sy+109),'#253540')
                sheet.paste(im,(sx+(100-im.width)//2,sy+(90-im.height)//2),im)
                draw.text((sx+28,sy+90),key,fill='#b5d6cd')
                r['repeat']=tile
                r['lod']=[]
                r['source']='living01' if key in ('GEO-047','GEO-048','GEO-049','GEO-050') else folder.name
                r['anchor']='top' if key.startswith('ROT') or any(w in r['name'].lower() for w in ['stalactite','ceiling','icicle','cave curtain']) else 'bottom'
            w,h=[max(1,round(d/(2**lod))) for d in im.size]
            a=np.array(im.resize((w,h),Image.Resampling.NEAREST))
            # Fall back to area coverage when nearest sampling loses thin features.
            if lod and a[:,:,3].mean() < .45*np.asarray(im.getchannel('A')).mean():
                a=np.array(im.resize((w,h),Image.Resampling.BOX))
                a[:,:,3]=np.where(a[:,:,3]>=max(1,a[:,:,3].max()/2),255,0)
                a[a[:,:,3]==0]=0
            if tile:repeat(a)
            x,y=j%12*step+2,j//12*step+2
            r['lod'].append(dict(rect=[x,y,w,h],pivot=[w//2,0 if r['anchor']=='top' else h-1]))
            rough=.28 if key.startswith('WAT') or 'crystal' in r['name'].lower() else .79
            maps=material(a if tile else np.pad(a,((2,2),(2,2),(0,0))),tile,rough)
            for atlas,ch,m in zip(atlases,channels,maps):
                if tile:
                    repeat(m)
                    assert np.array_equal(m[:,0],m[:,-1]) and np.array_equal(m[0],m[-1])
                else:m=m[2:-2,2:-2]
                assert np.array_equal(m[:,:,3],a[:,:,3]) and a[:,:,3].max()==255
                atlas.paste(Image.fromarray(np.pad(m,((2,2),(2,2),(0,0)),mode='edge')),(x-2,y-2))
                if loose:
                    p=loose/f'LOD{lod}'/ch
                    p.mkdir(parents=True,exist_ok=True)
                    Image.fromarray(m).save(p/(key+'.png'))
        for ch,atlas in zip(channels,atlases):
            p=out/f'{ch}-{lod}.png'
            atlas.save(p)
            with Image.open(p) as check:
                assert check.tobytes()==atlas.tobytes()
                for r in records:
                    x,y,w,h=r['lod'][lod]['rect']
                    assert w+4<=step and h+4<=step and x+w+2<=atlas.width and y+h+2<=atlas.height
                    if lod==0 and ch=='albedo':
                        orig=Image.open(folder/(r['planning_id']+'.png')).convert('RGBA')
                        assert check.crop((x,y,x+w,y+h)).tobytes()==orig.tobytes()
    sheet.save(out/'preview.png')
    (out/'manifest.json').write_text(json.dumps(dict(channels=channels,pattern='{channel}-{lod}.png',entries=records),ensure_ascii=False))
    print(folder.name,len(records),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('packs',nargs='*')
    parser.add_argument('--loose',type=Path)
    args=parser.parse_args()
    for folder in sorted((root/'art').glob('living[0-9][0-9]')):
        if (folder/'items.json').exists() and int(folder.name[-2:])>=8 and (not args.packs or folder.name[-2:] in args.packs):
            build(folder,args.loose)
