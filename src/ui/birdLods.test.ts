import { expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { BIRDS } from '../domain/birds';
import rigs from '../domain/birdLods.json';
import { birdLevel, drawBirdRig, hasBirdArt, walkPhase } from './birdLods';

it.each([0, 1, 2] as const)('L%d has aligned surfaces, fixed eyes and planted feet', async level => {
  const rig = rigs[level], [side] = rig.body;
  const [ox, oy] = rig.legOrigin, [lw, lh] = rig.leg;
  expect(BIRDS.filter(b => b.group === 'garden').every(b => hasBirdArt(b.id))).toBe(true);
  expect(hasBirdArt('unknown')).toBe(false);
  const [w, h] = rig.atlas;
  for (const id of rig.ids) {
    const [albedo, normal, height, orm, shadow] = await Promise.all(rig.maps.map(async key => {
      const { data, info } = await sharp('public/assets/birds/l' + level + '/' + id + '-' + key + '.png').raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height, info.channels]).toEqual([w, h, 4]);
      return data;
    }));
    for (let i = 0; i < albedo.length; i += 4) {
      const a = albedo[i + 3];
      if (![0, 255].includes(a) || [normal, height, orm].some(layer => layer[i + 3] !== a)) throw Error(id + ' alpha at ' + i);
      if (a && (!height[i] || normal[i + 2] <= 128 || orm[i + 2])) throw Error(id + ' material at ' + i);
      if (!a && (albedo[i] || albedo[i + 1] || albedo[i + 2])) throw Error(id + ' matte');
    }
    const ink = (x: number, y: number, map = albedo) => map[(y * w + x) * 4 + 3] === 255;
    for (let k = 0; k < 5; k++) {
      const points = Array.from({ length: side }, (_, x) => x + k * side);
      expect(points.some(x => ink(x, 0) || ink(x, side - 1)), id).toBe(false);
      expect(points.some(x => ink(x, rig.pivot[1], shadow) || ink(x, rig.pivot[1] - 1 + Math.round(40 / 2 ** level * .15), shadow)), id).toBe(true);
      if (k < 2) {
        // No embedded toes below the hips, even in the peck pose.
        for (let y = 72 >> level; y < rig.pivot[1]; y++) expect(points.slice(40 >> level, 61 >> level).some(x => ink(x, y)), id).toBe(false);
      } else {
        // The eye and forehead do not shift between the three wing poses.
        for (let y = 43 >> level; y <= (46 >> level); y++) for (let x = 70 >> level; x <= (73 >> level); x++) {
          const p = (y * w + x + k * side) * 4, q = (y * w + x + 2 * side) * 4;
          expect(albedo.readUInt32LE(p), id).toBe(albedo.readUInt32LE(q));
        }
      }
    }
    for (const step of [0, ...rig.walk]) {
      const soles = rig.legRows.map((row, j) => {
        const [x, y] = rig.hips[j];
        expect(ink(x, y) && ink(x + side, y), id + ' socket').toBe(true);
        expect(ink(step * lw + x - ox, row + y - oy), id + ' hip').toBe(true);
        for (let y = lh - 1; y >= 0; y--) for (let x = 0; x < lw; x++) if (ink(step * lw + x, row + y)) return y + oy;
        throw Error('Empty leg ' + id);
      });
      expect(Math.max(...soles)).toBe(rig.pivot[1] - 1);
    }
  }
});

it('advances one cycle per stride and never draws legs or lifts the shadow in flight', () => {
  for (const level of [0, 1, 2] as const) {
    const rig = rigs[level];
    expect(Array.from({ length: 9 }, (_, i) => walkPhase(i * rig.stride / 8, level))).toEqual([...rig.walk, 1]);
  }
  const drawImage = vi.fn(), g = { drawImage, save: vi.fn(), restore: vi.fn(), globalAlpha: 1 } as unknown as CanvasRenderingContext2D;
  const art = { level: 0 as const, shadow: { naturalWidth: 480 } as HTMLImageElement, albedo: {} as HTMLImageElement };
  drawBirdRig(g, art, 0, 4);
  expect(drawImage.mock.calls.slice(3).map(c => c.slice(1, 3))).toEqual([[160, 96], [160, 116], [0, 0]]);
  drawImage.mockClear();
  drawBirdRig(g, art, 4, 0, 23);
  expect(drawImage.mock.calls.map(c => c[6])).toEqual([-81, -104]);
});

it('uses the matching leg keys and pivot at each Faunarite zoom', () => {
  expect([4, 2, 1].map(birdLevel)).toEqual([0, 1, 2]);
  for (const zoom of [1, 2, 4]) {
    const level = birdLevel(zoom), rig = rigs[level];
    const drawImage = vi.fn(), g = { drawImage, save: vi.fn(), restore: vi.fn(), globalAlpha: 1 } as unknown as CanvasRenderingContext2D;
    const art = { level, albedo: {} as HTMLImageElement };
    for (let tick = 0; tick < 8; tick++) {
      const key = walkPhase(.75 * tick * zoom, level);
      expect(key).toBe(level === 2 ? Math.floor(tick / 2) + 1 : tick + 1);
      drawBirdRig(g, art, 0, key);
      expect(drawImage.mock.calls.slice(-3).map(row => row.slice(1, 3))).toEqual([
        [key * rig.leg[0], rig.legRows[0]], [key * rig.leg[0], rig.legRows[1]], [0, 0],
      ]);
      expect(drawImage.mock.calls.slice(-1)[0]?.slice(5, 7)).toEqual([-rig.pivot[0], -rig.pivot[1]]);
    }
  }
});
