import rigs from '../domain/birdLods.json';
import field from '../domain/fieldBirds.json';
import gull from '../domain/smoghul.json';

export type BirdLevel = 0 | 1 | 2;
export const birdLevel = (zoom: number): BirdLevel => zoom >= 4 ? 0 : zoom >= 2 ? 1 : 2;
const fieldIds = new Set(field.ids);
export const hasBirdArt = (id: string) => fieldIds.has(id) || rigs[0].ids.includes(id) || gull.ids.includes(id);

export interface BirdArt {
  level: BirdLevel;
  albedo: HTMLImageElement;
  shadow?: HTMLImageElement;
  smoke?: HTMLImageElement;
  field?: boolean;
}
const cache = new Map<string, BirdArt>();

/** Flocks only need colour. Load the shadow lazily if the same bird later lands. */
export function birdArt(id: string, level: BirdLevel, grounded = true): BirdArt | undefined {
  if (!hasBirdArt(id)) return;
  const key = 'l' + level + '/' + id;
  const load = (map: string) => {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/birds/${key}-${map}.png`;
    return img;
  };
  let art = cache.get(key);
  if (!art) {
    art = { level, field: fieldIds.has(id), albedo: load('albedo') };
    cache.set(key, art);
  }
  if (grounded && !art.shadow) art.shadow = load('shadow');
  if (grounded && id === gull.ids[2] && !art.smoke) art.smoke = load('smoke');
  return art;
}

/** Distance is in the selected rig's native pixels. All three share the same phase clock. */
export function walkPhase(distance: number, level: BirdLevel) {
  const rig = rigs[level];
  return rig.walk[Math.floor(Math.abs(distance) * rig.walk.length / rig.stride) % rig.walk.length];
}

/** The origin is at the feet. Only the colour pass moves with altitude. */
export function drawBirdRig(g: CanvasRenderingContext2D, art: BirdArt, pose: number, step: number, lift = 0, ms = 0) {
  const rig = art.field ? field.levels[art.level] : rigs[art.level];
  const [w, h] = rig.body, [lw, lh] = rig.leg;
  const left = -rig.pivot[0], top = -rig.pivot[1];
  function paint(img: HTMLImageElement, y: number) {
    if (pose < 2) for (const row of rig.legRows) {
      g.drawImage(img, step * lw, row, lw, lh, left + rig.legOrigin[0], y + rig.legOrigin[1], lw, lh);
    }
    g.drawImage(img, pose * w, 0, w, h, left, y, w, h);
  }
  g.save();
  g.imageSmoothingEnabled = false;
  const alpha = g.globalAlpha;
  if (art.shadow?.naturalWidth) {
    g.globalAlpha *= pose < 2 ? .32 : .16;
    paint(art.shadow, top);
    g.globalAlpha = alpha;
  }
  const y = top - Math.round(lift);
  if (art.smoke?.naturalWidth) {
    const s = gull.smoke, d = 2 ** art.level;
    const sw = s.size[0] / d, sh = s.size[1] / d, [vx, vy] = s.vents[Math.min(2, pose)];
    const frame = Math.floor(ms / s.frameMs) % s.frames;
    g.drawImage(art.smoke, frame * sw, 0, sw, sh,
      left + Math.floor(vx / d) - sw + 1, y + Math.floor(vy / d) - 12 / d, sw, sh);
  }
  paint(art.albedo, y);
  g.restore();
}
