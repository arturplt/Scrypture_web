import type { PlantName } from './flora/generate';
import type { ShoreKind } from './pondShore';

/**
 * The plants that stand on each pond's shore (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, phase 4's trial: reedmace, yellow flag iris, white water lily),
 * chosen once from the region and nothing else, so a pond looks the same every visit. Where along the pond (`t`, 0..1 across its water) and on
 * which part of it (`kind`) come from the shore anchors (pondShore.ts); the pen paints the result.
 */
export interface PondPlant { species: PlantName; kind: ShoreKind; /** 0..1 across the pond's water */ t: number; seed: number; count: number; stage: 0 | 1 | 2 }

/** which of the three grow in which region's pond (the fresh-water regions; the sea, desert, canyon, savanna and ice have none) */
const WHERE: Record<number, readonly PlantName[]> = {
  5: ['reedmace', 'yellow_flag_iris', 'white_water_lily'], 6: ['reedmace', 'yellow_flag_iris', 'white_water_lily'], 7: ['reedmace', 'yellow_flag_iris', 'white_water_lily'],
  8: ['reedmace', 'yellow_flag_iris', 'white_water_lily'], 9: ['reedmace', 'yellow_flag_iris'], 10: ['reedmace'], 11: ['yellow_flag_iris'],
};
/** where each kind of plant stands: reeds in the shallows, irises on the near bank and far shallows, lilies floating */
const PLACES: Record<string, readonly ShoreKind[]> = { reedmace: ['far-shallows', 'near-shallows'], yellow_flag_iris: ['far-bank', 'near-bank'], white_water_lily: ['float'] };
const AMOUNT: Record<string, number> = { reedmace: 3, yellow_flag_iris: 3, white_water_lily: 3 };   // (clumps of each, per pond)

const hash = (a: number, b: number) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** whether this region's pond is a freshwater one with life on its shore (the sea, desert, canyon and ice ponds are not) */
export const livingPond = (region: number) => (WHERE[((region % 16) + 16) % 16]?.length ?? 0) > 0;

/** the plants of one region's pond, far ones first (so the near ones are drawn over them) */
export function pondPlants(region: number): PondPlant[] {
  const out: PondPlant[] = [];
  (WHERE[region] ?? []).forEach((species, si) => {
    const places = PLACES[species];
    for (let i = 0; i < AMOUNT[species]; i++) {
      const k = region * 97 + si * 31 + i * 7;
      // spread along the water by thirds, jittered, kept off the very ends
      const t = 0.08 + ((i + hash(k, 1) * 0.8) / AMOUNT[species]) * 0.84;
      out.push({ species, kind: places[Math.floor(hash(k, 2) * places.length)], t, seed: 1 + Math.floor(hash(k, 3) * 9000), count: 2 + Math.floor(hash(k, 4) * 4), stage: (hash(k, 5) < 0.25 ? 0 : hash(k, 5) < 0.8 ? 1 : 2) });
    }
  });
  const order: Record<ShoreKind, number> = { 'far-bank': 0, 'far-shallows': 1, float: 2, 'near-shallows': 3, 'near-bank': 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || a.t - b.t);
}
