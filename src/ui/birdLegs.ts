import { birdGaits, legRows } from '../domain/birdGaits';

const CELL = 16;
const colours = {
  slate: ['#241f2c', '#494049'], rose: ['#713e48', '#bc7772'], amber: ['#874525', '#d58836'],
  red: ['#842e20', '#cd5228'], gold: ['#865128', '#dba341'],
};

// One native-pixel atlas for the Pen and binoculars. Each row stores both
// legs, far first, so no masking, tinting or path drawing happens per tick.
let atlas: HTMLCanvasElement | undefined;
export function buildLegAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 8 * CELL;
  canvas.height = legRows.length * CELL;
  const g = canvas.getContext('2d')!;
  legRows.forEach(({ foot, size, colour, stride }, row) => {
    const floor = (row + 1) * CELL - 1;
    for (let i = 0; i < 8; i++) {
      const centre = i * CELL + 7;
      for (const side of [0, 1]) {
        const p = (i + 4 * side) % 8;
        const reach = Math.round(stride / 4 * [1, .5, 0, -.5, -1, -.75, 0, .75][p]);
        const lift = Math.round(Math.min(4, size / 3) * [0, 0, 0, 0, 0, .6, 1, .6][p]);
        const toe = centre + reach, bottom = floor - lift;
        const hip = centre + side * 2 - 1, top = floor - size;
        const knee = Math.round((hip + toe) / 2) - (lift ? 2 : 1);
        g.fillStyle = colours[colour][side];
        let last = hip;
        for (let y = top; y <= bottom; y++) {
          const t = 2 * (y - top) / (bottom - top);
          const x = Math.round(t < 1 ? hip + (knee - hip) * t : knee + (toe - knee) * (t - 1));
          // Keep diagonal shins connected at 1x, including the shortest raised leg.
          const start = last === x ? x : last + Math.sign(x - last);
          g.fillRect(Math.min(start, x), y, Math.abs(x - start) + 1, 1);
          last = x;
        }
        g.fillRect(toe - 1, bottom, 5, 1);
        if (foot === 'webbed') g.fillRect(toe, bottom - 1, 3, 1);
        if (foot === 'talon') {
          g.fillRect(toe, bottom - 1, 2, 1);
          g.fillStyle = '#302735';
          g.fillRect(toe + 3, bottom, 1, 1);
        }
      }
    }
  });
  return canvas;
}

export function drawWalkingBird(
  g: CanvasRenderingContext2D, img: CanvasImageSource, id: string, phase: number, w: number, ground: number,
) {
  const gait = birdGaits.get(id)!;
  const { x, length, tailEnd, groundOffset, row } = gait;
  const left = -w / 2, cut = ground + groundOffset - length;
  const bob = length > 4 && (phase % 4 === 1 || phase % 4 === 2) ? 1 : 0;
  const height = length + bob;
  atlas ??= buildLegAtlas();
  g.drawImage(atlas, phase * CELL, (row + 1) * CELL - height, CELL, height,
    left + x - 7, groundOffset - height, CELL, height);
  g.drawImage(img, 0, 0, w, cut, left, -ground - bob, w, cut);
  if (tailEnd) g.drawImage(img, 0, cut, tailEnd, length, left, cut - ground - bob, tailEnd, length);
}
