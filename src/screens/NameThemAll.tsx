import { uiPlay } from '../audio/uiSound';
import { useEffect, useRef, useState } from 'react';
import { actions } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { geoTemplates, loadGeo } from '../quiz/geo';
import { GENERAL, SCIENCE, TEMPLATES } from '../quiz/generate';
import { LIVES, name, nameable, targetFor } from '../quiz/nameall';
import type { Question, Template } from '../quiz/types';
import { loadWords, wordTemplates } from '../quiz/words';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { generate } from '../quiz/generate';
import { useReveal, useScrollTop } from './useReveal';

const STONE = 'grey_stone_chiseld';
interface Game { index: number; q: Question; target: number; got: string[]; lives: number; prompts: number; score: number; right: number; wrong: number; phase: 'play' | 'between' | 'over'; missed: string[]; tally: Record<string, [number, number]> }

/** Name Them All: type as many answers as you can find for each prompt. Three mistakes end the game; Enter or Next moves to the next prompt. */
export function NameThemAll({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const [tpl, setTpl] = useState<Template[] | null>(null), [failed, setFailed] = useState(false);
  const [g, setG] = useState<Game | null>(null), [typed, setTyped] = useState(''), [msg, setMsg] = useState<string | null>(null);
  const [paid, setPaid] = useState<number | null>(null);
  const seed = useRef(''), saved = useRef(false), input = useRef<HTMLInputElement>(null);
  useScrollTop(g?.index);
  const betweenRef = useReveal<HTMLDivElement>(g?.phase === 'between' || g?.phase === 'over');   // when a prompt ends, scroll to what comes next

  useEffect(() => {
    Promise.all([loadGeo(), loadWords()]).then(([geo, w]) => setTpl([...TEMPLATES, ...SCIENCE.filter(x => !TEMPLATES.includes(x)), ...GENERAL.filter(x => !TEMPLATES.includes(x)), ...geoTemplates(geo), ...wordTemplates(w)])).catch(() => setFailed(true));
  }, []);

  const deal = (index: number, base: Pick<Game, 'lives' | 'prompts' | 'score' | 'right' | 'wrong' | 'tally'>) => {
    const d = Math.min(9, 2 + Math.floor(index / 2)), q = generate(`${seed.current}#${index}`, d, { templates: tpl!, need: nameable });
    setTyped(''); setMsg(null);
    setG({ ...base, index, q, target: targetFor(q.answer, d), got: [], phase: 'play', missed: [] });
  };
  const begin = () => { seed.current = `${Date.now()}`; saved.current = false; setPaid(null); deal(0, { lives: LIVES, prompts: 0, score: 0, right: 0, wrong: 0, tally: {} }); };
  useEffect(() => { if (g?.phase === 'play') input.current?.focus(); }, [g?.index, g?.phase]);

  const save = (x: Game) => {
    if (saved.current || x.right + x.wrong === 0) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: 'nameall', score: x.score, answered: x.right + x.wrong, correct: x.right, bestStreak: x.prompts, tally: x.tally });
    setPaid(xp); actions.bobrSays(t('chatQuizDone', { correct: x.right, n: x.right + x.wrong, xp }));
  };
  const key = (x: Game) => `nameall.${x.q.templateId}`.slice(0, 40);
  const shown = (x: Game, k: string) => (x.q.answer.kind === 'set' ? (x.q.answer.show?.[k] ?? k) : k);

  const submit = () => {
    if (!g || g.phase !== 'play' || !typed.trim()) return;
    const r = name(g.q.answer, typed, new Set(g.got));
    setTyped('');
    if (r.result === 'again') { setMsg(t('qzNameAgain')); return; }
    uiPlay(r.result === 'wrong' ? 'wrong' : 'right', (g.got.length + 1) / g.target);
    const [a, c] = g.tally[key(g)] ?? [0, 0];
    if (r.result === 'wrong') {
      const lives = g.lives - 1, nx: Game = { ...g, lives, wrong: g.wrong + 1, tally: { ...g.tally, [key(g)]: [a + 1, c] }, phase: lives <= 0 ? 'over' : 'play' };
      setMsg(t('qzNameWrong')); setG(nx); if (lives <= 0) save(nx); return;
    }
    const got = [...g.got, r.key!], done = got.length >= g.target;
    setMsg(null);
    setG({ ...g, got, right: g.right + 1, score: g.score + 10 + (done ? 20 : 0), prompts: g.prompts + (done ? 1 : 0), tally: { ...g.tally, [key(g)]: [a + 1, c + 1] }, phase: done ? 'between' : 'play' });
  };
  /** Give up on this prompt: it costs a life and shows what was missed. */
  const giveUp = () => {
    if (!g || g.phase !== 'play') return;
    const a = g.q.answer, left = a.kind === 'set' ? a.valid.filter(v => !g.got.includes(v)).slice(0, 8).map(v => shown(g, v)) : a.kind === 'word' ? a.sample.filter(w => !g.got.includes(w)).slice(0, 6) : [];
    const lives = g.lives - 1, nx: Game = { ...g, lives, phase: lives <= 0 ? 'over' : 'between', missed: left };
    setG(nx); if (lives <= 0) save(nx);
  };
  const next = () => { if (g && g.phase === 'between') deal(g.index + 1, g); };
  const leave = () => onExit();   // (leaving a game that is not over pays nothing)

  const ref = useRef(next); ref.current = next;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); ref.current(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  return (
    <div className="screen qz">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={leave}>{t('back')}</PixelButton>
        {g && g.phase !== 'over' && <span className="qz-hud">{t('qzScore', { n: g.score })} · {t('qzLives', { n: g.lives })}</span>}
      </div>
      {!g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('qzNameAll')}</h1>
          <p className="small">{t('qzNameAllIntro', { lives: LIVES })}</p>
          {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          {!tpl && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
          <PixelButton scale={1} disabled={!tpl} onClick={begin}>{t('qzStart')}</PixelButton>
        </PixelFrame>
      )}
      {g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-hud"><span>{t('qzNamePrompt', { n: g.index + 1 })}</span><span>{t('qzNameFound', { n: g.got.length, total: g.target })}</span></div>
          <p className="qz-prompt" role="heading" aria-level={2}>{g.q.prompt}</p>
          {g.got.length > 0 && <p className="qz-why" aria-label={t('qzNameFoundList')}>{g.got.map(k => shown(g, k)).join(' · ')}</p>}
          {g.phase === 'play' && (
            <form className="qz-form" onSubmit={e => { e.preventDefault(); submit(); }}>
              <input ref={input} className="qz-input" value={typed} onChange={e => { setTyped(e.target.value); setMsg(null); }} aria-label={t('qzTypeHere')} placeholder={t('qzTypeHere')} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
              <div className="row"><PixelButton scale={1} type="submit" disabled={!typed.trim()}>{t('qzCheck')}</PixelButton><PixelButton scale={1} variant="red" onClick={giveUp}>{t('qzNameGiveUp')}</PixelButton></div>
            </form>
          )}
          <p className="qz-fb no" role="status" aria-live="polite">{msg ?? ''}</p>
          {g.phase === 'between' && (
            <div className="qz-card" role="status" ref={betweenRef}>
              <p className={`qz-fb ${g.got.length >= g.target ? 'ok' : 'no'}`}>{g.got.length >= g.target ? `✓ ${t('qzNameDone')}` : `✗ ${t('qzNameMissed')}`}</p>
              {g.missed.length > 0 && <p className="qz-why">{t('qzForExample', { a: g.missed.join(', ') })}</p>}
              <PixelButton scale={1} onClick={next}>{t('qzNext')}</PixelButton>
            </div>
          )}
          {g.phase === 'over' && (
            <div className="qz-card" role="status">
              <h2 className="subtitle">{t('qzDone')}</h2>
              <div className="qz-sum"><span>{t('qzNameSummary', { n: g.right, p: g.prompts })}</span><span>{t('qzScore', { n: g.score })}</span>{paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}</div>
              <div className="row"><PixelButton scale={1} onClick={begin}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={onExit}>{t('qzMenu')}</PixelButton></div>
            </div>
          )}
        </PixelFrame>
      )}
    </div>
  );
}
