import { useEffect, useRef, useState, type ReactNode } from 'react';
import { actions, useAppState } from '../data/hooks';
import { DEFAULT_PEN } from '../domain/penSettings';
import { formsOf, isRare, type FormName } from '../domain/trees/forms';
import { DEFAULT_TREES, SHAPE_LIMITS, SPECIES_NAMES, defaultDesign, maxLengths, type SpeciesName, type TreeDesign } from '../domain/trees/design';
import { wavePhase, windAt } from '../domain/environmentWind';
import { SPECIES } from '../domain/trees/species';
import { LIFE_SECONDS } from '../domain/trees/life';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import { createPenTree, oakCanvasSize, OAK_H, OAK_W } from '../ui/penTrees';
import { LOD, type LodTier } from '../ui/penLod';
import { FloralitePlants } from './FloraliteFlora';
import { FloraliteGarden } from './FloraliteGarden';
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

/** Waits (at most `ms`) until the tree has painted: its pictures come in on their own time, and a broken one never will. */
const painted = (tree: ReturnType<typeof createPenTree>, ms: number) => new Promise<boolean>(resolve => {
  const start = performance.now();
  const check = () => {
    tree.update(null, 0, 0, 0);
    if (tree.version) resolve(true);
    else if (performance.now() - start > ms) resolve(false);
    else setTimeout(check, 50);
  };
  check();
});

/** Saves the grown, still tree as a transparent picture, every pixel EXPORT_SCALE across. Resolves false when it could not. */
async function exportPng(design: TreeDesign): Promise<boolean> {
  const small = document.createElement('canvas');
  small.width = OAK_W; small.height = OAK_H;
  if (!(await painted(createPenTree(small, design), 8000))) return false;
  const big = document.createElement('canvas');
  big.width = OAK_W * EXPORT_SCALE; big.height = OAK_H * EXPORT_SCALE;
  const g = big.getContext('2d');
  if (!g) return false;
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, big.width, big.height);
  const blob = await new Promise<Blob | null>(r => big.toBlob(r, 'image/png'));
  if (!blob) return false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `floralite-${design.species}-${design.seed}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}

const FORM_LABEL = { upright: 'flFormUpright', leaning: 'flFormLeaning', sbend: 'flFormSbend', windswept: 'flFormWindswept', forked: 'flFormForked', multi: 'flFormMulti', pollard: 'flFormPollard', broken: 'flFormBroken', spreading: 'flFormSpreading', stunted: 'flFormStunted' } as const satisfies Record<FormName, string>;
const SPECIES_LABEL = { oak: 'flOak', birch: 'flBirch', pine: 'flPine', poplar: 'flPoplar', ash: 'flAsh', beech: 'flBeech', spruce: 'flSpruce', willow: 'flWillow', dead: 'flDead' } as const satisfies Record<SpeciesName, string>;
/** The preview redraws at most this often. */
const FRAME_MS = 100;
/** The slider step just under a free choice's lowest value, which stands for "let the seed decide". */
const autoStep = (lim: readonly [number, number]) => lim[0] - 1;

/** Floralite: shape trees (and plants) from the modular parts. The tree lab and the plant lab each keep what was being shaped when the other is looked at. */
export function Floralite() {
  const { t } = useI18n();
  const [mode, setMode] = useState<'trees' | 'plants' | 'garden'>('trees');
  const modes = (
    <div className="row fl-buttons">
      {(['trees', 'plants', 'garden'] as const).map(m => <PixelButton key={m} scale={1} size="compact" className={m === mode ? 'fl-on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)}>{t(m === 'trees' ? 'flModeTrees' : m === 'plants' ? 'flModePlants' : 'flModeGarden')}</PixelButton>)}
    </div>
  );
  return (
    <>
      <div style={{ display: mode === 'trees' ? 'contents' : 'none' }}><TreeLab modes={modes} active={mode === 'trees'} /></div>
      {mode === 'plants' && <FloralitePlants modes={modes} />}
      {mode === 'garden' && <FloraliteGarden modes={modes} />}
    </>
  );
}

/** Shape a tree from the modular parts, watch it sway and live, and plant it in one of the pen's four oak spots. */
function TreeLab({ modes, active }: { modes: ReactNode; active: boolean }) {
  const { t } = useI18n();
  const pen = useAppState(s => s.settings.pen) ?? DEFAULT_PEN, reduce = useAppState(s => !!s.settings.reduceMotion) || prefersReducedMotion();
  const planted = pen.trees ?? DEFAULT_TREES;
  const [spot, setSpot] = useState(0);
  const [draft, setDraft] = useState<TreeDesign>(planted[0]);
  const [wind, setWind] = useState(!reduce);
  const [playing, setPlaying] = useState(false);
  const [age, setAge] = useState(GROWN);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seedText, setSeedText] = useState(String(planted[0].seed));
  /** what was being shaped for each spot when another was chosen */
  const drafts = useRef<Record<number, TreeDesign>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  /** the pen's level of detail to look at (penLod.ts): how a far tree is painted there; saving always takes the full one */
  const [detail, setDetail] = useState<LodTier>(0);
  const view = useRef({ wind, playing, age, active, detail }); view.current = { wind, playing, age, active, detail };

  const { species, form, seed, lengths, limbs, arms, low, leaves } = draft;
  const tiered = !!SPECIES[species].tiers;   // (a conical crown puts its boughs in pairs up the trunk: the low, limb and arm counts do nothing to it, so they are not offered)
  useEffect(() => {
    if (!canvas.current) return;
    const spec = LOD[detail], tree = createPenTree(canvas.current, { species, form, seed, lengths, limbs, arms, low, leaves, size: 1, gen: draft.gen }, spec.scale);
    let last = performance.now(), frame = 0, drawn = '';
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = now - last, v = view.current;
      if (dt < FRAME_MS || document.hidden || !v.active) return;   // (not while the plant lab is shown)
      last = now;
      const secs = Date.now() / 1000, w = windAt(secs);
      if (v.playing) { v.age = (v.age + Math.min(dt, 250) / 1000) % LIFE_SECONDS; setAge(v.age); }
      // (a still tree with no wind has nothing to redraw until the age or the wind switch changes)
      const key = v.wind && spec.wind ? '' : `${v.age}`;
      if (key && key === drawn) return;
      if (v.wind && spec.wind) tree.update(v.age, w.lean * w.gust, spec.turb ? w.turbulence : 0, wavePhase(secs, 1.3));
      else tree.update(v.age, 0, 0, 0);
      if (tree.version) drawn = key;   // (its pictures may still be coming)
    };
    last = -Infinity;   // (draw at once)
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [species, form, seed, lengths, limbs, arms, low, leaves, detail]);

  const set = (patch: Partial<TreeDesign>) => setDraft(d => ({ ...d, ...patch }));
  const setSeed = (n: number) => { const seed = Math.min(SHAPE_LIMITS.seed[1], Math.max(SHAPE_LIMITS.seed[0], Math.floor(n))); set({ seed }); setSeedText(String(seed)); };
  /** typing may leave the box empty or half done; only a whole number is taken, when the box is left or Enter is pressed */
  const commitSeed = () => { const n = Number(seedText); if (seedText.trim() !== '' && Number.isFinite(n)) setSeed(n); else setSeedText(String(draft.seed)); };
  const choose = (i: number) => {
    if (i === spot) return;
    drafts.current[spot] = draft;
    const next = drafts.current[i] ?? planted[i];
    setSpot(i); setDraft(next); setSeedText(String(next.seed));
  };
  const plant = (d: TreeDesign) => { setDraft(d); setSeedText(String(d.seed)); delete drafts.current[spot]; actions.setSettings({ pen: { ...pen, trees: planted.map((o, i) => (i === spot ? d : o)) } }); };
  const save = async () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { setFailed(!(await exportPng(draft))); } catch { setFailed(true); } finally { setBusy(false); }
  };
  const same = (Object.keys(draft) as (keyof TreeDesign)[]).every(k => draft[k] === planted[spot][k]);
  const auto = (v: number | null) => (v === null ? t('flAuto') : String(v));

  return (
    <div className="screen fl">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('floralite')}</h1>
      </div>
      {modes}
      <div className="fl-view">
        <canvas key={detail} ref={canvas} className="pixel" width={oakCanvasSize(LOD[detail].scale)[0]} height={oakCanvasSize(LOD[detail].scale)[1]} style={{ height: `${(draft.size / SHAPE_LIMITS.size[1]) * 100}%` }} role="img" aria-label={t('flPreview')} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <Row label={t('flLife')} text={`${Math.floor(age)} s`} value={age} min={0} max={LIFE_SECONDS - 1} step={0.5} onChange={v => { setPlaying(false); setAge(v); }} />
        <div className="row fl-buttons">
          <PixelButton scale={1} size="compact" aria-pressed={playing} onClick={() => setPlaying(p => !p)}>{t(playing ? 'flPause' : 'flPlay')}</PixelButton>
          <PixelButton scale={1} size="compact" aria-pressed={wind} onClick={() => setWind(w => !w)}>{t(wind ? 'flWindOn' : 'flWindOff')}</PixelButton>
        </div>
        <div className="small">{t('flDetail')}</div>
        <div className="row fl-buttons">
          {([0, 1, 2, 3] as LodTier[]).map(n => <PixelButton key={n} scale={1} size="compact" className={n === detail ? 'fl-on' : ''} aria-pressed={n === detail} onClick={() => setDetail(n)}>{t(`flDetail${n}` as 'flDetail0')}</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <div className="small">{t('flSpecies')}</div>
        <div className="row fl-buttons">
          {SPECIES_NAMES.map(n => <PixelButton key={n} scale={1} size="compact" className={n === species ? 'fl-on' : ''} aria-pressed={n === species} onClick={() => n !== species && setDraft(d => ({ ...defaultDesign(n, d.seed), size: d.size }))}>{t(SPECIES_LABEL[n])}</PixelButton>)}
        </div>
        <div className="small">{t('flForm')}</div>
        <div className="row fl-buttons">
          {formsOf(species).map(f => <PixelButton key={f} scale={1} size="compact" className={f === form ? 'fl-on' : ''} aria-pressed={f === form} onClick={() => set({ form: f })}>{t(FORM_LABEL[f])}{isRare(species, f) ? ' *' : ''}</PixelButton>)}
        </div>
        <div className="row between">
          <label className="row small">{t('flSeed')}
            <input className="fl-seed" type="number" inputMode="numeric" min={SHAPE_LIMITS.seed[0]} max={SHAPE_LIMITS.seed[1]} value={seedText}
              onChange={e => setSeedText(e.target.value)} onBlur={commitSeed} onKeyDown={e => { if (e.key === 'Enter') commitSeed(); }} />
          </label>
          <PixelButton scale={1} size="compact" onClick={() => setSeed(Math.random() * 10000)}>{t('flDice')}</PixelButton>
        </div>
        <Row label={t('flLengths')} text={String(draft.lengths)} value={draft.lengths} min={SHAPE_LIMITS.lengths[0]} max={maxLengths(species)} onChange={v => set({ lengths: v })} />
        {!tiered && <Row label={t('flLow')} text={String(draft.low)} value={draft.low} min={SHAPE_LIMITS.low[0]} max={SHAPE_LIMITS.low[1]} onChange={v => set({ low: v })} />}
        {/* (the leftmost step of these two lets the seed decide) */}
        {!tiered && <Row label={t('flLimbs')} text={auto(draft.limbs)} value={draft.limbs ?? autoStep(SHAPE_LIMITS.limbs)} min={autoStep(SHAPE_LIMITS.limbs)} max={SHAPE_LIMITS.limbs[1]} onChange={v => set({ limbs: v < SHAPE_LIMITS.limbs[0] ? null : v })} />}
        {!tiered && <Row label={t('flArms')} text={auto(draft.arms)} value={draft.arms ?? autoStep(SHAPE_LIMITS.arms)} min={autoStep(SHAPE_LIMITS.arms)} max={SHAPE_LIMITS.arms[1]} onChange={v => set({ arms: v < SHAPE_LIMITS.arms[0] ? null : v })} />}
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
          <PixelButton scale={1} size="compact" variant="red" onClick={() => { const d = DEFAULT_TREES[spot]; setDraft(d); setSeedText(String(d.seed)); }}>{t('flReset')}</PixelButton>
          <PixelButton scale={1} size="compact" disabled={busy} onClick={save}>{t(busy ? 'flExporting' : 'flExport')}</PixelButton>
        </div>
        {failed && <div className="small" role="alert">{t('flExportFail')}</div>}
      </PixelFrame>
    </div>
  );
}
