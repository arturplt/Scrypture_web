import { useEffect, useRef, useState } from 'react';
import { actions } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { countryIndex, loadGeo, type Country, type GeoData } from '../quiz/geo';
import { CLUE_POINTS, clues, guess, newMystery, pickMysteries, reveal, type Mystery } from '../quiz/mystery';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { Flag } from './quizinputs';
import { useReveal, useScrollTop } from './useReveal';

const STONE = 'grey_stone_chiseld', PUZZLES = 5;
interface Game { list: Country[]; n: number; m: Mystery; score: number; solved: number; over: boolean }

/** Mystery Answer: a country shown clue by clue, vague to specific. Guess at any point: the fewer clues you needed, the more it is worth. */
export function MysteryGame({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const [geo, setGeo] = useState<GeoData | null>(null), [failed, setFailed] = useState(false);
  const [g, setG] = useState<Game | null>(null), [typed, setTyped] = useState(''), [msg, setMsg] = useState<string | null>(null), [paid, setPaid] = useState<number | null>(null);
  const saved = useRef(false), input = useRef<HTMLInputElement>(null);
  useScrollTop(g?.n);
  const nextRef = useReveal<HTMLDivElement>(!!g && g.m.status !== 'play');   // after a puzzle ends, scroll to the Next button
  useEffect(() => { loadGeo().then(setGeo).catch(() => setFailed(true)); }, []);
  const idx = geo ? countryIndex(geo.countries) : null, byId = geo ? new Map(geo.countries.map(c => [c.id, c])) : null;
  useEffect(() => { if (g && g.m.status === 'play') input.current?.focus(); }, [g?.n, g?.m.shown]);

  const begin = () => { saved.current = false; setPaid(null); setTyped(''); setMsg(null); const list = pickMysteries(geo!.countries, `${Date.now()}`, PUZZLES); setG({ list, n: 0, m: newMystery(list[0]), score: 0, solved: 0, over: false }); };
  const save = (x: Game, played: number) => {
    if (saved.current || played === 0) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: 'mystery', score: x.score, answered: played, correct: x.solved, bestStreak: x.solved, tally: { 'mystery.country': [played, x.solved] } });
    setPaid(xp); actions.bobrSays(t('chatQuizDone', { correct: x.solved, n: played, xp }));
  };
  const settle = (x: Game, m: Mystery) => {   // a puzzle just ended (or not): fold it in
    const solved = x.solved + (m.status === 'won' ? 1 : 0), score = x.score + m.points;
    setG({ ...x, m, solved, score });
  };
  const submit = () => {
    if (!g || g.m.status !== 'play' || !typed.trim() || !idx) return;
    const r = guess(g.m, typed, idx);
    setTyped('');
    if (r.result === 'unknown') { setMsg(t('qzMysteryUnknown')); return; }
    setMsg(r.result === 'wrong' ? t('qzMysteryWrong') : null);
    settle(g, r.m);
  };
  const more = () => { if (g && g.m.status === 'play') settle(g, reveal(g.m)); };
  const next = () => {
    if (!g || g.m.status === 'play') return;
    if (g.n + 1 >= PUZZLES) { const f = { ...g, over: true }; setG(f); save(f, PUZZLES); return; }
    setTyped(''); setMsg(null); setG({ ...g, n: g.n + 1, m: newMystery(g.list[g.n + 1]) });
  };
  const leave = () => { if (g && !g.over) save(g, g.n + (g.m.status === 'play' ? 0 : 1)); onExit(); };
  const ref = useRef(next); ref.current = next;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); ref.current(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const cl = g && byId ? clues(g.m.country, byId) : [];
  return (
    <div className="screen qz">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={leave}>{t('back')}</PixelButton>
        {g && !g.over && <span className="qz-hud">{t('qzScore', { n: g.score })}</span>}
      </div>
      {!g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('qzMystery')}</h1>
          <p className="small">{t('qzMysteryIntro', { n: PUZZLES, p: CLUE_POINTS.join(', ') })}</p>
          {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          {!geo && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
          <PixelButton scale={1} disabled={!geo} onClick={begin}>{t('qzStart')}</PixelButton>
        </PixelFrame>
      )}
      {g && !g.over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-hud"><span>{t('qzMysteryNo', { n: g.n + 1, total: PUZZLES })}</span><span>{g.m.status === 'play' ? t('qzMysteryWorth', { n: CLUE_POINTS[g.m.shown - 1] }) : ''}</span></div>
          <ol className="qz-clues">
            {cl.slice(0, g.m.shown).map((c, i) => <li key={i}>{c.kind === 'text' ? c.text : <Flag id={c.id} label={t('qzFlag')} />}</li>)}
          </ol>
          {g.m.wrong.length > 0 && <p className="qz-why">{t('qzMysteryTried', { a: g.m.wrong.join(', ') })}</p>}
          {g.m.status === 'play' && (
            <form className="qz-form" onSubmit={e => { e.preventDefault(); submit(); }}>
              <input ref={input} className="qz-input" value={typed} onChange={e => { setTyped(e.target.value); setMsg(null); }} aria-label={t('qzTypeHere')} placeholder={t('qzMysteryWhich')} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
              <div className="row"><PixelButton scale={1} type="submit" disabled={!typed.trim()}>{t('qzCheck')}</PixelButton><PixelButton scale={1} variant="red" onClick={more}>{t('qzMysteryClue')}</PixelButton></div>
            </form>
          )}
          <p className="qz-fb no" role="status" aria-live="polite">{msg ?? ''}</p>
          {g.m.status !== 'play' && (
            <div className="qz-card" role="status" ref={nextRef}>
              <p className={`qz-fb ${g.m.status === 'won' ? 'ok' : 'no'}`}>{g.m.status === 'won' ? `✓ ${t('qzMysteryWon', { c: g.m.country.name, n: g.m.points })}` : `✗ ${t('qzMysteryLost', { c: g.m.country.name })}`}</p>
              <PixelButton scale={1} onClick={next}>{g.n + 1 >= PUZZLES ? t('qzDone') : t('qzNext')}</PixelButton>
            </div>
          )}
        </PixelFrame>
      )}
      {g?.over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card" role="status">
          <h1 className="title">{t('qzDone')}</h1>
          <div className="qz-sum"><span>{t('qzMysterySummary', { n: g.solved, total: PUZZLES })}</span><span>{t('qzScore', { n: g.score })}</span>{paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}</div>
          <div className="row"><PixelButton scale={1} onClick={begin}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={onExit}>{t('qzMenu')}</PixelButton></div>
        </PixelFrame>
      )}
    </div>
  );
}
