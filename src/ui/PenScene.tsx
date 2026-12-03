import { Fragment, useEffect, useRef } from 'react';
import { penView, SIGN_FAR } from './penView';
import { snap } from '../domain/snap';
import { createPenGl, type DrawLayer, type PenGl, type Sway } from './penGl';
import mountainsUrl from '../assets/mountainrange.png';
import treesUrl from '../assets/treeline.png';
import { moonAt, moonPhase, nightness, sunAt, type Body } from '../domain/skybodies';
import fireflyUrl from '../assets/firefly.png';
import grass1 from '../assets/meadow_01_distant_seamless.png';
import grass2 from '../assets/meadow_02_middle_seamless.png';
import grass3 from '../assets/meadow_03_near_seamless.png';
import grass4 from '../assets/meadow_04_foreground_seamless.png';

/**
 * The scenery behind Bóbr in his pen, from the same pictures as the world view's skybox: clouds, mountains and the tree line, each a strip
 * that slides past at its own speed (far = slow), so Bóbr, standing in the middle, looks to be walking. A strip is the picture and its
 * mirror image, three times over, slid by exactly one pair: the loop has no seam, whatever the picture's edges look like.
 * The strips are moved by Bóbr's walking (`penView.pos`, set by BobrPen each frame): standing still, nothing moves. `far` is how much of the
 * ground's speed a strip keeps (the ground and the items on it are 1).
 */
// `wind`: how fast a strip drifts on its own, in pixels a second, whether he walks or not (the clouds)
type Layer = { src: string; cls: string; far: number; wind: number; plain?: boolean; n?: number; d?: number; flip?: boolean; off?: number; k?: string; /** how the wind moves it (WebGL only, see penGl.ts) */ sway?: Sway };
const SKY_LAYERS: Layer[] = [
  { src: '/assets/Clouds/pixelite-543x181-Cirrus3.png', cls: 'scene-cirrus', far: 0.01, wind: 3, sway: { kind: 2, amp: 1.4, speed: 0.27, freq: 0.05, cycles: 3, phase: 0.4 } },
  { src: '/assets/Clouds/pixelite-543x181-Stratocumulus2.png', cls: 'scene-strato', far: 0.025, wind: 6, sway: { kind: 2, amp: 1.8, speed: 0.33, freq: 0.045, cycles: 3, phase: 1.9 } },
  { src: '/assets/Clouds/pixelite-543x181-Cumulus1.png', cls: 'scene-clouds', far: 0.04, wind: 10, sway: { kind: 2, amp: 2.2, speed: 0.4, freq: 0.04, cycles: 4, phase: 3.1 } },
  { src: mountainsUrl, cls: 'scene-mountains', far: 0.2, wind: 0 },
];

  // the ground is a stack of grass strips in front of the tree line, far to near: `d` is how far down the ground a strip stands (0: the horizon, 1: the bottom edge), `far` how fast it slides (nearer = faster), `n` its height in source pixels, `off` how far along (in pictures) it starts, `flip` mirrored. The distant strip is used several times among the others. They tile on their own: no mirroring needed. The one at Bóbr's own speed (`sign`) carries the items and the Start Here sign.
  // fifteen strips, far to near (closest first they are 02, 03, 04, 01, 03, 01, 02, 03, 02, 01, 01, 02, 01, 01, 01); the Start Here sign stands between the last two and moves at the speed of the second from the nearest (SIGN_FAR)
const GRASS: Layer[] = [
    [grass1, 9, 0.000, 0.5, 0, 0.0],
    [grass1, 9, 0.042, 0.54, 1, 0.55],   // (one more distant strip, the last one behind the tree line)
    [grass1, 9, 0.083, 0.583, 1, 0.37],
    [grass1, 9, 0.167, 0.667, 0, 0.74],
    [grass2, 15, 0.208, 0.708, 0, 0.3],   // (a mid strip stuck in among the distant ones)
    [grass1, 9, 0.250, 0.75, 1, 0.11],
    [grass2, 15, 0.333, 0.833, 0, 0.48],
    [grass3, 21, 0.417, 0.917, 1, 0.85],
    [grass2, 15, 0.500, 1, 0, 0.22],
    [grass1, 9, 0.583, 1.067, 1, 0.59],
    [grass3, 21, 0.667, 1.133, 0, 0.96],
    [grass1, 9, 0.750, 1.2, 1, 0.33],
    [grass4, 26, 0.833, 1.267, 0, 0.7],
    [grass3, 21, 0.917, SIGN_FAR, 1, 0.07],   // (the second copy from the nearest: it stays behind the Start Here sign, in the 'over' scene; only the last strip is drawn over the sign)
    [grass2, 15, 1.000, 1.4, 0, 0.44],
  ].map(([src, n, d, far, flip, off], i) => ({ src: src as string, cls: `scene-grass${far === SIGN_FAR ? ' scene-signline' : ''}`, far: far as number, wind: 0, plain: true, n: n as number, d: d as number, flip: !!flip, off: off as number, k: `g${i}`, sway: { kind: 1 as const, amp: ({ 9: 0.9, 15: 1.3, 21: 1.7, 26: 2.2 } as Record<number, number>)[n as number] ?? 1.2, speed: 1.5 + (i % 3) * 0.12, cycles: 6, phase: i * 1.3 } }));

/** The tree line stands two strips in: in front of the two farthest grass strips (just the meadow the trees stand in), behind the rest, which cover the feet of the trees. */
const TREES: Layer = { src: treesUrl, cls: 'scene-trees', far: 0.5, wind: 0 };
const BEHIND_TREES = 2;   // (the two farthest strips)
const LAYERS: Layer[] = [...SKY_LAYERS, ...GRASS.slice(0, BEHIND_TREES), TREES, ...GRASS.slice(BEHIND_TREES)];

/** Things that float about: pollen rises and wanders, leaves tumble down. Laid out once; each moves by its own CSS animation. */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const POLLEN = Array.from({ length: 14 }, (_, i) => ({ left: rnd(i, 1) * 100, bottom: rnd(i, 2) * 40, dur: 9 + rnd(i, 3) * 8, delay: -rnd(i, 4) * 17, sway: 10 + rnd(i, 5) * 22, size: 6 + rnd(i, 11) * 5 }));
const LEAVES = Array.from({ length: 7 }, (_, i) => ({ left: rnd(i, 6) * 100, dur: 11 + rnd(i, 7) * 9, delay: -rnd(i, 8) * 20, sway: 20 + rnd(i, 9) * 40, src: i % 3 === 2 ? 'leaf_maple' : 'leaf', size: 10 + rnd(i, 10) * 6 }));

/** the moon's disc, 16 pixels across, lit as the phase says (right side while it grows, left while it shrinks; the rest a faint earthshine) */
function drawMoon(c: HTMLCanvasElement, phase: number) {
  const g = c.getContext('2d'); if (!g) return;
  const N = 16, cos = Math.cos(2 * Math.PI * phase), waxing = phase < 0.5;
  g.clearRect(0, 0, N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (x + 0.5 - N / 2) / (N / 2), ny = (y + 0.5 - N / 2) / (N / 2), r2 = nx * nx + ny * ny;
    if (r2 > 1) continue;
    const w = Math.sqrt(1 - ny * ny), lit = waxing ? nx > cos * w : nx < -cos * w;
    // a few craters, so the lit face is not flat
    const crater = (nx + 0.3) ** 2 + (ny - 0.25) ** 2 < 0.06 || (nx - 0.35) ** 2 + (ny + 0.3) ** 2 < 0.03 || (nx - 0.1) ** 2 + (ny - 0.45) ** 2 < 0.02;
    g.fillStyle = lit ? (crater ? '#c9c7b4' : '#f1efdc') : 'rgba(60,70,110,0.55)';
    g.fillRect(x, y, 1, 1);
  }
}
function drawSun(c: HTMLCanvasElement) {
  const g = c.getContext('2d'); if (!g) return;
  const N = 16;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2);
    if (r > 1) continue;
    g.fillStyle = r < 0.55 ? '#fff6b8' : r < 0.8 ? '#ffd84a' : '#ffa62b';
    g.fillRect(x, y, 1, 1);
  }
}

/** Fireflies: at night they drift over the lower half of the pen, each lighting up what is near it (a soft additive glow that pulses). Laid out once; each moves by its own CSS animation. */
/** the fireflies live in the pen's endless world, like the sticks and the sign: `wx` is where one hangs (in pen widths, wrapping every FLY_SPAN), and it slides past as Bóbr walks, nearer ones faster */
const FLY_SPAN = 1.6;
const FLIES: { z: number; wx: number; top: number; dx: number; dy: number; dur: number; delay: number; pulse: number; pdelay: number; /** a sign firefly: where it hangs, in pen widths from the sign */ sign?: number }[] = Array.from({ length: 14 }, (_, i) => { const z = rnd(i, 29); return { z, wx: rnd(i, 21) * FLY_SPAN, top: 38 + z * 34 + rnd(i, 30) * 4, dx: (rnd(i, 23) - 0.5) * 24 * (0.5 + z), dy: (rnd(i, 24) - 0.5) * 12 * (0.5 + z), dur: 9 + rnd(i, 25) * 9 + (1 - z) * 6, delay: -rnd(i, 26) * 18, pulse: 1.6 + rnd(i, 27) * 2.2, pdelay: -rnd(i, 28) * 4 }; }).concat(Array.from({ length: 5 }, (_, i) => { const z = 0.65 + rnd(i, 31) * 0.3; return { z, wx: 0, sign: (rnd(i, 32) - 0.5) * 0.24, top: 70 + rnd(i, 33) * 22, dx: (rnd(i, 34) - 0.5) * 14, dy: (rnd(i, 35) - 0.5) * 8, dur: 8 + rnd(i, 36) * 6, delay: -rnd(i, 37) * 14, pulse: 1.6 + rnd(i, 38) * 2.2, pdelay: -rnd(i, 39) * 4 }; })).sort((a, b) => a.z - b.z);   // (five of them hang about the Start Here sign and move with it) z: how near (0 far and small and dim, low in the picture; 1 near, big, bright and quick)

/** The sun's glow: a small fragment shader (a hot core, a corona and slowly turning rays, orange when the sun is low). Returns a stop function; with no WebGL the CSS glow around the sun is all there is. */
function startSunGlow(canvas: HTMLCanvasElement, state: { on: boolean; up: number }): () => void {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return () => {};
  const sh = (type: number, src: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 v; uniform float uT; uniform float uWarm;
    void main(){
      float r = length(v), a = atan(v.y, v.x);
      float core = exp(-r * 2.8) * 0.8 + exp(-r * 9.) * 0.6;
      float rays = pow(clamp(sin(a * 9. + uT * 0.25) * 0.5 + 0.5 + sin(a * 15. - uT * 0.17) * 0.3, 0., 1.), 2.) * exp(-r * 3.2) * 0.4;
      float flick = 0.92 + 0.08 * sin(uT * 1.9) + 0.04 * sin(uT * 3.7 + a * 3.);
      float i = (core * 0.9 + rays) * flick * smoothstep(1., 0.55, r);
      vec3 col = mix(vec3(1., 0.88, 0.45), vec3(1., 0.42, 0.12), uWarm);
      gl_FragColor = vec4(col * i, i);
    }`));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(prog, 'uT'), uWarm = gl.getUniformLocation(prog, 'uWarm');
  gl.viewport(0, 0, canvas.width, canvas.height);
  let raf = 0, last = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!state.on || now - last < 33) return;   // (only while the sun is up, about 30 frames a second)
    last = now;
    const k = Math.max(0, Math.min(1, (state.up - 0.05) / 0.45));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uT, (now - t0) / 1000); gl.uniform1f(uWarm, 1 - k * k * (3 - 2 * k));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

export function PenScene() {
  const glow = useRef<HTMLCanvasElement>(null), sunState = useRef({ on: false, up: 1 }), sun = useRef<HTMLCanvasElement>(null), moon = useRef<HTMLCanvasElement>(null);
  useEffect(() => {   // the real sun and moon: placed by the local clock, re-placed every 15 s (they move too slowly to see)
    if (sun.current) drawSun(sun.current);
    let lastPhase = -1;
    const place = (el: HTMLElement | null, b: Body) => {
      if (!el) return;
      el.style.display = b.up < -0.02 ? 'none' : '';
      el.style.left = `${b.x * 100}%`;
      el.style.bottom = `${8 + Math.max(0, b.up) * 72}%`;
    };
    const update = () => {
      const now = clock(), ph = moonPhase(now), sb = sunAt(now);
      place(sun.current, sb); place(glow.current, sb); place(moon.current, moonAt(now));
      sunState.current.on = sb.up > -0.02; sunState.current.up = sb.up;
      if (moon.current && Math.abs(ph - lastPhase) > 0.002) { lastPhase = ph; drawMoon(moon.current, ph); }
      const host = sun.current?.closest('.scene')?.parentElement, n = nightness(sb);   // night darkens the scenery (all its layers, the nearest grass too) and Bóbr, not the icons and speech bubbles over the pen
      if (host) { host.style.setProperty('--night', n.toFixed(3)); if (n > 0.005) host.dataset.night = ''; else delete host.dataset.night; }
    };
    // testing: `?sky=10` plays whole days, one every 10 seconds (the moon goes through its phases too), starting from now
    const fast = Number(new URLSearchParams(location.search).get('sky')) || 0, t0 = Date.now();
    const clock = () => (fast > 0 ? new Date(t0 + ((Date.now() - t0) / (fast * 1000)) * 86400000) : new Date());
    update();
    const stopGlow = glow.current ? startSunGlow(glow.current, sunState.current) : () => {};
    const id = setInterval(update, fast > 0 ? 100 : 15000);
    return () => { clearInterval(id); stopGlow(); };
  }, []);
  const root = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // `apply` places every strip, the fireflies and the layer order from penView, once a frame. BobrPen calls it right after it has moved Bóbr (see penView.apply), so the ground and the sign are always from the same position; with no BobrPen (the onboarding) this scene runs its own loop.
    // Sizes are measured once, and again only when something resizes (reading them every frame forces a layout each time).
    let raf = 0, sceneH = 0, bases: number[] = [], dirty = true;
    const periods = new Map<HTMLElement, number>(), placed = new Map<HTMLElement, number>();   // a strip's length, and where it was last put
    const layers = () => [...Array.from(root.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? []), ...Array.from(over.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? []), ...Array.from(top.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? [])];   // (a grass strip lives in one scene or the other, see below)
    const flyRigs = Array.from(root.current?.parentElement?.querySelectorAll<HTMLElement>(':scope > .ff-rig') ?? []);
    let flyPos = NaN, flySignX = NaN;
    const t0 = performance.now();
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // the pictures: drawn by a shader per container (penGl.ts) when WebGL works, so the grass and clouds can sway; the layers in the page then only give the geometry
    const geom = new Map<HTMLElement, { top: number; height: number; opacity: number; img: HTMLImageElement | null }>(), scroll = new Map<HTMLElement, number>();
    const stage: { host: HTMLElement | null; gl: PenGl | null }[] = [root.current, over.current, top.current].map(host => ({ host, gl: null }));
    const stopGl = () => { stage.forEach(st => { st.gl?.destroy(); st.gl = null; st.host?.removeAttribute('data-gl'); }); };
    if (typeof WebGLRenderingContext !== 'undefined') {
      stage.forEach(st => { if (st.host) st.gl = createPenGl(st.host, st.host.querySelector(':scope > .scene-fx'), () => stopGl()); });
      if (stage.some(st => !st.gl)) stopGl(); else stage.forEach(st => st.host?.setAttribute('data-gl', ''));
    }
    const ratio = () => (typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { dirty = true; }) : null;
    if (root.current) ro?.observe(root.current);
    layers().forEach(l => ro?.observe(l));
    const onLoad = () => { dirty = true; };   // (a picture that has just loaded changes its strip's length)
    root.current?.addEventListener('load', onLoad, true);
    const measure = () => {
      dirty = false; periods.clear(); placed.clear();
      const all = layers();
      // a strip's length is exactly its picture's width as drawn (the picture scaled to the strip's height, which is not a whole number of pixels): measuring the page's rounded widths made it a few pixels off, and the ground jumped sideways each time it wrapped round
      all.forEach(layer => { const L = LAYERS[+layer.dataset.i!], im = layer.querySelector('img'); if (L && im && im.naturalWidth > 0) periods.set(layer, im.naturalWidth * layer.getBoundingClientRect().height / im.naturalHeight * (L.plain ? 1 : 2)); });   // (one picture-and-mirror pair; a plain strip: one picture)
      const host = root.current;
      if (host) { sceneH = host.clientHeight; bases = []; all.forEach(e => { bases[+e.dataset.i!] = (sceneH - e.offsetTop - e.offsetHeight) / (sceneH || 1); }); }
      geom.clear();
      all.forEach(e => { const r = e.getBoundingClientRect(), pr = e.parentElement?.getBoundingClientRect(); geom.set(e, { top: r.top - (pr?.top ?? 0), height: r.height, opacity: parseFloat(getComputedStyle(e).opacity) || 1, img: e.querySelector('img') }); });   // (whole-number offsets would not match how the picture is scaled)
      stage.forEach(st => { if (st.gl && st.host) st.gl.resize(st.host.clientWidth, st.host.clientHeight, ratio()); });
    };
    const drawGl = (secs: number) => {
      stage.forEach(st => {
        if (!st.gl || !st.host) return;
        const list: DrawLayer[] = [];
        st.host.querySelectorAll<HTMLElement>(':scope > .scene-layer').forEach(e => {
          const L = LAYERS[+e.dataset.i!], g = geom.get(e);
          if (L && g?.img) list.push({ img: g.img, top: g.top, height: g.height, scroll: scroll.get(e) ?? 0, mirror: !L.plain, flip: !!L.flip, opacity: g.opacity, sway: L.sway });
        });
        st.gl.draw(list, secs, !still);
      });
    };
    const apply = (now: number) => {
      if (dirty) measure();
      const secs = (now - t0) / 1000, r = ratio();
      layers().forEach(layer => {
        const L = LAYERS[+layer.dataset.i!], t = layer.firstElementChild as HTMLElement | null, period = periods.get(layer) ?? 0;
        if (!L || !t || !(period > 0)) return;
        const off = (L.off ?? 0) * period;
        const x = snap(-(((penView.pos * penView.width * L.far + secs * L.wind + off) % period) + period) % period, r);   // (whole device pixels: a strip moved by a fraction of a pixel makes the pixel art shimmer)
        scroll.set(layer, -x);
        if (placed.get(layer) !== x) { placed.set(layer, x); t.style.transform = `translate3d(${x}px, 0, 0)`; }
      });
      if (flyRigs.length && (penView.pos !== flyPos || penView.signX !== flySignX)) {   // (a firefly's place in the world)
        flyPos = penView.pos; flySignX = penView.signX;
        for (const rig of flyRigs) { const u = rig.dataset.sign !== undefined ? +rig.dataset.sign + penView.signX / (penView.width || 300) : ((((+rig.dataset.wx! - penView.pos * (0.6 + 0.6 * +rig.dataset.z!)) % FLY_SPAN) + FLY_SPAN * 1.5) % FLY_SPAN) - FLY_SPAN / 2; rig.style.left = `${(0.5 + u) * 100}%`;
          // they must not show outside the pen (its edge does not clip them: their light blends with what is under it): they fade out as they come within reach of the edge, by the size of their light and how far they drift
          const z = +rig.dataset.z!, m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z), edge = Math.max(0, Math.min(1, (0.5 - Math.abs(u) - 0.5 * m) / (0.5 * m)));
          rig.style.setProperty('--edge', edge.toFixed(2)); }
      }
      // behind the bushes: a grass strip whose base is lower than Bóbr's feet is nearer than he is, so it is drawn over him (in the second scene, above the pen); the others stay behind
      const host = root.current, ov = over.current, tp = top.current;
      if (host && ov && tp && bases.length) {
        layers().forEach(e => {
          const i = +e.dataset.i!, grass = !!LAYERS[i]?.plain, front = grass && penView.feet > 0 && bases[i] < penView.feet - 0.02;
          const into = i === LAYERS.length - 1 ? tp : front ? ov : host;   // the nearest strip is always above the sign and Bóbr
          if (e.parentElement !== into) {
            const next = Array.from(into.querySelectorAll<HTMLElement>(':scope > .scene-layer')).find(o => +o.dataset.i! > i);
            into.insertBefore(e, next ?? (into === host ? into.querySelector('.scene-fx') : null));
            dirty = true;   // (a moved strip is measured again: it is rebuilt by the browser)
          }
        });
      }
      drawGl(secs);
    };
    penView.apply = apply;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - penView.drivenAt > 100) apply(now);   // (nobody else is driving: the onboarding)
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); stopGl(); ro?.disconnect(); root.current?.removeEventListener('load', onLoad, true); if (penView.apply === apply) penView.apply = null; };
  }, []);
  return (<>
    <div className="scene" ref={root} aria-hidden>
      <div className="scene-ground" />   {/* (drawn first, behind everything: the sky must not show under the grass; in the pen it is the soil colour between the strips) */}
      {LAYERS.map((l, i) => (<Fragment key={l.k ?? l.cls}>
        {i === 0 && (   // (the sun and the moon are behind the clouds and the mountains)
          <div className="scene-sky">
            <canvas ref={moon} className="scene-body scene-moon" width={16} height={16} />
            <canvas ref={glow} className="scene-body scene-sunglow" width={128} height={128} />
            <canvas ref={sun} className="scene-body scene-sun" width={16} height={16} />
          </div>
        )}
        <div data-i={i} className={`scene-layer ${l.cls}`} style={l.plain ? ({ '--n': l.n, '--d': l.d } as React.CSSProperties) : undefined}>
          <div className="scene-track">
            {[0, 1, 2, 3, 4, 5].map(i => <img key={i} className="pixel" src={l.src} alt="" draggable={false} data-flip={l.plain ? (l.flip ? '' : undefined) : i % 2 ? '' : undefined} />)}
          </div>
        </div>
      </Fragment>))}
      <div className="scene-fx">
        {POLLEN.map((p, i) => <img key={`p${i}`} className="pollen pixel" src="/assets/items/pollen.png" alt="" style={{ left: `${p.left}%`, bottom: `${p.bottom}%`, width: `calc(${p.size} * var(--u))`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, ['--sway' as string]: `${p.sway}` }} />)}
        {LEAVES.map((l, i) => <img key={`l${i}`} className="leaf pixel" src={`/assets/items/${l.src}.png`} alt="" style={{ left: `${l.left}%`, width: `calc(${l.size} * var(--u))`, animationDuration: `${l.dur}s`, animationDelay: `${l.delay}s`, ['--sway' as string]: `${l.sway}` }} />)}
      </div>
    </div>
    <div className="scene scene-over" ref={over} aria-hidden />   {/* (above the pen: the grass strips that are in front of Bóbr) */}
    <div className="scene scene-mid" aria-hidden />   {/* (the Start Here sign stands here: over those strips, under the nearest one) */}
    <div className="scene scene-top" ref={top} aria-hidden />
    {/* night: fireflies, direct children of the pen, not inside a scene: their light blends with everything under it, the meadow and Bóbr too */}
    {FLIES.map((f, i) => {
      const st = { ['--z' as string]: f.z.toFixed(2), ['--dx' as string]: `${f.dx}cqw`, ['--dy' as string]: `${f.dy}cqw`, top: `${f.top}%`, animationDuration: `${f.dur}s, ${f.pulse}s`, animationDelay: `${f.delay}s, ${f.pdelay}s` } as React.CSSProperties;
      return <div key={`f${i}`} className="ff-rig" data-wx={f.wx} data-z={f.z.toFixed(2)} data-sign={f.sign} style={{ left: `${(f.wx / FLY_SPAN) * 100}%`, ['--edge' as string]: 0 }}><i className="ff ff-lit" style={st} /><i className="ff ff-glow" style={st} /><img className="ff ff-body pixel" src={fireflyUrl} alt="" draggable={false} style={st} /></div>;
    })}
  </>);
}
