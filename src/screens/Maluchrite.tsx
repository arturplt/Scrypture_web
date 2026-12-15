import { useEffect, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { exitFullscreen } from '../ui/fullscreen';
import { MALUCH_MAX_CUSTOM, maluchCoins, maluchOpen, type MaluchCustom } from '../domain';
import { displaySettings, lastReport, saveDisplay, weathers, type DisplaySettings, type Weather } from '../maluch/performance';
import { LEVELS } from '../maluch/levels';
import { MaluchEditor, openInEditor, unsavedWork } from './MaluchEditor';
import { MaluchGarage } from './MaluchGarage';
import { MaluchPipe } from './MaluchPipe';
import { MaluchHill } from './MaluchHill';
import { MaluchCustomPlay, MaluchPlay, seconds } from './MaluchPlay';
import './maluchrite.css';

/** The level list; picking one starts it. */
export function Maluchrite() {
  const { t } = useI18n();
  const save = useAppState(s => s.maluch);
  const [level, setLevel] = useState<number | 'hill' | 'pipe' | 'garage' | 'editor' | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ what: 'edit' | 'delete'; level: MaluchCustom } | null>(null);
  const edit = (c: MaluchCustom) => { openInEditor(c); setAsking(null); setLevel('editor'); };
  const keepFull = useAppState(s => s.settings.fullscreen);
  // leaving the game gives the browser back, unless the whole app is set to run full screen
  useEffect(() => () => { if (!keepFull) void exitFullscreen(); }, [keepFull]);
  if (mine !== null && save.custom.some(c => c.id === mine)) return <MaluchCustomPlay key={mine} id={mine} onMenu={() => setMine(null)} />;
  if (level === 'editor') return <MaluchEditor onMenu={() => setLevel(null)} />;
  if (level === 'garage') return <MaluchGarage onBack={() => setLevel(null)} />;
  if (level === 'pipe') return <MaluchPipe onMenu={() => setLevel(null)} />;
  if (level === 'hill') return <MaluchHill onMenu={() => setLevel(null)} />;
  if (level !== null) return <MaluchPlay key={level} level={level} onLevel={setLevel} onMenu={() => setLevel(null)} />;
  const open = maluchOpen(save);
  return (
    <div className="screen">
      <div className="row between"><PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton></div>
      <h1 className="title">Maluchrite</h1>
      <p className="muted small ml-about">{t('mlHelp')}</p>
      <PixelButton scale={1} onClick={() => setLevel('hill')}>
        <span className="ml-row"><span>{t('mlHill')}</span><span>{save.far ? `${save.far} m` : ''}</span></span>
      </PixelButton>
      <PixelButton scale={1} onClick={() => setLevel('pipe')}>
        <span className="ml-row"><span>{t('mlRamp')}</span><span>{save.pipe ? `${save.pipe.toFixed(1)} m` : ''}</span></span>
      </PixelButton>
      <PixelButton scale={1} onClick={() => setLevel('garage')}>
        <span className="ml-row"><span>{t('mlGarage')}</span><span>{maluchCoins(save)} {t('mlCoins')}</span></span>
      </PixelButton>
      <PixelButton scale={1} onClick={() => setLevel('editor')}>
        <span className="ml-row"><span>{t('mlEditor')}</span></span>
      </PixelButton>
      <DisplayOptions />
      <h2 className="subtitle">{t('mlLevels')}</h2>
      {LEVELS.map((l, i) => {
        const n = i + 1, best = save.best[n];
        return (
          <PixelButton key={l.name} scale={1} disabled={n > open} onClick={() => setLevel(n)}>
            <span className="ml-row"><span>{n}. {l.name}</span><span>{best === undefined ? '' : seconds(best)}</span></span>
          </PixelButton>
        );
      })}
      {save.custom.length > 0 && <h2 className="subtitle">{t('mlMine')}</h2>}
      {save.custom.map(c => (
        <div key={c.id} className="ml-mine">
          <PixelButton scale={1} onClick={() => setMine(c.id)}>
            <span className="ml-row"><span>{c.name}</span><span>{c.ms === undefined ? '' : seconds(c.ms)}</span></span>
          </PixelButton>
          <div className="ml-tools">
            <PixelButton scale={1} size="compact" onClick={() => (unsavedWork(save.custom) ? setAsking({ what: 'edit', level: c }) : edit(c))}>{t('edit')}</PixelButton>
            <PixelButton scale={1} size="compact" disabled={save.custom.length >= MALUCH_MAX_CUSTOM} onClick={() => actions.maluchSaveLevel(crypto.randomUUID(), `${c.name} 2`, c.map)}>{t('mlCopy')}</PixelButton>
            <PixelButton scale={1} size="compact" variant="red" onClick={() => setAsking({ what: 'delete', level: c })}>{t('delete')}</PixelButton>
          </div>
        </div>
      ))}
      <Modal open={asking !== null} onClose={() => setAsking(null)} title={asking?.level.name ?? ''}>
        <div className="col-actions">
          <p>{t(asking?.what === 'delete' ? 'mlDeleteAsk' : 'mlReplaceAsk')}</p>
          <PixelButton scale={1} variant="red" onClick={() => { if (asking?.what === 'edit') edit(asking.level); else { if (asking) actions.maluchDeleteLevel(asking.level.id); setAsking(null); } }}>{t(asking?.what === 'delete' ? 'delete' : 'edit')}</PixelButton>
          <PixelButton scale={1} onClick={() => setAsking(null)}>{t('cancel')}</PixelButton>
        </div>
      </Modal>
    </div>
  );
}

function DisplayOptions() {
  const { t } = useI18n();
  const [options, set] = useState(displaySettings);
  const [last, setLast] = useState(lastReport);
  const update = (change: Partial<DisplaySettings>) => {
    const next = { ...options, ...change };
    saveDisplay(next); set(next);
  };
  const names = { clear: 'mlClear', rain: 'mlRain', snow: 'mlSnow', fog: 'mlFog' } as const;
  return <details className="ml-display small" onToggle={e => { if (e.currentTarget.open) setLast(lastReport()); }}>
    <summary>{t('mlDisplay')}</summary>
    <label>{t('mlWeather')}
      <select value={options.weather} onChange={e => update({ weather: e.target.value as Weather })}>
        {weathers.map(w => <option value={w} key={w}>{t(names[w])}</option>)}
      </select>
    </label>
    <label>{t('mlResolution')}
      <select value={options.resolution} onChange={e => update({ resolution: Number(e.target.value) as DisplaySettings['resolution'] })}>
        <option value={0}>{t('mlResAuto')}</option>
        <option value={1}>{t('mlResHigh')}</option>
        <option value={2}>{t('mlResMedium')}</option>
        <option value={3}>{t('mlResLow')}</option>
      </select>
    </label>
    <label><input type="checkbox" checked={options.spectators} onChange={e => update({ spectators: e.target.checked })} />{t('mlSpectators')}</label>
    <label><input type="checkbox" checked={options.monitor} onChange={e => update({ monitor: e.target.checked })} />{t('mlMonitor')}</label>
    <label><input type="checkbox" checked={options.gpu} onChange={e => update({ gpu: e.target.checked })} />{t('mlGpu')}</label>
    {options.monitor && last && <div className="ml-report">
      <strong>{t('mlLastRun')} · {last.fps} FPS · p95 {last.p95} ms · {last.over50} &gt; 50 ms</strong>
      {([['0–2 s', last.first2s], ['5–20 s', last.seconds5to20], [t('mlLastMinute'), last.lastMinute]] as const)
        .map(([name, sample]) => sample?.frames > 0 && Number.isFinite(sample.fps) && Number.isFinite(sample.p95)
          ? <div key={name}><span>{name}</span><span>{sample.fps} FPS · p95 {sample.p95} ms</span></div> : null)}
    </div>}
  </details>;
}
