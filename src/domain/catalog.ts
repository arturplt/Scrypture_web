/**
 * The object catalog: everything that can be built in Bóbr's valley (/build), on two shelves. The Vale shelf is the Long Vale generator's own
 * sprites (buildings, trees in their seasons' colours, plants, rocks, props); the studio shelf is the Environment Studio's illustrated props;
 * the Tales shelf is the Eight Tales pack's sprites (its lodge and belfry, its friends, its little things). The illustrated shelves' sprites
 * come with normal maps (`normals`: one page for each sprite page), and the pen lights them by the sun and the moon (ui/catalogLight.ts).
 * scripts/build-catalog.mjs makes both (public/assets/catalog: sprite pages and a JSON for each shelf), and they are fetched when needed
 * (`loadCatalog`). Each entry costs items from Bóbr's bag by what it is made of and how big it is (`costOf`).
 */
import type { ItemId } from './bobr';

export type Shelf = 'vale' | 'studio' | 'tales' | 'living' | 'studiov2' | 'world' | 'fauna' | 'library';
export const SHELVES: readonly Shelf[] = ['vale', 'studio', 'tales', 'living', 'studiov2', 'world', 'fauna'];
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
/** Only current choices appear in entries. byId also resolves historical IDs for saved builds. */
export interface Catalog { entries: CatalogEntry[]; byId: Map<string, CatalogEntry>; pages: Record<Shelf, string[]>; /** each sprite page's normal map (none: drawn as it is) */ normals: Record<Shelf, (string | undefined)[]> }

export interface TalesShelfJson { pages: number; normals?: boolean; entries: { id: string; key: string; name: string; cat: string; mat: string; emits?: boolean; page: number; rect: number[]; pivot: number[] }[] }
/** a Living Pen pack's JSON (living01: plants, stones, small things; living02: fish, amphibians, reptiles, snails): its sprites are on page 0 of its own atlas; the pages after it hold the reduced versions, which the shelf does not use */
export interface LivingShelfJson { revision?: string; pages: number[]; normals?: boolean; entries: { id: string; planningIds?: string[]; name: string; cat: string; mat: string; layer: string; emits?: boolean; page: number; rect: number[]; pivot: number[] }[] }
/** the World shelf's JSON (scripts/build-world-shelf.mjs): every object sprite of the Living World packs, a row to a sprite, on the terrain atlases (public/assets/terrain/<pack>/albedo-<lod>.png) */
export interface WorldShelfJson { packs: string[]; entries: (string | number)[][] }
/** the Animals shelf's JSON (scripts/build-fauna-shelf.py): a still figure of each animal, on sprite pages `fauna-<page>.png` (the first `normalPages` have normal maps `-n`) and their reduced versions `fauna-lod1-<page>.png`, `fauna-lod2-<page>.png` */
export interface FaunaShelfJson { pages: number; normalPages: number; entries: (ReducedFrames & { id: string; name: string; cat: string; group: string; page: number; rect: number[]; pivot: number[] })[] }
/** the JSON scripts/build-catalog.mjs writes */
export interface ValeShelfJson { seed: string; normals?: boolean; pages: number; entries: (ReducedFrames & { id: string; name: string; cat: string; mat: string; type: string; form: string; leaf?: string; variant?: number; page: number; rect: number[]; pivot: number[] })[] }
export interface StudioShelfJson { pages: number[]; normals?: boolean; entries: (ReducedFrames & { id: string; name: string; cat: string; set: string; mat: string; emits?: boolean; page: number; rect: number[]; pivot: number[] })[] }

const STUDIO_CATEGORY: Record<string, CatalogCategory> = { VEG: 'plants', PRP: 'props', RCK: 'rocks', LGT: 'lights', 'ARC-S': 'structure', 'ARC-W': 'structure' };
const MAX_EACH = 12;
/** the Living Pen packs (public/assets/catalog/living01.json ..): creatures, plants and stones; each has three pages of sprites and their normal maps */
const LIVING_PACKS = ['living01', 'living02', 'living03', 'living04', 'living05'];
/** a Living Pen sprite's category: its creatures are friends, its stones rocks, its plants plants; the rest are props, a lantern a light */
const LIVING_CATEGORY = (cat: string, layer: string): CatalogCategory => layer === 'fauna' ? 'friends' : layer === 'effects' ? 'lights' : cat === 'GEO' ? 'rocks' : ['FLW', 'GCV', 'SHR', 'TRC', 'AQU'].includes(cat) ? 'plants' : 'props';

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
export function buildCatalog(vale: ValeShelfJson, studio: StudioShelfJson, tales?: TalesShelfJson, packs: (LivingShelfJson | undefined)[] = [], studio2?: LivingShelfJson, world?: WorldShelfJson, fauna?: FaunaShelfJson): Catalog {
  const living = packs.map((pack, n) => ({ pack, n })).filter((x): x is { pack: LivingShelfJson; n: number } => !!x.pack);   // (a pack that did not load leaves its place empty: the others keep their page numbers)
  const entries: CatalogEntry[] = [
    ...vale.entries.map((e): CatalogEntry => ({ lod1: e.lod1, lod2: e.lod2, id: e.id, shelf: 'vale', name: e.name, category: (CATEGORIES as readonly string[]).includes(e.cat) ? e.cat as CatalogCategory : 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], type: e.type, form: e.form, leaf: e.leaf, variant: e.variant, cost: costOf(e.mat, e.rect[2], e.rect[3]) })),
    ...studio.entries.map((e): CatalogEntry => ({ lod1: e.lod1, lod2: e.lod2, id: e.id, shelf: 'studio', name: e.name, category: STUDIO_CATEGORY[e.cat] ?? 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], set: e.set, emits: e.emits, cost: costOf(e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) })),
    ...(tales?.entries ?? []).map((e): CatalogEntry => ({ id: e.id, shelf: 'tales', name: e.name, category: (CATEGORIES as readonly string[]).includes(e.cat) ? e.cat as CatalogCategory : 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], key: e.key, emits: e.emits, cost: costOf(e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) })),
    ...living.flatMap(({ pack, n }) => pack.entries.map((e): CatalogEntry => ({
      id: e.id, shelf: 'living', name: e.name, category: LIVING_CATEGORY(e.cat, e.layer), mat: e.mat, page: n * 3 + e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], emits: e.emits,
      cost: costOf(e.layer === 'fauna' ? 'friend' : e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) }))),
    ...(world?.entries ?? []).map((r): CatalogEntry => {   // [id, name, category, material, pack, x, y, w, h, pivotX, pivotY, emits, lod1 x y w h, lod2 x y w h]
      const [id, name, cat, mat, pack, x, y, w, h, px, py, emits] = r as [string, string, CatalogCategory, string, number, number, number, number, number, number, number, number];
      return { id, shelf: 'world', name, category: cat, mat, page: pack, rect: [x, y, w, h], pivot: [px, py], emits: emits === 1 || undefined, lod1: [pack, r[12], r[13], r[14], r[15]] as LodFrame, lod2: [pack, r[16], r[17], r[18], r[19]] as LodFrame, cost: costOf(mat, w, h, { emits: emits === 1, name }) };
    }),
    ...(fauna?.entries ?? []).map((e): CatalogEntry => ({ lod1: e.lod1, lod2: e.lod2, id: e.id, shelf: 'fauna', name: e.name, category: 'friends', mat: 'friend', page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], set: e.group, cost: costOf('friend', e.rect[2], e.rect[3], { name: e.name }) })),
    ...(studio2?.entries ?? []).map((e): CatalogEntry => ({ id: e.id, shelf: 'studiov2', name: e.name, category: e.layer === 'effects' || e.emits ? 'lights' : e.layer === 'ground' ? 'rocks' : 'props', mat: e.mat, page: e.page, rect: e.rect as unknown as CatalogEntry['rect'], pivot: e.pivot as unknown as CatalogEntry['pivot'], emits: e.emits, cost: costOf(e.mat, e.rect[2], e.rect[3], { emits: e.emits, name: e.name }) })),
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
  const livingPages = packs.flatMap((_, n) => [0, 1, 2].map(k => `/assets/catalog/living${String(n + 1).padStart(2, '0')}-${k}.png`));
  const livingNormals = living.some(l => l.pack.normals) ? livingPages.map(u => u.replace(/\.png$/, '-n.png')) : [];
  const worldPages = (world?.packs ?? []).map(p => `/assets/terrain/${p}/albedo-0.png`), worldNormals = (world?.packs ?? []).map(p => `/assets/terrain/${p}/normal-0.png`);
  const faunaPages = Array.from({ length: fauna?.pages ?? 0 }, (_, k) => `/assets/catalog/fauna-${k}.png`), faunaNormals = faunaPages.map((u, k) => k < (fauna?.normalPages ?? 0) ? u.replace(/\.png$/, '-n.png') : undefined);
  const studio2Pages: string[] = [], studio2Normals: (string | undefined)[] = [];
  for (const p of studio2?.pages ?? []) { studio2Pages[p] = `/assets/catalog/studiov2-${p}.png`; if (studio2?.normals) studio2Normals[p] = `/assets/catalog/studiov2-${p}-n.png`; }
  // A V1 ID may include a pose or life stage. Keep the full suffix and
  // require the same name, including when matching an alternate planning ID.
  const byId = new Map(entries.map(e => [e.id, e]));
  for (const { pack } of living) {
    if (!pack.revision?.endsWith('-v1')) continue;
    for (const old of pack.entries) {
      const key = old.id.replace(/^lp\d+-/, '');
      const ids = old.planningIds?.[0] === key ? old.planningIds : [key];
      const prefixes = old.layer === 'fauna' ? ['f-', 'f-ACT-'] : ['w-'];
      const current = ids.flatMap(id => prefixes.map(prefix => byId.get(prefix + id)))
        .find(e => e?.name === old.name);
      if (current) byId.set(old.id, current);
    }
  }
  return { entries: entries.filter(e => byId.get(e.id) === e), byId, pages: { library: [], vale: valePages, studio: studioPages, tales: talesPages, living: livingPages, studiov2: studio2Pages, world: worldPages, fauna: faunaPages }, normals: { library: [], vale: vale.normals ? valePages.map(u => u.replace(/\.png$/, '-n.png')) : [], studio: studioNormals, tales: talesNormals, living: livingNormals, studiov2: studio2Normals, world: worldNormals, fauna: faunaNormals } };
}

/** the picture a reduced version of a sprite (its `lod1` or `lod2` frame) is on: the shelves' own reduced pages, or for the World shelf the other levels of its pack's terrain atlas */
export function lodUrl(catalog: Catalog, e: CatalogEntry, tier: 'lod1' | 'lod2', frame: LodFrame): string {
  if (e.shelf === 'world') return (catalog.pages.world[frame[0]] ?? '').replace('albedo-0', tier === 'lod1' ? 'albedo-1' : 'albedo-2');
  return `/assets/catalog/${e.shelf}-${tier}-${frame[0]}.png`;
}

let loading: Promise<Catalog> | null = null;
/** the catalog, fetched once (null on failure: try again later) */
export function loadCatalog(): Promise<Catalog> {
  const get = (s: string) => fetch(`/assets/catalog/${s}.json`).then(r => { if (!r.ok) throw new Error(`${s}: ${r.status}`); return r.json(); });
  loading ??= Promise.all([get('vale'), get('studio'), get('tales').catch(() => undefined), ...LIVING_PACKS.map(n => get(n).catch(() => undefined)), get('studiov2').catch(() => undefined), get('world').catch(() => undefined), get('fauna').catch(() => undefined)])   // (the Tales shelf is a bonus: the rest stands without it)
    .then(([v, s, t, ...l]) => buildCatalog(v as ValeShelfJson, s as StudioShelfJson, t as TalesShelfJson, l.slice(0, LIVING_PACKS.length) as (LivingShelfJson | undefined)[], l[LIVING_PACKS.length] as LivingShelfJson | undefined, l[LIVING_PACKS.length + 1] as WorldShelfJson | undefined, l[LIVING_PACKS.length + 2] as FaunaShelfJson | undefined))
    .catch(e => { loading = null; throw e; });
  return loading;
}
