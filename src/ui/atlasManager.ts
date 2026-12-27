import { anyCanvas, letGo } from './anyCanvas';
import type { PenLight } from './penLight';

export interface AtlasSprite {
  page: HTMLImageElement;
  normal: HTMLImageElement | null;
  u: number; v: number; sw: number; sh: number;
  x: number; y: number; w: number; h: number;
  flip: boolean;
}

// Four colour/normal pairs per draw. Preserve painter order even when
// overlapping sprites alternate between different shelves and LODs.
const SLOTS = 4, STRIDE = 10, CAPACITY = 2048;
const slots = Array.from({ length: SLOTS }, (_, i) => i);
const vert = `#version 300 es
layout(location=0) in vec4 dst;
layout(location=1) in vec4 src;
layout(location=2) in vec2 meta;
layout(location=3) in vec2 p;
uniform vec2 view;
out vec2 uv;
flat out vec2 material;
void main(){
  gl_Position = vec4((dst.xy + p * dst.zw) / view * vec2(2.,-2.) + vec2(-1.,1.), 0., 1.);
  uv = src.xy + p * src.zw;
  material = meta;
}`;
const frag = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec2 material;
uniform vec4 light;
${slots.map(i => `uniform highp sampler2D colour${i}, normal${i};`).join('\n')}
out vec4 pixel;
void main(){
  ivec2 at = ivec2(floor(uv));
  vec4 n = vec4(0.);
  ${slots.map(i => `${i ? 'else ' : ''}if (material.x == ${i}.) {
    pixel = texelFetch(colour${i}, at, 0);
    if (material.y != 0.) n = texelFetch(normal${i}, at, 0);
  }`).join('\n')}
  if (material.y == 0. || pixel.a == 0.) return;
  // Match catalogLight.shade, including mirrored normals and 16-step shading.
  float gain = 1.;
  if (n.a > 0. && any(greaterThan(n.rgb, vec3(0.)))) {
    vec3 face = normalize(n.rgb * 2. - 1.) * vec3(material.y, -1., 1.);
    gain = floor((.62 + .64 * max(0., dot(face,light.xyz))) * (16. / 1.004) + .5) / 16.;
  }
  pixel.rgb = min(vec3(pixel.a), pixel.rgb * (vec3(gain) + light.w * vec3(.13,0.,-.16)));
}`;

/** A private context for baking dense rows. The caller retains the completed
 * 2D row, so static scenes need no atlas draws between edits or light changes. */
export class AtlasManager {
  readonly stats = { draws: 0, instances: 0, uploads: 0, bytes: 0, evictions: 0 };
  private textures = new Map<HTMLImageElement, WebGLTexture>();
  private data = new Float32Array(CAPACITY * STRIDE);
  private canvas = anyCanvas(1, 1);
  private gl: WebGL2RenderingContext;
  private view: WebGLUniformLocation | null;
  private light: WebGLUniformLocation | null;

  constructor(private budget = 32 * 1024 * 1024) {
    const gl = this.canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    const program = gl.createProgram();
    if (!program) throw new Error('No atlas program');
    for (const [type, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('No atlas shader');
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Atlas link failed');
    gl.useProgram(program);
    this.view = gl.getUniformLocation(program, 'view');
    this.light = gl.getUniformLocation(program, 'light');
    for (const i of slots) {
      gl.uniform1i(gl.getUniformLocation(program, 'colour' + i), i * 2);
      gl.uniform1i(gl.getUniformLocation(program, 'normal' + i), i * 2 + 1);
    }
    // Keep one active per-vertex attribute for WebGL instancing validation.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [0, 1, 2]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 2 : 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DITHER);
  }

  drop(img: HTMLImageElement) {
    const texture = this.textures.get(img);
    if (!texture) return;
    this.gl.deleteTexture(texture);
    this.textures.delete(img);
    this.stats.bytes -= img.naturalWidth * img.naturalHeight * 4;
    this.stats.evictions++;
  }

  private prepare(sprites: readonly AtlasSprite[]) {
    const pages = new Set<HTMLImageElement>();
    for (const s of sprites) {
      pages.add(s.page);
      if (s.normal) pages.add(s.normal);
    }
    let bytes = 0;
    for (const p of pages) bytes += p.naturalWidth * p.naturalHeight * 4;
    if (bytes > this.budget) return false;
    // Pin the entire row before uploading so a later page cannot evict an earlier one.
    for (const p of this.textures.keys()) {
      if (pages.has(p)) bytes -= p.naturalWidth * p.naturalHeight * 4;
    }
    for (const p of this.textures.keys()) {
      if (this.stats.bytes + bytes <= this.budget) break;
      if (!pages.has(p)) this.drop(p);
    }
    const gl = this.gl;
    for (const p of pages) {
      let t = this.textures.get(p);
      if (t) this.textures.delete(p);
      else {
        t = gl.createTexture() ?? undefined;
        if (!t) throw new Error('Atlas allocation failed');
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Atlas upload failed');
        this.stats.uploads++;
        this.stats.bytes += p.naturalWidth * p.naturalHeight * 4;
      }
      this.textures.set(p, t);
    }
    return true;
  }

  paint(g: CanvasRenderingContext2D, sprites: readonly AtlasSprite[], w: number, h: number, light?: PenLight) {
    const gl = this.gl;
    if (!sprites.length || !this.prepare(sprites)) return false;
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) return false;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.view, w, h);
    if (light) gl.uniform4f(this.light, ...light);
    const pairs: AtlasSprite[] = [];
    let count = 0;
    const flush = () => {
      for (const i of slots) {
        // WebGL requires complete textures even for unused sampler branches.
        const s = pairs[i] ?? pairs[0];
        gl.activeTexture(gl.TEXTURE0 + i * 2);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.get(s.page)!);
        gl.activeTexture(gl.TEXTURE0 + i * 2 + 1);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.get(s.normal ?? s.page)!);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      this.stats.draws++;
      this.stats.instances += count;
      count = pairs.length = 0;
    };
    for (const s of sprites) {
      if (count === CAPACITY) flush();
      let slot = pairs.findIndex(p => p.page === s.page && p.normal === s.normal);
      if (slot < 0) {
        if (pairs.length === SLOTS) flush();
        slot = pairs.push(s) - 1;
      }
      const d = this.data;
      let i = count++ * STRIDE;
      d[i++] = s.x; d[i++] = s.y; d[i++] = s.w; d[i++] = s.h;
      d[i++] = s.flip ? s.u + s.sw : s.u; d[i++] = s.v;
      d[i++] = s.flip ? -s.sw : s.sw; d[i++] = s.sh;
      d[i++] = slot; d[i] = s.normal && light ? (s.flip ? -1 : 1) : 0;
    }
    flush();
    if (gl.isContextLost()) throw new Error('Atlas context lost');
    g.drawImage(this.canvas, 0, 0);
    return true;
  }

  destroy() {
    for (const p of this.textures.keys()) this.drop(p);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    letGo(this.canvas);
  }
}
