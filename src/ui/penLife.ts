/**
 * The pen's living things in one WebGL pass: pollen rising, leaves falling, fireflies drifting and glowing.
 *
 * They used to be about 50 animated page elements (some blending with what was under them), which the browser had to composite over the WebGL canvases every frame: that, more than anything, made the pen choppy.
 * Now each is a quad in one static vertex buffer, and every one of them moves in the vertex shader as a function of (its seed, the time): JS writes a handful of uniforms a frame and nothing per creature, so a thousand cost about the same as ten.
 * The glow is added in the same pass (no `mix-blend-mode`). The pictures come from one small atlas. Sizes are in CSS pixels of the canvas, like the rest of penGl.
 *
 * The creatures are laid out by PenScene (the numbers are the ones the CSS animations used: same wander, same pulse, same fall).
 */

export interface PollenSpec { left: number; bottom: number; dur: number; delay: number; sway: number; size: number }
export interface LeafSpec { left: number; dur: number; delay: number; sway: number; size: number; maple: boolean }
export interface FlySpec { wx: number; top: number; dur: number; delay: number; pulse: number; z: number; dx: number; dy: number }
/** A firefly that hangs about something that moves (the Start Here sign, an item lying in the pen): its place comes from a slot of `LifeFrame.anchors` each frame, not from the world. */
export interface AnchoredFlySpec { slot: number; dur: number; delay: number; pulse: number; z: number; dx: number; dy: number }
/** A butterfly (kind 6: by night a moth; 24 species from the Lepidoptera pack's atlas) or a bee (kind 7, drawn by the shader itself as a few pixels): it wanders over the meadow, sliding with the ground like a firefly does (`z`: how near). */
export interface InsectSpec { kind: 6 | 7; wx: number; top: number; z: number; hue: number; speed: number; phase: number; flap: number }
export interface LifeSpec { /** how many trees shed pollen and leaves (a slot each in `LifeFrame.trees`), and how much of each a tree sheds */ trees: number; treePollen: number; treeLeaves: number; insects: readonly InsectSpec[]; /** the ones that keep something company (their slots are 0..n-1) */ anchored: readonly AnchoredFlySpec[]; pollen: readonly PollenSpec[]; leaves: readonly LeafSpec[]; flies: readonly FlySpec[]; /** where the pictures are, and how far a firefly's world repeats (pen widths) */ pollenUrl: string; leafUrl: string; mapleUrl: string; /** the butterflies and moths (scripts/build-lepidoptera.py) */ lepidopteraUrl: string; fireflyUrl: string; flySpan: number }

/** What one frame needs. `t` seconds on the scene's clock; `pos` where Bóbr is (the fireflies slide as the ground does); `night` 0..1; `unit` CSS pixels in one `--u`. */
export interface LifeFrame { /** butterflies at 1x (16 pixels of the UI unit each, whatever the pen's width): the onboarding's pen */ fixed?: boolean; /** how much of the ambient pollen, leaves and insects to draw, 0..1 (the quality governor's lever) */ density: number; /** three numbers a slot: where it hangs (pen widths from the middle), how high (share of the pen's height), 1 if it is there, else 0 */ anchors: Float32Array; /** the fireflies that give light to the ground (penGlow.ts): four numbers each */ glow: Float32Array; /** eight numbers a tree (a slot of `LifeSpec.trees`): where its crown is (from the middle, in pen widths), how high (share of the pen's height), where it stands (the same), the crown's half-width (pen widths), then how much pollen falls, how many leaves, and two spare */ trees: Float32Array; t: number; pos: number; night: number; unit: number; particles: boolean; fireflies: boolean }

export interface PenLife { draw(w: number, h: number, f: LifeFrame): void; destroy(): void }

/** The life atlas: the four 64-pixel pictures in a row, and under them the butterflies and moths (252 by 198). */
export const ATLAS_W = 256, ATLAS_H = 264;

const VS = (anchors: number, trees: number) => `#define ANCHORS ${Math.max(1, anchors)}
#define TREES ${Math.max(1, trees)}
attribute vec2 aC; attribute vec4 aP; attribute vec4 aQ; attribute float aK;
uniform vec2 uView; uniform float uT, uU, uPos, uOn, uSpan, uDay, uFix;
uniform vec3 uAnch[ANCHORS];
uniform vec4 uTree[TREES * 2];
float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
varying vec2 vUv; varying float vO; varying float vKind; varying vec3 vX;
const float TAU = 6.2831853;
vec3 leafAt(float u) {   // (x in sways, y in percent of the height, turn in degrees): the keyframes of the old leaf-fall animation, each interval in 24 steps
  float s = u * 4.0, i = floor(s), f = floor(fract(s) * 24.0) / 24.0;
  vec3 a, b;
  if (i < 0.5) { a = vec3(0.0, 0.0, 0.0); b = vec3(1.0, 25.0, 90.0); }
  else if (i < 1.5) { a = vec3(1.0, 25.0, 90.0); b = vec3(-0.5, 55.0, 200.0); }
  else if (i < 2.5) { a = vec3(-0.5, 55.0, 200.0); b = vec3(0.8, 80.0, 290.0); }
  else { a = vec3(0.8, 80.0, 290.0); b = vec3(0.0, 110.0, 380.0); }
  return mix(a, b, f);
}
float ease(float x) { return x * x * (3.0 - 2.0 * x); }
void main() {
  float W = uView.x, H = uView.y, k = aK;
  vec2 ctr; float size, rot = 0.0, op = 1.0, face = 1.0; vec3 xx = vec3(0.0);
  if (k < 0.5) {   // pollen: it comes off the crown of a grown tree and drifts down through the air, swaying, fading in and out
    float cyc = floor((uT + aP.w) / aP.z), u = fract((uT + aP.w) / aP.z), v = floor(u * 48.0) / 48.0;
    int e = int(-aP.x - 0.5);
    vec4 a = uTree[e * 2], b = uTree[e * 2 + 1];
    size = aQ.y * uU;
    float h1 = hash1(cyc * 3.1 + aQ.z), h2 = hash1(cyc * 7.7 + aQ.z * 5.3), fall = max(0.0, a.z - a.y);
    float sx = a.x + (h1 - 0.5) * 2.0 * a.w, sy = a.y + (h2 - 0.4) * 0.5 * fall;
    float run = 0.6 * (a.z - sy) * v;
    ctr = vec2((0.5 + sx) * W + aQ.x * uU * sin(v * TAU * 1.5 + h1 * TAU), (sy + 0.0) * H + run * H);
    op = 0.9 * clamp(v / 0.12, 0.0, 1.0) * clamp((1.0 - v) / 0.3, 0.0, 1.0) * b.x;
  } else if (k < 2.5) {   // a leaf (or a maple leaf): it lets go of a tree that is shedding and tumbles to the ground
    float cyc = floor((uT + aP.w) / aP.z), u = fract((uT + aP.w) / aP.z);
    int e = int(-aP.x - 0.5);
    vec4 a = uTree[e * 2], b = uTree[e * 2 + 1];
    size = aQ.y * uU;
    float h1 = hash1(cyc * 3.1 + aQ.z), h2 = hash1(cyc * 7.7 + aQ.z * 5.3), fall = max(0.0, a.z - a.y);
    float sx = a.x + (h1 - 0.5) * 2.0 * a.w, sy = a.y + (h2 - 0.5) * 0.5 * fall;
    vec3 key = leafAt(u);
    ctr = vec2((0.5 + sx) * W + key.x * aQ.x * uU, (sy + min(1.0, key.y / 100.0) * (a.z - sy)) * H);
    rot = key.z * TAU / 360.0;
    op = clamp((1.0 - u) / 0.1, 0.0, 1.0) * step(h1, b.y);   // (only as many leaves as the tree is shedding at the moment)
  } else if (k > 5.5) {   // a butterfly or a bee: wanders about over the meadow, turns the way it goes
    float z = aQ.x, sc = 0.45 + z * 1.1, dm = W / 1080.0, bee = k > 6.5 ? 1.0 : 0.0;
    size = 6.0 * 3.0 * dm * sc;
    float lod = 0.0;
    if (bee < 0.5) {   // a picture of 16, 8 or 4 pixels, whichever is nearest its size on screen, drawn a whole number of screen pixels to each of its own
      float want = uFix > 0.5 ? 16.0 * uU : 40.0 * dm * sc, px = want >= 13.0 ? 16.0 : want >= 6.0 ? 8.0 : 4.0;
      lod = px > 12.0 ? 0.0 : px > 6.0 ? 1.0 : 2.0;
      size = max(1.0, floor(want / px + 0.5)) * px;
    }
    // which time round the endless ground this one is (its cell): each time it comes round it is another colour, at another height, with another pace, and now and then it is not there; the same in the same place, whenever the pen is opened
    float cellf = floor((aP.x - uPos * (0.6 + 0.6 * z) + uSpan * 1.5) / uSpan);
    float h1 = fract(sin(cellf * 12.9898 + aP.w * 78.233) * 43758.5453), h2 = fract(sin(cellf * 39.346 + aP.w * 11.135) * 24634.6345);
    float tt = uT * aQ.z + aP.w + cellf * 7.3;
    float uu = mod(aP.x - uPos * (0.6 + 0.6 * z) + uSpan * 1.5, uSpan) - uSpan * 0.5;
    float m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z);
    float edge = clamp((0.5 - abs(uu) - 0.5 * m) / (0.5 * m), 0.0, 1.0);
    float sp = bee > 0.5 ? 2.2 : 1.0;
    vec2 wob = vec2(sin(tt * 0.8 * sp) + 0.45 * sin(tt * 1.9 * sp + 1.3), 0.5 * sin(tt * 1.1 * sp + 2.0) + 0.35 * sin(tt * 2.3 * sp));
    face = cos(tt * 0.8 * sp) + 0.85 * cos(tt * 1.9 * sp + 1.3);
    ctr = vec2((0.5 + uu) * W + wob.x * W * 0.07 * (0.5 + z), (aP.y + (h2 - 0.5) * 0.1) * H + wob.y * H * 0.035 * (0.5 + z));
    float moth = uOn;
    op = (bee > 0.5 ? uDay : max(uDay, moth)) * edge * (h1 > 0.18 ? 1.0 : 0.0);
    // which species (the 12 butterflies by day, the 12 moths by night), its wings spread or raised, and which size of picture
    xx = vec3(floor(fract(aQ.y + h1) * 11.999) + (uDay > 0.5 ? 0.0 : 12.0), step(0.5, fract(uT * aQ.w)), lod);
    ctr = floor(ctr + 0.5);
  } else {   // a firefly: a light on the meadow (4), a small halo (5) and its body (3), all on the same drift and pulse
    float z = aQ.x, sc = 0.45 + z * 1.1, dm = W / 1080.0;
    size = k > 4.5 ? 60.0 * dm * 1.2 * sc : k > 3.5 ? 60.0 * dm * 4.0 * sc : 64.0 * dm * 0.6 * sc;
    float uu, top = aP.y, there = 1.0;
    if (aP.x < 0.0) { vec3 an = uAnch[int(-aP.x - 0.5)]; uu = an.x; top = an.y; there = an.z; }   // (keeps something company: where it is comes from the caller)
    else uu = mod(aP.x - uPos * (0.6 + 0.6 * z) + uSpan * 1.5, uSpan) - uSpan * 0.5;
    float m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z);
    float edge = clamp((0.5 - abs(uu) - 0.5 * m) / (0.5 * m), 0.0, 1.0);   // (they fade out at the pen's edge)
    float ph = fract((uT + aP.w) / aP.z);
    vec2 dd = vec2(aQ.y, aQ.z) * W / 100.0, d;
    if (ph < 0.3) d = mix(vec2(0.0), vec2(dd.x, -0.6 * dd.y), ease(ph / 0.3));
    else if (ph < 0.65) d = mix(vec2(dd.x, -0.6 * dd.y), vec2(-0.7 * dd.x, dd.y), ease((ph - 0.3) / 0.35));
    else d = mix(vec2(-0.7 * dd.x, dd.y), vec2(0.0), ease((ph - 0.65) / 0.35));
    float pul = 0.5 - 0.5 * cos(TAU * (uT - fract(aP.x * 13.7) * 4.0) / aQ.w);
    ctr = vec2((0.5 + uu) * W, top * H) + d;
    op = (0.3 + 0.55 * pul) * (0.4 + z * 0.5) * uOn * edge * there;
  }
  vec2 c = aC * size;
  float cs = cos(rot), sn = sin(rot);
  c = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
  vec2 p = ctr + c;
  gl_Position = vec4(p.x / W * 2.0 - 1.0, 1.0 - p.y / H * 2.0, 0.0, 1.0);
  vUv = aC + 0.5; if (face < 0.0) vUv.x = 1.0 - vUv.x; vO = op; vKind = k; vX = xx;
}`;

const FS = `precision mediump float;
#define ATLAS_H ${ATLAS_H}.0
#define ATLAS_Y ${64 / ATLAS_H}
varying vec2 vUv; varying float vO; varying float vKind; varying vec3 vX;
uniform sampler2D uTex;
bool inR(float v, float a, float b) { return v >= a && v <= b; }
vec3 pal(float h) { return 0.5 + 0.5 * cos(6.2831853 * (h + vec3(0.0, 0.33, 0.67))); }
void main() {
  if (vO <= 0.002) discard;
  if (vKind < 3.5) {   // a picture from the atlas (pollen 0, leaf 1, maple 2, firefly body 3)
    vec4 c = texture2D(uTex, vec2((vKind + vUv.x) * 0.25, vUv.y) * vec2(1.0, ATLAS_Y));
    gl_FragColor = c * vO;
  } else if (vKind > 5.5) {   // a butterfly (a moth at night), from the atlas; or a bee, as a few pixels the shader draws itself
    if (vKind < 6.5) {   // a butterfly or a moth: its picture from the atlas (see scripts/build-lepidoptera.py: 18-pixel cells, 14 to a row, under the four pictures)
      float px = vX.z < 0.5 ? 16.0 : vX.z < 1.5 ? 8.0 : 4.0, cell = (vX.z * 24.0 + vX.x) * 2.0 + vX.y;
      vec2 at = vec2(mod(cell, 14.0) * 18.0, 64.0 + floor(cell / 14.0) * 18.0) + (18.0 - px) * 0.5 + floor(vUv * px * 0.9999) + 0.5;
      vec4 t = texture2D(uTex, at / vec2(256.0, ATLAS_H));
      if (t.a < 0.5) discard;
      gl_FragColor = vec4(t.rgb / t.a, 1.0) * vO;
      return;
    }
    float n = 6.0, col = floor(vUv.x * n), row = floor(vUv.y * n);
    vec3 c = vec3(0.0); float a = 0.0;
    {
      bool open = vX.y > 0.5;
      if (row == 3.0 && inR(col, 1.0, 4.0)) { c = (col == 1.0 || col == 3.0) ? vec3(0.98, 0.8, 0.12) : vec3(0.12, 0.09, 0.05); a = 1.0; }
      else if (row == 3.0 && col == 5.0) { c = vec3(0.2, 0.14, 0.08); a = 1.0; }
      else if (row == 4.0 && inR(col, 2.0, 3.0)) { c = vec3(0.98, 0.8, 0.12); a = 1.0; }
      else if ((open ? inR(row, 1.0, 2.0) : row == 2.0) && inR(col, 2.0, 3.0)) { c = vec3(0.9, 0.95, 1.0); a = 0.85; }
    }
    if (a < 0.5) discard;
    gl_FragColor = vec4(c * a, a) * vO;
  } else {   // a light: a soft round gradient, added to what is there
    float r = length(vUv - 0.5) * 2.0;
    vec3 c0, c1, c2; float a0, a1;
    if (vKind < 4.5) { c0 = vec3(190., 255., 90.) / 255.; c1 = vec3(150., 230., 60.) / 255.; c2 = vec3(140., 220., 50.) / 255.; a0 = 0.34; a1 = 0.13; }
    else { c0 = vec3(215., 255., 120.) / 255.; c1 = vec3(170., 235., 70.) / 255.; c2 = vec3(150., 220., 60.) / 255.; a0 = 0.28; a1 = 0.08; }
    float a = r < 0.636 ? mix(a0, a1, r / 0.636) : mix(a1, 0.0, clamp((r - 0.636) / 0.354, 0.0, 1.0));
    vec3 c = r < 0.636 ? mix(c0, c1, r / 0.636) : mix(c1, c2, clamp((r - 0.636) / 0.354, 0.0, 1.0));
    gl_FragColor = vec4(c * a * vO * 0.8, 0.0);
  }
}`;

const CORNERS: [number, number][] = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]];
const STRIDE = 11;   // floats a vertex: corner 2, p 4, q 4, kind 1

/** Makes the pass for this context, or null when it cannot (then the page's own animated pictures stay). The attribute pointers of the caller's program are the caller's to put back. */
/** The four life pictures on one canvas, loaded by the page (a worker has its own loader, penWorker.ts). */
export function loadAtlasFromPage(urls: readonly string[]): Promise<TexImageSource> {
  const imgs = urls.map(src => { const i = new Image(); i.src = src; return i; });
  return Promise.all(imgs.map(i => i.decode().catch(() => undefined))).then(() => {
    const c = document.createElement('canvas'); c.width = ATLAS_W; c.height = ATLAS_H;
    const g = c.getContext('2d'); if (!g) throw new Error('no 2d');
    g.imageSmoothingEnabled = false;
    drawAtlas(g, imgs.map(i => (i.naturalWidth > 0 ? i : null)));
    return c;
  });
}

/** Puts the life atlas together from its five pictures (pollen, leaf, maple, firefly, then the butterflies and moths): in the page or in a worker. */
export function drawAtlas(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, pics: readonly (CanvasImageSource | null)[]) {
  pics.forEach((p, k) => { if (!p) return; if (k < 4) g.drawImage(p, k * 64, 0, 64, 64); else g.drawImage(p, 0, 64); });
}

/** The pictures the atlas is made of, in order. */
export const atlasUrls = (s: LifeSpec) => [s.pollenUrl, s.leafUrl, s.mapleUrl, s.fireflyUrl, s.lepidopteraUrl];

export function createPenLife(gl: WebGLRenderingContext, spec: LifeSpec, atlas?: Promise<TexImageSource>): PenLife | null {
  const verts: number[] = [];
  const add = (kind: number, p: number[], q: number[]) => { for (const [cx, cy] of CORNERS) verts.push(cx, cy, ...p, ...q, kind); };
  // order in the buffer: the lights (added), the fireflies' bodies, then pollen and leaves; so a draw can take what it needs as one run
  const anch = (f: AnchoredFlySpec): [number[], number[]] => [[-(f.slot + 1), 0, f.dur, f.delay], [f.z, f.dx, f.dy, f.pulse]];
  for (const f of spec.flies) add(4, [f.wx, f.top, f.dur, f.delay], [f.z, f.dx, f.dy, f.pulse]);
  for (const f of spec.anchored) add(4, ...anch(f));
  for (const f of spec.flies) add(5, [f.wx, f.top, f.dur, f.delay], [f.z, f.dx, f.dy, f.pulse]);
  for (const f of spec.anchored) add(5, ...anch(f));
  const lights = verts.length / STRIDE;
  for (const f of spec.flies) add(3, [f.wx, f.top, f.dur, f.delay], [f.z, f.dx, f.dy, f.pulse]);
  for (const f of spec.anchored) add(3, ...anch(f));
  const bodies = verts.length / STRIDE - lights;
  const lists: [number, number[], number[]][][] = [
    spec.pollen.map(p => [0, [p.left, p.bottom, p.dur, p.delay], [p.sway, p.size, 0, 0]]),
    spec.leaves.map(l => [l.maple ? 2 : 1, [l.left, 0, l.dur, l.delay], [l.sway, l.size, 0, 0]]),
    // what the trees shed: each has its own pollen and leaves, laid out by a fixed scatter (the same every time the pen opens)
    Array.from({ length: spec.trees * spec.treePollen }, (_, i): [number, number[], number[]] => { const e = Math.floor(i / spec.treePollen), r = (n: number) => { const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); }; return [0, [-(e + 1), 0, 10 + r(1) * 8, r(2) * 18], [6 + r(3) * 14, 6 + r(4) * 5, r(5) * 50, 0]]; }),
    Array.from({ length: spec.trees * spec.treeLeaves }, (_, i): [number, number[], number[]] => { const e = Math.floor(i / spec.treeLeaves), r = (n: number) => { const x = Math.sin((i + 1) * 39.346 + n * 11.135) * 43758.5453; return x - Math.floor(x); }; return [r(6) < 0.3 ? 2 : 1, [-(e + 1), 0, 7 + r(1) * 4, r(2) * 11], [20 + r(3) * 30, 10 + r(4) * 6, r(5) * 50, 0]]; }),
    spec.insects.map(i => [i.kind, [i.wx, i.top, 0, i.phase], [i.z, i.hue, i.speed, i.flap]]),
  ];
  // (taken in turn, so that drawing only the first part of the run, when the quality governor asks for less, thins every kind evenly)
  for (let k = 0; lists.some(l => k < l.length); k++) for (const l of lists) if (k < l.length) add(...l[k]);
  const rest = verts.length / STRIDE - lights - bodies;

  const compile = (type: number, src: string) => { const s = gl.createShader(type); if (!s) return null; gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s; console.warn(`[pen] life shader did not compile: ${gl.getShaderInfoLog(s)}`); gl.deleteShader(s); return null; };
  const vs = compile(gl.VERTEX_SHADER, VS(spec.anchored.length, spec.trees)), fs = compile(gl.FRAGMENT_SHADER, FS), prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(`[pen] life program did not link: ${gl.getProgramInfoLog(prog)}`); gl.deleteProgram(prog); return null; }
  const buf = gl.createBuffer();
  if (!buf) { gl.deleteProgram(prog); return null; }
  const A = (n: string) => gl.getAttribLocation(prog, n), U = (n: string) => gl.getUniformLocation(prog, n);
  const at = { c: A('aC'), p: A('aP'), q: A('aQ'), k: A('aK') }, u = { view: U('uView'), t: U('uT'), u: U('uU'), pos: U('uPos'), fix: U('uFix'), on: U('uOn'), day: U('uDay'), span: U('uSpan'), anch: U('uAnch[0]'), tree: U('uTree[0]'), tex: U('uTex') };
  const prevBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, prevBuf);

  // the pictures: one row of four 64-pixel cells, put together when they have all come in (by the page, or by a worker: `atlas`), then one texture
  let tex: WebGLTexture | null = null, destroyed = false, source: TexImageSource | null = null;
  (atlas ?? loadAtlasFromPage(atlasUrls(spec))).then(a => { source = a; }).catch(() => {});
  const upload = () => {
    if (tex || destroyed || !source) return;
    tex = gl.createTexture(); if (!tex) return;
    const prev = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, prev);
    source = null;
  };

  return {
    draw(w, h, f) {
      upload();
      if (!tex) return;
      const drawFireflies = f.fireflies && f.night > 0.3, sprites = f.particles;
      if (!drawFireflies && !sprites) return;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const bytes = STRIDE * 4;
      for (const [loc, size, off] of [[at.c, 2, 0], [at.p, 4, 2], [at.q, 4, 6], [at.k, 1, 10]] as const) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, bytes, off * 4); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u.tex, 0); gl.uniform2f(u.view, w, h); gl.uniform1f(u.t, f.t); gl.uniform1f(u.u, f.unit); gl.uniform1f(u.pos, f.pos); gl.uniform1f(u.fix, f.fixed ? 1 : 0);
      gl.uniform1f(u.on, Math.max(0, Math.min(1, (f.night - 0.3) * 1.6))); gl.uniform1f(u.span, spec.flySpan); gl.uniform1f(u.day, Math.max(0, Math.min(1, 1 - f.night * 2.5)));
      if (spec.anchored.length) gl.uniform3fv(u.anch, f.anchors);
      if (spec.trees) gl.uniform4fv(u.tree, f.trees);
      if (drawFireflies) { gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, lights); }   // (the lights add to the scene under them)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const keep = Math.max(0, Math.min(rest, Math.round(rest / 6 * f.density) * 6)), first = drawFireflies ? lights : lights + bodies, count = (drawFireflies ? bodies : 0) + (sprites ? keep : 0);
      if (drawFireflies && !sprites) gl.drawArrays(gl.TRIANGLES, lights, bodies);
      else if (count > 0) gl.drawArrays(gl.TRIANGLES, first, count);
      for (const loc of [at.c, at.p, at.q, at.k]) gl.disableVertexAttribArray(loc);
    },
    destroy() { destroyed = true; gl.deleteBuffer(buf); gl.deleteProgram(prog); if (tex) gl.deleteTexture(tex); tex = null; },
  };
}
