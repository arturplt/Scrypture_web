/**
 * The pen's drawing, in a worker: the three scenes' WebGL (their canvases were handed over with transferControlToOffscreen), the oaks' painting, and the life pass.
 * The page keeps everything that touches the page (Bóbr, the sign, the walk, the birds' wandering, the hit tests) and sends, each frame it has something new, the numbers for every layer; the worker does the pixels. So the page's frame no longer pays for painting oaks or for sending anything to the GPU.
 * Only the newest thing sent is drawn (frames that arrive faster than the worker can draw are merged), once a refresh, in the worker's own animation frame.
 * Runs in a worker scope: nothing here may touch `document` or `window`.
 */
import { DAY, type PenLight } from './penLight';
import { FRAG, VERT } from './penShaders';
import { ATLAS_H, ATLAS_W, atlasUrls, createPenLife, drawAtlas, type PenLife } from './penLife';
import { createPenTree, oakCanvasSize, OAK_H, OAK_W, setTreeEnv, type ImageLike, type PenTree } from './penTrees';
import type { TreeDesign } from '../domain/trees/design';
import { pathTable } from '../domain/ground';
import { SpritePass } from './penSprites';
import { PACK, type FromWorker, type ToWorker, type TreeCmd, type WLayer } from './penWorkerProto';

interface Source { src: TexImageSource; w: number; h: number; version: number }
interface Ctx {
  gl: WebGLRenderingContext; canvas: OffscreenCanvas; prog: WebGLProgram; buf: WebGLBuffer; loc: number; u: Record<string, WebGLUniformLocation | null>;
  textures: Map<number, { t: WebGLTexture; version: number; w: number; h: number }>; sprites: SpritePass | null; life: PenLife | null; W: number; H: number;
}

const bitmapOf = async (url: string): Promise<ImageBitmap> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })   // (a bitmap is premultiplied when it is made: texImage2D ignores UNPACK_PREMULTIPLY_ALPHA for it);
};

const NO_GLOW = new Float32Array(32);
export class PenWorkerHost {
  private ctxs: Ctx[] = [];
  private layers = new Map<number, WLayer>();
  private sources = new Map<number, Source>();
  /** each oak is painted at the share of its size its tier asks for (penLod.ts): one painter and canvas per size, made when first wanted; `ver` goes up whenever the picture the GPU should show changes */
  private trees = new Map<number, { by: Map<number, { tree: PenTree; canvas: OffscreenCanvas }>; design: TreeDesign; scale: number; ver: number }>();
  private pending: { mask: number; stages: (Float64Array | null)[]; night: number; light: PenLight; windOn: boolean; life: import('./penLife').LifeFrame | null } | null = null;
  private pendingTrees = new Map<number, TreeCmd>();
  private scheduled = false;
  /** wildlife: the pages (decoded once, kept until the generation changes) and the actor standing in for each layer */
  private gen = 0;
  private pageBmps = new Map<number, ImageBitmap>();
  private actors = new Map<number, Float32Array>();
  private stats = { stageDraws: 0, layerDraws: 0, uploads: 0, paints: 0, paintMs: 0, animalDraws: 0, pageUploads: 0, pageBytes: 0, pageDrops: 0 };
  private statsAt = 0;
  private dead = false;
  private noupload = false;

  constructor(private post: (m: FromWorker) => void) {
    // oaks and their shade pictures are fetched here, as bitmaps, one entry per file; the tree code only reads `complete`, `naturalWidth`, `src` and the bitmap
    const images = new Map<string, ImageLike>();
    setTreeEnv({
      imageOf: src => {
        let i = images.get(src);
        if (!i) {
          const stub: ImageLike = { src, complete: false, naturalWidth: 0, naturalHeight: 0 };
          images.set(src, stub); i = stub;
          bitmapOf(src).then(b => { stub.bitmap = b; stub.naturalWidth = b.width; stub.naturalHeight = b.height; stub.complete = true; }).catch(() => { stub.complete = false; });
        }
        return i;
      },
      makeCanvas: (w, h) => new OffscreenCanvas(w, h),
    });
  }

  message(m: ToWorker) {
    if (this.dead) return;
    switch (m.t) {
      case 'init': this.init(m); break;
      case 'resize': { const c = this.ctxs[m.k]; if (!c) break; c.W = Math.max(1, m.w); c.H = Math.max(1, m.h); c.canvas.width = Math.max(1, Math.round(c.W * m.dpr)); c.canvas.height = Math.max(1, Math.round(c.H * m.dpr)); c.gl.viewport(0, 0, c.canvas.width, c.canvas.height); this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule(); break; }
      case 'frame': {
        const p = this.pending ?? (this.pending = this.blank());
        for (let k = 0; k < 3; k++) if (m.mask & (1 << k)) { p.mask |= 1 << k; p.stages[k] = m.stages[k]; }
        p.night = m.night; p.light = m.light; p.windOn = m.windOn; if (m.mask & 4) p.life = m.life;   // (the life is drawn in the third scene: the others' frames do not say whether it is on)
        for (const c of m.trees) { if (c.design) this.setDesign(c.i, c.design); this.pendingTrees.set(c.i, { ...c, design: undefined }); }
        this.schedule();
        break;
      }
      case 'bmp': { const old = this.sources.get(m.i); this.sources.set(m.i, { src: m.bitmap, w: m.bitmap.width, h: m.bitmap.height, version: m.version }); old && (old.src as ImageBitmap).close?.(); this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule(); break; }
      case 'page': {
        if (m.gen < this.gen) { m.bitmap.close(); break; }   // (late: a newer set of pages is here)
        if (m.gen > this.gen) { this.gen = m.gen; for (const b of this.pageBmps.values()) b.close(); this.pageBmps.clear(); this.actors.clear(); for (const c of this.ctxs) c.sprites?.dropAll(); }
        this.pageBmps.get(m.id)?.close(); this.pageBmps.set(m.id, m.bitmap);
        for (const c of this.ctxs) c.sprites?.drop(m.id);
        this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule(); break;
      }
      case 'dropPage': {
        if (m.gen !== this.gen) break;
        this.pageBmps.get(m.id)?.close(); this.pageBmps.delete(m.id);
        for (const c of this.ctxs) c.sprites?.drop(m.id);
        this.stats.pageDrops++;
        this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule(); break;
      }
      case 'actor': {
        if (m.a && m.a[0] === this.gen) this.actors.set(m.i, m.a); else this.actors.delete(m.i);
        this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule(); break;
      }
      case 'stop': this.dead = true; for (const b of this.pageBmps.values()) b.close(); this.pageBmps.clear(); for (const c of this.ctxs) { c.life?.destroy(); c.gl.getExtension('WEBGL_lose_context')?.loseContext(); } this.ctxs = []; break;
    }
  }

  private blank() { return { mask: 0, stages: [null, null, null] as (Float64Array | null)[], night: 0, light: DAY, windOn: false, life: null as import('./penLife').LifeFrame | null }; }

  private setDesign(i: number, d: TreeDesign) {
    const t = this.trees.get(i);
    if (t && t.design === d) return;
    if (t) { for (const [sc, p] of t.by) { const was = p.tree.version; p.tree = createPenTree(p.canvas, d, sc); p.tree.version = was; } t.design = d; }
  }

  private async init(m: ToWorker & { t: 'init' }) {
    this.noupload = m.noupload;
    for (const L of m.layers) this.layers.set(L.i, L);
    const atlas = Promise.all(atlasUrls(m.life).map(bitmapOf)).then(bs => { const c = new OffscreenCanvas(ATLAS_W, ATLAS_H); const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; drawAtlas(g, bs); return c as TexImageSource; });
    for (let k = 0; k < m.canvases.length; k++) {
      const canvas = m.canvases[k];
      const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }) as WebGLRenderingContext | null;
      if (!gl) return this.post({ t: 'fail', why: 'no webgl in the worker' });
      if (!(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0)) return this.post({ t: 'fail', why: 'no highp' });
      const compile = (type: number, src: string) => { const s = gl.createShader(type); if (!s) return null; gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s; return null; };
      const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG), prog = gl.createProgram();
      if (!vs || !fs || !prog) return this.post({ t: 'fail', why: 'shader' });
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return this.post({ t: 'fail', why: 'link' });
      gl.deleteShader(vs); gl.deleteShader(fs);
      gl.useProgram(prog);
      const buf = gl.createBuffer(); if (!buf) return this.post({ t: 'fail', why: 'buffer' });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const u: Record<string, WebGLUniformLocation | null> = {};
      for (const n of ['uView', 'uRect', 'uTex', 'uPic', 'uTile', 'uWorld', 'uTileYs[0]', 'uPathCol[0]', 'uLight', 'uGlow[0]', 'uScale', 'uScroll', 'uMirror', 'uFlip', 'uOpacity', 'uTint', 'uNight', 'uKind', 'uAmp', 'uPush', 'uTurb', 'uWave', 'uWave2', 'uPhase', 'uCycles']) u[n] = gl.getUniformLocation(prog, n);
      gl.uniform1i(u.uTex, 0); gl.uniform3fv(u['uPathCol[0]'], pathTable());
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      let life: PenLife | null = null;
      if (k === 2) { life = createPenLife(gl, m.life, atlas); if (!life) return this.post({ t: 'fail', why: 'life shader' }); }
      canvas.addEventListener('webglcontextlost', (e: Event) => { e.preventDefault(); if (!this.dead) this.post({ t: 'lost' }); });
      this.ctxs.push({ gl, canvas, prog, buf, loc, u, textures: new Map(), sprites: SpritePass.make(gl), life, W: 1, H: 1 });
    }
    // oaks: one painted picture each, here
    for (const L of m.layers) if (L.kind === 'oak' && L.spot !== undefined) {
      const design = m.designs[L.spot], canvas = new OffscreenCanvas(OAK_W, OAK_H);
      this.trees.set(L.i, { by: new Map([[1, { tree: createPenTree(canvas, design, 1), canvas }]]), design, scale: 1, ver: 0 });
    }
    this.post({ t: 'ready' });
    // All meadow strips and plants use one bitmap, with a single upload per context.
    const byUrl = new Map<string, WLayer[]>();
    for (const L of m.layers) if (L.kind === 'img' || L.kind === 'plant') {
      const group = byUrl.get(L.src) ?? [];
      group.push(L); byUrl.set(L.src, group);
    }
    for (const [url, group] of byUrl) {
      bitmapOf(url).then(b => {
        if (this.dead) { b.close(); return; }
        const source = { src: b, w: b.width, h: b.height, version: 1 };
        for (const L of group) this.sources.set(L.i, source);
        this.pending = this.pending ?? this.blank(); this.pending.mask |= 7; this.schedule();
      }).catch(() => { if (!this.dead && group[0].tile) this.post({ t: 'lost' }); });
    }
  }

  private schedule() {
    if (this.scheduled || this.dead) return;
    this.scheduled = true;
    const raf = (self as unknown as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame;
    if (raf) raf.call(self, () => this.render()); else setTimeout(() => this.render(), 0);
  }

  private textureFor(c: Ctx, i: number, s: Source): WebGLTexture | null {
    const gl = c.gl;
    let e = c.textures.get(i);
    if (e && e.version === s.version) return e.t;
    if (this.noupload && e) return e.t;
    if (!e) {
      const t = gl.createTexture(); if (!t) return null;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      e = { t, version: 0, w: 0, h: 0 }; c.textures.set(i, e);
    }
    gl.bindTexture(gl.TEXTURE_2D, e.t);
    if (e.w === s.w && e.h === s.h) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.src);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.src); e.w = s.w; e.h = s.h; }
    e.version = s.version; this.stats.uploads++;
    return e.t;
  }

  private render() {
    this.scheduled = false;
    if (this.dead || !this.ctxs.length) return;
    // oaks first: a painted oak is a new picture, so every scene that could show it is drawn
    let mask = this.pending?.mask ?? 0;
    if (this.pendingTrees.size) {
      const t0 = performance.now();
      for (const cmd of this.pendingTrees.values()) {
        const t = this.trees.get(cmd.i); if (!t) continue;
        const sc = cmd.scale ?? 1, switched = sc !== t.scale;
        let p = t.by.get(sc);
        if (!p) { const [w, h] = oakCanvasSize(sc), canvas = new OffscreenCanvas(w, h); p = { tree: createPenTree(canvas, t.design, sc), canvas }; t.by.set(sc, p); }
        t.scale = sc;
        const was = p.tree.version;
        p.tree.update(cmd.age, cmd.push, cmd.turb, cmd.wave);
        if (p.tree.version !== was || switched) { this.sources.set(cmd.i, { src: p.canvas, w: p.canvas.width, h: p.canvas.height, version: ++t.ver }); mask |= 7; if (p.tree.version !== was) this.stats.paints++; }
      }
      this.pendingTrees.clear();
      this.stats.paintMs += performance.now() - t0;
    }
    const p = this.pending ?? (this.pending = this.blank());
    if (mask) {
      p.mask = 0;
      for (let k = 0; k < 3; k++) if (mask & (1 << k)) { this.draw(k, p.stages[k] ?? this.lastStages[k], p.night, p.windOn, p.life, p.light); p.stages[k] = null; }
    }
    const now = performance.now();
    if (now - this.statsAt > 1000) { this.statsAt = now; this.post({ t: 'stats', ...this.stats }); this.stats = { stageDraws: 0, layerDraws: 0, uploads: 0, paints: 0, paintMs: 0, animalDraws: 0, pageUploads: 0, pageBytes: 0, pageDrops: 0 }; }
  }

  private lastStages: (Float64Array | null)[] = [null, null, null];

  /** one wildlife actor in place of a layer's picture: the layer's rectangle is where its canvas would be, the actor says where inside it */
  private drawActor(c: Ctx, A: Float32Array, list: Float64Array, o: number, W: number, H: number, night: number): boolean {
    const sp = c.sprites; if (!sp) return false;
    const height = list[o + 2], sx = list[o + 9], sw = list[o + 10];
    if (height <= 0) return true;
    if (sx >= W || sx + sw <= 0) return true;
    const page = A[1];
    if (page < 0) return true;   // (hidden)
    if (!sp.has(page)) {
      const b = this.pageBmps.get(page); if (!b) return false;
      const u0 = sp.uploads, b0 = sp.bytes;
      sp.upload(page, b, b.width, b.height);
      this.stats.pageUploads += sp.uploads - u0; this.stats.pageBytes += sp.bytes - b0;
      if (!sp.has(page)) return false;
    }
    if (!sp.draw(W, H, A, [sx, list[o + 1], sw, height], list[o + 4], night, c.buf)) return false;
    this.stats.animalDraws++;
    const gl = c.gl;   // the scenery's program and its quad again
    gl.useProgram(c.prog); gl.bindBuffer(gl.ARRAY_BUFFER, c.buf); gl.enableVertexAttribArray(c.loc); gl.vertexAttribPointer(c.loc, 2, gl.FLOAT, false, 0, 0);
    return true;
  }

  private draw(k: number, list: Float64Array | null, night: number, windOn: boolean, life: import('./penLife').LifeFrame | null, light: PenLight) {
    const c = this.ctxs[k]; if (!c) return;
    if (list) this.lastStages[k] = list;
    const gl = c.gl, W = c.W, H = c.H, u = c.u;
    this.stats.stageDraws++;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uView, W, H); gl.uniform1f(u.uNight, k > 0 ? night : 0);
    gl.uniform4f(u.uLight, ...light);
    gl.uniform4fv(u['uGlow[0]'], life?.glow ?? NO_GLOW);
    const n = list ? list.length / PACK : 0;
    let bound: WebGLTexture | undefined;
    for (let q = 0; q < n; q++) {
      const o = q * PACK, i = list![o], L = this.layers.get(i), s = this.sources.get(i);
      const A = L && c.sprites ? this.actors.get(i) : undefined;
      if (A) { if (this.drawActor(c, A, list!, o, W, H, k > 0 ? night : 0)) { bound = undefined; continue; } }   // (no page yet: the layer draws as itself, if it has a picture)
      if (!L || !s) continue;
      const height = list![o + 2];
      if (height <= 0) continue;
      const sprite = L.kind !== 'img', sx = list![o + 9], sw = list![o + 10];
      if (sprite && (sx >= W || sx + sw <= 0)) continue;
      const tile = L.tile, tex = this.textureFor(c, tile ? -1 : i, s); if (!tex) continue;
      if (tex !== bound) { gl.bindTexture(gl.TEXTURE_2D, tex); bound = tex; }
      gl.uniform4f(u.uRect, sprite ? sx : 0, list![o + 1], sprite ? sw : W, height);
      const pw = tile?.[2] ?? s.w, ph = tile?.[3] ?? s.h;
      gl.uniform2f(u.uPic, pw, ph);
      if (tile) gl.uniform4f(u.uTile, tile[0], list![o + 15], 1 / s.w, 1 / s.h);
      else gl.uniform4f(u.uTile, 0, 0, 0, 0);
      gl.uniform4f(u.uWorld, list![o + 17], list![o + 18], 0, 0);
      if (L.rows) gl.uniform1fv(u['uTileYs[0]'], L.rows);
      gl.uniform1f(u.uScale, (height - list![o + 19]) / ph);
      gl.uniform1f(u.uScroll, sprite ? 0 : list![o + 3]);
      gl.uniform1f(u.uMirror, L.mirror ? 1 : 0); gl.uniform1f(u.uFlip, L.flip ? 1 : 0);
      gl.uniform1f(u.uOpacity, list![o + 4]);
      gl.uniform4f(u.uTint, list![o + 11], list![o + 12], list![o + 13], list![o + 14]);
      const sw2 = L.sway;
      gl.uniform1f(u.uKind, sw2 && windOn ? list![o + 16] : 0);
      if (sw2) { gl.uniform1f(u.uAmp, sw2.amp); gl.uniform1f(u.uPush, list![o + 5]); gl.uniform1f(u.uTurb, list![o + 6]); gl.uniform1f(u.uWave, list![o + 7]); gl.uniform1f(u.uWave2, list![o + 8]); gl.uniform1f(u.uPhase, sw2.phase); gl.uniform1f(u.uCycles, sw2.cycles); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.stats.layerDraws++;
    }
    if (c.life && life) {
      c.life.draw(W, H, life);
      gl.useProgram(c.prog); gl.bindBuffer(gl.ARRAY_BUFFER, c.buf); gl.enableVertexAttribArray(c.loc); gl.vertexAttribPointer(c.loc, 2, gl.FLOAT, false, 0, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
  }
}
