/**
 * The pen's pictures drawn by a small WebGL shader, so grass and clouds can move a little in the wind.
 *
 * The scenery is still a stack of layers in the page (PenScene): they give the geometry (where each strip stands, how tall it is) and keep Bóbr's
 * place among them, but when WebGL works they are hidden and one canvas per container draws their pictures instead: the same picture, scaled the
 * same way with the nearest pixel (it is pixel art), scrolled by the same whole pixels, with the wind added in the shader. The wind moves rows of
 * the picture sideways by whole source pixels, so it stays crisp: grass tips lean and sway (the top of a blade moves, its root stays), clouds drift
 * and shear a little. Without WebGL nothing changes: the pictures in the page are shown as before.
 */

/**
 * How a layer answers the wind (see environmentWind.ts for the wind itself). `kind` 1 grass (tips lean and sway), 2 cloud (rows drift); `amp` the most it
 * moves, in source pixels (it is rounded to whole source pixels when drawn, so an amplitude below 1 hardly shows); `speed` how fast its waves run, in
 * radians a second; `delay` seconds behind the wind (a gust reaches the near strips a moment after the far ones); `cycles` how many waves fit along one
 * picture (a whole number: the strip is the picture over and over, so the waves must repeat with it, or they would jump each time the ground wraps);
 * `phase` where in its wave it starts.
 */
export interface Sway { kind: 1 | 2; amp: number; speed: number; delay: number; cycles: number; phase: number }

/** One layer to draw: all lengths in CSS pixels, except where it says source pixels. Kept and updated in place by the caller, frame after frame. */
export interface DrawLayer {
  img: HTMLImageElement | HTMLCanvasElement;
  atlas?: { img: HTMLImageElement; tile: number[]; /** the tile's row in each of the 16 regions, and where in the valley the strip's middle is (pen widths) and how many CSS pixels it moves for a pen width: the biomes are blended across the strip by where each pixel is */ rows?: number[]; world?: number; ppw?: number };
  /** one picture drawn once, not a strip: where its left edge is and how wide it is, and a number that goes up when the (canvas) picture changes (0: nothing to draw yet) */
  sprite?: { x: number; w: number; version: number };
  top: number; height: number; /** the part of the height above the picture (a ground strip drawn at 1x is shorter than its slot: the picture's own bottom rows fill the rest) */ extra?: number;
  /** how far the picture is scrolled along (a whole pixel count) */ scroll: number;
  /** a picture and its mirror image alternate (clouds, mountains), or one picture repeats (grass) */ mirror: boolean;
  /** the picture is turned round */ flip: boolean;
  opacity: number;
  /** the valley's ground colour (domain/valley.ts groundAt): rgb and how much of it; none, or a zero strength, leaves the picture as it is */ tint?: readonly [number, number, number, number];
  sway?: Sway;
  /** the wind on this layer right now: a steady lean (signed, -1..1), how much of the swaying shows (0..1) and where its wave is (radians, 0..2π) */
  push: number; turb: number; wave: number; /** a second wave, at its own speed (another bounded angle: never a multiple of the first, which would jump when that wraps) */ wave2: number;
}

/** Counters a measuring script can ask for by putting an object like this at `window.__penPerf` before the page loads. */
export interface PenPerf { /** the valley's row queries (things()): how many, flora placements looked at, things returned, ms spent sorting (docs/archive/PEN_ENVIRONMENT_ROADMAP.md step 0) */ valley?: { queries: number; candidates: number; returned: number; sortMs: number; /** repaints of a valley canvas by cause: first, scroll, ready (a picture arrived), built, light */ repaints?: Record<string, number>; /** the valley's pictures kept (decoded bytes) and how many were let go over the budget */ imageBytes?: number; imageEvictions?: number }; applyMs: number[]; frames: number; stageDraws: number; layerDraws: number; /** contexts alive now */ contexts: number; /** where the strip the Start Here sign stands on has been put (the page's own strip does not move while WebGL draws it) */ signStripX?: number; /** the wind on the nearest strip, as passed to the shader */ nearWind?: [number, number, number]; /** pictures sent to the GPU (a canvas painted again, or a first upload) */ uploads?: number; /** milliseconds spent in each part of the scene's update since the readout last took them (PenScene fills it) */ parts?: Record<string, number>; /** wildlife (penSprites.ts): quads drawn, pages put on a context and their bytes, canvas bitmaps sent for birds, pages decoded and sent */ animalDraws?: number; pageUploads?: number; uploadedBytes?: number; bitmapTransfers?: number; pageLoads?: number; /** wildlife pages freed to stay in the budget */ evictions?: number; /** wildlife page bytes resident on the page side now */ residentBytes?: number }

const NO_GLOW = new Float32Array(32);
export interface PenGl {
  canvas: HTMLCanvasElement;
  /** set the size of the drawing area, in CSS pixels (nothing happens when it is the size it already has) */
  resize(w: number, h: number, dpr: number): void;
  /** draw the layers, back to front, over a cleared canvas; `night` (0..1) darkens and greys them as the CSS filter did; `life`: the pollen, leaves and fireflies over them (only a canvas made with a `LifeSpec`) */
  draw(layers: readonly DrawLayer[], windOn: boolean, night?: number, life?: LifeFrame, light?: PenLight, glow?: Float32Array): void;
  destroy(): void;
}

import { DAY, type PenLight } from './penLight';
import { penFlag } from './penPerf';
import { FRAG, VERT } from './penShaders';
import { pathTable } from '../domain/ground';
import { createPenLife, type LifeFrame, type LifeSpec, type PenLife } from './penLife';

const warned = new Set<string>();
const warnOnce = (msg: string) => { if (!warned.has(msg)) { warned.add(msg); console.warn(`[pen] ${msg}`); } };

/** Makes the drawing for one container, or null when WebGL cannot do it (then the page's own pictures stay). `onLost`: the context was taken away or a picture could not be uploaded. */
export function createPenGl(host: HTMLElement, before: Element | null, onLost: () => void, lifeSpec?: LifeSpec): PenGl | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  // everything made so far, freed together when something goes wrong or the drawing is stopped
  let life: PenLife | null = null, vs: WebGLShader | null = null, fs: WebGLShader | null = null, prog: WebGLProgram | null = null, buf: WebGLBuffer | null = null;
  const textures = new Map<string, WebGLTexture>();
  const painted = new Map<HTMLCanvasElement, { t: WebGLTexture; version: number; w: number; h: number }>();   // (pictures painted on a canvas: uploaded again when they change)
  let lost = false;
  const release = () => {
    textures.forEach(t => gl.deleteTexture(t)); textures.clear();
    painted.forEach(p => gl.deleteTexture(p.t)); painted.clear();
    life?.destroy(); life = null;
    if (buf) gl.deleteBuffer(buf);
    if (prog) gl.deleteProgram(prog);
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    buf = prog = vs = fs = null;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  const fail = (why: string) => { warnOnce(why); release(); return null; };

  // the shader needs 32-bit floats in the fragment stage (source columns run into the thousands); with less, the page's own pictures are used
  if (!(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0)) return fail('no highp float in fragment shaders: the pen keeps its page pictures');
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
    warnOnce(`shader did not compile: ${gl.getShaderInfoLog(s)}`);
    gl.deleteShader(s);
    return null;
  };
  vs = compile(gl.VERTEX_SHADER, VERT); fs = compile(gl.FRAGMENT_SHADER, FRAG);
  prog = gl.createProgram();
  if (!vs || !fs || !prog) return fail('could not make the pen shader');
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return fail(`shader program did not link: ${gl.getProgramInfoLog(prog)}`);
  gl.deleteShader(vs); gl.deleteShader(fs); vs = fs = null;   // (the program keeps what it needs)
  gl.useProgram(prog);
  buf = gl.createBuffer();
  if (!buf) return fail('could not make the pen buffer');
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog!, n);
  const u = { view: U('uView'), rect: U('uRect'), tex: U('uTex'), pic: U('uPic'), tile: U('uTile'), world: U('uWorld'), rows: U('uTileYs[0]'), pathCol: U('uPathCol[0]'), light: U('uLight'), glow: U('uGlow[0]'), scale: U('uScale'), scroll: U('uScroll'), mirror: U('uMirror'), flip: U('uFlip'), opacity: U('uOpacity'), tint: U('uTint'), night: U('uNight'), kind: U('uKind'), amp: U('uAmp'), push: U('uPush'), turb: U('uTurb'), wave: U('uWave'), wave2: U('uWave2'), phase: U('uPhase'), cycles: U('uCycles') };
  gl.uniform3fv(u.pathCol, pathTable());   // (the paths' colours: the same for every layer)
  gl.uniform1i(u.tex, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (lifeSpec) { life = createPenLife(gl, lifeSpec); if (!life) return fail('the pen life shader could not be made: the page keeps its animated pictures'); }

  const stop = () => { if (!lost) { lost = true; onLost(); } };
  const textureOf = (img: HTMLImageElement) => {
    let t = textures.get(img.src);
    if (t) return t;
    try {
      t = gl.createTexture() ?? undefined;
      if (!t) throw new Error('no texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('texture upload failed');
      textures.set(img.src, t);
      return t;
    } catch (e) {
      if (t) gl.deleteTexture(t);
      warnOnce(`could not upload ${img.src}: ${(e as Error).message}`);
      stop();   // (a picture that cannot be drawn would be missing for good: the page's pictures take over)
      return null;
    }
  };

  const paintedOf = (c: HTMLCanvasElement, version: number) => {
    let p = painted.get(c);
    if (p?.version === version) return p.t;
    if (!p) {
      const t = gl.createTexture();
      if (!t) { stop(); return null; }
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      painted.set(c, p = { t, version: 0, w: 0, h: 0 });
    }
    gl.bindTexture(gl.TEXTURE_2D, p.t);
    if (penFlag('noupload') && p.version) return p.t;   // (measuring: the picture stays as it was)
    if (p.w === c.width && p.h === c.height) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);   // (the same size: the texture's storage is kept, only its pixels are replaced)
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); p.w = c.width; p.h = c.height; }
    const pfu = (window as { __penPerf?: PenPerf }).__penPerf; if (pfu) pfu.uploads = (pfu.uploads ?? 0) + 1;
    p.version = version;
    return p.t;
  };

  let W = 1, H = 1, D = 1;
  const onContextLost = (e: Event) => { e.preventDefault(); stop(); };
  canvas.addEventListener('webglcontextlost', onContextLost);
  host.insertBefore(canvas, before);
  const pf0 = (window as { __penPerf?: PenPerf }).__penPerf; if (pf0) pf0.contexts++;

  return {
    canvas,
    resize(w, h, dpr) {
      w = Math.max(1, w); h = Math.max(1, h);
      if (w === W && h === H && dpr === D && canvas.width > 1) return;   // (setting the size clears the canvas and costs a new buffer: only when it changed)
      W = w; H = h; D = dpr;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(layers, windOn, night = 0, lifeFrame, light = DAY, glow = NO_GLOW) {
      if (lost) return;
      const pf = (window as { __penPerf?: PenPerf }).__penPerf;
      if (pf) pf.stageDraws++;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.view, W, H);
      gl.uniform1f(u.night, night);
      gl.uniform4f(u.light, ...light);
      gl.uniform4fv(u.glow, glow);
      let bound: WebGLTexture | undefined;
      for (const L of layers) {
        const img = L.img, sp = L.sprite;
        if (L.height <= 0 || L.opacity <= 0) continue;   // (a layer a scene has replaced, or faded out entirely)
        const canvas = img instanceof HTMLCanvasElement;
        if (canvas ? !sp?.version || sp.x >= W || sp.x + sp.w <= 0 : !img.complete || !img.naturalWidth) continue;
        const pw = canvas ? img.width : img.naturalWidth, ph = canvas ? img.height : img.naturalHeight;
        const atlas = L.atlas?.img.complete && L.atlas.img.naturalWidth ? L.atlas : undefined;
        const tex = atlas ? textureOf(atlas.img) : canvas ? paintedOf(img, sp!.version) : textureOf(img);
        if (!tex) return;
        if (tex !== bound) { gl.bindTexture(gl.TEXTURE_2D, tex); bound = tex; }
        gl.uniform4f(u.rect, sp ? sp.x : 0, L.top, sp ? sp.w : W, L.height);
        gl.uniform2f(u.pic, pw, ph);
        if (atlas) gl.uniform4f(u.tile, atlas.tile[0], atlas.tile[1], 1 / atlas.img.naturalWidth, 1 / atlas.img.naturalHeight);
        else gl.uniform4f(u.tile, 0, 0, 0, 0);
        gl.uniform4f(u.world, atlas?.world ?? 0, atlas?.ppw ?? 0, 0, 0);
        if (atlas?.rows) gl.uniform1fv(u.rows, atlas.rows);
        gl.uniform1f(u.scale, (L.height - (L.extra ?? 0)) / ph);
        gl.uniform1f(u.scroll, sp ? 0 : L.scroll);
        gl.uniform1f(u.mirror, L.mirror ? 1 : 0); gl.uniform1f(u.flip, L.flip ? 1 : 0);
        gl.uniform1f(u.opacity, L.opacity);
        const tn = L.tint; gl.uniform4f(u.tint, tn?.[0] ?? 1, tn?.[1] ?? 1, tn?.[2] ?? 1, tn?.[3] ?? 0);
        const s = L.sway;
        gl.uniform1f(u.kind, s && windOn ? s.kind : 0);
        if (s) { gl.uniform1f(u.amp, s.amp); gl.uniform1f(u.push, L.push); gl.uniform1f(u.turb, L.turb); gl.uniform1f(u.wave, L.wave); gl.uniform1f(u.wave2, L.wave2); gl.uniform1f(u.phase, s.phase); gl.uniform1f(u.cycles, s.cycles); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (pf) pf.layerDraws++;   // (layers really drawn; those off the canvas are skipped above)
      }
      if (life && lifeFrame) {   // the living things, over the scenery; then the scenery's own program, buffer and attribute are put back
        life.draw(W, H, lifeFrame);
        gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.remove();
      release();
      const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) pf.contexts--;
    },
  };
}
