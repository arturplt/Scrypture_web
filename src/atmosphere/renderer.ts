/**
 * WebGL2 instanced cloud renderer. One shared quad, one shared instance buffer (uploaded once a frame with bufferSubData, never reallocated), the three
 * atlas textures uploaded once, and one draw call for every cloud on screen. The shader reads the atlas with texelFetch at whole texel coordinates,
 * so nothing is ever filtered or bled: a sprite pixel is exactly `pxScale` device pixels square.
 */
import type { CloudAtlas } from './atlas';
import { STRIDE, type CloudDrawer, type DrawParams, type InstanceBuffer } from './instances';
import { BAKED } from './lighting';

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; layout(location=3) in vec4 i2; layout(location=4) in vec4 i3; layout(location=5) in vec4 i4;
uniform vec2 uView; uniform float uPx;
flat out vec4 vRect; flat out vec2 vOrigin; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC; flat out float vFlip; flat out float vScale;
void main() {
  float sc = abs(i0.z); bool flip = i0.z < 0.0; vec2 size = i1.zw;
  vec2 piv = vec2(flip ? size.x - i2.x : i2.x, i2.y);
  vec2 origin = i0.xy - piv * sc * uPx;                 // top-left, device px, y down
  vec2 p = origin + aCorner * size * sc * uPx;
  gl_Position = vec4(p / uView * 2.0 - 1.0, 0.0, 1.0); gl_Position.y = -gl_Position.y;
  vRect = i1; vOrigin = origin; vA = vec4(i0.w, i2.z, i2.w, i3.w); vB = vec4(i3.xyz, i4.x); vC = vec4(i4.yzw, 0.0); vFlip = flip ? 1.0 : 0.0; vScale = sc;
}`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
flat in vec4 vRect; flat in vec2 vOrigin; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC; flat in float vFlip; flat in float vScale;
uniform sampler2D uColor, uNormal, uHeight;
uniform vec2 uView; uniform float uPx;
uniform vec3 uSunDir, uSunCol, uMoonDir, uMoonCol, uRimCol, uHaze; uniform vec3 uBaked;
uniform float uRimK, uFlash, uBands; uniform int uMode; uniform int uNormals, uHeightOn;
out vec4 o;
const mat4 BAYER = mat4(0., 8., 2., 10.,  12., 4., 14., 6.,  3., 11., 1., 9.,  15., 7., 13., 5.);
float bayer(ivec2 p) { return (BAYER[p.x & 3][p.y & 3] + 0.5) / 16.0; }
vec3 band(vec3 v, float n) { return floor(v * n + 0.5) / n; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) - vOrigin;     // device px inside the sprite, y down
  ivec2 size = ivec2(vRect.zw), t = ivec2(floor(p / (vScale * uPx)));
  t = clamp(t, ivec2(0), size - 1);
  if (vFlip > 0.5) t.x = size.x - 1 - t.x;
  ivec2 a = ivec2(vRect.xy) + t;
  vec4 c = texelFetch(uColor, a, 0);
  if (c.a < 0.5) discard;
  float reveal = vA.x, opacity = vA.y, density = vA.w, haze = vB.w, seed = vC.x, lightK = vC.y;
  if (reveal < 0.999) { ivec2 s = ivec2(int(seed) & 3, (int(seed) >> 2) & 3); if (bayer(t + s) >= reveal) discard; }   // the reveal mask: pixel-sized ordered dither, steady (it does not shimmer)
  if (uMode == 1) { o = vec4(c.rgb, 1.0); return; }
  vec3 n = vec3(0.0, 0.0, 1.0); float h = 0.5;
  if (uNormals == 1 || uMode == 2) { n = normalize(texelFetch(uNormal, a, 0).rgb * 2.0 - 1.0); if (vFlip > 0.5) n.x = -n.x; }
  if (uHeightOn == 1 || uMode == 3) h = texelFetch(uHeight, a, 0).r;
  if (uMode == 2) { o = vec4(n * 0.5 + 0.5, 1.0); return; }
  if (uMode == 3) { o = vec4(vec3(h), 1.0); return; }
  vec3 base = uMode == 4 ? vec3(0.62) : c.rgb;
  vec3 col = base * vB.xyz;                                            // the light's colour and strength on this sprite (CPU: lighting.ts)
  if (uNormals == 1 && lightK > 0.0) {
    float dS = dot(n, uSunDir) - dot(n, uBaked), dM = dot(n, uMoonDir) - dot(n, uBaked);
    vec3 f = 1.0 + lightK * (uSunCol * (0.55 * dS) + uMoonCol * (0.45 * dM));      // a change from the baked light, not a second shading
    col *= band(clamp(f, 0.4, 1.7), uBands * 2.0);
    float edge = 1.0 - n.z, back = max(0.0, -uSunDir.z), facing = max(0.0, dot(normalize(n.xy + 1e-4), normalize(uSunDir.xy + 1e-4)));
    float rim = pow(edge, 1.5) * facing * (0.25 + back) * uRimK;
    if (uHeightOn == 1) { rim *= mix(1.0, smoothstep(0.1, 0.65, h), 0.7); col += uSunCol * 0.22 * smoothstep(0.62, 0.95, h) * max(dS, 0.0) * lightK; }
    col += uRimCol * (floor(rim * uBands + 0.5) / uBands) * 0.5 * lightK;
  }
  if (uFlash > 0.0) col = mix(col, vec3(0.86, 0.92, 1.0), uFlash * (0.2 + 0.45 * h)) + uFlash * 0.1;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, uHaze * (0.7 + 0.5 * lum), haze * 0.7);                // atmospheric perspective: towards the horizon colour
  col = mix(col, vec3(lum), haze * 0.3);                                // and less contrast
  if (uMode == 4) col = vec3(lum);
  if (uMode == 5) col = mix(col, vec3(fract(vA.z * 0.37), fract(vA.z * 0.61 + 0.3), fract(vA.z * 0.83 + 0.6)), 0.55);
  o = vec4(clamp(col, 0.0, 1.0), opacity);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`cloud shader: ${gl.getShaderInfoLog(s)}`);
  return s;
}
function texture(gl: WebGL2RenderingContext, img: TexImageSource, unit: number) {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);   // (colour, normal and height are all raw bytes: no sRGB decoding)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export class CloudGL implements CloudDrawer {
  readonly kind = 'webgl2' as const;
  readonly stats = { drawCalls: 0, textureBytes: 0, uploads: 0 };
  private gl: WebGL2RenderingContext; private prog: WebGLProgram; private vao: WebGLVertexArrayObject; private ibuf: WebGLBuffer; private quad: WebGLBuffer;
  private tex: WebGLTexture[] = []; private u: Record<string, WebGLUniformLocation | null> = {}; private cap = 0; private haveN = false; private haveH = false; private lost = false;

  /** Throws when WebGL2 is unavailable or the shader does not build: the caller then uses the 2D drawer. */
  constructor(readonly canvas: HTMLCanvasElement, atlas: CloudAtlas, capacity = 192) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.cap = capacity;
    const prog = gl.createProgram()!; gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`cloud program: ${gl.getProgramInfoLog(prog)}`);
    this.prog = prog;
    for (const n of ['uView', 'uPx', 'uColor', 'uNormal', 'uHeight', 'uSunDir', 'uSunCol', 'uMoonDir', 'uMoonCol', 'uRimCol', 'uHaze', 'uBaked', 'uRimK', 'uFlash', 'uBands', 'uMode', 'uNormals', 'uHeightOn']) this.u[n] = gl.getUniformLocation(prog, n);
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.ibuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); gl.bufferData(gl.ARRAY_BUFFER, capacity * STRIDE * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 5; k++) { gl.enableVertexAttribArray(1 + k); gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, STRIDE * 4, k * 16); gl.vertexAttribDivisor(1 + k, 1); }
    gl.bindVertexArray(null);   // (left unbound: a VAO left bound upsets other users of the context)
    this.tex[0] = texture(gl, atlas.color, 0); this.stats.textureBytes += atlas.color.width * atlas.color.height * 4;
    // the normal and height textures are always bound (the sampler needs something), but only read when asked for
    this.tex[1] = texture(gl, atlas.normal ?? atlas.color, 1); this.haveN = !!atlas.normal; if (atlas.normal) this.stats.textureBytes += atlas.normal.width * atlas.normal.height * 4;
    this.tex[2] = texture(gl, atlas.height ?? atlas.color, 2); this.haveH = !!atlas.height; if (atlas.height) this.stats.textureBytes += atlas.height.width * atlas.height.height * 4;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
  }
  get ok() { return !this.lost; }

  resize(w: number, h: number) { if (this.canvas.width !== w) this.canvas.width = w; if (this.canvas.height !== h) this.canvas.height = h; }

  draw(buf: InstanceBuffer, p: DrawParams) {
    const gl = this.gl; if (this.lost) return;
    gl.viewport(0, 0, p.width, p.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.stats.drawCalls = 0;
    if (!buf.count) return;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.data, 0, Math.min(buf.count, this.cap) * STRIDE); this.stats.uploads++;
    const u = this.u, l = p.light;
    for (let i = 0; i < 3; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); }
    gl.uniform1i(u.uColor, 0); gl.uniform1i(u.uNormal, 1); gl.uniform1i(u.uHeight, 2);
    gl.uniform2f(u.uView, p.width, p.height); gl.uniform1f(u.uPx, p.pxScale);
    gl.uniform3f(u.uSunDir, l.sunDir[0], l.sunDir[1], l.sunDir[2]); gl.uniform3f(u.uSunCol, l.sunCol[0] * l.sunK, l.sunCol[1] * l.sunK, l.sunCol[2] * l.sunK);
    gl.uniform3f(u.uMoonDir, l.moonDir[0], l.moonDir[1], l.moonDir[2]); gl.uniform3f(u.uMoonCol, l.moonCol[0] * l.moonK, l.moonCol[1] * l.moonK, l.moonCol[2] * l.moonK);
    gl.uniform3f(u.uRimCol, l.rimCol[0], l.rimCol[1], l.rimCol[2]); gl.uniform3f(u.uHaze, p.haze[0], p.haze[1], p.haze[2]); gl.uniform3f(u.uBaked, BAKED[0], BAKED[1], BAKED[2]);
    gl.uniform1f(u.uRimK, l.rimK); gl.uniform1f(u.uFlash, l.flash); gl.uniform1f(u.uBands, l.bands); gl.uniform1i(u.uMode, p.view);
    gl.uniform1i(u.uNormals, p.normals && this.haveN ? 1 : 0); gl.uniform1i(u.uHeightOn, p.height3d && this.haveH ? 1 : 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(buf.count, this.cap)); this.stats.drawCalls = 1;
    gl.bindVertexArray(null);
  }

  /** Normal and height textures that arrived after construction (a quality upgrade): uploaded once. */
  upgrade(atlas: CloudAtlas) {
    const gl = this.gl;
    if (atlas.normal && !this.haveN) { gl.deleteTexture(this.tex[1]); this.tex[1] = texture(gl, atlas.normal, 1); this.haveN = true; this.stats.textureBytes += atlas.normal.width * atlas.normal.height * 4; }
    if (atlas.height && !this.haveH) { gl.deleteTexture(this.tex[2]); this.tex[2] = texture(gl, atlas.height, 2); this.haveH = true; this.stats.textureBytes += atlas.height.width * atlas.height.height * 4; }
  }
  get hasNormals() { return this.haveN; } get hasHeight() { return this.haveH; }

  destroy() {
    const gl = this.gl; for (const t of this.tex) gl.deleteTexture(t);
    gl.deleteBuffer(this.ibuf); gl.deleteBuffer(this.quad); gl.deleteVertexArray(this.vao); gl.deleteProgram(this.prog);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
