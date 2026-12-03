/**
 * The pen's pictures drawn by a small WebGL shader, so grass and clouds can move a little in the wind.
 *
 * The scenery is still a stack of layers in the page (PenScene): they give the geometry (where each strip stands, how tall it is) and keep Bóbr's
 * place among them, but when WebGL works they are hidden and one canvas per container draws their pictures instead: the same picture, scaled the
 * same way with the nearest pixel (it is pixel art), scrolled by the same whole pixels, with the wind added in the shader. The wind moves rows of
 * the picture sideways by whole source pixels, so it stays crisp: grass tips sway (the top of a blade moves, its root stays), clouds drift and
 * shear a little. Without WebGL nothing changes: the pictures in the page are shown as before.
 */

/**
 * How a layer moves in the wind: `kind` 1 grass (tips sway), 2 cloud (rows drift); `amp` in source pixels, `speed` in radians a second.
 * `cycles`: how many waves fit along one picture (a whole number: the strip is the picture over and over, so the wind pattern must repeat with it, or
 * it would jump sideways each time the ground wraps round). `freq`: radians per source row, for the clouds' drift down the picture.
 */
export interface Sway { kind: 1 | 2; amp: number; speed: number; cycles: number; freq?: number; phase: number }

/** One layer to draw: all lengths in CSS pixels, except where it says source pixels. */
export interface DrawLayer {
  img: HTMLImageElement;
  top: number; height: number;
  /** how far the picture is scrolled along (a whole pixel count) */ scroll: number;
  /** a picture and its mirror image alternate (clouds, mountains), or one picture repeats (grass) */ mirror: boolean;
  /** the picture is turned round */ flip: boolean;
  opacity: number;
  sway?: Sway;
}

export interface PenGl {
  canvas: HTMLCanvasElement;
  /** set the size of the drawing area, in CSS pixels */
  resize(w: number, h: number, dpr: number): void;
  draw(layers: readonly DrawLayer[], secs: number, windOn: boolean): void;
  destroy(): void;
}

const VERT = `attribute vec2 p; uniform vec2 uView; uniform vec4 uRect; varying vec2 vLocal;
void main() {
  vLocal = p * uRect.zw;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uView.x * 2. - 1., 1. - px.y / uView.y * 2., 0., 1.);
}`;

const FRAG = `precision highp float;
varying vec2 vLocal;
uniform sampler2D uTex;
uniform vec2 uPic;
uniform float uScale, uScroll, uMirror, uFlip, uOpacity;
uniform float uTime, uKind, uAmp, uSpeed, uFreq, uPhase, uCycles;
const float TAU = 6.2831853;
void main() {
  float sx = (vLocal.x + uScroll) / uScale;
  float sy = vLocal.y / uScale;
  if (uKind > 0.5 && uKind < 1.5) {
    float tip = 1.0 - clamp(sy / uPic.y, 0.0, 1.0);   // the tip of a blade moves most, its root not at all
    float gust = 0.6 + 0.4 * sin(uTime * uSpeed * 0.31 + uPhase * 2.0);
    sx += uAmp * tip * tip * gust * sin(uTime * uSpeed + TAU * uCycles * sx / uPic.x + uPhase);
  } else if (uKind > 1.5) {
    sx += uAmp * sin(uTime * uSpeed + sy * uFreq + uPhase);
    sy += uAmp * 0.35 * sin(uTime * uSpeed * 0.7 + TAU * uCycles * sx / (uPic.x * 2.0) + uPhase * 1.7);
  }
  float fx = floor(sx);
  float period = uMirror > 0.5 ? uPic.x * 2.0 : uPic.x;
  float u = mod(fx, period);
  if (uMirror > 0.5 && u >= uPic.x) u = period - 1.0 - u;
  if (uFlip > 0.5) u = uPic.x - 1.0 - u;
  float v = clamp(floor(sy), 0.0, uPic.y - 1.0);
  gl_FragColor = texture2D(uTex, vec2((u + 0.5) / uPic.x, (v + 0.5) / uPic.y)) * uOpacity;
}`;

/** Makes the drawing for one container, or null when WebGL is not there (then the page's own pictures stay). `onLost`: the context was taken away. */
export function createPenGl(host: HTMLElement, before: Element | null, onLost: () => void): PenGl | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { view: U('uView'), rect: U('uRect'), tex: U('uTex'), pic: U('uPic'), scale: U('uScale'), scroll: U('uScroll'), mirror: U('uMirror'), flip: U('uFlip'), opacity: U('uOpacity'), time: U('uTime'), kind: U('uKind'), amp: U('uAmp'), speed: U('uSpeed'), freq: U('uFreq'), phase: U('uPhase'), cycles: U('uCycles') };
  gl.uniform1i(u.tex, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const textures = new Map<string, WebGLTexture>();
  const textureOf = (img: HTMLImageElement) => {
    let t = textures.get(img.src);
    if (!t) {
      t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      textures.set(img.src, t);
    }
    return t;
  };

  let W = 1, H = 1, lost = false;
  const onContextLost = (e: Event) => { e.preventDefault(); lost = true; onLost(); };
  canvas.addEventListener('webglcontextlost', onContextLost);
  host.insertBefore(canvas, before);

  return {
    canvas,
    resize(w, h, dpr) {
      W = Math.max(1, w); H = Math.max(1, h);
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(layers, secs, windOn) {
      if (lost) return;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.view, W, H);
      for (const L of layers) {
        const img = L.img;
        if (!img.complete || !img.naturalWidth || L.height <= 0) continue;
        gl.bindTexture(gl.TEXTURE_2D, textureOf(img));
        gl.uniform4f(u.rect, 0, L.top, W, L.height);
        gl.uniform2f(u.pic, img.naturalWidth, img.naturalHeight);
        gl.uniform1f(u.scale, L.height / img.naturalHeight);
        gl.uniform1f(u.scroll, L.scroll);
        gl.uniform1f(u.mirror, L.mirror ? 1 : 0); gl.uniform1f(u.flip, L.flip ? 1 : 0);
        gl.uniform1f(u.opacity, L.opacity);
        const s = L.sway;
        gl.uniform1f(u.kind, s && windOn ? s.kind : 0);
        if (s) { gl.uniform1f(u.time, secs); gl.uniform1f(u.amp, s.amp); gl.uniform1f(u.speed, s.speed); gl.uniform1f(u.freq, s.freq ?? 0); gl.uniform1f(u.phase, s.phase); gl.uniform1f(u.cycles, s.cycles); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.remove();
      textures.forEach(t => gl.deleteTexture(t));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
