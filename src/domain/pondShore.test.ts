import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import ponds from '../../public/assets/ponds/ponds.json';
import { REGION_PW } from './valley';
import { visiblePonds } from './ponds';
import { pondAt, pondSpan, pondWorldX, shoreAnchor, waterColumn, type PondData, type ShoreKind } from './pondShore';

const d = ponds as unknown as PondData;
const KINDS: ShoreKind[] = ['far-bank', 'far-shallows', 'float', 'near-shallows', 'near-bank'];

describe('pond shores', () => {
  it('finds the pond under a world position and none on the dry ground between ponds', () => {
    for (let r = 0; r < 16; r++) {
      const { mid } = pondSpan(r);
      expect(pondAt(mid)?.region).toBe(r);
      expect(pondAt(mid)!.t).toBeCloseTo(0.5, 5);
      expect(pondAt(r * REGION_PW + 0.01)).toBeNull();   // (the start of a region is dry)
    }
    expect(pondAt(-0.5 * REGION_PW)?.region).toBe(15);    // (and the loop wraps)
  });
  it('agrees with where visiblePonds puts each pond', () => {
    const ppw = 100, span = REGION_PW * ppw;
    for (const p of visiblePonds(0, 16 * span, ppw)) {
      const w = pondSpan(p.region).width;
      expect(p.width).toBe(Math.max(1, Math.round(ppw * w)));
      expect(p.x + p.width / 2).toBeCloseTo((p.region + 0.5) * span, -1);
    }
  });
  it('always gives each kind an anchor inside the picture, in the water or just past its edge', () => {
    for (let r = 0; r < 16; r++) for (const kind of KINDS) for (let t = 0; t <= 1.0001; t += 0.05) {
      const a = shoreAnchor(d, r, kind, t)!;
      expect(a).not.toBeNull();
      expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x).toBeLessThan(d.size[0]);
      expect(a.y).toBeGreaterThanOrEqual(0); expect(a.y).toBeLessThan(d.size[1]);
      const w = waterColumn(d, r, a.x)!;
      if (kind === 'float' || kind.endsWith('shallows')) { expect(a.y).toBeGreaterThanOrEqual(w.top); expect(a.y).toBeLessThanOrEqual(w.bottom); }
      if (kind === 'far-bank') expect(a.y).toBeLessThan(w.top + 1);
      if (kind === 'near-bank') expect(a.y).toBeGreaterThan(w.bottom);
      expect(a.front).toBe(kind.startsWith('near'));
    }
  });
  it('puts floating and shallow anchors on the water layer\'s own pixels', async () => {
    for (let r = 0; r < 16; r += 3) {
      const id = d.regions[r].id, { data, info } = await sharp(`public/assets/ponds/${id}/water.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const kind of ['float', 'far-shallows', 'near-shallows'] as const) for (let t = 0.05; t < 0.96; t += 0.1) {
        const a = shoreAnchor(d, r, kind, t)!, alpha = data[(a.y * info.width + a.x) * 4 + 3];
        // (the profile is within a pixel of the mask: look one row either side)
        const near = [-1, 0, 1].some(dy => data[(Math.min(info.height - 1, Math.max(0, a.y + dy)) * info.width + a.x) * 4 + 3] > 0);
        expect(near, `${id} ${kind} t=${t.toFixed(2)} alpha ${alpha}`).toBe(true);
      }
    }
  });
  it('maps a picture column back to the world and is null outside a pond', () => {
    expect(pondWorldX(5, d.size[0] / 2, d)).toBeCloseTo(pondSpan(5).mid, 5);
    expect(waterColumn(d, 0, 0)).toBeNull();
    expect(waterColumn(d, 99, 100)).toBeNull();
  });
});
