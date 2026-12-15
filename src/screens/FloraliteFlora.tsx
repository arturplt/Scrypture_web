import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PLANT_LIMITS, PLANT_NAMES, defaultPlant, generatePlant, type PlantDesign, type PlantName, type Stage, type Variant } from '../domain/flora/generate';
import { actions, useAppState } from '../data/hooks';
import { DEFAULT_PLANTS } from '../domain/flora/penPlants';
import { DEFAULT_PEN } from '../domain/penSettings';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import { createPenPlant } from '../ui/penPlants';
import './floralite.css';

const EXPORT_SCALE = 4;
const PLANT_LABEL = {
  reedmace: 'flpReedmace', yellow_flag_iris: 'flpYellowFlagIris', white_water_lily: 'flpWhiteWaterLily', soft_rush: 'flpSoftRush', harts_tongue: 'flpHartsTongue', male_fern: 'flpMaleFern', bluebell: 'flpBluebell', wood_sorrel: 'flpWoodSorrel',
  oxeye_daisy: 'flpOxeyeDaisy', red_clover: 'flpRedClover', ribwort: 'flpRibwort', meadow_buttercup: 'flpMeadowButtercup', heather: 'flpHeather', bilberry: 'flpBilberry', cotton_grass: 'flpCottonGrass', bracken: 'flpBracken',
} as const satisfies Record<PlantName, string>;
const STAGE_LABEL = ['flStage0', 'flStage1', 'flStage2'] as const;
const HABIT_LABEL = ['flHabit0', 'flHabit1', 'flHabit2'] as const;
const SEED_MAX = PLANT_LIMITS.seed[1];

/** Waits (at most `ms`) until the plant has painted: its pictures come in on their own time, and a broken one never will. */
const painted = (plant: ReturnType<typeof createPenPlant>, ms: number) => new Promise<boolean>(resolve => {
  const start = performance.now();
  const check = () => {
    plant.update();
    if (plant.version) resolve(true);
    else if (performance.now() - start > ms) resolve(false);
    else setTimeout(check, 50);
  };
  check();
});

/** Saves the plant as a transparent picture, every pixel EXPORT_SCALE across. Resolves false when it could not. */
async function exportPng(design: PlantDesign): Promise<boolean> {
  const small = document.createElement('canvas');
  if (!(await painted(createPenPlant(small, design), 8000))) return false;
  const big = document.createElement('canvas');
  big.width = small.width * EXPORT_SCALE; big.height = small.height * EXPORT_SCALE;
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

/** The plant lab of Floralite: wild plants put together from the flora kit's parts, a seed at a time. */
export function FloralitePlants({ modes }: { modes: ReactNode }) {
  const { t } = useI18n();
  const pen = useAppState(s => s.settings.pen) ?? DEFAULT_PEN;
  const planted = pen.plants ?? DEFAULT_PLANTS;
  const [spot, setSpot] = useState(0);
  const [draft, setDraft] = useState<PlantDesign>(() => planted[0] ?? defaultPlant('reedmace', 1));
  const [zoom, setZoom] = useState(8);
  const [seedText, setSeedText] = useState('1');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { species, seed, stage, count, variant } = draft;
  const size = useMemo(() => generatePlant(species, seed, { stage, count, variant }).size, [species, seed, stage, count, variant]);
  /** the biggest whole zoom that still fits the view (about 280 by 600 of its pixels), under what was asked for */
  const shown = Math.max(1, Math.min(zoom, Math.floor(280 / size[1]), Math.floor(600 / size[0])));

  useEffect(() => {
    if (!canvas.current) return;
    const plant = createPenPlant(canvas.current, { species, seed, stage, count, variant });
    let frame = 0;
    const tick = () => { plant.update(); if (!plant.version) frame = requestAnimationFrame(tick); };   // (its pictures may still be coming)
    tick();
    return () => cancelAnimationFrame(frame);
  }, [species, seed, stage, count, variant]);

  const set = (patch: Partial<PlantDesign>) => setDraft(d => ({ ...d, ...patch }));
  const setSeed = (n: number) => { const v = Math.min(SEED_MAX, Math.max(PLANT_LIMITS.seed[0], Math.floor(n))); set({ seed: v }); setSeedText(String(v)); };
  const commitSeed = () => { const n = Number(seedText); if (seedText.trim() !== '' && Number.isFinite(n)) setSeed(n); else setSeedText(String(seed)); };
  /** shows what grows on a spot (what was being shaped for the last one is let go) */
  const choose = (i: number) => { const d = planted[i]; setSpot(i); setDraft(d); setSeedText(String(d.seed)); };
  const same = (Object.keys(draft) as (keyof PlantDesign)[]).every(k => draft[k] === planted[spot][k]);
  const plant = () => actions.setSettings({ pen: { ...pen, plants: planted.map((o, i) => (i === spot ? draft : o)) } });
  const reset = () => { const d = DEFAULT_PLANTS[spot]; setDraft(d); setSeedText(String(d.seed)); };
  const save = async () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { setFailed(!(await exportPng(draft))); } catch { setFailed(true); } finally { setBusy(false); }
  };

  return (
    <div className="screen fl">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('floralite')}</h1>
      </div>
      {modes}
      <div className="fl-view">
        {/* (a whole number of screen pixels for each of the plant's, so it stays crisp) */}
        <canvas ref={canvas} className="pixel" style={{ width: `calc(var(--u) * ${shown} * ${size[0]})`, height: 'auto', maxWidth: 'none' }} role="img" aria-label={t(PLANT_LABEL[species])} />
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <div className="small">{t('flSpecies')}</div>
        <div className="row fl-buttons">
          {PLANT_NAMES.map(n => <PixelButton key={n} scale={1} size="compact" className={n === species ? 'fl-on' : ''} aria-pressed={n === species} onClick={() => n !== species && set({ species: n })}>{t(PLANT_LABEL[n])}</PixelButton>)}
        </div>
        <div className="small">{t('flStage')}</div>
        <div className="row fl-buttons">
          {([0, 1, 2] as Stage[]).map(s => <PixelButton key={s} scale={1} size="compact" className={s === stage ? 'fl-on' : ''} aria-pressed={s === stage} onClick={() => set({ stage: s })}>{t(STAGE_LABEL[s])}</PixelButton>)}
        </div>
        <div className="small">{t('flHabit')}</div>
        <div className="row fl-buttons">
          {([0, 1, 2] as Variant[]).map(v => <PixelButton key={v} scale={1} size="compact" className={v === variant ? 'fl-on' : ''} aria-pressed={v === variant} onClick={() => set({ variant: v })}>{t(HABIT_LABEL[v])}</PixelButton>)}
        </div>
        <div className="row between">
          <label className="row small">{t('flSeed')}
            <input className="fl-seed" type="number" inputMode="numeric" min={PLANT_LIMITS.seed[0]} max={SEED_MAX} value={seedText}
              onChange={e => setSeedText(e.target.value)} onBlur={commitSeed} onKeyDown={e => { if (e.key === 'Enter') commitSeed(); }} />
          </label>
          <PixelButton scale={1} size="compact" onClick={() => setSeed(Math.random() * SEED_MAX)}>{t('flDice')}</PixelButton>
        </div>
        <div className="fl-row">
          <div className="row between small"><span>{t('flCount')}</span><b>{count}</b></div>
          <PixelSlider min={PLANT_LIMITS.count[0]} max={PLANT_LIMITS.count[1]} step={1} value={count} onChange={v => set({ count: v })} label={t('flCount')} valueText={String(count)} />
        </div>
        <div className="fl-row">
          <div className="row between small"><span>{t('flZoom')}</span><b>{shown}x</b></div>
          <PixelSlider min={1} max={8} step={1} value={shown} onChange={setZoom} label={t('flZoom')} valueText={`${shown}x`} />
        </div>
        <div className="small">{t('flSpot')}</div>
        <div className="row fl-buttons">
          {planted.map((_, i) => <PixelButton key={i} scale={1} size="compact" className={i === spot ? 'fl-on' : ''} aria-pressed={i === spot} aria-label={`${t('flSpot')} ${i + 1}`} onClick={() => choose(i)}>{i + 1}</PixelButton>)}
        </div>
        <div className="row fl-buttons">
          <PixelButton scale={1} size="compact" disabled={same} onClick={plant}>{t(same ? 'flPlanted' : 'flPlant')}</PixelButton>
          <PixelButton scale={1} size="compact" variant="red" onClick={reset}>{t('flReset')}</PixelButton>
          <PixelButton scale={1} size="compact" disabled={busy} onClick={save}>{t(busy ? 'flExporting' : 'flExport')}</PixelButton>
        </div>
        {failed && <div className="small" role="alert">{t('flExportFail')}</div>}
      </PixelFrame>
    </div>
  );
}
