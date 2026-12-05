import mountainsUrl from '../assets/mountainrange.png';
import treesUrl from '../assets/treeline.png';
import meadowUrl from '../assets/pen-meadow.png';   // the pen's four meadow layers stacked into one strip (the old raw meadow picture is gone)
import './loadCard.css';
import './worldIntro.css';

/**
 * The one loading screen between the pen and the 3D world (it replaces the old zoom-copy and the green "Loading the ground" box).
 *
 * A fixed WebGL canvas draws the pen's own scenery (sky, clouds, mountains, tree line, meadow) from the same pictures, in three acts, all in one fragment shader:
 *  1. OPEN   the picture grows from the pen's rectangle to the whole screen, magnified (one scale, never squashed) until its horizon sits where the world's does;
 *  2. LOAD   while the world builds the ground under it the picture comes alive: the meadow and sky stay as in the pen (no warping), hills rise
 *            behind the tree line as the percentage climbs, the trees sway and stretch up, clouds drift;
 *  3. OUT    at 100% the picture flies past the camera and dissolves from the horizon outwards (pixel blocks, near the horizon first), so the live 3D world, which
 *            has been drawing underneath all along, is what is left.
 * No WebGL2, no textures, or reduced motion: nothing is drawn and the caller carries on as if there were no intro (the world shows its own plain loading box).
 */

const HORIZON = 0.55;                 // where the world's horizon sits on screen (fraction of its height)
const OPEN_MS = 800, OUT_MS = 1400;   // the zoom open, the dissolve out
const FLY_MS = 900;                   // a moment at 100% before the way out
const HOLD_MS = 1500;                 // the loading act plays at least this long after the open, so it reads even when the ground is quick
const FAILSAFE_MS = 90000;            // never keep the player behind a cover that nothing will lift

export interface IntroOpts {
  /** The pen card to grow out of; absent when the world is opened directly (a link, a refresh): the picture then fills the screen from the start. */
  from?: Element | null;
  /** Changes the route; called once the picture covers the screen. */
  go?: () => void;
  /** Warms what the next screen needs while the picture opens. */
  preload?: () => void;
  label: string;
  hint?: string;
  /** Tips shown under the bar, one at a time, in a shuffled rotation (they are not tied to what is loading). */
  tips?: string[];
  /** No loading act: the world is already there (built behind Home), the picture only plays the way out: the pixel transition into it. */
  outNow?: boolean;
}

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uView, uRes;
uniform vec4 uRect;       // the pen scene's rectangle on screen (css px)
uniform vec3 uXf;         // scale, tx, ty of the opening zoom
uniform float uHz, uHzS;  // horizon: fraction of the scene's height; fraction of the screen's height
uniform float uProg, uOut, uTime, uWarp;
uniform sampler2D uMnt, uTree, uMead, uCloud;
out vec4 o;

float h11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h11(i), h11(i + 1.), f); }
float mir(float u) { float m = mod(u, 2.); return m > 1. ? 2. - m : m; }   // a picture and its mirror image, over and over: no seam

// a strip of a picture that repeats sideways: bottom edge at yb, height hF (both fractions of the scene's height), width = height * asp
vec4 strip(sampler2D t, float x, float ly, float yb, float hF, float asp, float H, float scroll, float sway) {
  float v = (yb - ly) / hF;
  if (v < 0. || v > 1.) return vec4(0.);
  float u = (x + scroll + sway * v) / (hF * H * asp);
  float px = hF * H * uXf.x * (uRes.y / uView.y);               // the picture's height in canvas pixels
  float lod = max(0., log2(float(textureSize(t, 0).y) / max(px, 1.)));
  return textureLod(t, vec2(mir(u), 1. - v), lod);
}

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float gp = uOut, gs = sin(3.14159265 * gp);
  float gpx = exp2(floor(log2(1. + 15. * pow(gs, 1.3))));        // the way out: the picture goes chunky, 1 > 2 > 4 > 8 > 16 pixels and back
  vec2 gcell = floor(fc / gpx); fc = (gcell + .5) * gpx;
  vec2 p = fc / uRes * uView;                                   // this pixel, in css px on screen
  vec2 hzP = vec2(uView.x * .5, uHzS * uView.y);
  vec2 q = hzP + (p - hzP) / (1. + uOut * 0.9);                 // on the way out the picture swells past the camera, from the horizon
  vec2 l = (q - uRect.xy - uXf.yz) / uXf.x;                     // the same point in the scene's own css px
  float H = uRect.w, lx = l.x, ly = l.y / H, hz = uHz;

  // sky (the pen's own gradient) and a cloud bank
  vec3 col = mix(vec3(.357, .498, .769), vec3(.788, .702, .651), smoothstep(0., .78, ly));
  vec4 c = strip(uCloud, lx, ly, .70 * hz, .60 * hz, 3., H, uTime * 10., 0.);
  col = col * (1. - c.a * .85) + c.rgb * .85;
  // mountains
  vec4 m = strip(uMnt, lx, ly, 1.03 * hz, .48 * hz, 3., H, uTime * 1.5, 0.);
  col = col * (1. - m.a * .9) + m.rgb * .9;
  // hills rising behind the tree line as the ground arrives: three bands, each a little taller than the last is dark
  for (int j = 0; j < 3; j++) {
    float fj = float(j), xs = lx / H * (2.2 + fj * 1.3) + fj * 7.3 + uTime * .03;
    float n = .6 * vnoise(xs * 3.) + .4 * vnoise(xs * 9. + 3.);
    float top = hz - uProg * (.24 - .05 * fj) * hz * (.35 + n);
    top = floor(top * 70.) / 70.;                                // stepped: pixel art
    if (ly > top && ly < hz * 1.06) col = mix(col, mix(vec3(.30, .42, .33), vec3(.13, .22, .14), fj / 2.) * (.85 + .3 * n), .88);
  }
  // tree line: sways, and stretches up as the picture turns into a world
  float stretch = 1. + .3 * uWarp;
  float tv = (1.03 * hz - ly) / (.22 * hz * stretch);
  vec4 t = strip(uTree, lx, ly, 1.03 * hz, .22 * hz * stretch, 3., H, uTime * 3., sin(uTime * 1.6 + lx * .015) * H * .004 * tv);
  col = col * (1. - t.a) + t.rgb;
  // meadow: flat as in the pen, then a ground plane streaming towards you
  float yTop = hz * .99;
  if (ly >= yTop) {
    float tt = clamp((ly - yTop) / (1. - yTop), 0., 1.);
    float hm = (1. - hz) + .01 * hz;
    float ar = 1086. / 249.;
    float tyF = (ly - (1. - hm)) / hm;
    float d = 1. / (tt + .1);
    float f = mix(1., .6 / (tt + .3), uWarp);
    float u = (lx - uRect.z * .5) / (hm * H * ar) * f + .5 + uTime * .02 * uWarp;
    float tyW = mir(d * .05 - uTime * .22);
    float ty = mix(tyF, tyW, uWarp);
    float px = hm * H * uXf.x * (uRes.y / uView.y) * mix(1., .5, uWarp);
    vec4 g = textureLod(uMead, vec2(mir(u), clamp(ty, 0., 1.)), min(2., max(0., log2(float(textureSize(uMead, 0).y) / max(px, 1.)))));
    col = col * (1. - g.a) + g.rgb;
    col = mix(col, vec3(.62, .70, .60), pow(1. - tt, 5.) * .55 * uWarp);   // haze where the ground meets the sky
  }
  // the way out: a diamond portal opens from the middle, a dithered edge with two green rings, the picture crunched to few colours as it goes; what is left of the picture is cut away to the live world
  col += vec3(1., .9, .6) * smoothstep(.10, 0., abs(p.y / uView.y - uHzS)) * uOut * (1. - uOut) * 1.2;
  vec2 gq = p / uView, gd = (gq - .5) * vec2(uView.x / uView.y, 1.);
  float gdist = abs(gd.x) + abs(gd.y);
  float gon = smoothstep(0., .08, gp) * (1. - smoothstep(.9, 1., gp));
  ivec2 bi = ivec2(mod(gcell, 4.));
  const float bm[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  float th = gdist + (bm[bi.x + bi.y * 4] / 16. - .5) * .2 * gon;
  float gR = 2.4 * smoothstep(.06, .95, gp), gw = .05 * gon;
  float gm = step(th, gR) * step(.001, gp);
  float ring1 = step(th, gR + gw) - gm, ring2 = step(th, gR + 2. * gw) - step(th, gR + gw);
  float lv = mix(256., 5., gs); col = floor(col * lv + .5) / lv;
  col = mix(col, vec3(.24, .86, .42), ring1);
  col = mix(col, vec3(.26, .9, .85), ring2 * .75);
  float a = max(1. - gm, max(ring1, ring2 * .75));
  o = vec4(col * a, a);
}`;

type Tex = HTMLImageElement;
const imgCache = new Map<string, Promise<Tex>>();
const loadImg = (src: string) => {
  let p = imgCache.get(src);
  if (!p) { p = new Promise<Tex>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); imgCache.set(src, p); p.catch(() => imgCache.delete(src)); }
  return p;
};
const SRC = { mnt: mountainsUrl, tree: treesUrl, mead: meadowUrl, cloud: '/assets/Clouds/pixelite-543x181-Cumulus1.png' };

const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Live {
  root: HTMLElement;
  bar: HTMLElement;
  pct: HTMLElement;
  target: number;
  endAsked: boolean;
  hint: HTMLElement;
  stop: (instant?: boolean) => void;
}
let live: Live | null = null;
let starting = false;

export const worldIntroActive = () => !!live;

/** The world reports how much of its ground is there (0..1). */
export function setWorldIntroProgress(p: number) { if (live) live.target = Math.max(live.target, Math.min(1, p)); }

/** What is really being loaded right now: only logged to the console (the screen shows tips), so a slow stage can be told apart. */
let lastStage = '';
export function setWorldIntroStatus(text: string) { if (live && text !== lastStage) { lastStage = text; console.info(`[world] ${Math.round(performance.now())} ms: ${text}`); } }

/** The ground is all there: play the way out. `instant`: take it down at once (the screen is being left). */
export function endWorldIntro(instant = false) {
  if (!live) return;
  live.target = 1;
  live.endAsked = true;
  if (instant) live.stop(true);
}

/** Starts the intro. Resolves true when it is running (the caller then keeps its own loading box hidden), false when it could not be (nothing was drawn). */
export async function startWorldIntro(o: IntroOpts): Promise<boolean> {
  if (live || starting) return !!live;
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  starting = true;
  try {
    const imgs = await Promise.race([
      Promise.all([loadImg(SRC.mnt), loadImg(SRC.tree), loadImg(SRC.mead), loadImg(SRC.cloud)]),
      new Promise<null>(r => setTimeout(() => r(null), 1500)),
    ]).catch(() => null);
    if (!imgs) return false;

    const vw = window.innerWidth, vh = window.innerHeight;
    const scene = o.from?.querySelector<HTMLElement>('.scene') ?? null;
    let r = { left: 0, top: 0, width: vw, height: vh }, hz = HORIZON, S = 1, TX = 0, TY = 0, grow = false;
    if (o.from && scene) {
      const b = scene.getBoundingClientRect();
      r = { left: b.left, top: b.top, width: b.width, height: b.height };
      const g = parseFloat((o.from as HTMLElement).style.getPropertyValue('--g')) || 0.69;
      hz = g - 0.07;   // the pen's own horizon (see Home's CSS)
      S = Math.max(vw / r.width, (HORIZON * vh) / (hz * r.height), ((1 - HORIZON) * vh) / ((1 - hz) * r.height));
      TX = vw / 2 - r.left - (S * r.width) / 2;
      TY = HORIZON * vh - r.top - S * hz * r.height;
      grow = true;
    }

    const cv = document.createElement('canvas');
    // low resolution, drawn big and pixelated: the look of the rest of the game, and cheap on a phone
    const PIX = Math.max(2, Math.round(Math.max(vw, vh) / 360));
    cv.width = Math.ceil(vw / PIX); cv.height = Math.ceil(vh / PIX);
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return false;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    gl.useProgram(prog);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const texs: WebGLTexture[] = [];
    ['uMnt', 'uTree', 'uMead', 'uCloud'].forEach((name, i) => {
      const t = gl.createTexture()!; texs.push(t);
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgs[i]);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(prog, name), i);
    });
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const uView = U('uView'), uRes = U('uRes'), uRect = U('uRect'), uXf = U('uXf'), uHz = U('uHz'), uHzS = U('uHzS'), uProg = U('uProg'), uOut = U('uOut'), uTime = U('uTime'), uWarp = U('uWarp');
    gl.viewport(0, 0, cv.width, cv.height);

    const root = document.createElement('div');
    root.className = 'wi-root';
    root.setAttribute('aria-hidden', 'true');
    cv.className = 'wi-canvas';
    const box = document.createElement('div'); box.className = 'wi-box lc';
    const title = document.createElement('div'); title.className = 'lc-title'; title.textContent = o.label;
    const barWrap = document.createElement('div'); barWrap.className = 'lc-bar';
    const bar = document.createElement('i'); barWrap.appendChild(bar);
    const pct = document.createElement('div'); pct.className = 'lc-pct'; pct.textContent = '0%';
    box.append(title, barWrap, pct);
    const hint = document.createElement('div'); hint.className = 'lc-tip'; box.appendChild(hint);
    const tips = (o.tips ?? (o.hint ? [o.hint] : [])).slice();
    for (let i = tips.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [tips[i], tips[j]] = [tips[j], tips[i]]; }
    let tipAt = 0;
    const tipTimer = tips.length ? window.setInterval(() => { hint.textContent = tips[tipAt++ % tips.length]; }, 2200) : 0;
    if (tips.length) hint.textContent = tips[tipAt++ % tips.length];
    root.append(cv, box);
    if (grow) root.style.clipPath = `inset(${r.top}px ${vw - r.left - r.width}px ${vh - r.top - r.height}px ${r.left}px)`;
    document.body.appendChild(root);

    let raf = 0, dead = false;
    const t0 = performance.now();
    let readyAt = o.outNow ? t0 - FLY_MS - 1 : 0, last = t0, shown = o.outNow ? 1 : 0, openedAt = grow ? 0 : t0, outAt = 0, wentOn = !grow, boxShown = false;
    const stop = (instant = false) => {
      if (dead) return;
      dead = true; cancelAnimationFrame(raf); clearTimeout(failsafe); clearInterval(tipTimer); lastStage = '';
      if (live === L) live = null;
      const done = () => { root.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
      if (instant) done(); else { root.style.transition = 'opacity .2s'; root.style.opacity = '0'; setTimeout(done, 250); }
    };
    const L: Live = { root, bar, pct, hint, target: o.outNow ? 1 : 0, endAsked: !!o.outNow, stop };
    live = L;
    const failsafe = window.setTimeout(() => stop(), FAILSAFE_MS);

    const frame = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const time = (now - t0) / 1000;
      // act 1: open
      let e = 1;
      if (grow) {
        const k = Math.min(1, (now - t0) / OPEN_MS); e = ease(k);
        const ins = { l: r.left * (1 - e), t: r.top * (1 - e), r: (vw - r.left - r.width) * (1 - e), b: (vh - r.top - r.height) * (1 - e) };
        root.style.clipPath = k >= 1 ? 'none' : `inset(${ins.t}px ${ins.r}px ${ins.b}px ${ins.l}px)`;
        if (k >= 1 && !openedAt) openedAt = now;
        if (k >= 1 && !wentOn && now - t0 > OPEN_MS + 30) { wentOn = true; o.go?.(); }
      }
      const opened = openedAt > 0;
      if (opened && !boxShown) { boxShown = true; if (!o.outNow) box.classList.add('on'); }
      // act 2: load. The shown percentage eases towards the real one
      shown += (L.target - shown) * Math.min(1, dt * 2.5);
      if (shown > 0.995 && L.target >= 1) shown = 1;
      bar.style.width = `${Math.round(shown * 100)}%`; pct.textContent = `${Math.round(shown * 100)}%`;
      // act 3: out, once the ground is all there and the loading act has been seen
      let out = 0;
      if (L.endAsked && shown >= 1 && !readyAt) readyAt = now;   // (ready: Bobr shouts FLY! for a moment before the portal opens)
      if (!outAt && readyAt && opened && (o.outNow || now - openedAt > HOLD_MS) && now - readyAt > FLY_MS) { outAt = now; box.classList.remove('on'); }
      if (outAt) { const k = Math.min(1, (now - outAt) / OUT_MS); out = ease(k); if (k >= 1) { stop(true); return; } }
      gl.uniform2f(uView, vw, vh); gl.uniform2f(uRes, cv.width, cv.height);
      gl.uniform4f(uRect, r.left, r.top, r.width, r.height);
      gl.uniform3f(uXf, 1 + (S - 1) * e, TX * e, TY * e);
      gl.uniform1f(uHz, hz); gl.uniform1f(uHzS, (r.top + TY * e + (1 + (S - 1) * e) * hz * r.height) / vh);
      gl.uniform1f(uProg, shown); gl.uniform1f(uOut, out); gl.uniform1f(uTime, time); gl.uniform1f(uWarp, 0);   // (the ground stays as the pen has it: only the way out transforms the picture)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    o.preload?.();   // warm the world's sprites and plane model while the picture opens
    raf = requestAnimationFrame(frame);
    return true;
  } catch (err) {
    console.warn('world intro failed', err);
    live?.stop(true);
    return false;
  } finally { starting = false; }
}

/** The pilot pressed FLY!: the pen's picture covers the screen and dissolves at once, in pixels, from the middle, into the game that is already there. Resolves when the picture is up (go on then). */
export const playWorldOut = (): Promise<boolean> => startWorldIntro({ label: '', outNow: true });
