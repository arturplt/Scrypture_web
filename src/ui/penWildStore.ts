/** The page's end of wildlife pages: the manifest (kept for the session) and the pages resident in the worker, loaded when a bird needs one, within a byte budget. */
import { loadManifest, pageUrl, PageResidency, type WManifest } from './penWildlife';
import type { PenPerf } from './penGl';
import type { PenWorkerClient } from './penWorkerClient';

const base = () => import.meta.env.BASE_URL.replace(/^\/\//, '/');
let manifest: Promise<WManifest> | null = null;
const blobs = new Map<string, Promise<Blob>>();

/** the compiled manifest; rejects when it cannot be had (the old sprites stay) */
export const wildManifest = (): Promise<WManifest> => (manifest ??= loadManifest(base()).catch(e => { manifest = null; throw e; }));

const perf = () => (typeof window === 'undefined' ? undefined : (window as { __penPerf?: PenPerf }).__penPerf);

/** one worker's pages: `use(id)` says whether a page is there (and marks it in use); when it is not, it starts loading it, and the caller draws the old way meanwhile */
export class WildPages {
  readonly res: PageResidency;
  private loading = new Set<number>();
  private denied = new Map<number, number>();   // (page → when to try again, after the budget had no room)
  constructor(readonly man: WManifest, private c: PenWorkerClient, readonly gen: number, budgetBytes: number, private alive: () => boolean) { this.res = new PageResidency(budgetBytes); }

  use(id: number, now: number): boolean {
    if (this.res.has(id)) { this.res.touch(id, now); return true; }
    if (!this.loading.has(id) && now >= (this.denied.get(id) ?? 0)) void this.load(id);
    return false;
  }

  /** the pages of a group (the strips' own pictures, always wanted), at the start */
  preload(group: string) { for (const p of this.man.pages) if (p.group === group) void this.load(p.id); }

  private async load(id: number): Promise<void> {
    const p = this.man.pages.find(x => x.id === id); if (!p || this.loading.has(id)) return;
    this.loading.add(id);
    try {
      const url = pageUrl(base(), this.man, p);
      let blob = blobs.get(url);
      if (!blob) { blob = fetch(url).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); }); blobs.set(url, blob); blob.catch(() => blobs.delete(url)); }
      const bitmap = await createImageBitmap(await blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
      const now = performance.now(), plan = this.alive() ? this.res.plan(bitmap.width * bitmap.height * 4, now) : null;
      if (!plan) { bitmap.close(); if (this.alive()) this.denied.set(id, now + 2000); return; }   // (gone, or every page is in use: try later)
      const pf = perf();
      for (const old of plan) { this.res.remove(old); this.c.dropPage(this.gen, old); if (pf) pf.evictions = (pf.evictions ?? 0) + 1; }
      this.res.add(id, bitmap.width * bitmap.height * 4, now);
      this.c.page(this.gen, id, bitmap);
      if (pf) { pf.pageLoads = (pf.pageLoads ?? 0) + 1; pf.residentBytes = this.res.bytes; }
    } catch (e) {
      this.denied.set(id, performance.now() + 5000);
      console.warn('[pen] wildlife page', id, e);
    } finally { this.loading.delete(id); }
  }
}

/** the manifest and an (empty) page set for a worker; only the strips' pages are fetched at once */
export async function startWildPages(c: PenWorkerClient, gen: number, budgetBytes: number, alive: () => boolean): Promise<WildPages> {
  const pages = new WildPages(await wildManifest(), c, gen, budgetBytes, alive);
  pages.preload('N');
  return pages;
}
