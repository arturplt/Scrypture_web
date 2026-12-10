import { useEffect, useRef, useState } from 'react';
import { BIRDS, birdUrl, newWanderer, stepWanderer, type BirdSpecies, type Pose, type Wanderer } from '../domain/birds';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';
import './faunarite.css';

/** the meadow, in sprite pixels */
const W = 240, H = 88, GROUND = 74;
const FRAME_MS = 50;

type Mode = 'auto' | Pose;
const MODES: readonly Mode[] = ['auto', 'idle', 'eat', 'fly'];
const MODE_LABEL = { auto: 'fnAuto', idle: 'fnIdle', eat: 'fnEat', fly: 'fnFly' } as const;

const images = new Map<string, HTMLImageElement>();
function imageOf(b: BirdSpecies, onLoad: () => void): HTMLImageElement {
  let img = images.get(b.id);
  if (!img) { img = new Image(); img.src = birdUrl(b); images.set(b.id, img); }
  if (!img.complete) img.addEventListener('load', onLoad, { once: true });
  return img;
}

function drawBird(g: CanvasRenderingContext2D, b: BirdSpecies, w: Wanderer, img: HTMLImageElement, groundY: number) {
  if (!img.complete || !img.naturalWidth) return;
  const x = Math.round(w.x - b.frame / 2), y = Math.round(groundY - b.ground - w.h);
  g.save();
  if (w.dir < 0) { g.translate(Math.round(w.x) * 2, 0); g.scale(-1, 1); }
  g.drawImage(img, w.frame * b.frame, 0, b.frame, b.frame, x, y, b.frame, b.frame);
  g.restore();
  if (w.h > 1) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(Math.round(w.x) - 5, groundY, 10, 1); }
}

/** Faunarite: the garden birds, all ten wandering a meadow, and one picked out in close-up with its poses. */
export function Faunarite() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion();
  const [pick, setPick] = useState(0);
  const [mode, setMode] = useState<Mode>('auto');
  const meadow = useRef<HTMLCanvasElement>(null), close = useRef<HTMLCanvasElement>(null);
  const live = useRef({ pick, mode }); live.current = { pick, mode };
  const stage = useRef<Wanderer[]>([]);
  const closeBird = useRef<Wanderer>(newWanderer(W / 2, Math.random));

  useEffect(() => { closeBird.current = newWanderer(W / 2, Math.random); }, [pick]);

  useEffect(() => {
    const m = meadow.current, c = close.current;
    const gm = m?.getContext('2d'), gc = c?.getContext('2d');
    if (!m || !c || !gm || !gc) return;
    if (!stage.current.length) stage.current = BIRDS.map((_, i) => newWanderer(20 + (i + 0.5) * ((W - 40) / BIRDS.length), Math.random));
    let last = performance.now(), frame = 0, dirty = true;
    const redraw = () => { dirty = true; };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < FRAME_MS || document.hidden) return;
      last = now;
      const v = live.current, s = Math.min(dt, 250) / 1000;
      if (!reduce) {
        stage.current.forEach(w => stepWanderer(w, s, W, Math.random));
        stepWanderer(closeBird.current, s, W, Math.random, v.mode === 'auto' ? undefined : v.mode);
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      for (const [g, cv] of [[gm, m], [gc, c]] as const) { g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false; }
      // meadow: far birds first (small ones behind)
      BIRDS.map((b, i) => ({ b, w: stage.current[i], i })).sort((p, q) => p.w.h - q.w.h).forEach(({ b, w, i }) => {
        const img = imageOf(b, redraw);
        if (i === v.pick) { gm.fillStyle = 'rgba(255,220,75,.35)'; gm.fillRect(Math.round(w.x) - 8, GROUND + 2, 16, 1); }
        drawBird(gm, b, w, img, GROUND);
      });
      // close-up: the picked bird in the middle, held on the spot
      const b = BIRDS[v.pick], w = closeBird.current, keep = w.x;
      w.x = W / 2;
      drawBird(gc, b, w, imageOf(b, redraw), GROUND);
      w.x = keep;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  const onMeadow = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    let best = -1, bd = 1e9;
    BIRDS.forEach((b, i) => {
      const w = stage.current[i]; if (!w) return;
      const cy = GROUND - w.h - b.frame * 0.3, d = Math.hypot(x - w.x, (y - cy) * 1.4);
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0 && bd < 16) setPick(best);
  };

  const b = BIRDS[pick];
  return (
    <div className="screen fn">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('faunarite')}</h1>
      </div>
      <div className="fn-view fn-meadow">
        <canvas ref={meadow} className="pixel" width={W} height={H} onPointerDown={onMeadow} role="img" aria-label={t('fnMeadow')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="small">{t('fnBirds')}</div>
        <div className="row fn-buttons">
          {BIRDS.map((o, i) => <PixelButton key={o.id} scale={1} size="compact" className={i === pick ? 'fn-on' : ''} aria-pressed={i === pick} onClick={() => setPick(i)}>{o.name}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{b.name}</b><span className="small">{b.latin}</span></div>
        <div className="fn-view fn-close">
          <canvas ref={close} className="pixel" width={W} height={H} role="img" aria-label={b.name} />
        </div>
        <div className="row fn-buttons">
          {MODES.map(m => <PixelButton key={m} scale={1} size="compact" className={m === mode ? 'fn-on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)}>{t(MODE_LABEL[m])}</PixelButton>)}
        </div>
      </PixelFrame>
    </div>
  );
}
