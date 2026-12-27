import { biomeUrl, loadBiomes, subsurface, type BiomePage } from '../domain/biomeAtlas';
import { bedY } from '../domain/penLake';
import type { Chunk } from '../domain/penWorld';
import { anyPicture } from './anyCanvas';

type SoilSheet = { page: BiomePage; image: CanvasImageSource };
// Each realm decodes only regions it paints. Even a complete circuit is
// bounded by 16 small colour sheets, without the full source atlases.
const pending = new Map<number, Promise<SoilSheet | undefined>>();
export function soilSheet(region: number) {
  let request = pending.get(region);
  if (!request) {
    request = loadBiomes().then(async pages => {
      const page = pages[region];
      return { page, image: (await anyPicture(biomeUrl(page))).picture };
    }).catch(() => { pending.delete(region); return undefined; });
    pending.set(region, request);
  }
  return request;
}

export function soilDetails(g: CanvasRenderingContext2D, c: Chunk, sheet: SoilSheet, aquatic: boolean) {
  g.save();
  for (const { frame, x, y, flip } of subsurface(sheet.page, c.id, c.water, at => bedY(c, at))) {
    if (aquatic !== (c.water && y < 150)) continue;
    const [, , w, h] = frame.rect;
    g.globalAlpha = aquatic ? .85 : y < 0 ? .86 : .68;
    if (flip) { g.save(); g.translate(x + w, y); g.scale(-1, 1); }
    g.drawImage(sheet.image, ...frame.rect, flip ? 0 : x, flip ? 0 : y, w, h);
    if (flip) g.restore();
  }
  g.restore();
}
export type { SoilSheet };
