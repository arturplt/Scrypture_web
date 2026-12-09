import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { DEFAULT_PEN } from '../domain/penSettings';
import { DEFAULT_TREES, SHAPE_LIMITS, SPECIES_NAMES, defaultDesign, maxLengths, type TreeDesign } from '../domain/trees/design';
import { wavePhase, windAt } from '../domain/environmentWind';
import { LIFE_SECONDS } from '../domain/trees/life';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import { createPenTree, OAK_H, OAK_W } from '../ui/penTrees';
import { prefersReducedMotion } from '../ui/reducedMotion';
import './floralite.css';

const EXPORT_SCALE = 4;
/** the age the preview opens at: grown */
const GROWN = 35;

function Row({ label, text, value, min, max, step = 1, onChange }: { label: string; text: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <div className="fl-row">
      <div className="row between small"><span>{label}</span><b>{text}</b></div>
      <PixelSlider min={min} max={max} step={step} value={value} onChange={onChange} label={label} valueText={text} />
    </div>
  );
}

/** Saves the grown, still tree as a transparent picture, every pixel EXPORT_SCALE across. */
function exportPng(design: TreeDesign) {
  const small = document.createElement('canvas');
  small.width = OAK_W; small.height = OAK_H;
  const tree = createPenTree(small, design);
  const done = () => {
    tree.update(null, 0, 0, 0);
    if (!tree.version) { setTimeout(done, 100); return; }   // (its pictures are still coming)
    const big = document.createElement('canvas');
    big.width = OAK_W * EXPORT_SCALE; big.height = OAK_H * EXPORT_SCALE;
    const g = big.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, big.width, big.height);
    big.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `floralite-${design.species}-${design.seed}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };
  done();
}

/** Floralite: shape a tree from the modular parts, watch it sway and live, and plant it in one of the pen's four oak spots. */
export function Floralite() {
  const { t } = useI18n();
  const pen = useAppState(s => s.settings.pen) ?? DEFAULT_PEN, reduce = useAppState(s => !!s.settings.reduceMotion) || prefersReducedMotion();
  const planted = pen.trees ?? DEFAULT_TREES;
  const [spot, setSpot] = useState(0);
  const [draft, setDraft] = useState<TreeDesign>(planted[0]);
  const [wind, setWind] = useState(!reduce);
  const [playing, setPlaying] = useState(false);
  const [age, setAge] = useState(GROWN);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ wind, playing, age }); view.current = { wind, playing, age };

  const { species, seed, lengths, limbs, arms, low, leaves } = draft;
  useEffect(() => {
    if (!canvas.current) return;
    const tree = createPenTree(canvas.current, { species, seed, lengths, limbs, arms, low, leaves, size: 1 });
    let last = performance.now();
    const step = () => {
      const now = performance.now(), v = view.current, secs = now / 1000 + 60, w = windAt(secs);
      if (v.playing) setAge(a => (a + (now - last) / 1000) % LIFE_SECONDS);
      last = now;
      if (v.wind) tree.update(v.age, w.lean * w.gust, w.turbulence, wavePhase(secs, 1.3));
      else tree.update(v.age, 0, 0, 0);
    };
    step();
    const id = setInterval(step, 100);
    return () => clearInterval(id);
  }, [species, seed, lengths, limbs, arms, low, leaves]);

  const set = (patch: Partial<TreeDesign>) => setDraft(d => ({ ...d, ...patch }));
  const choose = (i: number) => { setSpot(i); setDraft(planted[i]); };
  const plant = (d: TreeDesign) => { setDraft(d); actions.setSettings({ pen: { ...pen, trees: planted.map((o, i) => (i === spot ? d : o)) } }); };
  const same = (Object.keys(draft) as (keyof TreeDesign)[]).every(k => draft[k] === planted[spot][k]);
  const auto = (v: number | null) => (v === null ? t('flAuto') : String(v));

  return (
    <div className="screen fl">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('floralite')}</h1>
      </div>
      <div className="fl-view">
        <canvas ref={canvas} className="pixel" width={OAK_W} height={OAK_H} style={{ height: `${(draft.size / SHAPE_LIMITS.size[1]) * 100}%` }} role="img" aria-label={t('flPreview')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <Row label={t('flLife')} text={`${Math.floor(age)} s`} value={age} min={0} max={LIFE_SECONDS - 1} step={0.5} onChange={v => { setPlaying(false); setAge(v); }} />
        <div className="row fl-buttons">
          <PixelButton scale={1} size="compact" aria-pressed={playing} onClick={() => setPlaying(p => !p)}>{t(playing ? 'flPause' : 'flPlay')}</PixelButton>
          <PixelButton scale={1} size="compact" aria-pressed={wind} onClick={() => setWind(w => !w)}>{t(wind ? 'flWindOn' : 'flWindOff')}</PixelButton>
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <div className="small">{t('flSpecies')}</div>
        <div className="row fl-buttons">
          {SPECIES_NAMES.map(n => <PixelButton key={n} scale={1} size="compact" className={n === species ? 'fl-on' : ''} aria-pressed={n === species} onClick={() => n !== species && setDraft(d => ({ ...defaultDesign(n, d.seed), size: d.size }))}>{t(n === 'oak' ? 'flOak' : n === 'birch' ? 'flBirch' : n === 'pine' ? 'flPine' : n === 'poplar' ? 'flPoplar' : n === 'ash' ? 'flAsh' : n === 'beech' ? 'flBeech' : n === 'willow' ? 'flWillow' : n === 'dead' ? 'flDead' : 'flSpruce')}</PixelButton>)}
        </div>
        <div className="row between">
          <label className="row small">{t('flSeed')}
            <input className="fl-seed" type="number" inputMode="numeric" min={SHAPE_LIMITS.seed[0]} max={SHAPE_LIMITS.seed[1]} value={draft.seed}
              onChange={e => set({ seed: Math.min(SHAPE_LIMITS.seed[1], Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />
          </label>
          <PixelButton scale={1} size="compact" onClick={() => set({ seed: Math.floor(Math.random() * 10000) })}>{t('flDice')}</PixelButton>
        </div>
        <Row label={t('flLengths')} text={String(draft.lengths)} value={draft.lengths} min={SHAPE_LIMITS.lengths[0]} max={maxLengths(species)} onChange={v => set({ lengths: v })} />
        <Row label={t('flLow')} text={String(draft.low)} value={draft.low} min={SHAPE_LIMITS.low[0]} max={SHAPE_LIMITS.low[1]} onChange={v => set({ low: v })} />
        {/* (the leftmost step of these two lets the seed decide) */}
        <Row label={t('flLimbs')} text={auto(draft.limbs)} value={draft.limbs ?? -1} min={-1} max={SHAPE_LIMITS.limbs[1]} onChange={v => set({ limbs: v < SHAPE_LIMITS.limbs[0] ? null : v })} />
        <Row label={t('flArms')} text={auto(draft.arms)} value={draft.arms ?? 1} min={1} max={SHAPE_LIMITS.arms[1]} onChange={v => set({ arms: v < SHAPE_LIMITS.arms[0] ? null : v })} />
        <Row label={t('flLeaves')} text={`${Math.round(draft.leaves * 100)}%`} value={draft.leaves} min={0} max={1} step={0.05} onChange={v => set({ leaves: v })} />
        <Row label={t('flSize')} text={`${Math.round(draft.size * 100)}%`} value={draft.size} min={SHAPE_LIMITS.size[0]} max={SHAPE_LIMITS.size[1]} step={0.05} onChange={v => set({ size: v })} />
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <div className="small">{t('flSpot')}</div>
        <div className="row fl-buttons">
          {planted.map((_, i) => <PixelButton key={i} scale={1} size="compact" className={i === spot ? 'fl-on' : ''} aria-pressed={i === spot} aria-label={`${t('flSpot')} ${i + 1}`} onClick={() => choose(i)}>{i + 1}</PixelButton>)}
        </div>
        <div className="row fl-buttons">
          <PixelButton scale={1} size="compact" disabled={same} onClick={() => plant(draft)}>{t(same ? 'flPlanted' : 'flPlant')}</PixelButton>
          <PixelButton scale={1} size="compact" variant="red" onClick={() => plant(DEFAULT_TREES[spot])}>{t('flReset')}</PixelButton>
          <PixelButton scale={1} size="compact" onClick={() => exportPng(draft)}>{t('flExport')}</PixelButton>
        </div>
      </PixelFrame>
    </div>
  );
}
