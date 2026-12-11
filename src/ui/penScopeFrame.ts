/** The binoculars' viewfinder sprite (a figure-eight frame) and its inside: the inside is found from the sprite itself, by filling in from the outside, so it follows whatever shape is drawn. */
export const FRAME_W = 181, FRAME_H = 135;
export interface Hole { canvas: HTMLCanvasElement; mask: Uint8Array; /** the frame's own drawn pixels */ ink: Uint8Array; w: number; h: number; /** the smallest box round the inside, in sprite pixels */ box: { x: number; y: number; w: number; h: number } }

const frameImg = typeof Image === 'function' ? new Image() : null;
const iconImg = typeof Image === 'function' ? new Image() : null;
if (frameImg) frameImg.src = '/assets/binoculars/frame.png';
if (iconImg) iconImg.src = '/assets/binoculars/icon.png';
let hole: Hole | null = null;

export const frameSprite = (): HTMLImageElement | null => (frameImg && frameImg.complete && frameImg.naturalWidth ? frameImg : null);
export const iconSprite = (): HTMLImageElement | null => (iconImg && iconImg.complete && iconImg.naturalWidth ? iconImg : null);

/** the inside of the frame, once the sprite has loaded (null before, and where there is no page to read pixels on) */
export function frameHole(): Hole | null {
  if (hole) return hole;
  const img = frameSprite();
  if (!img || typeof document === 'undefined') return null;
  try {
    const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    const cg = c.getContext('2d', { willReadFrequently: true }); if (!cg) return null;
    cg.drawImage(img, 0, 0);
    const px = cg.getImageData(0, 0, w, h).data, out = cg.createImageData(w, h), outside = new Uint8Array(w * h), mask = new Uint8Array(w * h), ink = new Uint8Array(w * h), stack: number[] = [];
    const push = (x: number, y: number) => { const i = y * w + x; if (px[i * 4 + 3] < 128 && !outside[i]) { outside[i] = 1; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (stack.length) { const i = stack.pop()!, x = i % w, y = (i / w) | 0; if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1); }
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] >= 128) ink[i] = 1;
    for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] < 128 && !outside[i]) { out.data[i * 4 + 3] = 255; mask[i] = 1; const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    cg.putImageData(out, 0, 0);
    hole = { canvas: c, mask, ink, w, h, box: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
    return hole;
  } catch { return null; }
}

/** is this point (sprite pixels from the frame's top left) inside the frame's opening */
export const inHole = (hl: Hole, x: number, y: number) => { const ix = Math.floor(x), iy = Math.floor(y); return ix >= 0 && iy >= 0 && ix < hl.w && iy < hl.h && hl.mask[iy * hl.w + ix] === 1; };

/** is this point on the frame's drawn rim */
export const onRim = (hl: Hole, x: number, y: number) => { const ix = Math.floor(x), iy = Math.floor(y); return ix >= 0 && iy >= 0 && ix < hl.w && iy < hl.h && hl.ink[iy * hl.w + ix] === 1; };
