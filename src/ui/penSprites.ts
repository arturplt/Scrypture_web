/**
 * The wildlife sprite pass: one textured quad from a rectangle on a compiled page (penWildlife.ts, scripts/build-wildlife-pages.py).
 * Shared by the worker (penWorker.ts); a page-side twin is left for later (without a worker the old canvas sprite stays).
 * Pages are uploaded once per context and kept until the generation changes; `bytes`/`uploads` feed the perf counters.
 * One draw per actor for now (the pilot has one): `draw` is the single place to turn into a batched, indexed quad list.
 */
export const SPRITE_VERT = `attribute vec2 p; uniform vec2 uView; uniform vec4 uRect; uniform vec4 uUV; varying vec2 vUV;
void main() {
  vUV = mix(uUV.xy, uUV.zw, p);
  vec2 px = uRect.xy + p * uRect.zw;
  gl_Position = vec4(px.x / uView.x * 2. - 1., 1. - px.y / uView.y * 2., 0., 1.);
}`;
/** premultiplied pages; the night treatment is the same as the scenery's (penShaders.ts) */
export const SPRITE_FRAG = `precision mediump float;
varying vec2 vUV; uniform sampler2D uTex; uniform float uOpacity, uNight;
void main() {
  vec4 c = texture2D(uTex, vUV) * uOpacity;
  if (uNight > 0.0) {
    c.rgb *= 1.0 - 0.5 * uNight;
    c.rgb = mix(vec3(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))), c.rgb, 1.0 - 0.25 * uNight);
  }
  gl_FragColor = c;
}`;

/** what one actor sends each frame (a Float32Array of this many numbers): the page, its rectangle on the page (pixels), where it goes inside the layer's picture (fractions of it), whether it is mirrored */
export const ACTOR = ['gen', 'page', 'sx', 'sy', 'sw', 'sh', 'fx', 'fy', 'fw', 'fh', 'flip'] as const;
export const ACTOR_N = ACTOR.length;

interface PageTex { t: WebGLTexture; w: number; h: number }

export class SpritePass {
  readonly prog: WebGLProgram;
  private loc: number;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private pages = new Map<number, PageTex>();
  /** pages sent to this context, and their bytes (RGBA8), since the last `take` */
  uploads = 0; bytes = 0; draws = 0;

  static make(gl: WebGLRenderingContext): SpritePass | null {
    const compile = (type: number, src: string) => { const s = gl.createShader(type); if (!s) return null; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = compile(gl.VERTEX_SHADER, SPRITE_VERT), fs = compile(gl.FRAGMENT_SHADER, SPRITE_FRAG), prog = gl.createProgram();
    if (!vs || !fs || !prog) return null;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    gl.deleteShader(vs); gl.deleteShader(fs);
    return gl.getProgramParameter(prog, gl.LINK_STATUS) ? new SpritePass(gl, prog) : null;
  }
  private constructor(private gl: WebGLRenderingContext, prog: WebGLProgram) {
    this.prog = prog;
    this.loc = gl.getAttribLocation(prog, 'p');
    for (const n of ['uView', 'uRect', 'uUV', 'uTex', 'uOpacity', 'uNight']) this.u[n] = gl.getUniformLocation(prog, n);
  }

  has(id: number) { return this.pages.has(id); }

  /** puts a page on the GPU (nearest, no mipmaps, clamped); the caller's texture binding is not restored */
  upload(id: number, src: TexImageSource, w: number, h: number) {
    const gl = this.gl;
    this.drop(id);
    const t = gl.createTexture(); if (!t) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.pages.set(id, { t, w, h });
    this.uploads++; this.bytes += w * h * 4;
  }
  drop(id: number) { const p = this.pages.get(id); if (p) { this.gl.deleteTexture(p.t); this.pages.delete(id); } }
  dropAll() { for (const id of [...this.pages.keys()]) this.drop(id); }

  /**
   * Draws one quad. `screen`: the layer's picture on the scene (x, y, w, h css px); the actor says where inside it (fractions).
   * Leaves this program current; `done()` hands the context back.
   */
  draw(W: number, H: number, a: Float32Array, screen: readonly [number, number, number, number], opacity: number, night: number, buf: WebGLBuffer): boolean {
    const gl = this.gl, pg = this.pages.get(a[1]);
    if (!pg) return false;
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(this.loc); gl.vertexAttribPointer(this.loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, pg.t);
    gl.uniform1i(this.u.uTex, 0); gl.uniform2f(this.u.uView, W, H);
    gl.uniform4f(this.u.uRect, screen[0] + a[6] * screen[2], screen[1] + a[7] * screen[3], a[8] * screen[2], a[9] * screen[3]);
    // the half texel stays inside the rectangle: the quad's edges are the trimmed frame's edges exactly
    const u0 = a[2] / pg.w, u1 = (a[2] + a[4]) / pg.w, v0 = a[3] / pg.h, v1 = (a[3] + a[5]) / pg.h;
    gl.uniform4f(this.u.uUV, a[10] ? u1 : u0, v0, a[10] ? u0 : u1, v1);
    gl.uniform1f(this.u.uOpacity, opacity); gl.uniform1f(this.u.uNight, night);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.draws++;
    return true;
  }
}
