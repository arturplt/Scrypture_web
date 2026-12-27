import { expect, it } from 'vitest';
import sharp from 'sharp';
import { floorDetails, sceneLayers, scenery, subsurface, type BiomePage } from './biomeAtlas';
import { generateChunk } from './penWorld';
import { bedY } from './penLake';
import { REGION_PW, VALLEY_PW } from './valley';
import { VALE_REGIONS } from './vale';

const files = import.meta.glob('../../public/assets/biomes/manifest.json', { eager: true, import: 'default' });
const { pages } = Object.values(files)[0] as { pages: BiomePage[] };

it('packs bounded non-overlapping colour and normal pages without opaque tile backgrounds', async () => {
  expect(pages).toHaveLength(VALE_REGIONS.length);
  for (const [region,p] of pages.entries()) {
    expect(p.id).toBe('r' + String(region).padStart(2,'0'));
    const path = 'public/assets/biomes/' + p.id;
    const { data, info } = await sharp(path + '.png').raw().toBuffer({resolveWithObject:true});
    const normal = await sharp(path + '-n.png').raw().toBuffer({resolveWithObject:true});
    for (const size of [info, normal.info]) expect([size.width,size.height,size.channels]).toEqual([p.width,p.height,4]);
    const taken = new Set<number>();
    for (const layer of sceneLayers) expect(new Set(p[layer].map(f => f.id)).size).toBe(p[layer].length);
    for (const layer of sceneLayers) for (const {id,rect:[x,y,w,h],normal:lit} of p[layer]) {
      if (x<1 || y<1 || x+w>=p.width || y+h>=p.height) throw Error(id);
      const at = y*p.width+x;
      if ([0,w-1,(h-1)*p.width,h*p.width-1].every(offset => data[(at+offset)*4+3]>180)) throw Error('opaque tile '+id);
      let ink = 0, normals = 0;
      for (let i=0;i<w;i++) for(let j=0;j<h;j++) {
        const pixel = at+i+j*p.width;
        if (taken.has(pixel)) throw Error('overlap '+id);
        taken.add(pixel);
        ink += data[pixel*4+3];
        normals += normal.data[pixel*4+3];
      }
      if (!ink || !!normals !== lit) throw Error('missing pixels '+id);
    }
  }
});

it('places all four layers in every biome, wraps and keeps the central path clear', () => {
  for (const [region,p] of pages.entries()) {
    const seen = new Set<string>();
    for (const layer of ['distant','far'] as const) for (const {frame,x,y} of scenery(p,layer)) {
      expect(x>=0 && y>=0 && x+frame.rect[2] <= (layer==='far'?1024:512)).toBe(true);
      seen.add(frame.id);
    }
    for (let i=0;i<REGION_PW;i++) {
      const n = region*REGION_PW+i, c=generateChunk(n);
      const soil = subsurface(p,n,c.water,x => bedY(c,x));
      const floor = [0,1,2,3].flatMap(row=>floorDetails(p,n,row));
      expect(floorDetails(p,n,0)).toEqual(floorDetails(p,n-VALLEY_PW,0));
      expect(floorDetails(p,n,2)).toEqual([]);
      for(const {frame,x,y} of [...floor,...soil]) {
        if (x<0 || x+frame.rect[2]>256 || y+frame.rect[3]>768) throw Error(frame.id);
        seen.add(frame.id);
      }
    }
    for (const layer of sceneLayers) for(const {id} of p[layer]) expect(seen.has(id),id).toBe(true);
  }
});
