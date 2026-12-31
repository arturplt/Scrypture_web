import type { TerraceMesh, TerraceFarMesh } from './terrace';
import { netToDir } from './cube';
import { gridTileBounds, tileCaps } from './facetiles';

// Shared by the worker and the fallback renderer. Layout is xyz, uv, rgba.
export const TERRAIN_STRIDE = 9;
export interface ChunkBuffers {
  vertices: Float32Array; water: Float32Array; idx: Uint32Array; widx: Uint32Array;
  zMin?: number; zMax?: number;
}

export function chunkBuffers(m: TerraceMesh, cx: number, cy: number, tiles: number): ChunkBuffers {
  const vertices = new Float32Array(m.pos.length * 3), water = new Float32Array(m.wpos.length * 3);
  let lo = Infinity, hi = -Infinity;
  const x0 = cx * tiles, y0 = cy * tiles;
  for (const wet of [false, true]) {
    const pos = wet ? m.wpos : m.pos, v = wet ? water : vertices;
    for (let i = 0, p = 0, o = 0; p < pos.length; i++, p += 3, o += TERRAIN_STRIDE) {
      const x = pos[p], y = pos[p + 1], z = pos[p + 2];
      lo = Math.min(lo, z); hi = Math.max(hi, z);
      v[o] = x; v[o + 1] = y; v[o + 2] = z;
      v[o + 3] = (x - x0) / tiles; v[o + 4] = (y - y0) / tiles;
      if (!wet) {
        v[o + 5] = m.nrm[p] * 0.5 + 0.5;
        v[o + 6] = m.nrm[p + 1] * 0.5 + 0.5;
        v[o + 7] = m.nrm[p + 2] * 0.5 + 0.5;
        v[o + 8] = m.sub[i] ? 0.55 - 0.02 * Math.min(m.sub[i], 5) : 1;
      } else if (m.wkind[i] >= 2) {
        // Vertical waterfall. Kind encodes the facing angle.
        const a = (m.wkind[i] - 2) / 250 * Math.PI * 2 - Math.PI;
        v[o + 5] = Math.cos(a) * 0.5 + 0.5; v[o + 6] = Math.sin(a) * 0.5 + 0.5;
        v[o + 7] = 0.5; v[o + 8] = 0.25;
      } else {
        v[o + 5] = v[o + 6] = 0.5; v[o + 8] = m.wkind[i] ? 0.5 : 1;
      }
    }
  }
  return { vertices, water, idx: m.idx, widx: m.widx, zMin: lo <= hi ? lo : undefined, zMax: lo <= hi ? hi : undefined };
}

export type FarSource = Pick<TerraceFarMesh, 'pos' | 'col' | 'aux'>;
export interface FarBuffers {
  vertices: Float32Array; heights: Float32Array; smooth: boolean; caps?: Float32Array; bounds?: Float32Array;
}
export function packFarRange(m: FarSource, v: Float32Array, start: number, end: number, heights: Float32Array) {
  const { pos, col, aux } = m;
  for (let k = start; k < end; k++) {
    const p = k * 3, o = k * TERRAIN_STRIDE;
    heights[k] = pos[p + 2];
    v[o] = pos[p]; v[o + 1] = pos[p + 1]; v[o + 2] = pos[p + 2];
    v[o + 3] = aux ? aux[p] : 0; v[o + 4] = aux ? aux[p + 1] : 0;
    v[o + 5] = col[p]; v[o + 6] = col[p + 1]; v[o + 7] = col[p + 2];
    v[o + 8] = aux ? aux[p + 2] : 0;
  }
}

// Must run while the worker still has the requested planet size active.
export function farBuffers(m: TerraceFarMesh, size: number, face: boolean): FarBuffers {
  const out: FarBuffers = { vertices: new Float32Array(m.pos.length * 3), heights: new Float32Array(m.pos.length / 3), smooth: !!m.aux };
  packFarRange(m, out.vertices, 0, m.pos.length / 3, out.heights);
  const cells = m.cols - 1;
  if (face && m.cols > 8) {
    const step = Math.ceil(cells / 5);
    out.caps = tileCaps(m.pos, m.cols, Math.ceil(cells / step), step, netToDir);
  } else if (!size && m.cols > 16) {
    const step = Math.ceil(cells / 8);
    out.bounds = gridTileBounds(m.pos, m.cols, Math.ceil(cells / step), step);
  }
  return out;
}
