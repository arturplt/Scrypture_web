import { useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelSlider } from '../ui/PixelSlider';
import { todayKey } from '../breakrite/day';
import { BIOME_SIZE, BREAKRITE_BALLS, BREAKRITE_PADDLES, type BreakriteMode, type BreakriteSkinId } from '../domain';
import { BIOMES, LEVELS } from '../breakrite/levels';
import { Editor, type Draft } from './BreakriteEditor';
import { newSeed, Play, type Start } from './BreakritePlay';
import './breakrite.css';

type View = { at: 'menu' } | { at: 'levels'; mode: 'classic' | 'precision' } | { at: 'play'; start: Start; id: number; draft?: Draft } | { at: 'editor'; draft?: Draft };
const MODES = ['classic', 'endless', 'time', 'precision', 'zen', 'daily'] as const;

export function Breakrite() {
  const { t } = useI18n();
  const save = useAppState(s => s.breakrite);
  const [view, setView] = useState<View>({ at: 'menu' });
  const [options, setOptions] = useState(false);
  const [mode, setMode] = useState<(typeof MODES)[number]>('classic');
  const play = (start: Start, draft?: Draft) => setView(v => ({ at: 'play', start, draft, id: v.at === 'play' ? v.id + 1 : 0 }));
  const menu = () => setView({ at: 'menu' });

  if (view.at === 'play') {
    const { draft } = view;
    return <Play key={view.id} start={view.start} onStart={s => play(s, draft)} onMenu={draft ? () => setView({ at: 'editor', draft }) : menu} />;
  }
  if (view.at === 'editor') {
    return <Editor initial={view.draft} onBack={menu} onPlay={(draft, layout) => play({ mode: 'custom', level: 1, seed: newSeed(), layout }, draft)} />;
  }

  const back = (onClick: () => void) => <div className="row between"><PixelButton scale={1} variant="red" onClick={onClick}>{t('back')}</PixelButton></div>;
  if (view.at === 'levels') return (
    <div className="screen">
      {back(menu)}
      <h1 className="title">{t(`brMode_${view.mode}`)}</h1>
      {BIOMES.map((name, b) => (
        <section key={name} className="br-biome">
          <h2 className="subtitle">{t(`brBiome${(b + 1) as 1}`)}</h2>
          <div className="br-levels">
            {LEVELS.slice(b * BIOME_SIZE, (b + 1) * BIOME_SIZE).map((l, i) => {
              const n = b * BIOME_SIZE + i + 1;
              return <PixelButton key={l.name} scale={1} size="compact" disabled={n > save.unlocked} onClick={() => play({ mode: view.mode, level: n, seed: newSeed() })}
                aria-label={`${t('level')} ${n}: ${l.name}`}>{n}</PixelButton>;
            })}
          </div>
        </section>
      ))}
    </div>
  );

  const run = save.run, today = todayKey();
  const begin = () => {
    if (mode === 'classic' || mode === 'precision') setView({ at: 'levels', mode });
    else play({ mode, level: 1, seed: mode === 'daily' ? today : newSeed() });
  };
  const skins = (kind: 'paddle' | 'ball', list: { id: string; unlocked: (s: typeof save) => boolean; color: string }[]) => (
    <>
      <span className="small">{t(kind === 'paddle' ? 'brPaddle' : 'brBall')}: {t(`brSkin_${save[kind] as BreakriteSkinId}`).split(':')[0]}</span>
      <div className="br-skins">
        {list.map(k => (
          <button key={k.id} type="button" className={`br-skin ${kind}`} style={{ background: k.color }} disabled={!k.unlocked(save)} aria-pressed={save[kind] === k.id}
            title={t(`brSkin_${k.id as BreakriteSkinId}`)} aria-label={t(`brSkin_${k.id as BreakriteSkinId}`)} onClick={() => actions.setBreakriteSkin(kind, k.id)} />
        ))}
      </div>
    </>
  );
  const slider = (label: string, value: number, min: number, max: number, step: number, set: (v: number) => void) => (
    <div className="br-sense">
      <span className="small">{label} {value.toFixed(1)}</span>
      <PixelSlider value={value} min={min} max={max} step={step} onChange={set} label={label} valueText={value.toFixed(1)} />
    </div>
  );
  const check = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="br-check small"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{label}</label>
  );
  return (
    <div className="screen">
      {back(() => navigate('/apps'))}
      <h1 className="title">Breakrite</h1>
      <p className="muted small br-help">{t('brHelp')}</p>
      {run && <PixelButton scale={1} onClick={() => play({ mode: run.mode, level: run.level, seed: run.seed || newSeed(), resume: { score: run.score, lives: run.lives, lost: run.lost, hp: run.board } })}>
        {t('brContinue', { n: run.level, score: run.score })}
      </PixelButton>}
      <h2 className="subtitle">{t('brModes')}</h2>
      <div className="br-modes">
        {MODES.map(m => <PixelButton key={m} scale={1} size="compact" aria-pressed={mode === m} className={mode === m ? '' : 'br-off'} onClick={() => setMode(m)}>{t(`brMode_${m}`)}</PixelButton>)}
      </div>
      <p className="small br-help">{t(`brAbout_${mode}`)}</p>
      <p className="br-best">{t('brBest', { n: save.best[mode as BreakriteMode] ?? 0 })}{mode === 'daily' && save.dailyDay === today ? ` · ${t('brDailyDone')}` : ''}</p>
      <PixelButton scale={1} onClick={begin}>{t('brPlayIt')}</PixelButton>
      <PixelButton scale={1} onClick={() => setView({ at: 'editor' })}>{t('brEditor')}</PixelButton>
      <PixelButton scale={1} onClick={() => setOptions(v => !v)} aria-expanded={options}>{t('brSkins')} / {t('brOptions')}</PixelButton>
      {options && (
        <div className="br-options">
          {skins('paddle', BREAKRITE_PADDLES.map(p => ({ ...p, color: `linear-gradient(90deg, ${p.colors[2]} 20%, ${p.colors[0]} 20% 80%, ${p.colors[2]} 80%)` })))}
          {skins('ball', BREAKRITE_BALLS)}
          {slider(t('brSensitivity'), save.sensitivity, 0.6, 3, 0.2, v => actions.setBreakriteOptions({ sensitivity: v }))}
          {slider(t('brSpeed'), save.speed, 0.7, 1.3, 0.1, v => actions.setBreakriteOptions({ speed: v }))}
          {check(t('brShake'), save.shake, v => actions.setBreakriteOptions({ shake: v }))}
          {check(t('brLessFx'), save.lessFx, v => actions.setBreakriteOptions({ lessFx: v }))}
        </div>
      )}
    </div>
  );
}
