import { useEffect, useRef } from 'react';
import { penView } from './penView';
import mountainsUrl from '../assets/mountainrange.png';
import treesUrl from '../assets/treeline.png';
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
const LAYERS: { src: string; cls: string; far: number; wind: number; plain?: boolean; n?: number; d?: number; flip?: boolean; off?: number; k?: string }[] = [
  { src: '/assets/Clouds/pixelite-543x181-Cirrus3.png', cls: 'scene-cirrus', far: 0.01, wind: 3 },
  { src: '/assets/Clouds/pixelite-543x181-Stratocumulus2.png', cls: 'scene-strato', far: 0.025, wind: 6 },
  { src: '/assets/Clouds/pixelite-543x181-Cumulus1.png', cls: 'scene-clouds', far: 0.04, wind: 10 },
  { src: mountainsUrl, cls: 'scene-mountains', far: 0.2, wind: 0 },
  { src: treesUrl, cls: 'scene-trees', far: 0.5, wind: 0 },
  // the ground is a stack of grass strips in front of the tree line, far to near: `d` is how far down the ground a strip stands (0: the horizon, 1: the bottom edge), `far` how fast it slides (nearer = faster), `n` its height in source pixels, `off` how far along (in pictures) it starts, `flip` mirrored. The distant strip is used several times among the others. They tile on their own: no mirroring needed. The one at Bóbr's own speed (`sign`) carries the items and the Start Here sign.
  ...[
    [grass1, 9, -0.06, 0.5, 0, 0.0],
    [grass1, 9, 0.0, 0.5, 1, 0.37],
    [grass1, 9, 0.024, 0.52, 0, 0.61],
    [grass2, 15, 0.048, 0.54, 0, 0.74],
    [grass1, 9, 0.095, 0.59, 1, 0.11],
    [grass1, 9, 0.143, 0.63, 0, 0.48],
    [grass1, 9, 0.19, 0.67, 1, 0.85],
    [grass2, 15, 0.238, 0.71, 0, 0.22],
    [grass1, 9, 0.286, 0.76, 1, 0.59],
    [grass3, 21, 0.333, 0.8, 0, 0.96],
    [grass2, 15, 0.381, 0.84, 1, 0.33],
    [grass1, 9, 0.429, 0.89, 0, 0.7],
    [grass3, 21, 0.476, 0.93, 1, 0.07],
    [grass2, 15, 0.524, 0.97, 0, 0.44],
    [grass3, 21, 0.571, 1, 1, 0.81],
    [grass1, 9, 0.619, 1.06, 0, 0.18],
    [grass2, 15, 0.667, 1.1, 1, 0.55],
    [grass3, 21, 0.714, 1.14, 0, 0.92],
    [grass2, 15, 0.762, 1.19, 1, 0.29],
    [grass3, 21, 0.81, 1.23, 0, 0.66],
    [grass4, 26, 0.857, 1.27, 1, 0.03],
    [grass2, 15, 0.88, 1.29, 0, 0.52],
    [grass1, 9, 0.893, 1.3, 1, 0.25],
    [grass3, 21, 0.905, 1.31, 0, 0.4],
    [grass4, 26, 0.952, 1.36, 1, 0.77],
    [grass4, 26, 1.0, 1.4, 0, 0.14],
  ].map(([src, n, d, far, flip, off], i) => ({ src: src as string, cls: `scene-grass${far === 1 ? ' scene-signline' : ''}`, far: far as number, wind: 0, plain: true, n: n as number, d: d as number, flip: !!flip, off: off as number, k: `g${i}` })),
];

/** Things that float about: pollen rises and wanders, leaves tumble down. Laid out once; each moves by its own CSS animation. */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const POLLEN = Array.from({ length: 14 }, (_, i) => ({ left: rnd(i, 1) * 100, bottom: rnd(i, 2) * 40, dur: 9 + rnd(i, 3) * 8, delay: -rnd(i, 4) * 17, sway: 10 + rnd(i, 5) * 22, size: 6 + rnd(i, 11) * 5 }));
const LEAVES = Array.from({ length: 7 }, (_, i) => ({ left: rnd(i, 6) * 100, dur: 11 + rnd(i, 7) * 9, delay: -rnd(i, 8) * 20, sway: 20 + rnd(i, 9) * 40, src: i % 3 === 2 ? 'leaf_maple' : 'leaf', size: 10 + rnd(i, 10) * 6 }));

export function PenScene() {
  const root = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0, sceneH = 0, bases: number[] = [];   // bases: where each layer's lower edge is, as a fraction of the scene's height (measured when its size changes)
    const layers = () => [...Array.from(root.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? []), ...Array.from(over.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? []), ...Array.from(top.current?.querySelectorAll<HTMLElement>('.scene-layer') ?? [])];   // (a grass strip lives in one scene or the other, see below)
    const t0 = performance.now();
    const frame = (now: number) => {
      const secs = (now - t0) / 1000;
      layers().forEach(layer => {
        const L = LAYERS[+layer.dataset.i!], t = layer.firstElementChild as HTMLElement | null;
        if (!L || !t) return;
        const period = t.scrollWidth / (L.plain ? 6 : 3), off = (L.off ?? 0) * period;   // one picture-and-mirror pair (a plain strip: one picture)
        if (period > 0) t.style.transform = `translateX(${-(((penView.pos * penView.width * L.far + secs * L.wind + off) % period) + period) % period}px)`;
      });
      // behind the bushes: a grass strip whose base is lower than Bóbr's feet is nearer than he is, so it is drawn over him (in the second scene, above the pen); the others stay behind
      const host = root.current, ov = over.current, tp = top.current;
      if (host && ov && tp) {
        if (host.clientHeight !== sceneH || !bases.length) { sceneH = host.clientHeight; bases = []; layers().forEach(e => { bases[+e.dataset.i!] = (sceneH - e.offsetTop - e.offsetHeight) / (sceneH || 1); }); }
        layers().forEach(e => {
          const i = +e.dataset.i!, grass = !!LAYERS[i]?.plain, front = grass && penView.feet > 0 && bases[i] < penView.feet - 0.02;
          const into = i === LAYERS.length - 1 ? tp : front ? ov : host;   // the nearest strip is always above the sign and Bóbr
          if (e.parentElement !== into) {
            const next = Array.from(into.querySelectorAll<HTMLElement>(':scope > .scene-layer')).find(o => +o.dataset.i! > i);
            into.insertBefore(e, next ?? (into === host ? into.querySelector('.scene-fx') : null));
          }
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (<>
    <div className="scene" ref={root} aria-hidden>
      <div className="scene-ground" />   {/* (drawn first, behind everything: the sky must not show under the grass; in the pen it is the soil colour between the strips) */}
      {LAYERS.map((l, i) => (
        <div data-i={i} key={l.k ?? l.cls} className={`scene-layer ${l.cls}`} style={l.plain ? ({ '--n': l.n, '--d': l.d } as React.CSSProperties) : undefined}>
          <div className="scene-track">
            {[0, 1, 2, 3, 4, 5].map(i => <img key={i} className="pixel" src={l.src} alt="" draggable={false} data-flip={l.plain ? (l.flip ? '' : undefined) : i % 2 ? '' : undefined} />)}
          </div>
        </div>
      ))}
      <div className="scene-fx">
        {POLLEN.map((p, i) => <img key={`p${i}`} className="pollen pixel" src="/assets/items/pollen.png" alt="" style={{ left: `${p.left}%`, bottom: `${p.bottom}%`, width: `calc(${p.size} * var(--u))`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, ['--sway' as string]: `${p.sway}` }} />)}
        {LEAVES.map((l, i) => <img key={`l${i}`} className="leaf pixel" src={`/assets/items/${l.src}.png`} alt="" style={{ left: `${l.left}%`, width: `calc(${l.size} * var(--u))`, animationDuration: `${l.dur}s`, animationDelay: `${l.delay}s`, ['--sway' as string]: `${l.sway}` }} />)}
      </div>
    </div>
    <div className="scene scene-over" ref={over} aria-hidden />   {/* (above the pen: the grass strips that are in front of Bóbr) */}
    <div className="scene scene-mid" aria-hidden />   {/* (the Start Here sign stands here: over those strips, under the nearest one) */}
    <div className="scene scene-top" ref={top} aria-hidden />   {/* (the nearest grass strip) */}
  </>);
}
