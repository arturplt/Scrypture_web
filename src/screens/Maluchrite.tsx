import { useEffect, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { exitFullscreen } from '../ui/fullscreen';
import { MALUCH_MAX_CUSTOM, maluchCoins, maluchOpen, type MaluchCustom } from '../domain';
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
