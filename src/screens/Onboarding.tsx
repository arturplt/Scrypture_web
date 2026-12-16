import { useCallback, useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { useT } from '../i18n/useT';
import { LANGS, LANG_NAMES, type Key } from '../i18n';
import { PenScene } from '../ui/PenScene';
import { PenScope, setScope } from '../ui/PenScope';
import { TEXT_SCALES, UI_SCALES } from '../domain';
import { useUi } from '../ui/useUi';
import { SPRITE_SCALE } from '../ui/rigSprites';
import { Egg, useStarwatcher } from '../ui/Egg';
import { storyParams } from '../ui/StoryScene';
import { releaseScene } from '../ui/sceneGate';
import type { Motion } from '../domain/rig/motions';

type Page = { kind: 'language' | 'size' | 'name' | 'story'; title: Key; message: Key };
const PAGES: Page[] = [
  { kind: 'language', title: 'chooseYourLanguage', message: 'chooseYourLanguageMessage' },
  { kind: 'size', title: 'textSize', message: 'textSample' },   // someone who needs big text should not have to find Settings first
  { kind: 'name', title: 'whatsYourName', message: 'whatsYourNameMessage' },
  // Between the Knocks: the Starwatcher hands you the moon egg (his words in the bubble, what happens under it)
  { kind: 'story', title: 'st.theHandover.0', message: 'obKnock1' },
  { kind: 'story', title: 'st.theHandover.1', message: 'obKnock2' },
  { kind: 'story', title: 'st.theHandover.2', message: 'obKnock3' },
  { kind: 'story', title: 'st.theHandover.3', message: 'obKnock4' },
  { kind: 'story', title: 'st.theHandover.4', message: 'obKnock5' },
];
/** the page the egg is in your hands from */
const EGG_FROM = PAGES.findIndex(p => p.title === 'st.theHandover.2');

/** what the Starwatcher does on each page, so he is not stuck on one animation */
const PAGE_MOTION: Motion[] = ['wave', 'idle', 'idle', 'talk', 'cheer', 'talk', 'idle', 'cheer'];

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Typewriter text; tap it to reveal everything at once. */
function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(reduceMotion() ? text.length : 0);
  useEffect(() => {
    if (reduceMotion()) { setN(text.length); return; }
    setN(0);
    const timer = setInterval(() => setN(v => { if (v >= text.length) { clearInterval(timer); return v; } return v + 1; }), 25);
    return () => clearInterval(timer);
  }, [text]);
  return <p className="story" onClick={() => setN(text.length)} aria-label={text}>{text.slice(0, n)}<span className="muted">{n < text.length ? '_' : ''}</span></p>;
}

export function Onboarding() {
  const [page, setPage] = useState(0);
  const moving = useStarwatcher(PAGE_MOTION[page] ?? 'idle');
  const t = useT();
  const language = useAppState(s => s.settings.language);
  const textScale = useAppState(s => s.settings.textScale);
  const uiScale = useAppState(s => s.settings.uiScale);
  const { ui: activeUi, maxUi } = useUi();
  const [name, setName] = useState('');
  const [sceneIn, setSceneIn] = useState(false), [spriteIn, setSpriteIn] = useState(false);   // (the pen is drawn, and the Starwatcher's picture is in: then the splash may go, see sceneGate.ts)
  const onScene = useCallback(() => setSceneIn(true), []);
  useEffect(() => { if (sceneIn && spriteIn) releaseScene('onboarding'); }, [sceneIn, spriteIn]);
  const [say, setSay] = useState<string | null>(null);   // Bóbr's reply to a tap on the locked Latin button
  const pen = useRef<HTMLDivElement>(null);   // (the binoculars open over the picture)
  const clean = name.trim();
  const p = PAGES[page];
  const last = page === PAGES.length - 1;
  const canNext = p.kind !== 'name' || clean.length > 0;
  const title = say ?? t(p.title, storyParams(clean || 'Builder'));

  function next() {
    if (!canNext) return;
    if (p.kind === 'name') actions.setUser({ name: clean });
    if (last) { actions.setUser({ onboarded: true }); navigate('/tasks'); return; }
    setSay(null); setPage(page + 1);
  }

  return (
    <div className="onboarding">
      <PixelFrame theme="green_bev" scale={1} className="ob-sprite">
        <div ref={pen} hidden />
        <PenScene intro onReady={onScene} />
        <button type="button" className="ob-scope" aria-label={t('faunarite')} title={t('faunarite')} onClick={() => setScope(true)}><img className="pixel" src="/assets/binoculars/icon.png" alt="" /></button>
        <PenScope pen={pen} />
        <PixelFrame theme="green_bev" scale={1} className="ob-bubble" role="heading" aria-level={1}>{title}</PixelFrame>
        {moving && <img className="pixel ob-bobr" src={moving} alt={t('storyStarwatcher')} onLoad={e => { e.currentTarget.style.setProperty('--nw', String(e.currentTarget.naturalWidth / SPRITE_SCALE.ancient)); setSpriteIn(true); }} />}   {/* (no stand-in picture while his rig loads: the old raw one was a different sprite) */}
        {page >= EGG_FROM && <Egg state={0} className="story-egg" />}
        <div className="ob-grass" aria-hidden />
      </PixelFrame>
      <PixelFrame theme="green_bev" scale={1} className="ob-body">
        {p.kind === 'size' && <p className="story short">{t(p.message)}</p>}
        {p.kind !== 'language' && p.kind !== 'size' && <Typewriter text={t(p.message)} />}
        {p.kind === 'name' && (
          <input value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder={t('enterYourName')} autoFocus
            onKeyDown={e => e.key === 'Enter' && next()} aria-label={t('enterYourName')} />
        )}
        {p.kind === 'size' && (
          <div className="ob-sizes">
            <div className="langs cols" role="group" aria-label={t('textSize')}>
              {TEXT_SCALES.map(v => <button key={v} className={`seg ${textScale === v ? 'on' : ''}`} aria-pressed={textScale === v} onClick={() => actions.setSettings({ textScale: v })}>{Math.round(v * 100)}%</button>)}
            </div>
            <p className="muted small">{t('interfaceSize')}</p>
            <div className="langs cols" role="group" aria-label={t('interfaceSize')}>
              {UI_SCALES.map(v => <button key={v} className={`seg ${uiScale === v ? 'on' : ''}`} aria-pressed={uiScale === v} disabled={v > maxUi} onClick={() => actions.setSettings({ uiScale: v })}>{v === 0 ? `${t('auto')} (${activeUi}x)` : `${v}x`}</button>)}
            </div>
          </div>
        )}
        {p.kind === 'language' && (
          <div className="langs" role="group" aria-label={t('language')}>
            {LANGS.map(l => {
              const locked = l === 'LA';   // Latin unlocks after 10 tasks, so it can never be picked here: Bóbr says so instead
              return (
                <button key={l} className={`seg ${language === l ? 'on' : ''}`} aria-pressed={language === l} aria-disabled={locked || undefined} style={locked ? { opacity: 0.55 } : undefined}
                  onClick={() => { if (locked) { setSay(t('latinLockedShort')); return; } setSay(null); actions.setSettings({ language: l }); }}>
                  {LANG_NAMES[l]}
                </button>
              );
            })}
          </div>
        )}
      </PixelFrame>

      <div className="row between">
        <PixelButton scale={1} size="compact" variant="red" disabled={page === 0} onClick={() => { setSay(null); setPage(page - 1); }}>{t('previous')}</PixelButton>
        <div className="dots" aria-hidden>{PAGES.map((_, i) => <span key={i} className={i === page ? 'on' : ''} />)}</div>
        <PixelButton scale={1} size="compact" disabled={!canNext} onClick={next}>{last ? t('begin') : t('next')}</PixelButton>
      </div>
    </div>
  );
}
