import { BANK_SOIL, BANK_W, BED_TOP, bedAt, bedTile, LAKE_ART, type LakeThing } from '../domain/penLake';
import { type Chunk, generateChunk, randomStream } from '../domain/penWorld';
import { anyCanvas, anyPicture } from './anyCanvas';

// The water's bed, banks and what lies on the bottom, each region from its own atlas (public/assets/lakebank, scripts/build-lakebanks.mjs).
type Brush = CanvasRenderingContext2D;
/** the atlases by region (one that cannot be had is left out: that water is then drawn plainly) */
export type LakeArt = Partial<Record<number, HTMLCanvasElement>>;
export async function loadLakes(): Promise<LakeArt> {
  const art: LakeArt = {};
  await Promise.all(Object.keys(LAKE_ART).map(async (r) => {
    try {
      const { picture, w, h } = await anyPicture(`/assets/lakebank/r${r.padStart(2, '0')}.png`), cv = anyCanvas(w, h);
      cv.getContext('2d')!.drawImage(picture, 0, 0);
      art[+r] = cv;
    } catch { /* (as above) */ }
  }));
  return art;
}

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
export function lakeBed(g: Brush, lakes: LakeArt, c: Chunk) {
  const art = lakes[c.region]!, { rects } = LAKE_ART[c.region], under = ragged(c.seed ^ 0x3b, 256, 5);
  for (let x = 0; x < 256; x++) {
    const { tile, col } = bedAt(c, x), [sx, sy] = rects['bed_' + tile];
    g.drawImage(art, sx + col, sy, 1, 32 - under[x], x, BED_TOP, 1, 32 - under[x]);
  }
  // Where one region's bed gives way to the next, the two interlock.
  const before = generateChunk(c.id - 1), old = lakes[before.region];
  if (before.region === c.region || !before.water || !old) return;
  const [sx, sy] = LAKE_ART[before.region].rects['bed_' + bedTile(0)], reach = ragged(c.seed ^ 0x2f, 32, 13);
  for (let y = 0; y < 32 - under[0]; y++) if (reach[y]) g.drawImage(old, sx, sy + y, reach[y], 1, 0, BED_TOP + y, reach[y], 1);
}

/** One end of the water: `soil` paints the land's own soil, which runs in behind a wall of stones; roots hang from the turf over it. */
export function lakeBank(g: Brush, lakes: LakeArt, c: Chunk, left: boolean, soil: () => void) {
  const art = lakes[c.region]!, { rects } = LAKE_ART[c.region];
  const r = randomStream(c.seed ^ (left ? 0x51 : 0x52)), side = left ? 'left_' : 'right_';
  const X = (x: number, w: number) => left ? x : 256 - x - w;   // (measured from the end of the water)
  // The land's layers meet the water's own along a slope, not a straight cut.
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
  const piece = (name: string, y: number) => { const [sx, sy, w, h] = rects[name]; k.drawImage(art, sx, sy, w, h, 0, y, w, h); };
  for (let y = BED_TOP - 48, i = 0; y > -48; y -= 48, i++) piece(side + 'bank_' + (first + i) % 4, y);
  k.clearRect(0, BED_TOP, BANK_W, 32);
  piece(side + 'foot', BED_TOP);
  const edge = ragged(c.seed ^ 0x99, wall.height, 7), under = ragged(c.seed ^ 0xa1, BANK_W, 6);
  edge.slice(0, wall.height).forEach((n, y) => k.clearRect(left ? 0 : BANK_W - n, y, n, 1));
  for (let x = 0; x < BANK_W; x++) k.clearRect(x, wall.height - under[x], 1, under[x]);
  g.drawImage(wall, X(BANK_SOIL, BANK_W), 0);
  // (no turf hangs over the fjords' bare rock)
  if (c.region !== 14) lakeThing(g, lakes, c, { art: ['roots_fine', 'roots_thick', 'roots_fork', 'roots_long'][Math.floor(r() * 4)], x: left ? BANK_SOIL + 19 : 256 - BANK_SOIL - 19, y: 0 });
}

export function lakeThing(g: Brush, lakes: LakeArt, c: Chunk, t: LakeThing) {
  const [sx, sy, w, h, px, py] = LAKE_ART[c.region].rects[t.art];
  g.drawImage(lakes[c.region]!, sx, sy, w, h, t.x - px, t.y - py, w, h);
}
