import { LAND_TILE, RANGES_TILE, REGION_PW, VALE_PX_PER_PW, VALLEY_PW } from './valley';

export const sceneLayers = ['distant', 'far', 'floor', 'underground'] as const;
export type SceneLayer = typeof sceneLayers[number];
export interface BiomeFrame {
  id: string; lod: number; rect: [number, number, number, number]; pivot: [number, number]; normal: boolean;
}
export interface BiomePage extends Record<SceneLayer, BiomeFrame[]> {
  id: string; name: string; width: number; height: number; ground: number; skyline: number[];
}
export const biomeUrl = (page: BiomePage, normal = false) => '/assets/biomes/' + page.id + (normal ? '-n.png' : '.png');
let loading: Promise<BiomePage[]> | undefined;
export function loadBiomes() {
  return loading ??= fetch('/assets/biomes/manifest.json').then(async response => {
    if (!response.ok) throw Error('Biome index unavailable');
    const { pages } = await response.json() as { pages: BiomePage[] };
    return pages;
  }).catch(error => { loading = undefined; throw error; });
}

// Stable positions in each plane's own pixel grid. The art never consumes the
// random stream used to decide animal homes, entrances or excavation routes.
function stream(seed: number) {
  let s = Math.imul(seed + 29, 0x9e3779b1);
  return (n: number) => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return Math.floor((s >>> 0) / 4294967296 * n);
  };
}
export const wrapped = (n: number) => (n % VALLEY_PW + VALLEY_PW) % VALLEY_PW;
export interface Instance { frame: BiomeFrame; x: number; y: number; flip: boolean }
const clamp = (v: number, w: number, span = VALE_PX_PER_PW) => Math.max(0, Math.min(span - w, v));
const planes = new WeakMap<BiomePage, Partial<Record<'distant' | 'far', Instance[]>>>();
export function scenery(page: BiomePage, layer: 'distant' | 'far') {
  let cached = planes.get(page);
  if (!cached) planes.set(page, cached = {});
  const ready = cached[layer];
  if (ready) return ready;
  const index = Number(page.id.slice(1)), far = layer === 'far', sea = index === 0 || index === 15;
  const roll = stream(index + (far ? 117 : 31)), frames = page[layer], span = far ? LAND_TILE : RANGES_TILE;
  const count = far ? (sea ? 6 : 13) : (sea ? 3 : 6);
  const result: Instance[] = [];
  for (let i = 0; i < count; i++) {
    const frame = frames[i % frames.length], [, , w, h] = frame.rect;
    const x = clamp(Math.floor((i + .25 + roll(50) / 100) * span / count - w / 2), w, span);
    // Ridges lie behind the original silhouette. Bury the base across
    // the full width of a slope, including in the open-sea horizon.
    const ridge = far ? 0 : Math.max(...page.skyline.slice(x >> 2, ((x + w - 1) >> 2) + 1));
    const foot = far ? page.ground + 3 + roll(7) : ridge + 3 + roll(5);
    result.push({ frame, x, y: Math.max(0, foot - h), flip: !!roll(2) });
  }
  return cached[layer] = result.sort((a,b) => a.y + a.frame.rect[3] - b.y - b.frame.rect[3]);
}

// Only the far verge and near edge. Keep the road, pier and doorways open.
export function floorDetails(page: BiomePage, chunk: number, row: number): Instance[] {
  if (row !== 0 && row !== 3) return [];
  const n = wrapped(chunk), sea = n < REGION_PW || n >= VALLEY_PW - REGION_PW;
  const roll = stream(n * 41 + row + 903), frames = page.floor;
  const result: Instance[] = [];
  const count = sea ? 2 : row === 0 ? 9 : 5;
  for (let i = 0; i < count; i++) {
    const frame = frames[((n % REGION_PW) * (sea ? 2 : 3) + i + row) % frames.length];
    const [, , w, h] = frame.rect;
    const x = clamp(Math.floor((i + .5) * 256 / count) + roll(35) - 17 - (w >> 1), w);
    if (row === 3 && (sea || (n % 2 === 0 && x < 104 && x + w > 52))) continue;
    result.push({ frame, x, y: 1 - h - roll(6), flip: !!roll(2) });
  }
  return result.sort((a,b) => a.y + a.frame.rect[3] - b.y - b.frame.rect[3]);
}

export function subsurface(page: BiomePage, chunk: number, water: boolean, bed: (x: number) => number): Instance[] {
  const n = wrapped(chunk), roll = stream(n + 4093);
  const result: Instance[] = [];
  // Upper roots or aquatic plants follow the lip. Deeper mineral pockets
  // occur in patches, at different depths in neighbouring chunks.
  for (let i = 0; i < 3; i++) {
    const frame = page.underground[(n + i) % 4], [, , w, h] = frame.rect;
    const x = clamp(22 + i * 79 + roll(42) - (w >> 1), w);
    result.push({ frame, x, y: water ? bed(x + (w >> 1)) - h + 3 : -roll(4), flip: !!roll(2) });
  }
  const minerals = page.underground.slice(4);
  for (let i = 0; i < 6; i++) {
    const frame = minerals[(n + i) % minerals.length], [, , w] = frame.rect;
    const x = clamp(roll(256) - (w >> 1), w);
    const y = water ? 165 + 91 * i + roll(77) : 36 + i * 116 + roll(88);
    result.push({ frame, x, y, flip: !!roll(2) });
  }
  return result;
}
