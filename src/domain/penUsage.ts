import { sceneLayers, type SceneLayer } from './biomeAtlas';
import { generateChunk, roster } from './penWorld';
import { REGION_PW, VALLEY_PW, regionAt, roomChunk, type Built, type Rooms } from './valley';
import type { Catalog } from './catalog';
import type { Indexed } from './spriteLibrary';

export const uses = [...sceneLayers, 'residents', 'placed', 'rooms'] as const;
export type Usage = [number, typeof uses[number]];
export type Assignments = Record<string, Usage[]>;

export function penAssignments(base: Catalog, index: Assignments): Assignments {
  const out: Assignments = {};
  const add = (id: string, region: number, layer: SceneLayer | 'residents') => {
    const list = out[base.byId.get(id)?.id ?? id] ??= [];
    if (!list.some(([r, l]) => r === region && l === layer)) list.push([region, layer]);
  };
  for (const [id, locations] of Object.entries(index)) for (const [r,l] of locations) {
    if (l !== 'placed' && l !== 'rooms') add(id,r,l);
  }
  for (let i=0; i<VALLEY_PW; i++) {
    const { chambers, building, region } = generateChunk(i);
    for (const p of chambers) if (p.prop) add(p.prop, region, 'underground');
    if (!building) continue;
    if (building === 'oak' || building === 'lodge') add('t-' + building, region, 'floor');
    else {
      const farm = ['barn','cottage','shed'].includes(building);
      for (const part of ['albedo','opening']) {
        const path = 'entrances/' + (farm ? 'cottage' : building) + '_' + part + '.png';
        add('lib/' + path, region,'floor');
        add('lib/file/' + path, region,'floor');
      }
      if (farm) add('w-HAB-063',region,'floor');
      if (building === 'barn') for (const id of ['194','176']) add('w-HOM-' + id, region,'floor');
      if (building === 'shed') for (const id of ['114','097']) add('w-HOM-' + id, region,'floor');
    }
  }
  return out;
}

const wildlife = new Map(roster.map(s => [s.id, s.regions.map(r => [r,'residents'] as Usage)]));
export function residentUsage(path: string) {
  const bird = path.match(/^birds\/(?:l0|walk|pen)\/(b\d+)-(?:albedo|L0|1|2)\.png$/);
  const animal = path.match(/^(?:wildlife-book|fishing-book)\/(ACT-\w+-\d+|FISH-\d+)(?:-walk|-run)?-L[01]\.png$/);
  const key = bird?.[1] ?? animal?.[1];
  return key ? wildlife.get(key) : undefined;
}

export function wingUsage(id: string) { return wildlife.get(id); }

export function withPlacements(rows: Indexed[], c: Catalog, placed: readonly Built[], rooms?: Rooms, overrides = new Set<string>()) {
  const additions = new Map<string, Usage[]>();
  const add = (id: string, region: number, layer: 'placed' | 'rooms') => {
    const key = c.byId.get(id)?.id ?? id;
    const list = additions.get(key) ?? [];
    if (!list.some(([r,l]) => region === r && layer === l)) list.push([region,layer]);
    additions.set(key,list);
  };
  for (const b of placed) add(b.entry, regionAt(b.x).region, 'placed');
  for (const [key, items] of Object.entries(rooms ?? {})) for (const item of items) add(item.entry, Math.floor(roomChunk(+key)/REGION_PW), 'rooms');
  return additions.size || overrides.size ? rows.map(row => {
    const extra = additions.get(row.e.id);
    const usage = overrides.size ? row.usage?.filter(([r,l]) => !overrides.has(r + '/' + l)) : row.usage;
    return extra || row.usage?.length !== usage?.length ? { ...row, usage: [...(usage ?? []), ...(extra ?? [])] } : row;
  }) : rows;
}
