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
  /** one picture drawn once, not a strip: where its left edge is and how wide it is, and a number that goes up when the (canvas) picture changes (0: nothing to draw yet) */
  sprite?: { x: number; w: number; version: number };
  top: number; height: number;
  /** how far the picture is scrolled along (a whole pixel count) */ scroll: number;
  /** a picture and its mirror image alternate (clouds, mountains), or one picture repeats (grass) */ mirror: boolean;
  /** the picture is turned round */ flip: boolean;
  opacity: number;
  sway?: Sway;
  /** the wind on this layer right now: a steady lean (signed, -1..1), how much of the swaying shows (0..1) and where its wave is (radians, 0..2π) */
  push: number; turb: number; wave: number; /** a second wave, at its own speed (another bounded angle: never a multiple of the first, which would jump when that wraps) */ wave2: number;
}

/** Counters a measuring script can ask for by putting an object like this at `window.__penPerf` before the page loads. */
export interface PenPerf { applyMs: number[]; frames: number; stageDraws: number; layerDraws: number; /** contexts alive now */ contexts: number; /** where the strip the Start Here sign stands on has been put (the page's own strip does not move while WebGL draws it) */ signStripX?: number; /** the wind on the nearest strip, as passed to the shader */ nearWind?: [number, number, number] }

export interface PenGl {
  canvas: HTMLCanvasElement;
  /** set the size of the drawing area, in CSS pixels (nothing happens when it is the size it already has) */
  resize(w: number, h: number, dpr: number): void;
  /** draw the layers, back to front, over a cleared canvas */
  draw(layers: readonly DrawLayer[], windOn: boolean): void;
  destroy(): void;
}

const VERT = `attribute vec2 p; uniform vec2 uView; uniform vec4 uRect; varying vec2 vLocal;
void main() {
  vLocal = p * uRect.zw;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uView.x * 2. - 1., 1. - px.y / uView.y * 2., 0., 1.);
}`;

/**
 * The picture is sampled in whole source pixels: the column and row are fixed first (`px`, `py`), then moved by a whole number of source pixels. The
 * move is an inverse lookup (we say where to take the colour from), so a positive wind takes it from the left and the picture moves right.
 */
const FRAG = `precision highp float;
varying vec2 vLocal;
uniform sampler2D uTex;
uniform vec2 uPic;
uniform float uScale, uScroll, uMirror, uFlip, uOpacity;
uniform float uKind, uAmp, uPush, uTurb, uWave, uWave2, uPhase, uCycles;
const float TAU = 6.2831853;
// the colour (premultiplied) of the source pixel at column px, row py, after the wind has moved it
vec4 pick(float px, float py) {
  float sx = px, sy = py;
  if (uKind > 0.5 && uKind < 1.5) {
    float tip = 1.0 - clamp(py / max(uPic.y - 1.0, 1.0), 0.0, 1.0);   // the tip of a blade moves most; the bottom row not at all
    float sway = sin(uWave + TAU * uCycles * px / uPic.x + uPhase);
    float bend = uAmp * tip * tip * (uPush * 0.6 + uTurb * 0.4 * sway);
    sx = px - floor(bend + 0.5);
  } else if (uKind > 1.5) {
    // a cloud is not pushed along as a whole (that would make the layer hop): it is warped by a smooth field of slow diagonal waves, so the rounded
    // moves form soft, cloud-shaped patches (not rows and columns). Whole waves per picture, so it repeats with it; the two phases are bounded angles
    // from the caller, each used as it is: scaling an angle that wraps would jump.
    float amp = uAmp * (0.4 + 0.6 * abs(uPush));
    float k = TAU * uCycles / (uPic.x * 2.0);
    float dx = amp * (0.65 * sin(k * px + 0.034 * py + uWave + uPhase) + 0.35 * sin(2.0 * k * px - 0.052 * py - uWave2 + uPhase * 1.7));
    float dy = amp * 0.5 * sin(k * px + 0.047 * py + uWave2 + uPhase * 0.6);
    sx = px - floor(dx * (0.5 + 0.5 * uTurb) + 0.5);
    sy = py - floor(dy * (0.5 + 0.5 * uTurb) + 0.5);
    if (sy < 0.0 || sy >= uPic.y) return vec4(0.0);   // nothing is stretched in from the edge
  }
  float period = uMirror > 0.5 ? uPic.x * 2.0 : uPic.x;
  float u = mod(sx, period);
  if (uMirror > 0.5 && u >= uPic.x) u = period - 1.0 - u;
  if (uFlip > 0.5) u = uPic.x - 1.0 - u;
  float v = clamp(sy, 0.0, uPic.y - 1.0);
  return texture2D(uTex, vec2((u + 0.5) / uPic.x, (v + 0.5) / uPic.y));
}
void main() {
  float py = floor(vLocal.y / uScale);
  gl_FragColor = pick(floor((vLocal.x + uScroll) / uScale), py) * uOpacity;
}`;

const warned = new Set<string>();
const warnOnce = (msg: string) => { if (!warned.has(msg)) { warned.add(msg); console.warn(`[pen] ${msg}`); } };

/** Makes the drawing for one container, or null when WebGL cannot do it (then the page's own pictures stay). `onLost`: the context was taken away or a picture could not be uploaded. */
export function createPenGl(host: HTMLElement, before: Element | null, onLost: () => void): PenGl | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  // everything made so far, freed together when something goes wrong or the drawing is stopped
  let vs: WebGLShader | null = null, fs: WebGLShader | null = null, prog: WebGLProgram | null = null, buf: WebGLBuffer | null = null;
  const textures = new Map<string, WebGLTexture>();
  const painted = new Map<HTMLCanvasElement, { t: WebGLTexture; version: number }>();   // (pictures painted on a canvas: uploaded again when they change)
  let lost = false;
  const release = () => {
    textures.forEach(t => gl.deleteTexture(t)); textures.clear();
    painted.forEach(p => gl.deleteTexture(p.t)); painted.clear();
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
  const u = { view: U('uView'), rect: U('uRect'), tex: U('uTex'), pic: U('uPic'), scale: U('uScale'), scroll: U('uScroll'), mirror: U('uMirror'), flip: U('uFlip'), opacity: U('uOpacity'), kind: U('uKind'), amp: U('uAmp'), push: U('uPush'), turb: U('uTurb'), wave: U('uWave'), wave2: U('uWave2'), phase: U('uPhase'), cycles: U('uCycles') };
  gl.uniform1i(u.tex, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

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
      painted.set(c, p = { t, version: 0 });
    }
    gl.bindTexture(gl.TEXTURE_2D, p.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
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
    draw(layers, windOn) {
      if (lost) return;
      const pf = (window as { __penPerf?: PenPerf }).__penPerf;
      if (pf) { pf.stageDraws++; pf.layerDraws += layers.length; }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.view, W, H);
      for (const L of layers) {
        const img = L.img, sp = L.sprite;
        if (L.height <= 0) continue;
        const canvas = img instanceof HTMLCanvasElement;
        if (canvas ? !sp?.version || sp.x >= W || sp.x + sp.w <= 0 : !img.complete || !img.naturalWidth) continue;
        const pw = canvas ? img.width : img.naturalWidth, ph = canvas ? img.height : img.naturalHeight;
        const tex = canvas ? paintedOf(img, sp!.version) : textureOf(img);
        if (!tex) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform4f(u.rect, sp ? sp.x : 0, L.top, sp ? sp.w : W, L.height);
        gl.uniform2f(u.pic, pw, ph);
        gl.uniform1f(u.scale, L.height / ph);
        gl.uniform1f(u.scroll, sp ? 0 : L.scroll);
        gl.uniform1f(u.mirror, L.mirror ? 1 : 0); gl.uniform1f(u.flip, L.flip ? 1 : 0);
        gl.uniform1f(u.opacity, L.opacity);
        const s = L.sway;
        gl.uniform1f(u.kind, s && windOn ? s.kind : 0);
        if (s) { gl.uniform1f(u.amp, s.amp); gl.uniform1f(u.push, L.push); gl.uniform1f(u.turb, L.turb); gl.uniform1f(u.wave, L.wave); gl.uniform1f(u.wave2, L.wave2); gl.uniform1f(u.phase, s.phase); gl.uniform1f(u.cycles, s.cycles); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
