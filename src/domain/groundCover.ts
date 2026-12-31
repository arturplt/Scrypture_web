import { terraceLakeShoreAt } from './terrace';
import { canonTile } from './cube';
import { GRASS, SAND, hash01, type BiomeId, type Terrain, type World } from './worldgen';

// Order matches the streamed pages in flight-biomes.json.
export const coverNames = ['meadow', 'forest', 'wetland', 'desert', 'shore', 'highland', 'snow'] as const;
export function coverBiome(b: BiomeId, t: Terrain, layer: number) {
  if (layer >= 60) return 6;
  if (layer >= 19) return 5;
  if (b === 'desert') return 3;
  if (t === SAND || b === 'ocean') return 4;
  if (b === 'lake' || b === 'wetland') return 2;
  return b === 'forest' ? 1 : 0;
}

// One transferable word per occupied tile. Lowest byte is the local tile,
// then page (3), variant (3), jitter (8), priority (8), previous LOD (2).
export function scatterCover(out: number[], world: World, x: number, y: number, tile: number, layer: number) {
  if (layer < 0) return;
  const [u, v] = world.size ? canonTile(x, y) : [x, y];
  const roll = hash01(u, v, world.seed, 730);
  if (roll >= 0.36) return;
  const t = world.terrainAt(x, y);
  if ((t !== GRASS && t !== SAND) || world.ledgeOf(x, y)) return;
  const biome = world.biomeOf(x, y).id;
  const page = world.field && biome === 'desert' && terraceLakeShoreAt(x + 0.5, y + 0.5, world.seed) ? 2 : coverBiome(biome, t, layer);
  // Patches share a rock/plant bias, but every tile has its own size and offset.
  const patch = hash01(u >> 2, v >> 2, world.seed, 731);
  if (roll > (page >= 5 ? 0.28 : 0.13) + patch * 0.12) return;
  const rock = hash01(u, v, world.seed, 732) < (page >= 5 ? 0.65 : 0.14) + patch * 0.38;
  const variant = (rock ? 0 : 3) + Math.floor(hash01(u, v, world.seed, 733) * 3);
  const bits = Math.floor(hash01(u, v, world.seed, 734) * 65536);
  out.push(tile | page << 8 | variant << 11 | bits << 14);
}

/** Where in its tile a placement stands (0.2 to 0.8 both ways). */
export const coverX = (word: number) => (word & 15) + 0.2 + ((word >>> 14) & 15) * 0.04;
export const coverY = (word: number) => ((word >>> 4) & 15) + 0.2 + ((word >>> 18) & 15) * 0.04;
/** The ground's height under each placement of a chunk (tiles), worked out with the chunk. */
export function coverHeights(world: World, cx: number, cy: number, cover: ArrayLike<number>): Float32Array {
  const out = new Float32Array(cover.length);
  for (let i = 0; i < out.length; i++) out[i] = world.heightAt(cx * 16 + coverX(cover[i]), cy * 16 + coverY(cover[i]));
  return out;
}
