import { motionFrame, type Motion } from '../domain/rig/motions';
import { padOf, raster, type Pixels } from '../domain/rig/raster';
import { RIGS, solve, type Placed, type RigStage } from '../domain/rig/rig';
import tiles from '../assets/pen/tiles.json';
import hatchling from '../assets/pen/hatchling.png';
import baby from '../assets/pen/baby.png';
import young from '../assets/pen/young.png';
import adult from '../assets/pen/adult.png';
import ancient from '../assets/pen/ancient.png';
import type { PenLight } from './penLight';

const urls = { hatchling, baby, young, adult, ancient };
let current: { stage: RigStage; image: Promise<Pixels> } | undefined;

/** One decode/readback for the current stage, also shared by the run into a game. */
export function loadPenAtlas(stage: RigStage): Promise<Pixels> {
  if (current?.stage === stage) return current.image;
  const img = new Image();
  img.src = urls[stage];
  const image = img.decode().then(() => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) throw Error('No 2D canvas');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, c.width, c.height);
  });
  current = { stage, image };
  image.catch(() => { if (current?.image === image) current = undefined; });
  return image;
}

export function penSize(stage: RigStage) {
  const rig = RIGS[stage], pad = padOf(rig);
  return { width: rig.canvas[0] + 2 * pad, height: rig.canvas[1] + pad };
}

interface Part extends Pixels { angle: number; light?: PenLight; facing?: number }

/** Rotate the light into the part's frame. CSS mirrors the final canvas, so the light's
 * horizontal component also changes sign when he turns. Reuse all translated parts. */
function shade(dst: Part, atlas: Pixels, tile: number[], angle: number, facing: number, light: PenLight) {
  if (dst.angle === angle && dst.light === light && dst.facing === facing) return;
  dst.angle = angle; dst.light = light; dst.facing = facing;
  const [ox, oy, w, h] = tile, src = atlas.data, out = dst.data, stride = atlas.width * 4;
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const lx = light[0] * facing * c + light[1] * s, ly = light[1] * c - light[0] * facing * s;
  const lz = light[2], tint = light[3], dx = Math.round(lx * 3), dy = Math.round(ly * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (oy + y) * stride + 4 * (ox + x);
    if (!src[i + 3]) continue;
    const j = i + stride / 2, t = (y * w + x) * 4;
    const nx = (src[j] - 128) / 127, ny = (src[j + 1] - 128) / 127, height = src[j + 2];
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const dot = nx * lx + ny * ly + nz * lz;
    // A raised edge shadows its neighbour. Never let a tap cross a packed part boundary.
    const above = x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h ? src[j + dy * stride + 4 * dx + 2] : 0;
    const occlusion = Math.max(0, above - height - 24) / 480;
    const direct = Math.max(0, dot);
    const gain = Math.round(16 * (0.74 + 0.37 * direct + height / 1450 - occlusion)) / 16;
    const glint = dot > 0.95 ? 9 : 0;
    out[t] = src[i] * (gain + 0.12 * tint) + glint;
    out[t + 1] = src[i + 1] * gain + glint;
    out[t + 2] = src[i + 2] * (gain - 0.15 * tint) + glint + 6 * (1 - direct);
    out[t + 3] = 255;
  }
}

/** No frame URLs or scaled frame cache. Only the visible pose and each part's last lighting survive. */
export function penPainter(stage: RigStage, atlas: Pixels, target: Pixels) {
  const rig = RIGS[stage], rects: Record<string, number[]> = tiles[stage], parts: Record<string, Part> = {};
  let last: Placed[] = [], face = '', frame = -1, motion: Motion | undefined, facing = 0, light: PenLight | undefined;
  return (act: Motion, index: number, dir: number, sky: PenLight) => {
    if (motion === act && frame === index && facing === dir && sky === light) return false;
    const f = motionFrame(rig, act, index), placed = solve(rig, f.pose, f.view);
    motion = act; frame = index;
    if (sky === light && facing === dir && face === f.face && last.length === placed.length && placed.every((p, i) =>
      p.part === last[i].part && p.variant === last[i].variant && p.x === last[i].x && p.y === last[i].y && p.angle === last[i].angle)) return false;
    last = placed; light = sky; facing = dir; face = f.face;
    for (const { part, angle, variant } of placed) {
      const key = part.id + '@' + (variant ?? face);
      const name = rects[key] ? key : part.id;
      const tile = rects[name];
      if (!tile) throw Error('Missing Bóbr tile ' + name);
      const [, , width, height, left, top] = tile;
      const p = parts[name] ??= { width, height, left, top, angle, data: new Uint8ClampedArray(width * height * 4) };
      shade(p, atlas, tile, angle, dir, sky);
    }
    raster(rig, placed, parts, face, target);
    return true;
  };
}

export async function penCanvas(stage: RigStage, canvas: HTMLCanvasElement) {
  const atlas = await loadPenAtlas(stage), g = canvas.getContext('2d');
  if (!g) throw Error('No 2D canvas');
  const pixels = g.createImageData(canvas.width, canvas.height);
  const paint = penPainter(stage, atlas, pixels);
  return (motion: Motion, frame: number, dir: number, light: PenLight) => {
    if (paint(motion, frame, dir, light)) g.putImageData(pixels, 0, 0);
  };
}
