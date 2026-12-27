/**
 * Things scattered over a far view the player makes (domain/farView.ts): trees, rocks and houses from the Vale's catalog shelf, in its reduced
 * sprites (`lod1` half size, `lod2` a quarter), smaller and hazier the farther up the hills they stand. The same settings always give the same view.
 */
import type { CatalogEntry } from './catalog';
import { blit, cloneData, type Pixels } from './pixeledit';
import { resampleBox } from './pixelite';
import { VALE_GROUND, VALE_REGIONS, type ValeRegion } from './vale';
import { farBlend, groundTop, type FarKind } from './farView';

export const SCATTER_GROUPS = ['leafy', 'autumn', 'firs', 'snowfirs', 'palms', 'cacti', 'flowers', 'boulders', 'redrocks', 'ice', 'houses', 'landmarks'] as const;
export type ScatterGroup = (typeof SCATTER_GROUPS)[number];
/** how often each turns up beside the others */
const WEIGHT: Record<ScatterGroup, number> = { leafy: 1, autumn: 1, firs: 1.2, snowfirs: 1.2, palms: .7, cacti: .8, flowers: .7, boulders: .35, redrocks: .3, ice: .35, houses: .14, landmarks: .05 };
const FORMS: [ScatterGroup, RegExp][] = [
  ['snowfirs', /^(firFrost|firWinter|firMantle|snowfir)$/], ['firs', /^fir/], ['palms', /^(palm|acacia)$/],
  ['cacti', /^(pear|barrel|arm|fork|sentinel|cactus|agave\w*|yucca)$/],
  ['flowers', /^(poppy|heather|iris|cotton|daisy|foxglove|bluebell|buttercup|clover|marigold|bramble|bracken|flowers)$/],
  ['boulders', /^(rock|cairn|stump|logs)$/], ['redrocks', /^(blade|mushroomRock|twins|shelf|outcrop|sandrock)$/],
  ['ice', /^(needle|slab|fissure|ice|snowrock|igloo|icegate)$/], ['houses', /^(cottage|inn|mill|snowhut)$/], ['landmarks', /^(arch|beacon|rune|obelisk|lighthouse|tent|pavilion)$/],
];
/** the group a catalog entry belongs to (null: not something for the distance) */
export function scatterGroup(e: Pick<CatalogEntry, 'shelf' | 'category' | 'form' | 'leaf' | 'lod2'>): ScatterGroup | null {
  if (e.shelf !== 'vale' || !e.lod2 || !e.form) return null;
  if (e.category === 'trees' && /^(oak|birch|willow|apple)/.test(e.form)) return e.leaf && /^(gold|red|dry)$/.test(e.leaf) ? 'autumn' : 'leafy';
  return FORMS.find(([, forms]) => forms.test(e.form!))?.[0] ?? null;
}
const HOME: Partial<Record<ValeRegion, ScatterGroup[]>> = {
  palmBeach: ['palms'], desert: ['cacti', 'redrocks'], redCanyon: ['cacti', 'redrocks'], savanna: ['palms', 'boulders'], autumnWoods: ['autumn', 'houses'], taiga: ['firs', 'boulders'],
  highlands: ['firs', 'boulders'], tundra: ['snowfirs', 'boulders'], iceFields: ['ice'], fjords: ['firs', 'boulders'], forest: ['leafy', 'firs'],
};
export interface FarScatter { groups: ScatterGroup[]; /** 0..100 */ many: number; /** percent of the quarter-size sprites */ size: number; /** 0..100: alone .. in clumps */ clumps: number; /** 0..100 */ haze: number; seed: number }
export const scatterDefault = (region: number, kind: FarKind): FarScatter => ({ groups: HOME[VALE_REGIONS[region]] ?? ['leafy', 'houses'], many: 40, size: kind === 'land' ? 90 : 45, clumps: 50, haze: kind === 'land' ? 15 : 45, seed: 1 });

/** one thing's reduced pictures, smallest first, with its foot in each */
export interface ScatterSprite { id: string; group: ScatterGroup; tiers: { /** its size beside the quarter-size one */ scale: number; art: Pixels; foot: readonly [number, number] }[] }
export interface Spot { sprite: ScatterSprite; x: number; y: number; scale: number; /** 0 at the ridge .. 1 lowest */ near: number; flip: boolean }

const random = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Where everything stands, the farthest first. Nothing stands where the view runs into its neighbours, or would be cut off by the top edge. */
export function placeScatter(kind: FarKind, view: Pixels, s: FarScatter, sprites: readonly ScatterSprite[]): Spot[] {
  const by = SCATTER_GROUPS.filter(g => s.groups.includes(g)).map(g => ({ g, of: sprites.filter(p => p.group === g) })).filter(x => x.of.length);
  if (!by.length || s.many <= 0) return [];
  const next = random(s.seed), W = view.width, blend = farBlend(kind), total = by.reduce((n, x) => n + WEIGHT[x.g], 0);
  const clumps = Array.from({ length: 5 + Math.floor(next() * 4) }, () => next()), spots: Spot[] = [];
  const want = Math.round((s.many / 100) ** 1.3 * W / 5 / Math.max(.5, s.size / 100));
  for (let tries = 0; spots.length < want && tries < want * 6; tries++) {
    let pick = next() * total; const from = by.find(x => (pick -= WEIGHT[x.g]) < 0) ?? by[0];
    const sprite = from.of[Math.floor(next() * from.of.length)];
    const loose = next(), clump = clumps[Math.floor(next() * clumps.length)] + (next() + next() - 1) * .07, u = next() * 100 < s.clumps ? clump : loose;
    const near = next() ** 1.4, flip = next() < .5 && sprite.group !== 'houses' && sprite.group !== 'landmarks';
    const x = Math.round(blend + u * (W - 2 * blend)), scale = Math.max(1, Math.round(s.size / 100 * (.6 + .4 * near) * 8)) / 8, big = sprite.tiers[0], w = big.art.width * scale / big.scale, h = big.art.height * scale / big.scale;
    if (x - w / 2 < blend || x + w / 2 > W - blend) continue;
    const top = groundTop(view, x), y = Math.round(top + 2 + near * Math.max(0, Math.min(VALE_GROUND - 4, top + 48) - top - 2));
    if (top > VALE_GROUND - 6 || y - h < 1) continue;   // (no hill here, or too near the top)
    const solid = (g: ScatterGroup) => g === 'houses' || g === 'landmarks' || g === 'redrocks' || g === 'ice';
    if (spots.some(o => { const near2 = Math.abs(o.x - x), ow = o.sprite.tiers[0].art.width * o.scale / o.sprite.tiers[0].scale; return solid(o.sprite.group) || solid(sprite.group) ? near2 < (w + ow) * .5 : near2 < 2 && Math.abs(o.y - y) < 3; })) continue;
    spots.push({ sprite, x, y, scale, near, flip });
  }
  return spots.sort((a, b) => a.y - b.y || a.x - b.x);
}

const HAZE = [186, 217, 228];
/** a thing as it stands: from the smallest picture that is still large enough, shrunk to `scale`, whole pixels only (no half-clear edges) */
function drawn(spot: Spot, haze: number): { art: Pixels; foot: [number, number] } {
  const tier = spot.sprite.tiers.find(t => t.scale >= spot.scale) ?? spot.sprite.tiers[spot.sprite.tiers.length - 1], k = spot.scale / tier.scale;
  const w = Math.max(1, Math.round(tier.art.width * k)), h = Math.max(1, Math.round(tier.art.height * k));
  const art: Pixels = k === 1 ? cloneData(tier.art) : { width: w, height: h, data: resampleBox(tier.art.data, tier.art.width, 0, 0, tier.art.width, tier.art.height, w, h) };
  const mix = haze / 100 * (1 - spot.near * .5), d = art.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i + 3] < 112 ? 0 : 255; for (let c = 0; c < 3; c++) d[i + c] += (HAZE[c] - d[i + c]) * mix; }
  if (spot.flip) for (let y = 0; y < art.height; y++) for (let a = 0, b = art.width - 1; a < b; a++, b--) for (let c = 0; c < 4; c++) { const p = (y * art.width + a) * 4 + c, q = (y * art.width + b) * 4 + c, v = d[p]; d[p] = d[q]; d[q] = v; }
  const fx = tier.foot[0] * k;
  return { art, foot: [Math.round(spot.flip ? art.width - fx : fx), Math.round(tier.foot[1] * k)] };
}
/** The view with everything standing on it. The view given is left as it is. */
export function scatterView(kind: FarKind, view: Pixels, s: FarScatter, sprites: readonly ScatterSprite[]): Pixels {
  const out = cloneData(view);
  for (const spot of placeScatter(kind, view, s, sprites)) { const { art, foot } = drawn(spot, s.haze); blit(out, art, spot.x - foot[0], spot.y - foot[1]); }
  return out;
}
