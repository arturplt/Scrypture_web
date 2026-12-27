import { afterEach, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { buildCatalog } from './catalog';
import { atlasManifest, atlasZip, buildAtlas, compatible, packAtlas } from './catalogAtlas';

const files = import.meta.glob('../../public/assets/catalog/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (name: string) => JSON.parse(files['../../public/assets/catalog/' + name + '.json']);
const c = buildCatalog(read('vale'), read('studio'), read('tales'),
  [1, 2, 3, 4, 5].map(i => read('living0' + i)), read('studiov2'), read('world'), read('fauna'));

afterEach(() => vi.unstubAllGlobals());

it('packs every shelf without overlapping gutters, duplicate ids or changes to pivots', () => {
  const m = atlasManifest(c, packAtlas([...c.entries, ...c.entries]));
  expect(m.entries.length).toBe(c.entries.length);
  expect(m.pages.length).toBeGreaterThan(1);
  const pixels = m.pages.map(p => new Uint8Array(p.width * p.height));
  for (const f of m.entries) {
    const p = m.pages[f.page], [x, y, w, h] = f.rect;
    if (x < 1 || y < 1 || x + w >= p.width || y + h >= p.height || p.width > 1024 || p.height > 1024) throw Error(f.id);
    for (let j = y - 1; j <= y + h; j++) {
      const a = j * p.width + x - 1;
      const row = pixels[f.page].subarray(a, a + w + 2);
      if (row.includes(1)) throw Error('overlap ' + f.id);
      row.fill(1);
    }
    const e = c.byId.get(f.id)!;
    expect(f.pivot).toEqual(e.pivot);
    expect([w, h]).toEqual(e.rect.slice(2));
    expect(f.normal).toBe(!!c.normals[e.shelf][e.page]);
  }
});

it('matches by category and lighting and ranks the same set and material first', () => {
  const a = c.byId.get('t-pip')!, found = compatible(c, a);
  expect(found).not.toContain(a);
  expect(found[0].shelf).toBe('tales');
  expect(found.every(e => e.category === 'friends' && c.normals[e.shelf][e.page])).toBe(true);
  const b = c.entries.find(e => e.shelf === 'studio' && e.set)!;
  expect(compatible(c, b)[0].set).toBe(b.set);
});

it('exports matching colour and normal PNGs with an indexed ZIP manifest', async () => {
  // Exercise the browser drawing calls against the real atlas using a raw RGBA backing store.
  class Picture {
    src = '';
    naturalWidth = 0;
    naturalHeight = 0;
    data = new Uint8Array(0);
    async decode() {
      const { data, info } = await sharp('public' + this.src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      this.naturalWidth = info.width;
      this.naturalHeight = info.height;
      this.data = new Uint8Array(data);
    }
  }
  class Sheet {
    width = 0;
    height = 0;
    data = new Uint8Array(0);
    getContext() { this.data = new Uint8Array(this.width * this.height * 4); return this; }
    drawImage(img: Picture, u: number, v: number, w: number, h: number, x: number, y: number) {
      for (let j = 0; j < h; j++) {
        const a = ((v + j) * img.naturalWidth + u) * 4;
        this.data.set(img.data.subarray(a, a + w * 4), ((y + j) * this.width + x) * 4);
      }
    }
    async toBlob(done: (b: Blob) => void) {
      const data = await sharp(this.data, { raw: { width: this.width, height: this.height, channels: 4 } }).png().toBuffer();
      done(new Blob([new Uint8Array(data)]));
    }
  }
  vi.stubGlobal('Image', Picture);
  vi.stubGlobal('document', { createElement: () => new Sheet() });
  const result = await buildAtlas(c, c.entries.filter(e => e.shelf === 'tales'));
  const zip = new DataView(await (await atlasZip(result)).arrayBuffer());
  expect(zip.getUint16(zip.byteLength - 12, true)).toBe(3);
  const frame = result.manifest.entries.find(e => e.id === 't-pip')!;
  const [left, top, width, height] = frame.rect, [u, v] = c.byId.get(frame.id)!.rect;
  for (const suffix of ['', '-n']) {
    const file = result.images.get('atlas-0' + suffix + '.png')!;
    const actual = await sharp(new Uint8Array(await file.arrayBuffer())).extract({ left, top, width, height }).raw().toBuffer();
    const original = await sharp('public/assets/catalog/tales-0' + suffix + '.png').extract({ left: u, top: v, width, height }).raw().toBuffer();
    expect(actual.equals(original)).toBe(true);
  }
});

it('resolves old placements to the current sprite without listing or packing V1 duplicates', () => {
  const visible = new Set(c.entries.map(e => e.id));
  const retired = [...c.byId].filter(([id, e]) => id !== e.id);
  expect(retired).toHaveLength(160);
  for (const [id, e] of retired) {
    expect(visible.has(id)).toBe(false);
    expect(visible.has(e.id)).toBe(true);
  }
  for (const [old, current] of [
    ['lp1-FLW-029', 'w-FLW-029'], ['lp1-RES-001', 'w-DWD-082'],
    ['lp3-M01-01', 'f-ACT-M01-01'], ['lp5-I01-08', 'f-ACT-I01-08'],
  ]) {
    const sprite = c.byId.get(current)!;
    expect(sprite).toBeDefined();
    expect(c.byId.get(old)).toBe(sprite);
    expect(packAtlas([c.byId.get(old)!, sprite])[0].frames).toHaveLength(1);
  }
  for (const id of ['lp1-RES-010', 'lp2-F01-02-parr', 'lp3-M02-04-kit', 'lp5-I01-08-folded']) {
    expect(visible.has(id)).toBe(true);
  }
});

it('keeps V1 when the replacement shelf is unavailable', () => {
  const offline = buildCatalog(read('vale'), read('studio'), undefined, [read('living01')]);
  expect(offline.byId.get('lp1-FLW-029')?.id).toBe('lp1-FLW-029');
  expect(offline.entries.filter(e => e.shelf === 'living')).toHaveLength(32);
});
