import { expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { BIRDS } from '../domain/birds';
import field from '../domain/fieldBirds.json';
import garden from '../domain/birdLods.json';
import hips from '../../art/birds/hips.json';
import marks from '../../art/birds/field.json';
import { drawBirdRig, hasBirdArt } from './birdLods';

it('covers every ordinary species once and draws extended leg rows', () => {
  expect([...garden[0].ids, ...field.ids]).toEqual(BIRDS.map(b => b.id));
  expect(BIRDS.every(b => hasBirdArt(b.id))).toBe(true);
  const drawImage = vi.fn();
  const g = { drawImage, save: vi.fn(), restore: vi.fn() } as unknown as CanvasRenderingContext2D;
  drawBirdRig(g, { level: 0, field: true, albedo: {} as HTMLImageElement }, 1, 0);
  expect(drawImage.mock.calls.map(c => c.slice(1, 5))).toEqual([[0, 96, 40, 48], [0, 144, 40, 48], [96, 0, 96, 96]]);
});

it.each([0, 1, 2] as const)('B10–B120 L%d have aligned surfaces, hips, steps and flight eyes', async l => {
  const rig = field.levels[l], [w,h] = rig.atlas, [side] = rig.body;
  const [ox,oy] = rig.legOrigin, [lw,lh] = rig.leg;
  expect(rig.walk).toEqual(garden[l].walk);
  expect(rig.pivot).toEqual(garden[l].pivot);
  for (const id of field.ids) {
    const [art, normal, height, orm, shadow] = await Promise.all(rig.maps.map(async map => {
      const {data,info} = await sharp('public/assets/birds/l' + l + '/' + id + '-' + map + '.png').raw().toBuffer({resolveWithObject:true});
      expect([info.width,info.height,info.channels]).toEqual([w,h,4]);
      return data;
    }));
    for (let p=0; p<art.length; p+=4) {
      const a=art[p+3];
      if ((a!==0 && a!==255) || normal[p+3]!==a || height[p+3]!==a || orm[p+3]!==a)
        throw Error(id + ' coverage ' + p);
      if (a && (!height[p] || normal[p+2]<=128 || orm[p+2] || art[p]>180 && art[p+1]<60 && art[p+2]>170))
        throw Error(id + ' surface ' + p);
    }
    const ink = (x:number,y:number) => art[(y*w+x)*4+3]>0;
    const [ex,ey] = marks[id.slice(1) as keyof typeof marks].eyes[2].map(v=>v>>l);
    for (let k=0;k<5;k++){
      let count=0, projected=0;
      for(let y=0;y<side;y++)for(let x=0;x<side;x++) {
        if(ink(k*side+x,y)){
          count++;
          if (!x || !y || x===side-1 || y===side-1) throw Error(id + ' edge ' + [k,x,y]);
        }
        if(shadow[(y*w+k*side+x)*4+3]) projected++;
      }
      expect(Math.min(count,projected), id + ' pose ' + k).toBeGreaterThan(0);
      if(k===1) {
        const bill = Array.from({length:side},(_,x)=>x).filter(x=>x>side*.64);
        expect(bill.some(x=>ink(x+side,rig.pivot[1]-1)),id+' beak contact').toBe(true);
        expect(bill.some(x=>ink(x+side,rig.pivot[1])),id+' beak below ground').toBe(false);
      }
      if(k>=2) {
        expect(ink(ex+k*side,ey), id).toBe(true);
        for(let y=ey-1;y<=ey+1;y++)for(let x=ex-1;x<=ex+1;x++){
          expect(art.readUInt32LE((y*w+x+k*side)*4),id).toBe(art.readUInt32LE((y*w+x+2*side)*4));
        }
      }
    }
    for(const phase of new Set([0,...rig.walk])) {
      const bottom = rig.legRows.map((row,j)=>{
        const [x,y] = hips[id as keyof typeof hips][l][j];
        expect(ink(x,y)&&ink(x+side,y)&&ink(phase*lw+x-ox,row+y-oy),id+' hip').toBe(true);
        for(let v=lh-1;v>=0;v--)for(let u=0;u<lw;u++)if(ink(phase*lw+u,v+row))return v+oy;
        throw Error(id+' empty leg');
      });
      expect(Math.max(...bottom), id + ' planted').toBe(rig.pivot[1]-1);
    }
  }
},30000);
