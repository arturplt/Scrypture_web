import { createFlyby } from '../domain/birdFlocks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BIRDS, GROUPS, birdUrl, birdWalkUrl, WALK_FRAMES, WALK_SIDES, newWanderer, stepWanderer, type BirdSpecies, type GroupName, type Pose, type Wanderer } from '../domain/birds';
import { actions, useAppState } from '../data/hooks';
import { BIRD_FACTS } from '../domain/birdFacts';
import { byGroup, caughtCount, isCaught, type BirdBook } from '../domain/birdCollection';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';
import { FaunariteInsects } from './FaunariteInsects';
import { FaunariteWildlife } from './FaunariteWildlife';
import { FaunariteStages } from './FaunariteStages';
import { FaunariteFishing } from './FaunariteFishing';
import { FaunariteNotes } from './FaunariteNotes';
import { BirdWalkLods } from './BirdWalkLods';
import { birdArt, birdLevel, drawBirdRig, hasBirdArt, walkPhase } from '../ui/birdLods';
import rigs from '../domain/birdLods.json';
import gull from '../domain/smoghul.json';
import './faunarite.css';

const NONE: BirdBook = {};
/** the meadow, in sprite pixels */
const W = 240;
/** The stages' heights in screen px: tall enough for the biggest sprite (96) plus a flight arc (26), at any zoom; the ground sits GROUND_PAD px above the bottom. */
const GROUND_PAD = 24;
const stageH = (zoom: number, sprites: number) => Math.max(160, sprites * zoom + GROUND_PAD);
const meadowH = (zoom: number) => stageH(zoom, 112), closeH = (zoom: number) => stageH(zoom, 122);
const SKY = '#5b7fc4, #c9b3a6', SKY2 = '#7a98d0, #d6c4b6';
const stageBg = (h: number, close: boolean) => `linear-gradient(${close ? SKY2 : SKY} ${h - GROUND_PAD}px, ${close ? '#5a7a1a' : '#476013'} ${h - GROUND_PAD}px, ${close ? '#243c14' : '#183011'})`;
const FRAME_MS = 50;
/** a bird not caught yet is only a dark shape */
const SILHOUETTE = 'brightness(0) opacity(0.6)';

type Mode = 'auto' | Pose;
const ZOOMS = [1, 2, 4] as const;
const MODES: readonly Mode[] = ['auto', 'idle', 'eat', 'fly'];
type Group = GroupName | 'all';
const GROUP_LABEL = { all: 'fnGAll', garden: 'fnGGarden', thrushes: 'fnGThrushes', finches: 'fnGFinches', woods: 'fnGWoods', crows: 'fnGCrows', pigeons: 'fnGPigeons', meadows: 'fnGMeadows', aerial: 'fnGAerial', water: 'fnGWater', marsh: 'fnGMarsh', waders: 'fnGWaders', raptors: 'fnGRaptors', owls: 'fnGOwls', moor: 'fnGMoor', gulls: 'fnGGulls', seabirds: 'fnGSeabirds' } as const satisfies Record<Group, string>;
/** the birds' indices in BIRDS that a group shows */
const members = (g: Group) => BIRDS.flatMap((b, i) => (g === 'all' || b.group === g ? [i] : []));
/** how many of the picked kind stand in the lower pen */
const COUNTS = [1, 3, 6, 12] as const;
const MODE_LABEL = { auto: 'fnAuto', idle: 'fnIdle', eat: 'fnEat', fly: 'fnFly' } as const;

const images = new Map<string, HTMLImageElement>();
function imageOf(b: BirdSpecies, onLoad: () => void): HTMLImageElement {
  let img = images.get(b.id);
  if (!img) { img = new Image(); img.src = birdUrl(b); images.set(b.id, img); }
  if (!img.complete) img.addEventListener('load', onLoad, { once: true });
  return img;
}

/** a flock crossing a stage `width` sprite pixels wide, each bird drawn at `scale` of its size */
function drawFlyby(g: CanvasRenderingContext2D, fl: NonNullable<ReturnType<typeof createFlyby>>, img: HTMLImageElement, width: number, scale: number, dark: boolean, zoom: number) {
  const level = birdLevel(zoom * scale);
  const detail = dark ? undefined : birdArt(fl.bird.id, level, false);
  const source = detail?.albedo.naturalWidth ? detail.albedo : img;
  if (!source.naturalWidth) return;
  const f = source === img ? fl.bird.frame : rigs[level].body[0];
  const size = source === img ? f * scale : f * (fl.bird.frame >= 64 ? 2 : 1) / zoom;
  for (const m of fl.positions(width)) {
    g.save();
    if (dark) g.filter = SILHOUETTE;
    g.translate(m.x, m.y);
    g.scale(m.direction, 1);
    g.drawImage(source, m.frame * f, 0, f, f, -size / 2, -size / 2, size, size);
    g.restore();
  }
}

function drawBird(g: CanvasRenderingContext2D, b: BirdSpecies, w: Wanderer, img: HTMLImageElement, groundY: number, zoom = 1, dark = false) {
  if (!img.complete || !img.naturalWidth) return;
  const x = Math.round(w.x - b.frame / 2), y = Math.round(groundY - b.ground - w.h);
  g.save();
  if (dark) g.filter = SILHOUETTE;
  if (zoom !== 1) { g.translate(Math.round(w.x), groundY); g.scale(zoom, zoom); g.translate(-Math.round(w.x), -groundY); }
  if (w.dir < 0) { g.translate(Math.round(w.x) * 2, 0); g.scale(-1, 1); }
  g.drawImage(img, w.frame * b.frame, 0, b.frame, b.frame, x, y, b.frame, b.frame);
  g.restore();
  if (w.h > 1) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(Math.round(w.x) - 5, groundY, 10, 1); }
}

/** Faunarite shows the selected group in a meadow and one species in close-up. */
export function Faunarite() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion();
  /** the birds, or the butterflies and moths (FaunariteInsects.tsx) */
  const [kind, setKind] = useState<'birds' | 'lep' | 'wild' | 'stages' | 'fishing' | 'notes'>('wild');
  const [pick, setPick] = useState(0), [group, setGroup] = useState<Group>('garden');
  const vis = members(group);
  const [mode, setMode] = useState<Mode>('auto');
  const [zoom, setZoom] = useState<number>(2), [count, setCount] = useState<number>(6);
  const meadow = useRef<HTMLCanvasElement>(null), close = useRef<HTMLCanvasElement>(null);
  const real = useAppState(s => s.birds) ?? NONE;
  const coins = useAppState(s => s.inventory.bcoin ?? 0);
  /** "show all": for a minute (it costs a BCOIN) every bird shows as if caught; nothing is saved */
  const [peekEnd, setPeekEnd] = useState(0), [now, setNow] = useState(0);
  useEffect(() => { if (!peekEnd) return; const id = window.setInterval(() => { const n = Date.now(); setNow(n); if (n >= peekEnd) { setPeekEnd(0); window.clearInterval(id); } }, 500); return () => window.clearInterval(id); }, [peekEnd]);
  const peeking = peekEnd > 0 && now < peekEnd;
  const caught = useMemo(() => (peeking ? Object.fromEntries(BIRDS.map(x => [x.id, Math.max(1, real[x.id] ?? 0)])) as BirdBook : real), [peeking, real]);
  const showAll = () => { if (peeking || !actions.spendCoin(1)) return; const n = Date.now(); setNow(n); setPeekEnd(n + 60000); };
  // A cosmetic field-guide view. The collection and observations still belong to B103.
  const [form, setForm] = useState(0);
  const forms = [BIRDS[pick].name, t('fnPoisoned'), t('fnMutated'), 'Smoghul'];
  const variant = BIRDS[pick].id === gull.parent && isCaught(caught, gull.parent) && form ? gull.ids[form - 1] : undefined;
  const live = useRef({ pick, mode, zoom, vis, count, caught, variant });
  live.current = { pick, mode, zoom, vis, count, caught, variant };
  /** the meadow's width in sprite pixels, as last drawn (birds are moved along when it changes) */
  const meadowW = useRef(W);
  const stage = useRef<Wanderer[]>(BIRDS.map(() => newWanderer(W / 2, Math.random)));
  /** the lower pen's birds (the picked kind, up to the most there can be), and how wide that stage was last drawn in sprite pixels */
  const closeFlock = useRef<Wanderer[]>(Array.from({ length: COUNTS[COUNTS.length - 1] }, () => newWanderer(14 + Math.random() * (W - 28), Math.random)));
  const closeW = useRef(W);
  // Accumulate real travel only. Resizing either stage must not advance the feet.
  const travelled = useRef(new WeakMap<Wanderer, number>());

  useEffect(() => { closeFlock.current.forEach(w => Object.assign(w, newWanderer(14 + Math.random() * (closeW.current - 28), Math.random))); }, [pick]);

  useEffect(() => {
    const m = meadow.current, c = close.current;
    const gm = m?.getContext('2d'), gc = c?.getContext('2d');
    if (!m || !c || !gm || !gc) return;
    if (!stage.current.length) stage.current = BIRDS.map(() => newWanderer(W / 2, Math.random));
    let last = performance.now(), frame = 0, dirty = true;
    const wm = () => Math.max(60, (m.clientWidth || 1) / live.current.zoom);
    let flyby: ReturnType<typeof createFlyby>;
    let lastGroup = '';
    let cooldown = 1.5;
    let closeFly: ReturnType<typeof createFlyby>, closeCool = 4, closePick = -1;
    const redraw = () => { dirty = true; };
    function advance(w: Wanderer, dt: number, width: number, forced?: Pose) {
      const before = w.x;
      stepWanderer(w, dt, width, Math.random, forced);
      if (w.pose === 'idle' && w.h > 0) {
        travelled.current.set(w, (travelled.current.get(w) ?? 0) + Math.abs(w.x - before));
      } else {
        travelled.current.delete(w);
      }
    }
    const pending = new Set<HTMLImageElement>();
    function renderBird(g: CanvasRenderingContext2D, b: BirdSpecies, w: Wanderer, ground: number, dpr: number) {
      const { zoom, caught } = live.current;
      const dark = !isCaught(caught, b.id), level = birdLevel(zoom);
      const skin = g === gc ? live.current.variant : undefined;
      const detail = dark ? undefined : birdArt(skin ?? b.id, level);
      if (detail && reduce) {
        for (const img of [detail.albedo, detail.shadow, detail.smoke]) if (img && !img.complete && !pending.has(img)) {
          pending.add(img);
          img.addEventListener('load', redraw, { once: true });
        }
      }
      if (!detail?.albedo.naturalWidth) {
        drawBird(g, b, w, imageOf(b, redraw), ground / zoom, 1, dark);
        return;
      }
      const size = b.frame >= 64 ? 2 : 1;
      const scale = Math.max(1, Math.round(dpr)) * size;
      const x = Math.round(w.x * zoom * dpr);
      const distance = travelled.current.get(w);
      const step = !reduce && distance !== undefined ? walkPhase(distance * zoom / size, level) : 0;
      const lift = w.frame >= 2 ? Math.max(3 * zoom, w.h * zoom * dpr / scale) : 0;
      g.save();
      g.setTransform(w.dir * scale, 0, 0, scale, x, Math.round(ground * dpr));
      drawBirdRig(g, detail, w.frame, step, lift, reduce ? 0 : w.t * 1000);
      g.restore();
    }
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < FRAME_MS || document.hidden) return;
      last = now;
      const v = live.current, s = Math.min(dt, 250) / 1000;
      if (!reduce) {
        const groupKey = v.vis.join(',');
        if (groupKey !== lastGroup) {
          lastGroup = groupKey;
          flyby = undefined;
          cooldown = 1.5;
        }
        if (flyby) {
          if (!flyby.step(s, wm())) flyby = undefined;
        } else if ((cooldown -= s) <= 0) {
          flyby = createFlyby(v.vis.map(i => BIRDS[i]));
          cooldown = 9 + 8 * Math.random();
        }
        v.vis.forEach(i => advance(stage.current[i], s, wm()));
        const cw0 = Math.max(60, (c.clientWidth || 1) / v.zoom);
        closeFlock.current.slice(0, v.count).forEach(w => advance(w, s, cw0, v.mode === 'auto' ? undefined : v.mode));
        // the lower pen's flock now and then lifts off together and crosses (a new kind starts the wait again)
        if (closePick !== v.pick) { closePick = v.pick; closeFly = undefined; closeCool = 4; }
        if (v.count < 3) closeFly = undefined;
        else if (closeFly) { if (!closeFly.step(s, cw0)) closeFly = undefined; }
        else if ((closeCool -= s) <= 0) { closeFly = createFlyby([BIRDS[v.pick]], Math.random, true); closeCool = 8 + 8 * Math.random(); }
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
      if (!reduce && flyby) drawFlyby(gm, flyby, imageOf(flyby.bird, redraw), Wm, 0.5, !isCaught(v.caught, flyby.bird.id), v.zoom);
      // meadow: far birds first (small ones behind)
      v.vis.map(i => ({ b: BIRDS[i], w: stage.current[i], i })).sort((p, q) => p.w.h - q.w.h).forEach(({ b, w, i }) => {
        if (i === v.pick) { gm.fillStyle = 'rgba(255,220,75,.35)'; gm.fillRect(Math.round(w.x) - 8, GM + 2, 16, 1); }
        renderBird(gm, b, w, MG, dpr);
      });
      // the lower pen: a few of the picked kind, wandering together (a new width moves them along)
      const Wc = Math.max(60, cw / dpr / v.zoom), b = BIRDS[v.pick];
      if (Wc !== closeW.current) { const k = Wc / closeW.current; closeFlock.current.forEach(w => { w.x *= k; w.tx *= k; w.fromX *= k; }); closeW.current = Wc; }
      gc.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, 0, 0);
      const dark = !isCaught(v.caught, b.id);
      closeFlock.current.slice(0, v.count).sort((p, q) => p.x - q.x).forEach(w => renderBird(gc, b, w, CG, dpr));
      if (!reduce && closeFly && v.count >= 3 && !v.variant) drawFlyby(gc, closeFly, imageOf(b, redraw), Wc, 1, dark, v.zoom);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      pending.forEach(img => img.removeEventListener('load', redraw));
    };
  }, [reduce, kind, reduce && pick, reduce && zoom, reduce && count, reduce && caught, reduce && variant]);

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

  const b = BIRDS[pick], got = isCaught(caught, b.id), facts = got ? BIRD_FACTS[b.id] : undefined;
  const groups = byGroup(caught);
  const groupCount = (g: Group) => (g === 'all' ? `${caughtCount(caught)}/${BIRDS.length}` : (() => { const x = groups.find(y => y.group === g); return x ? `${x.caught}/${x.total}` : ''; })());
  return (
    <div className="screen fn">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('faunarite')}</h1>
      </div>
      <div className="row fn-buttons">
        {(['birds', 'lep', 'wild', 'stages', 'fishing', 'notes'] as const).map(k => <PixelButton key={k} scale={1} size="compact" className={k === kind ? 'fn-on' : ''} aria-pressed={k === kind} onClick={() => setKind(k)}>{t(k === 'birds' ? 'fnBirds' : k === 'lep' ? 'fnLepidoptera' : k === 'wild' ? 'fnWildlife' : k === 'stages' ? 'fnStages' : k === 'notes' ? 'fnNotes' : 'fnFishing')}</PixelButton>)}
      </div>
      {kind === 'notes' ? <FaunariteNotes /> : kind === 'fishing' ? <FaunariteFishing /> : kind === 'stages' ? <FaunariteStages /> : kind === 'wild' ? <FaunariteWildlife /> : kind === 'lep' ? <FaunariteInsects /> : <>
      <div className="row fn-buttons">
        {ZOOMS.map(z => <PixelButton key={z} scale={1} size="compact" className={z === zoom ? 'fn-on' : ''} aria-pressed={z === zoom} aria-label={`${t('fnScale')} ${z}x`} onClick={() => setZoom(z)}>{z}x</PixelButton>)}
      </div>
      <div className="fn-view fn-meadow" style={{ background: stageBg(meadowH(zoom), false) }}>
        <canvas ref={meadow} className="pixel" style={{ height: meadowH(zoom) }} width={W} height={meadowH(zoom)} onPointerDown={onMeadow} role="img" aria-label={t('fnMeadow')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="small">{t('fnGroups')}</div>
        <div className="row fn-buttons">
          {(['all', ...GROUPS] as const).map(g => <PixelButton key={g} scale={1} size="compact" className={g === group ? 'fn-on' : ''} aria-pressed={g === group} onClick={() => setGroup(g)}>{t(GROUP_LABEL[g])} {groupCount(g)}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><div className="small">{t('fnBirds')} ({vis.length}) · {t('fnCollection', { n: caughtCount(real) })}</div>
          <PixelButton scale={1} size="compact" variant={peeking || coins >= 1 ? 'green' : 'red'} disabled={peeking || coins < 1} onClick={showAll}>{peeking ? t('fnShowAllLeft', { s: Math.max(0, Math.ceil((peekEnd - now) / 1000)) }) : t('fnShowAll')}</PixelButton></div>
        <div className="row fn-buttons">
          {vis.map(i => <PixelButton key={BIRDS[i].id} scale={1} size="compact" className={i === pick ? 'fn-on' : ''} aria-pressed={i === pick} onClick={() => setPick(i)}>{isCaught(caught, BIRDS[i].id) ? BIRDS[i].name : '???'}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{got ? b.name : '???'}</b><span className="small">{got ? b.latin : ''}</span></div>
        {got ? (facts && <div className="fn-facts"><p>{facts.fact}</p><p className="small">{t('fnHabitat')}: {facts.habitat} · {t('fnDiet')}: {facts.diet} · {t('fnSize')}: {facts.sizeCm} cm · {t('fnLook')}: {facts.look}</p><p className="small">{t('fnTimes', { n: real[b.id] ?? 0 })}</p></div>) : <p className="small fn-facts">{t('fnLocked')}</p>}
        {got && b.id === gull.parent && (
          <div className="row fn-buttons">
            {forms.map((name, i) => <PixelButton key={i} size="compact" scale={1} className={form === i ? 'fn-on' : ''} aria-pressed={form === i} onClick={() => setForm(i)}>{name}</PixelButton>)}
          </div>
        )}
        <div className="fn-view fn-close" style={{ background: stageBg(closeH(zoom), true) }}>
          <canvas ref={close} className="pixel" style={{ height: closeH(zoom) }} width={W} height={closeH(zoom)} role="img" aria-label={variant ? forms[form] : got ? b.name : '???'} />
        </div>
        {got && (
          <div className="wb-close fn-walk">
            {hasBirdArt(variant ?? b.id) ? (
              <BirdWalkLods key={variant ?? b.id} id={variant ?? b.id} name={variant ? forms[form] : b.name} still={reduce} />
            ) : WALK_SIDES.map((side, l) => (
              <div key={`${b.id}-${side}`} className={reduce ? 'wb-sprite wb-still' : 'wb-sprite'} role="img" aria-label={`${b.name} ${side}px`}
                style={{ width: side, height: side, backgroundImage: `url(${birdWalkUrl(b, l as 0 | 1 | 2)})`, backgroundSize: `${WALK_FRAMES * side}px ${side}px`, ['--n' as string]: WALK_FRAMES, ['--end' as string]: `${-WALK_FRAMES * side}px`, ['--dur' as string]: '0.8s' }} />
            ))}
          </div>
        )}
        <div className="row fn-buttons">
          <span className="small">{t('fnCount')}</span>
          {COUNTS.map(n => <PixelButton key={n} scale={1} size="compact" className={n === count ? 'fn-on' : ''} aria-pressed={n === count} onClick={() => setCount(n)}>{n}</PixelButton>)}
        </div>
        <div className="row fn-buttons">
          {MODES.map(m => <PixelButton key={m} scale={1} size="compact" className={m === mode ? 'fn-on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)}>{t(MODE_LABEL[m])}</PixelButton>)}
        </div>
      </PixelFrame>
      </>}
    </div>
  );
}
