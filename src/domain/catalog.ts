/**
 * The object catalog: everything that can be built in Bóbr's valley (/build), on two shelves. The Vale shelf is the Long Vale generator's own
 * sprites (buildings, trees in their seasons' colours, plants, rocks, props); the studio shelf is the Environment Studio's illustrated props;
 * the Tales shelf is the Eight Tales pack's sprites (its lodge and belfry, its friends, its little things). The illustrated shelves' sprites
 * come with normal maps (`normals`: one page for each sprite page), and the pen lights them by the sun and the moon (ui/catalogLight.ts).
 * scripts/build-catalog.mjs makes both (public/assets/catalog: sprite pages and a JSON for each shelf), and they are fetched when needed
 * (`loadCatalog`). Each entry costs items from Bóbr's bag by what it is made of and how big it is (`costOf`).
 */
import type { ItemId } from './bobr';

export type Shelf = 'vale' | 'studio' | 'tales';
export const SHELVES: readonly Shelf[] = ['vale', 'studio', 'tales'];
/** the shelves' categories, shared */
export const CATEGORIES = ['buildings', 'trees', 'plants', 'rocks', 'props', 'lights', 'structure', 'friends'] as const;
export type CatalogCategory = (typeof CATEGORIES)[number];
export type Cost = Partial<Record<ItemId, number>>;
type LodFrame = readonly [page: number, x: number, y: number, width: number, height: number];
interface ReducedFrames { lod1?: LodFrame; lod2?: LodFrame }
/** Pick by drawn size, leaving the original pivot, footprint and cost untouched. */
export function reducedTier(entry: ReducedFrames, scale: number) {
  if (scale <= 0.35 && entry.lod2) return 'lod2';
  if (scale <= 0.65 && entry.lod1) return 'lod1';
  return undefined;
}
export interface CatalogEntry extends ReducedFrames {
  id: string; shelf: Shelf; name: string; category: CatalogCategory;
  /** what it is made of (its cost follows from it) */ mat: string;
  /** which sprite page, and where on it: [x, y, w, h] */ page: number; rect: readonly [number, number, number, number];
  /** its foot, in the sprite's own pixels from the rect's corner */ pivot: readonly [number, number];
  /** the Vale's type and form (its translated name is by form: `cat.<form>`), its trees' leaf colour and which of a building's looks; or the studio set it belongs to */ type?: string; form?: string; leaf?: string; variant?: number; set?: string;
  /** a Tales sprite's own name in its pack (its translated name: `catT.<key>`) */ key?: string;
  emits?: boolean;
  cost: Cost;
}
export interface Catalog { entries: CatalogEntry[]; byId: Map<string, CatalogEntry>; pages: Record<Shelf, string[]>; /** each sprite page's normal map (none: drawn as it is) */ normals: Record<Shelf, (string | undefined)[]> }

export interface TalesShelfJson { pages: number; normals?: boolean; entries: { id: string; key: string; name: string; cat: string; mat: string; emits?: boolean; page: number; rect: number[]; pivot: number[] }[] }
/** the JSON scripts/build-catalog.mjs writes */
export interface ValeShelfJson { seed: string; normals?: boolean; pages: number; entries: (ReducedFrames & { id: string; name: string; cat: string; mat: string; type: string; form: string; leaf?: string; variant?: number; page: number; rect: number[]; pivot: number[] })[] }
export interface StudioShelfJson { pages: number[]; normals?: boolean; entries: (ReducedFrames & { id: string; name: string; cat: string; set: string; mat: string; emits?: boolean; page: number; rect: number[]; pivot: number[] })[] }

const STUDIO_CATEGORY: Record<string, CatalogCategory> = { VEG: 'plants', PRP: 'props', RCK: 'rocks', LGT: 'lights', 'ARC-S': 'structure', 'ARC-W': 'structure' };
const MAX_EACH = 12;

/**
 * What an entry costs. Wood things cost sticks; stone, rock and ice stones; plants hay (flowering ones berries); metal and glass BCOIN;
 * a building sticks, stones and BCOIN; a friend (a figure of one of Bóbr's friends) berries and hay; anything lit or magic a moon rock besides. The more pixels it covers, the more (1..12 of each).
 */
export function costOf(mat: string, w: number, h: number, opts: { emits?: boolean; name?: string } = {}): Cost {
  const n = Math.min(MAX_EACH, Math.max(1, Math.ceil((w * h) / 400))), half = Math.max(1, Math.ceil(n / 2));
  const cost: Cost = {};
  const add = (id: ItemId, k: number) => { cost[id] = Math.min(MAX_EACH, (cost[id] ?? 0) + k); };
  switch (mat) {
    case 'building': add('stick', n); add('stone', half); add('bcoin', half); break;
    case 'magic': add('stone', half); add('bcoin', half); break;
    case 'wood': case 'furniture': case 'paper': case 'fabric': case 'cloth': case 'wax': case 'bark': add('stick', n); break;
    case 'stone': case 'crystal': case 'ice': case 'earth': add('stone', n); break;
    case 'metal': case 'brass': case 'iron': case 'glass': add('bcoin', n); break;
    case 'flower': add('berry', half); break;
    case 'friend': add('berry', half); add('hay', half); break;
    case 'fire': add('stick', half); break;
    default: if (opts.name && /blossom|flower|bloom|petal|rose|daisy|poppy|bluebell|buttercup|clover|lily|iris|marigold|foxglove|heather/i.test(opts.name)) add('berry', half); else add('hay', n);
  }
  if (opts.emits || mat === 'magic' || mat === 'fire') add('moonrock', 1);
  return cost;
}

/** the shelves, as entries with their costs */
export function buildCatalog(vale: ValeShelfJson, studio: StudioShelfJson, tales?: TalesShelfJson): Catalog {
  const entries: CatalogEntry[] = [
    ...vale.entries.map((e): CatalogEntry => ({ lod1: e.lod1, lod2: e.lod2, id: e.id, shelf: 'vale', name: e.name, category: (CATEGORIES as readonly string[]).includes(e.cat) ? e.cat as CatalogCategory : 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], type: e.type, form: e.form, leaf: e.leaf, variant: e.variant, cost: costOf(e.mat, e.rect[2], e.rect[3]) })),
    ...studio.entries.map((e): CatalogEntry => ({ lod1: e.lod1, lod2: e.lod2, id: e.id, shelf: 'studio', name: e.name, category: STUDIO_CATEGORY[e.cat] ?? 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], set: e.set, emits: e.emits, cost: costOf(e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) })),
    ...(tales?.entries ?? []).map((e): CatalogEntry => ({ id: e.id, shelf: 'tales', name: e.name, category: (CATEGORIES as readonly string[]).includes(e.cat) ? e.cat as CatalogCategory : 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], key: e.key, emits: e.emits, cost: costOf(e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) })),
  ];
  const valePages = Array.from({ length: vale.pages }, (_, k) => `/assets/catalog/vale-${k}.png`);
  const studioPages: string[] = [];
  const studioNormals: (string | undefined)[] = [];
  for (const p of studio.pages) {
    studioPages[p] = `/assets/catalog/studio-${String(p).padStart(2, '0')}.png`;
    if (studio.normals) studioNormals[p] = `/assets/catalog/studio-${String(p).padStart(2, '0')}-n.png`;
  }
  const talesPages = Array.from({ length: tales?.pages ?? 0 }, (_, k) => `/assets/catalog/tales-${k}.png`);
  const talesNormals = tales?.normals ? talesPages.map(u => u.replace(/\.png$/, '-n.png')) : [];
  return { entries, byId: new Map(entries.map(e => [e.id, e])), pages: { vale: valePages, studio: studioPages, tales: talesPages }, normals: { vale: vale.normals ? valePages.map(u => u.replace(/\.png$/, '-n.png')) : [], studio: studioNormals, tales: talesNormals } };
}

let loading: Promise<Catalog> | null = null;
/** the catalog, fetched once (null on failure: try again later) */
export function loadCatalog(): Promise<Catalog> {
  const get = (s: string) => fetch(`/assets/catalog/${s}.json`).then(r => { if (!r.ok) throw new Error(`${s}: ${r.status}`); return r.json(); });
  loading ??= Promise.all([get('vale'), get('studio'), get('tales').catch(() => undefined)])   // (the Tales shelf is a bonus: the rest stands without it)
    .then(([v, s, t]) => buildCatalog(v as ValeShelfJson, s as StudioShelfJson, t as TalesShelfJson))
    .catch(e => { loading = null; throw e; });
  return loading;
}
