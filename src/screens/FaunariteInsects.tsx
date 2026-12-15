import { useEffect, useRef, useState } from 'react';
import { LEPIDOPTERA, LEP_ATLAS_URL, LEP_FACTS, LEP_SIZES, lepCell, type LepGroup, type LepPose } from '../domain/lepidoptera';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';

/** Faunarite's butterflies and moths: the pen's 24 (domain/lepidoptera.ts) fluttering over a meadow (the moths under a night sky), and one picked out close up, with its three sizes and its facts. */
type Group = LepGroup | 'all';
const GROUPS: readonly Group[] = ['butterflies', 'moths', 'all'];
const GROUP_LABEL = { all: 'fnGAll', butterflies: 'fnButterflies', moths: 'fnMoths' } as const;
const ZOOMS = [1, 2, 4] as const;
const members = (g: Group) => LEPIDOPTERA.flatMap((s, i) => (g === 'all' || s.group === g ? [i] : []));
/** the stages' heights in CSS px */
const MEADOW_H = 170, CLOSE_H = 150;
const DAY = 'linear-gradient(#5b7fc4, #c9b3a6 78%, #476013 78%, #183011)', NIGHT = 'linear-gradient(#0b1030, #2a2a55 78%, #1d2b12 78%, #0c160a)';

let atlas: HTMLImageElement | null = null;
const atlasImage = () => { if (!atlas) { atlas = new Image(); atlas.src = LEP_ATLAS_URL; } return atlas; };

interface Flyer { x: number; y: number; tx: number; ty: number; speed: number; phase: number; dir: number }
const newFlyer = (w: number, h: number): Flyer => ({ x: Math.random() * w, y: Math.random() * h, tx: Math.random() * w, ty: Math.random() * h, speed: 18 + Math.random() * 16, phase: Math.random() * 10, dir: 1 });
/** flutters toward a spot, wobbling, and picks a new one when it gets there */
function stepFlyer(f: Flyer, s: number, w: number, h: number) {
  const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
  if (d < 4) { f.tx = 8 + Math.random() * (w - 16); f.ty = 8 + Math.random() * (h - 16); return; }
  f.phase += s;
  const v = Math.min(d, f.speed * s);
  f.x += (dx / d) * v + Math.sin(f.phase * 5) * 0.4; f.y += (dy / d) * v + Math.sin(f.phase * 7.3) * 0.6;
  if (Math.abs(dx) > 2) f.dir = dx < 0 ? -1 : 1;
}

function drawLep(g: CanvasRenderingContext2D, img: HTMLImageElement, index: number, lod: 0 | 1 | 2, pose: LepPose, x: number, y: number, scale: number, dir = 1) {
  const [sx, sy, s] = lepCell(lod, index, pose), d = s * scale;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (dir < 0) g.scale(-1, 1);
  g.drawImage(img, sx, sy, s, s, -Math.floor(d / 2), -Math.floor(d / 2), d, d);
  g.restore();
}

export function FaunariteInsects() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion();
  const [group, setGroup] = useState<Group>('butterflies');
  const vis = members(group);
  const [pick, setPick] = useState(0), [zoom, setZoom] = useState<number>(2);
  const meadow = useRef<HTMLCanvasElement>(null), close = useRef<HTMLCanvasElement>(null);
  const flyers = useRef<Flyer[]>(LEPIDOPTERA.map(() => newFlyer(200, 55)));
  const live = useRef({ vis, pick, zoom }); live.current = { vis, pick, zoom };
  useEffect(() => { setPick(p => (vis.includes(p) ? p : vis[0])); }, [group]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = meadow.current, c = close.current, gm = m?.getContext('2d'), gc = c?.getContext('2d');
    if (!m || !c || !gm || !gc) return;
    const img = atlasImage();
    let raf = 0, last = performance.now(), t0 = last, dirty = true;
    const redraw = () => { dirty = true; };
    if (!img.complete) img.addEventListener('load', redraw, { once: true });
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < 50 || document.hidden) return;
      last = now;
      const v = live.current, dpr = window.devicePixelRatio || 1, scale = v.zoom * Math.max(1, Math.round(dpr));
      // the meadow: drawn in device pixels, each sprite pixel a whole number of them
      const mw = Math.round(m.clientWidth * dpr), mh = Math.round(MEADOW_H * dpr);
      if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; dirty = true; }
      const W = mw / scale, H = (mh * 0.74) / scale;   // (in sprite pixels: they fly above the grass line)
      if (!reduce) { v.vis.forEach(i => stepFlyer(flyers.current[i], Math.min(dt, 250) / 1000, W, H)); dirty = true; }
      if (!dirty || !img.complete || !img.naturalWidth) return;
      dirty = false;
      gm.setTransform(1, 0, 0, 1, 0, 0); gm.clearRect(0, 0, mw, mh); gm.imageSmoothingEnabled = false;
      gm.setTransform(scale, 0, 0, scale, 0, 0);
      const time = (now - t0) / 1000;
      v.vis.forEach(i => {
        const f = flyers.current[i], moth = LEPIDOPTERA[i].group === 'moths', fps = moth ? 14 : 8;
        const pose = (reduce ? 0 : Math.floor(time * fps + f.phase * 3) % 2) as LepPose;
        f.x = Math.min(Math.max(f.x, 8), W - 8); f.y = Math.min(Math.max(f.y, 8), H);
        if (i === v.pick) { gm.fillStyle = 'rgba(255,220,75,.45)'; gm.fillRect(Math.round(f.x) - 6, Math.round(f.y) + 10, 12, 1); }
        drawLep(gm, img, i, 0, pose, f.x, f.y, 1, f.dir);
      });
      // the close-up: the picked one big, flapping, and its three sizes side by side
      const cw = Math.round(c.clientWidth * dpr), ch = Math.round(CLOSE_H * dpr);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      gc.setTransform(1, 0, 0, 1, 0, 0); gc.clearRect(0, 0, cw, ch); gc.imageSmoothingEnabled = false;
      const p = v.pick, moth = LEPIDOPTERA[p].group === 'moths', big = Math.max(1, Math.floor((ch * 0.8) / 16));
      const pose = (reduce ? 0 : Math.floor(time * (moth ? 10 : 5)) % 2) as LepPose;
      drawLep(gc, img, p, 0, pose, cw * 0.3, ch / 2, big);
      const small = Math.max(1, Math.round(dpr) * 3);
      LEP_SIZES.forEach((_, lod) => drawLep(gc, img, p, lod as 0 | 1 | 2, 0, cw * (0.62 + lod * 0.13), ch / 2, small));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const onMeadow = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, scale = zoom * Math.max(1, Math.round(dpr)) / dpr;
    const x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
    let best = -1, bd = 1e9;
    vis.forEach(i => { const f = flyers.current[i], d = Math.hypot(x - f.x, y - f.y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && bd < 14) setPick(best);
  };

  const s = LEPIDOPTERA[pick], facts = LEP_FACTS[s.id], night = group === 'moths';
  return (
    <>
      <div className="row fn-buttons">
        {ZOOMS.map(z => <PixelButton key={z} scale={1} size="compact" className={z === zoom ? 'fn-on' : ''} aria-pressed={z === zoom} aria-label={`${t('fnScale')} ${z}x`} onClick={() => setZoom(z)}>{z}x</PixelButton>)}
      </div>
      <div className="fn-view" style={{ background: night ? NIGHT : DAY }}>
        <canvas ref={meadow} className="pixel" style={{ height: MEADOW_H }} onPointerDown={onMeadow} role="img" aria-label={t('fnLepMeadow')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row fn-buttons">
          {GROUPS.map(g => <PixelButton key={g} scale={1} size="compact" className={g === group ? 'fn-on' : ''} aria-pressed={g === group} onClick={() => setGroup(g)}>{t(GROUP_LABEL[g])} {members(g).length}</PixelButton>)}
        </div>
        <div className="row fn-buttons">
          {vis.map(i => <PixelButton key={LEPIDOPTERA[i].id} scale={1} size="compact" className={i === pick ? 'fn-on' : ''} aria-pressed={i === pick} onClick={() => setPick(i)}>{LEPIDOPTERA[i].name}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{s.name}</b><span className="small">{s.latin}</span></div>
        <div className="fn-view" style={{ background: s.group === 'moths' ? NIGHT : DAY }}>
          <canvas ref={close} className="pixel" style={{ height: CLOSE_H }} role="img" aria-label={s.name} />
        </div>
        <div className="fn-facts">
          <p>{facts.fact}</p>
          <p className="small">{t(s.group === 'moths' ? 'fnMoth' : 'fnButterfly')} · {t('fnWingspan')}: {facts.wingspanMm} mm · {t('fnSeason')}: {facts.season} · {t('fnCaterpillar')}: {facts.caterpillar}</p>
        </div>
      </PixelFrame>
    </>
  );
}
