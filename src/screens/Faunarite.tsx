import { useEffect, useRef, useState } from 'react';
import { BIRDS, GROUPS, birdUrl, newWanderer, stepWanderer, type BirdSpecies, type GroupName, type Pose, type Wanderer } from '../domain/birds';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';
import './faunarite.css';

/** the meadow, in sprite pixels */
const W = 240;
/** The stages' heights in screen px: tall enough for the biggest sprite (96) plus a flight arc (26), at any zoom; the ground sits GROUND_PAD px above the bottom. */
const GROUND_PAD = 24;
const stageH = (zoom: number, sprites: number) => Math.max(160, sprites * zoom + GROUND_PAD);
const meadowH = (zoom: number) => stageH(zoom, 112), closeH = (zoom: number) => stageH(zoom, 122);
const SKY = '#5b7fc4, #c9b3a6', SKY2 = '#7a98d0, #d6c4b6';
const stageBg = (h: number, close: boolean) => `linear-gradient(${close ? SKY2 : SKY} ${h - GROUND_PAD}px, ${close ? '#5a7a1a' : '#476013'} ${h - GROUND_PAD}px, ${close ? '#243c14' : '#183011'})`;
const FRAME_MS = 50;

type Mode = 'auto' | Pose;
const ZOOMS = [1, 2, 4] as const;
const MODES: readonly Mode[] = ['auto', 'idle', 'eat', 'fly'];
type Group = GroupName | 'all';
const GROUP_LABEL = { all: 'fnGAll', garden: 'fnGGarden', thrushes: 'fnGThrushes', finches: 'fnGFinches', woods: 'fnGWoods', crows: 'fnGCrows', pigeons: 'fnGPigeons', meadows: 'fnGMeadows', aerial: 'fnGAerial', water: 'fnGWater', marsh: 'fnGMarsh', waders: 'fnGWaders', raptors: 'fnGRaptors', owls: 'fnGOwls', moor: 'fnGMoor', gulls: 'fnGGulls', seabirds: 'fnGSeabirds' } as const satisfies Record<Group, string>;
/** the birds' indices in BIRDS that a group shows */
const members = (g: Group) => BIRDS.flatMap((b, i) => (g === 'all' || b.group === g ? [i] : []));
const MODE_LABEL = { auto: 'fnAuto', idle: 'fnIdle', eat: 'fnEat', fly: 'fnFly' } as const;

const images = new Map<string, HTMLImageElement>();
function imageOf(b: BirdSpecies, onLoad: () => void): HTMLImageElement {
  let img = images.get(b.id);
  if (!img) { img = new Image(); img.src = birdUrl(b); images.set(b.id, img); }
  if (!img.complete) img.addEventListener('load', onLoad, { once: true });
  return img;
}

function drawBird(g: CanvasRenderingContext2D, b: BirdSpecies, w: Wanderer, img: HTMLImageElement, groundY: number, zoom = 1) {
  if (!img.complete || !img.naturalWidth) return;
  const x = Math.round(w.x - b.frame / 2), y = Math.round(groundY - b.ground - w.h);
  g.save();
  if (zoom !== 1) { g.translate(Math.round(w.x), groundY); g.scale(zoom, zoom); g.translate(-Math.round(w.x), -groundY); }
  if (w.dir < 0) { g.translate(Math.round(w.x) * 2, 0); g.scale(-1, 1); }
  g.drawImage(img, w.frame * b.frame, 0, b.frame, b.frame, x, y, b.frame, b.frame);
  g.restore();
  if (w.h > 1) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(Math.round(w.x) - 5, groundY, 10, 1); }
}

/** Faunarite: the garden birds, all ten wandering a meadow, and one picked out in close-up with its poses. */
export function Faunarite() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion();
  const [pick, setPick] = useState(0), [group, setGroup] = useState<Group>('garden');
  const vis = members(group);
  const [mode, setMode] = useState<Mode>('auto');
  const [zoom, setZoom] = useState<number>(2);
  const meadow = useRef<HTMLCanvasElement>(null), close = useRef<HTMLCanvasElement>(null);
  const live = useRef({ pick, mode, zoom, vis }); live.current = { pick, mode, zoom, vis };
  /** the meadow's width in sprite pixels, as last drawn (birds are moved along when it changes) */
  const meadowW = useRef(W);
  const stage = useRef<Wanderer[]>([]);
  const closeBird = useRef<Wanderer>(newWanderer(W / 2, Math.random));

  useEffect(() => { closeBird.current = newWanderer(W / 2, Math.random); }, [pick]);

  useEffect(() => {
    const m = meadow.current, c = close.current;
    const gm = m?.getContext('2d'), gc = c?.getContext('2d');
    if (!m || !c || !gm || !gc) return;
    if (!stage.current.length) stage.current = BIRDS.map(() => newWanderer(W / 2, Math.random));
    let last = performance.now(), frame = 0, dirty = true;
    const wm = () => Math.max(60, (m.clientWidth || 1) / live.current.zoom);
    const redraw = () => { dirty = true; };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < FRAME_MS || document.hidden) return;
      last = now;
      const v = live.current, s = Math.min(dt, 250) / 1000;
      if (!reduce) {
        v.vis.forEach(i => stepWanderer(stage.current[i], s, wm(), Math.random));
        stepWanderer(closeBird.current, s, W, Math.random, v.mode === 'auto' ? undefined : v.mode);
        dirty = true;
      }
      if (!dirty) return;
      dirty = false;
      // the close-up canvas is drawn 1:1 with the screen (device pixels), so a zoom is a whole number of pixels per sprite pixel
      const dpr = window.devicePixelRatio || 1, cw = Math.max(1, Math.round(c.clientWidth * dpr)), CH = closeH(v.zoom), CG = CH - GROUND_PAD, ch = Math.round(CH * dpr);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const mw = Math.round(m.clientWidth * dpr), MH = meadowH(v.zoom), MG = MH - GROUND_PAD, mh = Math.round(MH * dpr);
      if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; }
      const Wm = wm(), GM = MG / v.zoom, was = meadowW.current;
      if (was !== Wm) stage.current.forEach(w => { const k = Wm / was; w.x *= k; w.tx *= k; w.fromX *= k; });
      meadowW.current = Wm;
      gm.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, 0, 0); gm.clearRect(0, 0, Wm, MH / v.zoom); gm.imageSmoothingEnabled = false;
      gc.setTransform(dpr, 0, 0, dpr, 0, 0); gc.clearRect(0, 0, cw / dpr, CH); gc.imageSmoothingEnabled = false;
      // meadow: far birds first (small ones behind)
      v.vis.map(i => ({ b: BIRDS[i], w: stage.current[i], i })).sort((p, q) => p.w.h - q.w.h).forEach(({ b, w, i }) => {
        const img = imageOf(b, redraw);
        if (i === v.pick) { gm.fillStyle = 'rgba(255,220,75,.35)'; gm.fillRect(Math.round(w.x) - 8, GM + 2, 16, 1); }
        drawBird(gm, b, w, img, GM);
      });
      // close-up: the picked bird in the middle, held on the spot
      const b = BIRDS[v.pick], w = closeBird.current, keep = w.x;
      w.x = Math.round(cw / dpr / 2);
      drawBird(gc, b, w, imageOf(b, redraw), CG, v.zoom);
      w.x = keep;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  /** a new group: its birds line up across the meadow, and the picked bird is one of them */
  useEffect(() => {
    const Wm = meadowW.current;
    vis.forEach((i, k) => { const w = stage.current[i], x = 20 + (k + 0.5) * ((Wm - 40) / vis.length); Object.assign(w, newWanderer(x, Math.random)); });
    setPick(p => (vis.includes(p) ? p : vis[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);

  const onMeadow = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), z = live.current.zoom, x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z, ground = (meadowH(z) - GROUND_PAD) / z;
    let best = -1, bd = 1e9;
    vis.forEach(i => {
      const b = BIRDS[i], w = stage.current[i]; if (!w) return;
      const cy = ground - w.h - b.frame * 0.3, d = Math.hypot(x - w.x, (y - cy) * 1.4);
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0 && bd < 16 * Math.max(1, 2 / z)) setPick(best);
  };

  const b = BIRDS[pick];
  return (
    <div className="screen fn">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('faunarite')}</h1>
      </div>
      <div className="row fn-buttons">
        {ZOOMS.map(z => <PixelButton key={z} scale={1} size="compact" className={z === zoom ? 'fn-on' : ''} aria-pressed={z === zoom} aria-label={`${t('fnScale')} ${z}x`} onClick={() => setZoom(z)}>{z}x</PixelButton>)}
      </div>
      <div className="fn-view fn-meadow" style={{ background: stageBg(meadowH(zoom), false) }}>
        <canvas ref={meadow} className="pixel" style={{ height: meadowH(zoom) }} width={W} height={meadowH(zoom)} onPointerDown={onMeadow} role="img" aria-label={t('fnMeadow')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="small">{t('fnGroups')}</div>
        <div className="row fn-buttons">
          {(['all', ...GROUPS] as const).map(g => <PixelButton key={g} scale={1} size="compact" className={g === group ? 'fn-on' : ''} aria-pressed={g === group} onClick={() => setGroup(g)}>{t(GROUP_LABEL[g])}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="small">{t('fnBirds')} ({vis.length})</div>
        <div className="row fn-buttons">
          {vis.map(i => <PixelButton key={BIRDS[i].id} scale={1} size="compact" className={i === pick ? 'fn-on' : ''} aria-pressed={i === pick} onClick={() => setPick(i)}>{BIRDS[i].name}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{b.name}</b><span className="small">{b.latin}</span></div>
        <div className="fn-view fn-close" style={{ background: stageBg(closeH(zoom), true) }}>
          <canvas ref={close} className="pixel" style={{ height: closeH(zoom) }} width={W} height={closeH(zoom)} role="img" aria-label={b.name} />
        </div>
        <div className="row fn-buttons">
          {MODES.map(m => <PixelButton key={m} scale={1} size="compact" className={m === mode ? 'fn-on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)}>{t(MODE_LABEL[m])}</PixelButton>)}
        </div>
      </PixelFrame>
    </div>
  );
}
