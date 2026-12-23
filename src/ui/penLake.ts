import { BANK_SOIL, BANK_W, BED_TOP, BED_W, bedTile, type LakeThing, lakeX } from '../domain/penLake';
import { type Chunk, randomStream } from '../domain/penWorld';
import { anyCanvas, anyPicture } from './anyCanvas';

// The lake's bed, banks and what lies on the bottom, from the Lakebank pack (public/assets/lakebank/atlas.png).
type Brush = CanvasRenderingContext2D;
export type LakeArt = HTMLCanvasElement;
/** x, y, width, height and the pivot of every picture (the pack's manifest.json) */
export const LAKE_RECTS: Record<string, readonly [number, number, number, number, number, number]> = {
  moss_boulders: [2, 2, 34, 24, 17, 23],
  shale_stack: [54, 2, 32, 18, 16, 17],
  stone_arch: [106, 2, 31, 22, 15, 21],
  cobbles: [158, 2, 25, 14, 12, 13],
  forked_log: [210, 2, 38, 27, 19, 26],
  stump: [262, 2, 34, 28, 17, 27],
  branch: [2, 54, 37, 27, 18, 26],
  hollow_log: [54, 54, 32, 19, 16, 18],
  ribbon_grass: [106, 54, 21, 26, 10, 25],
  hornwort: [158, 54, 22, 26, 11, 25],
  red_pondweed: [210, 54, 19, 13, 9, 12],
  tuft: [262, 54, 15, 13, 7, 12],
  roots_fine: [2, 106, 26, 22, 13, 0],
  roots_large: [54, 106, 25, 25, 12, 0],
  roots_split: [106, 106, 25, 24, 12, 0],
  roots_dense: [158, 106, 26, 18, 13, 0],
  bed_0: [210, 106, 48, 32, 0, 7],
  bed_1: [262, 106, 48, 32, 0, 7],
  bed_2: [2, 158, 48, 32, 0, 7],
  bed_3: [54, 158, 48, 32, 0, 7],
  bed_4: [106, 158, 48, 32, 0, 7],
  bed_5: [158, 158, 48, 32, 0, 7],
  right_bank_0: [210, 158, 32, 48, 11, 0],
  left_bank_0: [262, 158, 32, 48, 20, 0],
  right_bank_1: [2, 210, 32, 48, 11, 0],
  left_bank_1: [54, 210, 32, 48, 20, 0],
  right_bank_2: [106, 210, 32, 48, 11, 0],
  left_bank_2: [158, 210, 32, 48, 20, 0],
  right_bank_3: [210, 210, 32, 48, 11, 0],
  left_bank_3: [262, 210, 32, 48, 20, 0],
  right_foot: [2, 262, 32, 32, 11, 7],
  left_foot: [54, 262, 32, 32, 20, 7],
};
let loading: Promise<LakeArt | undefined> | undefined;
/** (undefined when it cannot be had: the lake is then drawn plainly) */
export const loadLake = () => loading ??= anyPicture('/assets/lakebank/atlas.png').then(({ picture, w, h }) => {
  const cv = anyCanvas(w, h);
  cv.getContext('2d')!.drawImage(picture, 0, 0);
  return cv;
}).catch(() => { loading = undefined; return undefined; });

const put = (g: Brush, art: LakeArt, name: string, x: number, y: number) => {
  const [sx, sy, w, h, px, py] = LAKE_RECTS[name];
  g.drawImage(art, sx, sy, w, h, x - px, y - py, w, h);
};
/** a line that wanders in steps a few pixels long, like the edge of broken stone: 0..n */
function ragged(seed: number, length: number, n: number) {
  const r = randomStream(seed), out: number[] = [];
  while (out.length < length) {
    const v = Math.floor(r() * (n + 1));
    for (let k = 3 + Math.floor(r() * 5); k > 0; k--) out.push(v);
  }
  return out;
}

/** The bed, from one end of the chunk to the other. Its stony underside ends raggedly in the soil. */
export function lakeBed(g: Brush, art: LakeArt, c: Chunk) {
  const from = lakeX(c), under = ragged(c.seed ^ 0x3b, 256, 5);
  for (let x = 0; x < 256; x++) {
    const at = from + x, k = Math.floor(at / BED_W), [sx, sy] = LAKE_RECTS['bed_' + bedTile(k)];
    g.drawImage(art, sx + at - k * BED_W, sy, 1, 32 - under[x], x, BED_TOP, 1, 32 - under[x]);
  }
}

/** One end of the lake: `soil` paints the land's own soil, which runs in behind a wall of stones; roots hang from the turf over it. */
export function lakeBank(g: Brush, art: LakeArt, c: Chunk, left: boolean, soil: () => void) {
  const r = randomStream(c.seed ^ (left ? 0x51 : 0x52)), side = left ? 'left_' : 'right_';
  const X = (x: number, w: number) => left ? x : 256 - x - w;   // (measured from the end of the lake)
  // The land's layers meet the lake's own along a slope, not a straight cut.
  const slope = ragged(c.seed ^ 0x77, 768, 5);
  g.save();
  g.beginPath();
  for (let y = 0; y < 768; y++) {
    const w = y < BED_TOP + 14 ? BANK_SOIL + 14 : Math.round((BANK_SOIL + 14) * Math.max(0, 1 - (y - BED_TOP - 14) / 190)) + (y < 320 ? slope[y] : 0);
    if (w > 0) g.rect(X(0, w), y, w, 1);
  }
  g.clip();
  soil();
  g.restore();
  // The stones: whole towards the water, broken towards the soil.
  const wall = anyCanvas(BANK_W, BED_TOP + 32), k = wall.getContext('2d')!, first = Math.floor(r() * 4);
  const piece = (name: string, y: number) => { const [sx, sy, w, h] = LAKE_RECTS[name]; k.drawImage(art, sx, sy, w, h, 0, y, w, h); };
  for (let y = BED_TOP - 48, i = 0; y > -48; y -= 48, i++) piece(side + 'bank_' + (first + i) % 4, y);
  k.clearRect(0, BED_TOP, BANK_W, 32);
  piece(side + 'foot', BED_TOP);
  const edge = ragged(c.seed ^ 0x99, wall.height, 7), under = ragged(c.seed ^ 0xa1, BANK_W, 6);
  edge.slice(0, wall.height).forEach((n, y) => k.clearRect(left ? 0 : BANK_W - n, y, n, 1));
  for (let x = 0; x < BANK_W; x++) k.clearRect(x, wall.height - under[x], 1, under[x]);
  g.drawImage(wall, X(BANK_SOIL, BANK_W), 0);
  const roots = ['roots_fine', 'roots_large', 'roots_split', 'roots_dense'], n = Math.floor(r() * 4);
  put(g, art, roots[n], left ? BANK_SOIL + 19 : 256 - BANK_SOIL - 19, 0);
}

export const lakeThing = (g: Brush, art: LakeArt, t: LakeThing) => put(g, art, t.art, t.x, t.y);
