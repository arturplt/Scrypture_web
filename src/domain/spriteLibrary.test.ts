import { withPlacements } from './penUsage';
import { expect, it } from 'vitest';
// @ts-expect-error Vite's shared Node generator is plain JS.
import { spriteLibrary } from '../../scripts/sprite-library.mjs';
import { buildCatalog } from './catalog';
import { createLibrary, defaults, filterLibrary, fitsAtlas, scopeLibrary, searchIndex, sections, type LibraryIndex } from './spriteLibrary';
import { atlasManifest, packAtlas } from './catalogAtlas';

const raw = import.meta.glob('../../public/assets/catalog/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (name: string) => JSON.parse(raw['../../public/assets/catalog/' + name + '.json']);
const base = buildCatalog(read('vale'), read('studio'), read('tales'), [1, 2, 3, 4, 5].map(i => read('living0' + i)), read('studiov2'), read('world'), read('fauna'));
const index: LibraryIndex = await spriteLibrary();
const c = createLibrary(base, index);
const rows = searchIndex(c, e => e.name, s => s);
const find = (f: Partial<typeof defaults>) => filterLibrary(scopeLibrary(rows, f.scope ?? defaults.scope, new Map(), new Set()), { ...defaults, ...f });

it('indexes every source once, keeps the Pen independent and leaves retired sprites out', () => {
  const sources = find({ scope: 'ctSources' }), sprites = find({});
  expect(sources.length).toBe(index.files.length);
  expect(new Set(c.entries.map(e => e.id)).size).toBe(c.entries.length);
  expect(sprites.length + sources.length).toBe(c.entries.length);
  expect(find({ scope: 'ctBuildable' }).length).toBe(base.entries.length);
  expect(base.pages.library).toHaveLength(0);
  expect(sprites.some(r => r.e.id === 'lp3-M01-01')).toBe(false);
  expect(c.byId.get('lp3-M01-01')?.id).toBe('f-ACT-M01-01');
  for (const s of sections) expect(find({ section: s }).length).toBeGreaterThan(0);
});

it('keeps registered frames in bounds and matches material maps by path and size', () => {
  for (const [id] of index.frames) expect(c.byId.has('lib/' + id), id).toBe(true);
  const files = new Map(index.files.map(([path, w, h]) => ['/assets/' + path, [w, h]]));
  for (const e of c.entries) {
    if (e.shelf !== 'library') continue;
    const [w, h] = files.get(c.pages.library[e.page])!;
    const [x, y, sw, sh] = e.rect;
    if (x < 0 || y < 0 || sw <= 0 || sh <= 0 || x+sw > w || y+sh > h) throw Error(e.id);
    const n = c.normals.library[e.page];
    if (n && files.get(n)?.join() !== [w,h].join()) throw Error(e.id);
  }
});

it('finds frames by multi-word query, exact frame size, feature, collection and shape', () => {
  const frogs = find({ section: 'wildlife', query: 'frog walk 96 × 96', feature: 'ctMotion', source: 'wildlife-book' });
  expect(frogs.length).toBeGreaterThanOrEqual(8);
  expect(frogs[1].e.rect).toEqual([96, 0, 96, 96]);
  expect(find({ query: 'frog walk 6x96' })).toHaveLength(0);
  expect(find({ query: 'robin glide', feature: 'ctNormal' }).length).toBeGreaterThan(0);
  expect(find({ source: 'Clouds', feature: 'ctNormal' }).length).toBeGreaterThan(0);
  expect(find({ source: 'Clouds', shape: 'ctTall' }).every(r => r.e.rect[3] > r.e.rect[2])).toBe(true);
  expect(find({ section: 'terrain', feature: 'ctTile' }).length).toBeGreaterThan(0);
});

it('packs an individual cloud, wildlife frame and buildable sprite together', () => {
  const entries = [find({ source: 'Clouds', feature: 'ctNormal' })[0].e, find({ query: 'frog walk 96x96' })[0].e, c.byId.get('t-pip')!];
  const result = atlasManifest(c, packAtlas(entries));
  expect(result.entries.length).toBe(3);
  expect(result.pages[0].normal).toBeTruthy();
  expect(find({ scope: 'ctSources', source: 'lakedistrict' }).some(r => !fitsAtlas(r.e))).toBe(true);
});

it('keeps the source pivots and the complete loop for indexed animations', () => {
  expect(find({ query: 'robin glide', source: 'birds' })[0].e.pivot).toEqual([48, 81]);
  expect(find({ query: 'shooting star', source: 'catalog', feature: 'ctMotion' })).toHaveLength(8);
  const bed = find({ source: 'lakebank', query: 'west ocean bed 48x32', feature: 'ctTile' });
  expect(bed).toHaveLength(6);
  expect(bed[0].e.pivot).toEqual([0, 7]);
  expect(atlasManifest(c, packAtlas([bed[0].e])).entries[0]).toMatchObject({ section: 'water', kind: 'Lakebed tiles', source: 'lakebank' });
});

it('separates placed props and mixed atlas drafts from the full collection', () => {
  const built = new Map([['t-pip', 2]]);
  const draft = new Set(['t-pip', 'lib/file/ground/atlas.png']);
  expect(scopeLibrary(rows, 'ctDraft', built, draft).map(r => r.e.id)).toEqual([...draft]);
  expect(scopeLibrary(rows, 'ctOnlyBuilt', built, draft).map(r => r.e.id)).toEqual(['t-pip']);
});

it('uses full-resolution rally and underground frames and known wildlife pivots', () => {
  expect(find({ query: 'frog walk 96x96' })[0].e.pivot).toEqual([48, 83]);
  const fuel = find({ source: 'maluch', query: 'fuel red 30x36', feature: 'ctNormal', shape: 'ctTall' });
  expect(fuel[0].e.pivot).toEqual([15, 18]);
  expect(find({ query: 'humus fill 64x64', feature: 'ctTile' }).length).toBeGreaterThan(0);
  expect(find({ source: 'terrain', query: 'inner core pulse', feature: 'ctMotion' })).toHaveLength(6);
});

it('tracks Pen layers per biome and separates packed pages from original sprites', () => {
  expect(find({ biome:'5', use:'floor' }).some(r=>r.e.id==='w-FLW-001')).toBe(true);
  expect(find({ biome:'13', use:'floor' }).some(r=>r.e.id==='w-FLW-001')).toBe(false);
  expect(find({ scope:'ctSources',source:'biomes',use:'used' })).toHaveLength(32);
  expect(find({ source:'biomes' })).toHaveLength(0);
  expect(find({ use:'used' }).length + find({use:'unmarked'}).length).toBe(find({}).length);
  for(const id of Object.keys(index.usage ?? {})) expect(c.byId.has(id),id).toBe(true);
});

it('reflects custom views, saved placement aliases and indoor furnishings without changing the underlying library', () => {
  const current = withPlacements(rows,c,[{ id:'p',entry:'lp3-M01-01',depth:.2,x:41,at:1,paid:{} }],
    { 176:[{id:'r',entry:'t-pip',x:10,y:8,at:1}] },new Set(['5/distant']));
  const findUsage = (biome: string, use: string) => filterLibrary(current,{ ...defaults, biome, use }).map(r=>r.e.id);
  expect(findUsage('5','placed')).toEqual(['f-ACT-M01-01']);
  expect(findUsage('6','rooms')).toEqual(['t-pip']);
  expect(findUsage('5','distant')).toHaveLength(0);
  expect(find({biome:'5',use:'distant'}).length).toBeGreaterThan(0);
});
