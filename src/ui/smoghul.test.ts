import sharp from 'sharp';
import { expect, it, vi } from 'vitest';
import { BIRDS } from '../domain/birds';
import rigs from '../domain/birdLods.json';
import gull from '../domain/smoghul.json';
import { drawBirdRig, hasBirdArt } from './birdLods';

it('keeps the common gull as the only collectible in its line', () => {
  expect(BIRDS.find(b => b.id === gull.parent)?.latin).toBe('Larus canus');
  expect(gull.ids.every(hasBirdArt)).toBe(true);
  expect(BIRDS.some(b => gull.ids.includes(b.id))).toBe(false);
});

it.each([0, 1, 2] as const)('Smoghul L%d has registered maps, planted feet and a stable flight eye', async level => {
  const rig = rigs[level], [side] = rig.body, [w, h] = rig.atlas;
  const [lw, lh] = rig.leg, [ox, oy] = rig.legOrigin;
  for (const id of gull.ids) {
    const maps = await Promise.all(gull.maps.map(async key => {
      const { data, info } = await sharp(`public/assets/birds/l${level}/${id}-${key}.png`).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height, info.channels]).toEqual([w, h, 4]);
      return data;
    }));
    const [ink, normal, height, orm, shadow, glow] = maps;
    const opaque = (x: number, y: number) => ink[(y*w+x)*4+3] === 255;
    for (let i = 0; i < ink.length; i += 4) {
      if (![0, 255].includes(ink[i+3]) || [normal, height, orm, glow].some(m => m[i+3] !== ink[i+3]))
        throw Error(id + ' coverage ' + i);
      if (glow[i+1] && glow[i+1] !== ink[i+1]) throw Error(id + ' emission ' + i);
    }
    for (let k = 0; k < 5; k++) {
      let lit = 0, projected = 0;
      for (let x = k*side; x < (k+1)*side; x++) {
        expect(opaque(x, 0) || opaque(x, side-1), id + ' edge ' + k).toBe(false);
        for (let y = 0; y < side; y++) {
          if (glow[(y*w+x)*4+1]) lit++;
          if (shadow[(y*w+x)*4+3]) projected++;
        }
      }
      expect(Math.min(lit, projected), id + ' pose ' + k).toBeGreaterThan(0);
      if (k >= 2) expect(glow[((44 >> level)*w+k*side+(74 >> level))*4+1], id).toBeGreaterThan(150);
    }
    for (const step of new Set([rig.rest, ...rig.walk])) {
      const soles = rig.legRows.map((row, j) => {
        const [x,y] = rig.hips[j];
        expect(opaque(x, y) && opaque(side+x, y), id + ' body socket ' + j).toBe(true);
        expect(opaque(step*lw+x-ox, row+y-oy)).toBe(true);
        for (let v = lh-1; v >= 0; v--) for (let u = 0; u < lw; u++)
          if (opaque(step*lw+u, row+v)) return v+oy;
        throw Error(id + ' empty foot');
      });
      expect(Math.max(...soles)).toBe(rig.pivot[1]-1);
    }
  }
  const smoke = gull.smoke, d = 2 ** level;
  const file = await sharp(`public/assets/birds/l${level}/b103-smoghul-smoke.png`).metadata();
  expect([file.width, file.height]).toEqual([smoke.frames*smoke.size[0]/d, smoke.size[1]/d]);
});

it('anchors the plume to the flying torso and keeps the shadow on the ground', () => {
  const drawImage = vi.fn();
  const g = { drawImage, save: vi.fn(), restore: vi.fn(), globalAlpha: 1 } as unknown as CanvasRenderingContext2D;
  const img = () => ({ naturalWidth: 480 }) as HTMLImageElement;
  const art = { albedo: img(), level: 0 as const, shadow: img(), smoke: img() };
  drawBirdRig(g, art, 4, 0, 30, 900);
  expect(drawImage.mock.calls.map(c => c[0])).toEqual([art.shadow, art.smoke, art.albedo]);
  expect(drawImage.mock.calls.map(c => c[6])).toEqual([-81, -96, -111]);
  expect(drawImage.mock.calls[1][1]).toBe(44);
});
