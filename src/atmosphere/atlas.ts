/**
 * The cloud atlas: the packed colour / normal / height textures and the manifest that places every sprite (public/assets/Clouds/atlas).
 * Nothing about the atlas is hardcoded: sizes, rectangles and pivots all come from manifest.json. Loaded once and shared (one promise).
 */
export interface CloudFrame { id: string; type: string; w: number; h: number; pivot: readonly [number, number]; rect: readonly [number, number, number, number]; index: number }
export interface CloudManifest { width: number; height: number; gutter: number; extrusion: number; files: { color: string; normal?: string; height?: string }; frames: CloudFrame[]; byId: Map<string, CloudFrame>; byType: Map<string, CloudFrame[]> }

/** Reads and checks a manifest.json object. Throws a readable error for the first thing that is wrong, so a bad atlas is never half-used. */
export function parseManifest(raw: unknown): CloudManifest {
  const m = raw as { width?: number; height?: number; gutter?: number; extrusion?: number; atlases?: { color?: string; normal?: string; height?: string }; frames?: unknown[] };
  if (!m || typeof m.width !== 'number' || typeof m.height !== 'number' || !Array.isArray(m.frames) || !m.atlases?.color) throw new Error('cloud manifest: missing width, height, atlases.color or frames');
  const frames: CloudFrame[] = [], byId = new Map<string, CloudFrame>(), byType = new Map<string, CloudFrame[]>();
  m.frames.forEach((f0, index) => {
    const f = f0 as { id?: string; type?: string; w?: number; h?: number; pivot?: number[]; rect?: number[] };
    if (!f.id || !f.type || !f.rect || f.rect.length !== 4 || !f.pivot || f.pivot.length !== 2) throw new Error(`cloud manifest: frame ${index} is incomplete`);
    const [x, y, w, h] = f.rect;
    if (![x, y, w, h].every(Number.isInteger) || w <= 0 || h <= 0) throw new Error(`cloud manifest: ${f.id} has a non-integer rectangle`);
    if (x < 0 || y < 0 || x + w > m.width! || y + h > m.height!) throw new Error(`cloud manifest: ${f.id} lies outside the atlas`);
    if (f.w !== w || f.h !== h) throw new Error(`cloud manifest: ${f.id} size does not match its rectangle`);
    if (byId.has(f.id)) throw new Error(`cloud manifest: duplicate id ${f.id}`);
    const fr: CloudFrame = { id: f.id, type: f.type, w, h, pivot: [f.pivot[0], f.pivot[1]], rect: [x, y, w, h], index };
    frames.push(fr); byId.set(fr.id, fr);
    (byType.get(fr.type) ?? byType.set(fr.type, []).get(fr.type)!).push(fr);
  });
  return { width: m.width, height: m.height, gutter: m.gutter ?? 1, extrusion: m.extrusion ?? 1, files: { color: m.atlases.color, normal: m.atlases.normal, height: m.atlases.height }, frames, byId, byType };
}

/** True when no two frames overlap (including their gutters): atlas bleeding cannot happen between neighbours. */
export function framesClear(m: CloudManifest): boolean {
  const g = m.gutter + m.extrusion - 1;   // (the clear gutter beside the copied border)
  for (let i = 0; i < m.frames.length; i++) for (let j = i + 1; j < m.frames.length; j++) {
    const [ax, ay, aw, ah] = m.frames[i].rect, [bx, by, bw, bh] = m.frames[j].rect;
    if (ax < bx + bw + g && bx < ax + aw + g && ay < by + bh + g && by < ay + ah + g) return false;
  }
  return true;
}

export interface CloudAtlas { manifest: CloudManifest; color: HTMLImageElement; normal: HTMLImageElement | null; height: HTMLImageElement | null; bytes: number }

let shared: Promise<CloudAtlas> | null = null;
const loadImage = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error(`cloud atlas: cannot load ${src}`)); im.src = src; });

/** Loads the manifest and the colour texture (always), and the normal and height textures when `lighting` asks (the cheapest path is colour alone). Cached: calling again returns the same atlas. */
export function loadCloudAtlas(opts: { base?: string; lighting?: boolean } = {}): Promise<CloudAtlas> {
  const base = opts.base ?? `${import.meta.env.BASE_URL}assets/Clouds/atlas/`;
  if (shared) return shared.then(a => (opts.lighting && !a.normal ? upgrade(a, base) : a));
  shared = (async () => {
    const manifest = parseManifest(await (await fetch(`${base}manifest.json`)).json());
    const color = await loadImage(base + manifest.files.color);
    if (color.width !== manifest.width || color.height !== manifest.height) throw new Error(`cloud atlas: colour is ${color.width}x${color.height}, manifest says ${manifest.width}x${manifest.height}`);
    const atlas: CloudAtlas = { manifest, color, normal: null, height: null, bytes: color.width * color.height * 4 };
    return opts.lighting ? upgrade(atlas, base) : atlas;
  })();
  shared.catch(() => { shared = null; });
  return shared;
}
async function upgrade(a: CloudAtlas, base: string): Promise<CloudAtlas> {
  const f = a.manifest.files;
  if (f.normal && !a.normal) a.normal = await loadImage(base + f.normal).catch(() => null);
  if (f.height && !a.height) a.height = await loadImage(base + f.height).catch(() => null);
  a.bytes = a.manifest.width * a.manifest.height * 4 * (1 + (a.normal ? 1 : 0) + (a.height ? 1 : 0));
  return a;
}
