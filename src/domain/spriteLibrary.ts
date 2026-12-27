import { penAssignments, residentUsage, wingUsage, type Assignments, type Usage } from './penUsage';
import { BIRDS, WALK_FRAMES } from './birds';
import birdRigs from './birdLods.json';
import lakebanks from './lakebanks.json';
import ground from './groundTiles.json';
import rally from '../maluch/rally.atlas.json';
import { LEPIDOPTERA, lepCell } from './lepidoptera';
import { FISHING } from './fishingBook';
import { LIFE_STAGES } from './lifeStages';
import { WILDLIFE } from './wildlifeBook';
import type { Catalog, CatalogEntry } from './catalog';

export const sections = ['plants', 'wildlife', 'terrain', 'water', 'buildings', 'objects', 'effects', 'characters', 'interface', 'vehicles'] as const;
export type Section = typeof sections[number];
type Rect = CatalogEntry['rect'];
export interface LibraryIndex {
  usage?: Assignments;
  files: [string, number, number][];
  frames: [string, string, Section, string, string, Rect, CatalogEntry['pivot']?, boolean?][];
  groups: Record<string, [string, string[], boolean]>;
  pivots?: Record<string, [number, number, number, number]>;
}
export interface Classification {
  usage?: Usage[];
  section: Section; kind: string; source: string; tags: string[];
  repeat?: boolean; motion?: boolean; file?: boolean; channel?: string;
}
export interface Library extends Catalog { info: Map<string, Classification> }

const prefixes: Record<string, [Section, string]> = {
  TRC: ['plants', 'Trees'], SHR: ['plants', 'Shrubs and vines'], GCV: ['plants', 'Ground cover'],
  FLW: ['plants', 'Wildflowers'], FUN: ['plants', 'Fungi'], AQU: ['plants', 'Aquatic plants'],
  ROT: ['plants', 'Roots'], AGR: ['plants', 'Crops and gardens'], DWD: ['plants', 'Deadwood'],
  VEG: ['plants', 'Vegetation'], GEO: ['terrain', 'Geology'], RCK: ['terrain', 'Rocks'],
  LND: ['terrain', 'Landforms'], GND: ['terrain', 'Ground'], LAN: ['terrain', 'Distant scenery'],
  WAT: ['water', 'Rivers and ponds'], WTR: ['water', 'Water and ice'], MAR: ['water', 'Coast and seabed'],
  HOM: ['buildings', 'Home and furniture'], STR: ['buildings', 'Structures and paths'], ARC: ['buildings', 'Architecture'],
  HAB: ['wildlife', 'Nests and shelters'], TRK: ['wildlife', 'Tracks and signs'],
  OBS: ['objects', 'Observation'], DSC: ['objects', 'Discoveries'], RES: ['objects', 'Resources'],
  VFX: ['effects', 'Visual effects'], FX: ['effects', 'Particles'], SKY: ['effects', 'Sky'], WEA: ['effects', 'Weather'],
  LGT: ['objects', 'Lights'], PRP: ['objects', 'Props'], F01: ['wildlife', 'Freshwater fish'],
};
const categories: Record<CatalogEntry['category'], Section> = {
  trees: 'plants', plants: 'plants', rocks: 'terrain', props: 'objects', structure: 'buildings',
  buildings: 'buildings', lights: 'objects', friends: 'wildlife',
};
const folders: Record<string, [Section, string]> = {
  Clouds: ['effects', 'Clouds'], Fire: ['effects', 'Fire'], Fireworks: ['effects', 'Fireworks'], Skybox: ['effects', 'Sky'],
  beavers: ['characters', 'Beavers'], birds: ['wildlife', 'Birds'],
  entrances: ['buildings', 'Entrances'], 'fishing-book': ['objects', 'Fishing'], flora: ['plants', 'Flora'],
  ground: ['terrain', 'Ground'], items: ['objects', 'Inventory'], lakebank: ['water', 'Lakebanks'],
  lakedistrict: ['terrain', 'Maps'], lepidoptera: ['wildlife', 'Butterflies and moths'],
  'life-stages': ['wildlife', 'Life stages'], maluch: ['vehicles', 'Cars'], ponds: ['water', 'Ponds'],
  terrain: ['terrain', 'Terrain'], vale: ['terrain', 'Valley layers'], wildlife: ['wildlife', 'Wildlife sheets'],
  'wildlife-book': ['wildlife', 'Wildlife'], raw: ['interface', 'Icons'], ticks: ['interface', 'Controls'],
  symbols_svg: ['interface', 'Symbols'], binoculars: ['interface', 'Binoculars'], trees: ['plants', 'Trees'],
};
const pretty = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_@-]+/g, ' ').replace(/^./, c => c.toUpperCase());
const animals = new Map(WILDLIFE.map(a => [a.id, a]));
const fish = new Map(FISHING.map(a => [a.id, a]));
const stages = new Map(LIFE_STAGES.map(a => [a.id, a]));
const birds = new Map(BIRDS.map(a => [a.id, a]));

function classify(e: CatalogEntry, index: LibraryIndex): Classification {
  const [section, kind] = prefixes[e.id.split('-')[1]] ?? [categories[e.category], pretty(e.category)];
  const [group, tags, repeat] = index.groups[e.id] ?? ['', [], false];
  const a = animals.get(e.id.slice(2));
  const type = a?.category ?? (e.shelf === 'fauna' ? (e.id.startsWith('f-B') ? 'Birds' : e.set) : undefined) ?? kind;
  return { section, kind: pretty(type), source: e.shelf, tags: [group, a?.group, e.type, e.form, e.leaf, e.set, ...tags].filter(Boolean) as string[], repeat };
}

function channel(path: string) {
  const id = path.replace(/\.png$/i, '');
  const name = id.match(/(?:^|[-_/])(normal|height|orm|emission|emissive|shadow|occlusion|materials|masks?|ao)(?:[-_/]|$)/i)?.[1]?.toLowerCase()
    ?? id.match(/(?:^|[-_])(n|h|e)$/)?.[1];
  return ({ n: 'normal', h: 'height', e: 'emissive', ao: 'occlusion', emission: 'emissive' } as Record<string, string>)[name ?? ''] ?? name ?? 'colour';
}

function normalFor(path: string) {
  if (path.includes('albedo')) return path.replace('albedo', 'normal');
  if (path.endsWith('/color.png')) return path.replace('color.png', 'normal.png');
  return path.replace(/\.png$/, '-n.png');
}

export const fitsAtlas = (e: CatalogEntry) => Math.max(e.rect[2], e.rect[3]) <= 1022;

/** Extend the Catalogue screen only. The Pen never loads or offers source sheets as props. */
export function createLibrary(base: Catalog, index: LibraryIndex): Library {
  const info = new Map(base.entries.map(e => [e.id, classify(e, index)]));
  const usage = penAssignments(base, index.usage ?? {});
  for (const [id, meta] of info) meta.usage = usage[id];
  const entries = [...base.entries], byId = new Map(base.byId);
  const pages = index.files.map(([path]) => '/assets/' + path);
  const ids = new Map(index.files.map(([path], i) => [path, i]));
  const normals = index.files.map(([path, w, h]) => {
    const key = normalFor(path), i = ids.get(key);
    if (i !== undefined && key !== path && channel(path) === 'colour' && index.files[i][1] === w && index.files[i][2] === h) return pages[i];
  });
  const add = (key: string, name: string, path: string, rect: Rect, meta: Classification, pivot?: CatalogEntry['pivot']) => {
    const page = ids.get(path), id = 'lib/' + key;
    if (page === undefined || byId.has(id)) return;
    const [, w, h] = index.files[page];
    if (rect[0] < 0 || rect[1] < 0 || rect[2] < 1 || rect[3] < 1 || rect[0]+rect[2] > w || rect[1]+rect[3] > h) return;
    const e: CatalogEntry = { id, name, shelf: 'library', set: meta.kind, category: 'props',
      mat: meta.channel ?? 'colour', page, rect, pivot: pivot ?? [Math.floor(rect[2] / 2), rect[3] - 1], cost: {} };
    entries.push(e);
    byId.set(id, e);
    info.set(id, { ...meta, usage: usage[id] ?? meta.usage ?? residentUsage(path) });
  };

  for (const [key, name, section, kind, path, rect, pivot, motion] of index.frames) {
    const [group, tags, repeat] = index.groups[key] ?? ['', [], false];
    add(key, pretty(name), path, rect, { section, kind, source: path.split('/')[0], tags: [key, group, ...tags].filter(Boolean), repeat, motion: motion || kind === 'Fireworks' }, pivot);
  }
  const rallyGroups: Record<string, Section> = { village: 'buildings', trees: 'plants', landscape: 'terrain', verge: 'terrain',
    sky: 'effects', foreground: 'terrain', bridge: 'buildings', fuel: 'objects', signs: 'objects', flags: 'objects', lights: 'objects' };
  const rallySprites = rally.sprites as unknown as Record<string, [number, number, number, number, number, number, string]>;
  for (const [id, [x, y, w, h, px, py, group]] of Object.entries(rallySprites)) {
    add('rally-' + id, pretty(id), 'maluch/rally/atlas_albedo.png', [x, y, w, h],
      { section: rallyGroups[group] ?? 'vehicles', kind: 'Rally · ' + pretty(group), source: 'maluch', tags: [group, id] }, [px, py]);
  }
  for (const [region, { rects }] of Object.entries(lakebanks)) {
    const { id, name } = ground.regions[Number(region)];
    const path = 'lakebank/' + id + '.png';
    for (const [part, [x, y, w, h, px, py]] of Object.entries(rects)) {
      const bed = part.startsWith('bed_'), bank = /^(left|right)_/.test(part);
      add(path + '#' + part, name + ' · ' + pretty(part), path, [x, y, w, h],
        { section: 'water', kind: bed ? 'Lakebed tiles' : bank ? 'Lakebanks' : 'Underwater props',
          source: 'lakebank', tags: [part, id], repeat: bed }, [px, py]);
    }
  }
  for (const [i, species] of LEPIDOPTERA.entries()) for (const pose of [0, 1] as const) {
    const [x, y, size] = lepCell(0, i, pose);
    add('wing-' + species.id + '-' + pose, species.name + (pose ? ' · Raised' : ' · Spread'), 'lepidoptera/lepidoptera.png',
      [x, y, size, size], { section: 'wildlife', kind: pretty(species.group), source: 'lepidoptera', tags: [species.latin], motion: true, usage: wingUsage(species.id) });
  }

  for (const [path, w, h] of index.files) {
    const parts = path.split('/'), folder = parts[0], stem = parts[parts.length - 1].replace(/\.[^.]+$/, '');
    let [section, kind] = folders[folder] ?? ['interface', folder.startsWith('frames') ? 'Frames' : pretty(folder)];
    let label = pretty([...parts.slice(1, -1), stem].join(' · '));
    const tags: string[] = [], map = channel(path);
    const bird = folder === 'birds' && birds.get(stem.split('-')[0]);
    const animal = animals.get(stem.replace(/-(poses|walk|run)-L\d$/, ''));
    const item = fish.get(stem.replace(/-L\d$/, '')), stage = stages.get(stem.replace(/-L\d$/, ''));
    if (bird) { label = bird.name + ' · ' + label; tags.push(bird.group, bird.latin); }
    if (animal) { label = animal.name + ' · ' + label; kind = animal.category; tags.push(animal.group); }
    if (item) { label = item.name + ' · ' + label; kind = item.kind; if (item.id.startsWith('FISH-')) section = 'wildlife'; }
    if (item && item.kind === 'Water effects') section = 'water';
    if (item && item.kind === 'Beaver angler') section = 'characters';
    if (stage) { label = stage.name + ' · ' + label; kind = stage.kind; tags.push(stage.tags); if (stage.kind === 'Growth stages') section = 'plants'; }
    if (folder === 'trees') kind = 'Trees · ' + pretty(parts[2]);
    if (folder === 'raw' && stem.startsWith('bobr_')) { section = 'characters'; kind = 'Beavers'; }
    if (folder === 'raw' && path.endsWith('.9.png')) kind = 'Frames';
    if (folder === 'ground' || folder === 'vale' || folder === 'ponds' || folder === 'lakebank') {
      const region = ground.regions.find(r => r.id === parts[1].slice(0, 3));
      if (region) { label = region.name + ' · ' + label; tags.push(region.kind); }
    }
    if (folder === 'maluch' && parts[1] === 'track') kind = 'Track';
    if (folder === "biomes") { section = "terrain"; kind = "Biome atlases"; label = (ground.regions[Number(stem.slice(1, 3))]?.name ?? label) + " · " + pretty(map); }
    if (folder === 'catalog') { section = 'objects'; kind = 'Atlas pages'; }
    if (path.startsWith('terrain/fauna-review/')) { section = 'wildlife'; kind = 'Review sheets'; }
    const meta = { section, kind, source: folder, tags, channel: map };
    const full: Rect = [0, 0, w, h];
    // Raw files are a separate view, never duplicates in the main results.
    add('file/' + path, label, path, full, { ...meta, file: true });
    if (map !== 'colour' || /^(catalog|wildlife|atlas|lepidoptera|lakebank|biomes)\/|^(Clouds|Fireworks)\/atlas\/|\.9\.png$/.test(path) || path === 'ground/atlas.png') continue;
    if (folder === 'terrain' && parts.length > 2) continue;
    if (folder === 'maluch' && parts[1] === 'rally') continue;
    if (folder === 'birds' && !/^(birds\/l0\/.*-albedo|birds\/walk\/.*-L0)\.png$/.test(path)) continue;
    if (/-L[12]\.png$/.test(path)) continue;
    let count = 1, height = h, names: string[] = [], name = label;
    if (bird) {
      name = bird.name;
      const walk = parts[1] === 'walk';
      count = walk ? WALK_FRAMES : 5;
      height = Math.min(h, w / count);
      names = walk ? [] : ['Idle', 'Feed', 'Wings down', 'Glide', 'Wings up'];
      if (walk) name += ' · Walk';
      if (stem.includes('-') && !walk) name += ' ' + stem.split('-').slice(1, -1).join(' ');
    } else if (animal) {
      const action = stem.split('-').slice(-2)[0];
      name = animal.name + ' · ' + pretty(action);
      if (action === 'poses') { names = animal.poses?.labels ?? []; count = names.length; }
      else count = animal.clips[action === 'run' ? 'run' : 'walk'].n;
    } else if (item) { count = item.n; names = item.frames; name = item.name; }
    else if (stage) { count = stage.steps.length; names = stage.steps; name = stage.name; }
    if (count < 2 || w % count !== 0 || !Number.isInteger(height)) {
      add(path, name, path, full, meta);
      continue;
    }
    const clip = index.pivots?.[path];
    const pivot: CatalogEntry['pivot'] | undefined = bird ? [birdRigs[0].pivot[0], birdRigs[0].pivot[1]]
      : clip && clip[0] === w / count && clip[1] === height ? [clip[2], clip[3]] : undefined;
    for (let i = 0; i < count; i++) {
      add(path + '#' + i, name.trim() + ' · ' + (names[i] ?? (i + 1)), path, [i * w / count, 0, w / count, height],
        { ...meta, motion: true }, pivot);
    }
  }
  return { entries, byId, pages: { ...base.pages, library: pages }, normals: { ...base.normals, library: normals }, info };
}

export const scopes = ['ctSprites', 'ctBuildable', 'ctOnlyBuilt', 'ctDraft', 'ctSources'] as const;
export const features = ['ctNormal', 'ctFlat', 'ctEmits', 'ctMotion', 'ctTile', 'ctLod'] as const;
export const shapes = ['ctSquare', 'ctWide', 'ctTall'] as const;
export const sorts = ['ctDefault', 'ctAlphabet', 'ctSmallest', 'ctLargest'] as const;
export const sizeBands = ['1–16', '17–32', '33–64', '65–128', '129–256', '257+'];
export const defaults = {
  scope: 'ctSprites' as typeof scopes[number], section: '', kind: '', source: '', material: '', size: '',
  biome: '', use: '', feature: '', shape: '', sort: 'ctDefault' as typeof sorts[number], query: '',
};
export type Filters = typeof defaults;

const normalize = (text: string) => text.toLowerCase().replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x').normalize('NFD').replace(/\p{M}/gu, '');

export function searchIndex(library: Library, label: (e: CatalogEntry) => string, sectionName: (s: Section) => string) {
  const files = new Set(library.pages.library);
  return library.entries.map(e => {
    const meta = library.info.get(e.id)!;
    const { section, kind, source, tags } = meta;
    const [, , w, h] = e.rect, side = Math.max(w, h);
    const size = sizeBands[[16, 32, 64, 128, 256, Infinity].findIndex(max => side <= max)];
    const name = label(e), path = library.pages[e.shelf][e.page];
    const text = normalize([name, e.name, e.id, section, sectionName(section), e.shelf === 'library' ? '' : e.category, source, kind, ...tags, e.mat, path, w + 'x' + h].join(' '));
    const flags: string[] = [library.normals[e.shelf][e.page] ? 'ctNormal' : 'ctFlat', w === h ? 'ctSquare' : w > h ? 'ctWide' : 'ctTall'];
    if (e.emits) flags.push('ctEmits');
    const reduced = path.replace('-L0.png', '-L1.png').replace('/l0/', '/l1/').replace('/lod0-', '/lod1-');
    if (e.lod1 || e.lod2 || (!meta.file && (source === 'lepidoptera' || (reduced !== path && files.has(reduced))))) flags.push('ctLod');
    if (meta.repeat) flags.push('ctTile');
    if (meta.motion) flags.push('ctMotion');
    return { e, ...meta, name, area: w * h, size, flags, text };
  });
}
export type Indexed = ReturnType<typeof searchIndex>[number];

export function scopeLibrary(rows: Indexed[], scope: Filters['scope'], built: ReadonlyMap<string, number>, draft: ReadonlySet<string>) {
  return rows.filter(({ file, e }) => {
    if (scope === 'ctDraft') return draft.has(e.id);
    if (scope === 'ctSources') return file;
    if (file) return false;
    if (scope === 'ctBuildable') return e.shelf !== 'library';
    if (scope === 'ctOnlyBuilt') return built.has(e.id);
    return true;
  });
}

export function filterLibrary(rows: Indexed[], f: Filters) {
  const tokens = normalize(f.query).split(/\s+/).filter(Boolean);
  const list = rows.filter(r => {
    const { e } = r;
    if (f.use === "unmarked" && r.usage?.length) return false;
    if ((f.biome || (f.use && f.use !== "unmarked")) && !r.usage?.some(([region, layer]) =>
      (!f.biome || String(region) === f.biome) && (!f.use || f.use === "used" || f.use === layer))) return false;
    if (f.section && r.section !== f.section || f.kind && r.kind !== f.kind || f.source && r.source !== f.source ||
        f.material && e.mat !== f.material || f.size && r.size !== f.size || f.feature && !r.flags.includes(f.feature) ||
        f.shape && !r.flags.includes(f.shape)) return false;
    return tokens.every(token => /^\d+x\d+$/.test(token) ? token === e.rect[2] + 'x' + e.rect[3] : r.text.includes(token));
  });
  if (f.sort === 'ctAlphabet') list.sort((a, b) => a.name.localeCompare(b.name));
  else if (f.sort !== 'ctDefault') list.sort((a, b) => f.sort === 'ctLargest' ? b.area - a.area : a.area - b.area);
  return list;
}
