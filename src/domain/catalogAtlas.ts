import type { Catalog, CatalogEntry } from './catalog';
import { makeZip, type ZipFile } from './zip';

export const hasNormals = (c: Catalog, e: CatalogEntry) => !!c.normals[e.shelf][e.page];

/** Prefer members of the same kit and material, with the same lighting inputs. */
export function compatible(c: Catalog, source: CatalogEntry) {
  const score = (e: CatalogEntry) =>
    Number(!!source.set && source.set === e.set) * 4 +
    Number(e.mat === source.mat) * 2 + Number(e.shelf === source.shelf);
  return c.entries.filter(e => e.id !== source.id &&
    (source.shelf === 'library' ? e.shelf === 'library' && e.set === source.set && e.mat === source.mat
      : e.shelf !== 'library' && e.category === source.category) &&
    hasNormals(c, e) === hasNormals(c, source))
    .sort((a, b) => score(b) - score(a));
}

interface Frame { entry: CatalogEntry; x: number; y: number }
interface Page { width: number; height: number; frames: Frame[] }

/** Height-sorted shelves with a transparent pixel on each edge. No rotations
 * or resampling, so the exported pivots and tangent-space normals stay valid. */
export function packAtlas(entries: readonly CatalogEntry[], limit = 1024) {
  const pages: Page[] = [];
  const rows: { page: Page; x: number; y: number; height: number }[] = [];
  const sorted = [...new Map(entries.map(e => [e.id, e])).values()]
    .sort((a, b) => b.rect[3] - a.rect[3] || b.rect[2] - a.rect[2]);
  for (const entry of sorted) {
    const w = entry.rect[2] + 2, h = entry.rect[3] + 2;
    if (w > limit || h > limit) throw new Error(entry.id);
    let row = rows.find(r => h <= r.height && r.x + w <= limit);
    if (!row) {
      let page = pages.find(p => p.height + h <= limit);
      if (!page) {
        page = { width: 0, height: 0, frames: [] };
        pages.push(page);
      }
      row = { page, x: 0, y: page.height, height: h };
      rows.push(row);
      page.height += h;
    }
    row.page.frames.push({ entry, x: row.x + 1, y: row.y + 1 });
    row.x += w;
    row.page.width = Math.max(row.page.width, row.x);
  }
  return pages;
}

type ClassifiedCatalog = Catalog & { info?: ReadonlyMap<string, { section: string; kind: string; source: string; tags: string[] }> };
export function atlasManifest(c: ClassifiedCatalog, pages: Page[]) {
  return {
    version: 1, padding: 1, filter: 'nearest',
    pages: pages.map((p, i) => ({
      width: p.width, height: p.height, color: `atlas-${i}.png`,
      normal: p.frames.some(f => hasNormals(c, f.entry)) ? `atlas-${i}-n.png` : null,
    })),
    entries: pages.flatMap((p, page) => p.frames.map(({ entry: e, x, y }) => ({
      id: e.id, name: e.name, shelf: e.shelf, category: e.category, mat: e.mat,
      ...c.info?.get(e.id),
      page, rect: [x, y, e.rect[2], e.rect[3]], pivot: e.pivot,
      normal: hasNormals(c, e), emits: !!e.emits,
    }))),
  };
}

async function render(c: Catalog, page: Page, normals: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = page.width;
  canvas.height = page.height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas');
  g.imageSmoothingEnabled = false;
  const sources = new Map<string, Frame[]>();
  for (const f of page.frames) {
    const e = f.entry, url = (normals ? c.normals : c.pages)[e.shelf][e.page];
    if (!url && normals) continue;
    if (!url) throw new Error(e.id);
    if (!sources.has(url)) sources.set(url, []);
    sources.get(url)!.push(f);
  }
  // Decode only one source at a time, even when selecting across all shelves.
  for (const [url, frames] of sources) {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const { entry, x, y } of frames) {
      const [u, v, w, h] = entry.rect;
      if (u < 0 || v < 0 || u + w > img.naturalWidth || v + h > img.naturalHeight) throw new Error(entry.id);
      g.drawImage(img, u, v, w, h, x, y, w, h);
    }
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG')), 'image/png'));
}

export async function buildAtlas(c: Catalog, entries: CatalogEntry[]) {
  const pages = packAtlas(entries), manifest = atlasManifest(c, pages);
  const images = new Map<string, Blob>();
  for (const [i, page] of pages.entries()) {
    const { color, normal } = manifest.pages[i];
    images.set(color, await render(c, page, false));
    if (normal) images.set(normal, await render(c, page, true));
  }
  return { images, manifest };
}

export type BuiltAtlas = Awaited<ReturnType<typeof buildAtlas>>;
export async function atlasZip({ images, manifest }: BuiltAtlas) {
  const files: ZipFile[] = [{ name: 'atlas.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) }];
  for (const [name, image] of images) files.push({ name, data: new Uint8Array(await image.arrayBuffer()) });
  return new Blob([makeZip(files)], { type: 'application/zip' });
}
