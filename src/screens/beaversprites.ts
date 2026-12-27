import sheet from '../assets/pen/colony.png';
import { stageOf, type Beaver } from '../domain/beavers';

// `npm run bobr:colony` (the 3D Bóbr, scripts/bobr-colony.mts) exports one rest pose followed by eight steps per row.
export const BEAVER_W = 50, BEAVER_H = 44;
export const BEAVER_ASPECT = BEAVER_H / BEAVER_W;
export const WALK_FRAMES = 8;
const columns = WALK_FRAMES + 1;
export const BEAVER_MALE_IDLE = 0, BEAVER_FEMALE_IDLE = columns, BEAVER_BABY_IDLE = 2 * columns, BEAVER_YOUNG_IDLE = 3 * columns;

export function beaverLook(b: Pick<Beaver, 'sex' | 'age' | 'moving' | 'phase'>) {
  const stage = stageOf(b.age);
  const idle = stage === 'baby' ? BEAVER_BABY_IDLE : stage === 'young' ? BEAVER_YOUNG_IDLE : b.sex === 'f' ? BEAVER_FEMALE_IDLE : BEAVER_MALE_IDLE;
  const size = stage === 'baby' ? 0.5 : stage === 'young' ? 0.75 : 1;
  const step = b.moving ? 1 + Math.floor(b.phase * 10) % WALK_FRAMES : 0;
  return { cell: idle + step, size, hops: false };
}

export const beaverSprites: HTMLCanvasElement[] = [];
let loading: Promise<void> | undefined;

export function loadBeaverSprites(): Promise<void> {
  if (loading) return loading;
  const img = new Image();
  img.src = sheet;
  loading = img.decode().then(() => {
    const cells = Array.from({length: 4 * columns}, (_, i) => {
      const c = document.createElement('canvas');
      c.width = BEAVER_W; c.height = BEAVER_H;
      const g = c.getContext('2d');
      if (!g) throw Error('No canvas for colony atlas');
      g.drawImage(img, (i % columns) * BEAVER_W, Math.floor(i / columns) * BEAVER_H, BEAVER_W, BEAVER_H, 0, 0, BEAVER_W, BEAVER_H);
      return c;
    });
    beaverSprites.push(...cells);
  }).catch(() => { loading = undefined; });
  return loading;
}
