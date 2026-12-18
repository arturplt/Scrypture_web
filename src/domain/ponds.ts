import { VALE_REGION_COUNT } from './vale';
import { REGION_PW } from './valley';

/** How wide a region's pond is, in pen widths: the lakes and wetlands are wider, the desert's smaller. */
export const pondScale = (region: number) => (region === 8 || region === 7 ? 1.25 : region === 2 ? 0.78 : 1);

/** All three surfaces share world coordinates. Unwrapped tile indices also cover the ocean seam. */
export function visiblePonds(left: number, width: number, pixelsPerPen: number) {
  const ponds: { region: number; x: number; width: number; url: string }[] = [];
  if (!(pixelsPerPen > 0) || !Number.isFinite(pixelsPerPen) || width <= 0) return ponds;
  const span = REGION_PW * pixelsPerPen;
  for (let tile = Math.floor(left / span); tile <= Math.floor((left + width) / span); tile++) {
    const region = ((tile % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT;
    // Map travel arrives at the centre. Leave dry ground between pools and across regional boundaries.
    const mid = (tile + 0.5) * span;
    const w = Math.max(1, Math.round(pixelsPerPen * pondScale(region)));
    const x = Math.round(mid - w / 2) - left;
    if (x + w > 0 && x < width) ponds.push({ region, x, width: w, url: '/assets/ponds/r' + String(region).padStart(2, '0') + '.png' });
  }
  return ponds;
}
