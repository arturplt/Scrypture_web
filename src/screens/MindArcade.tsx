import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { dayBefore, finishMind, masteryWeights } from '../domain';
import { useNow } from '../hooks';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { loadWords, wordTemplates } from '../quiz/words';
import { ChainGame } from './ChainGame';
import { MysteryGame } from './MysteryGame';
import { NameThemAll } from './NameThemAll';
import { WordClimb } from './WordClimb';
import { Flag, TapInput } from './quizinputs';
import { geoTemplates, loadGeo } from '../quiz/geo';
import { GENERAL, SCIENCE } from '../quiz/generate';
import { MATH } from '../quiz/math';
import type { Answer, Template } from '../quiz/types';
import { answerText, finish, mineText, MODES, SEEN_MAX, modeOf, next, startSession, submit, type ModeId, type Session, type Verdict } from '../quiz/session';
import './mindarcade.css';

const STONE = 'grey_stone_chiseld';
type Topic = 'mix' | 'math' | 'geo' | 'science' | 'general' | 'words';
const TOPICS: [Topic, Key][] = [['mix', 'qzTopicMix'], ['math', 'qzTopicMath'], ['geo', 'qzTopicGeo'], ['science', 'qzTopicSci'], ['general', 'qzTopicGen'], ['words', 'qzTopicWords']];
const readTopic = (): Topic => { try { const v = localStorage.getItem('quizTopic'); return v === 'math' || v === 'geo' || v === 'science' || v === 'general' || v === 'words' ? v : 'mix'; } catch { return 'mix'; } };

const readSeen = (): number[] => { try { const v = JSON.parse(localStorage.getItem('quizSeen') ?? '[]'); return Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'number').slice(-SEEN_MAX) : []; } catch { return []; } };
/** An answer made of digits only (a number, or a set of whole numbers such as the primes): the field asks for the big number pad. */
const wantsNumber = (a: Answer) => a.kind === 'number' || (a.kind === 'set' && a.valid.every(v => /^\d+$/.test(v)));
const NAME: Record<ModeId, [Key, Key]> = { classic: ['qzModeClassic', 'qzModeClassicD'], last: ['qzModeLast', 'qzModeLastD'], quick: ['qzModeQuick', 'qzModeQuickD'], dont: ['qzModeDont', 'qzModeDontD'], daily: ['qzDaily', 'qzDailyD'], review: ['qzReview', 'qzReviewD'] };

/** Mind Arcade: quick questions with Bóbr. The engine (src/quiz) is loaded with this screen, not with the app. */
export function MindArcade() {
  const { t } = useI18n();
  const level = useAppState(s => s.stats.level);
  const save = useAppState(s => s.quiz);
  const now = useNow(250);
  const [s, setS] = useState<Session | null>(null);
  const [fb, setFb] = useState<{ v: Verdict; text: string; mine: string } | null>(null);   // the verdict on the current question, until Next
  const [typed, setTyped] = useState('');
  const [topic, setTopicState] = useState<Topic>(readTopic);
  const [view, setView] = useState<null | 'climb' | 'nameall' | 'chain' | 'mystery'>(null);   // the games that are screens of their own
  const [loading, setLoading] = useState(false), [loadErr, setLoadErr] = useState(false);
  const setTopic = (v: Topic) => { setTopicState(v); try { localStorage.setItem('quizTopic', v); } catch { /* private mode */ } };
  const [paid, setPaid] = useState<number | null>(null);
  const t0 = useRef(0), pausedMs = useRef(0), pausedAt = useRef(0), saved = useRef(false), prevBest = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const mode = s ? modeOf(s.mode) : null;

  const utcDay = new Date().toISOString().slice(0, 10);
  const streakNow = save.dayDone === utcDay || save.dayDone === dayBefore(utcDay) ? save.streak : 0;   // a day missed has ended the streak
  const begin = async (id: ModeId) => {
    const tp: Topic = id === 'daily' ? 'mix' : topic;   // the Daily Challenge draws on every topic, so it is the same for everyone
    const local: Record<Exclude<Topic, 'geo' | 'words'>, Template[]> = { math: MATH, science: SCIENCE, general: GENERAL, mix: [...MATH, ...SCIENCE, ...GENERAL] };
    let templates: Template[] = tp === 'geo' || tp === 'words' ? [] : local[tp];
    if (tp === 'geo' || tp === 'words' || tp === 'mix') {   // the geography and word packs are fetched once, then kept for offline play
      setLoading(true); setLoadErr(false);
      try {
        if (tp !== 'words') { const g = geoTemplates(await loadGeo()); templates = [...templates, ...g]; }
        if (tp !== 'geo') { const w = wordTemplates(await loadWords()); templates = [...templates, ...w]; }
      }
      catch { setLoading(false); setLoadErr(true); return; }
      setLoading(false);
    }
    saved.current = false; setPaid(null); setFb(null); setTyped('');
    prevBest.current = save.best[id] ?? 0;
    t0.current = Date.now(); pausedMs.current = 0; pausedAt.current = 0;
    if (id === 'daily') setS(startSession(id, `daily-${utcDay}`, 3, templates, []));   // one seed per UTC day, one difficulty for all: nothing personal, so everyone gets the same ten questions
    else setS(startSession(id, `${Date.now()}`, Math.min(4, Math.floor((level - 1) / 2)), templates, readSeen(), masteryWeights(save.mastery, id === 'review' ? 4 : 1)));
  };
  // Quickfire: the clock stands still from the answer until Next, and runs again when the new question appears
  const timeLeft = mode?.timeMs && s && !s.over ? Math.max(0, mode.timeMs - ((fb ? pausedAt.current : now) - t0.current - pausedMs.current)) : null;
  useEffect(() => { if (s && !s.over && timeLeft === 0) setS(finish(s)); }, [timeLeft]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the round is paid once, the moment it is over
  useEffect(() => {
    if (!s?.over || saved.current) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: s.mode, score: s.score, answered: s.answered, correct: s.correct, bestStreak: s.bestStreak, tally: s.tally });
    setPaid(xp);
    if (s.answered > 0) actions.bobrSays(t('chatQuizDone', { correct: s.correct, n: s.answered, xp }));
  }, [s?.over]);   // eslint-disable-line react-hooks/exhaustive-deps
  // questions asked are remembered, so the next round does not repeat them either
  useEffect(() => { if (s && s.mode !== 'daily') try { localStorage.setItem('quizSeen', JSON.stringify(s.seen)); } catch { /* private mode */ } }, [s?.seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fb) inputRef.current?.focus(); }, [s?.index, fb, s?.q]);

  const answer = (input: string) => {
    if (!s || !s.q || fb || s.over) return;
    const r = submit(s, input);
    pausedAt.current = Date.now();
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();   // (an answered, now disabled, button must not keep the keys)
    const mine = mineText(s.q.answer, input);   // what the player gave, as text
    setFb({ v: r.verdict, text: answerText(s.q), mine });
    setS(r.s);
    setTyped('');
  };
  const goNext = () => { if (!s) return; if (fb && pausedAt.current) { pausedMs.current += Date.now() - pausedAt.current; pausedAt.current = 0; } setFb(null); if (!s.over) setS(next(s)); };
  const q = s?.q;
  const onKey = (e: KeyboardEvent) => {   // 1-9 pick a choice; Enter moves on after an answer (focus is nowhere once the field is disabled, so this listens on the window)
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Enter always moves on after an answer, wherever focus is (a button that was just clicked is disabled but may keep focus in some browsers); preventDefault stops a focused Next button or the form from also reacting
    if (fb && e.key === 'Enter') { e.preventDefault(); goNext(); return; }
    if (!fb && q?.answer.kind === 'choice' && /^[1-9]$/.test(e.key) && +e.key <= q.answer.options.length) answer(String(+e.key - 1));
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const back = () => (s && !s.over && s.answered > 0 ? setS(finish(s)) : s ? setS(null) : navigate('/apps'));
  const over = !!s?.over && !fb;   // the verdict on the last question is read first

  if (view === 'climb') return <WordClimb onExit={() => setView(null)} />;
  if (view === 'nameall') return <NameThemAll onExit={() => setView(null)} />;
  if (view === 'chain') return <ChainGame onExit={() => setView(null)} />;
  if (view === 'mystery') return <MysteryGame onExit={() => setView(null)} />;
  return (
    <div className="screen qz">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={back}>{t('back')}</PixelButton>
        {s && !s.over && <span className="qz-hud" aria-live="off">{t('qzScore', { n: s.score })} · {t('qzStreak', { n: s.streak })}</span>}
      </div>

      {!s && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('quiz')}</h1>
          <p className="small">{t('qzIntro')}</p>
          <div className="qz-topics" role="group" aria-label={t('qzTopic')}>
            {TOPICS.map(([v, k]) => <button type="button" key={v} className={`seg ${v === topic ? 'on' : ''}`} aria-pressed={v === topic} onClick={() => setTopic(v)}>{t(k)}</button>)}
          </div>
          {loading && <p className="small" role="status">{t('qzLoading')}</p>}
          {loadErr && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          <div className="qz-modes">
            <PixelButton scale={1} className="qz-mode" disabled={loading} onClick={() => begin('daily')}>
              <span>{t('qzDaily')}{streakNow > 0 ? ` · ${t('qzDailyStreak', { n: streakNow })}` : ''}</span>
              <small>{save.dayDone === utcDay ? t('qzDailyDone', { n: save.dayScore }) : t('qzDailyD')}</small>
            </PixelButton>
            {MODES.filter(m => m.id !== 'daily').map(m => (
              <PixelButton key={m.id} scale={1} className="qz-mode" disabled={loading} onClick={() => begin(m.id)}>
                <span>{t(NAME[m.id][0])}</span><small>{t(NAME[m.id][1])}{save.best[m.id] ? ` · ${t('qzBest', { n: save.best[m.id] })}` : ''}</small>
              </PixelButton>
            ))}
            <PixelButton scale={1} className="qz-mode" disabled={loading} onClick={() => setView('climb')}>
              <span>{t('qzClimb')}</span><small>{t('qzClimbD')}{save.best.wordle ? ` · ${t('qzBest', { n: save.best.wordle })}` : ''}</small>
            </PixelButton>
            {([['nameall', 'qzNameAll', 'qzNameAllD'], ['chain', 'qzChain', 'qzChainD'], ['mystery', 'qzMystery', 'qzMysteryD']] as const).map(([v, n, d]) => (
              <PixelButton key={v} scale={1} className="qz-mode" disabled={loading} onClick={() => setView(v)}>
                <span>{t(n)}</span><small>{t(d)}{save.best[v] ? ` · ${t('qzBest', { n: save.best[v] })}` : ''}</small>
              </PixelButton>
            ))}
          </div>
        </PixelFrame>
      )}

      {s && q && !over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          {timeLeft !== null && mode?.timeMs && <div className="qz-clock" role="timer" aria-label={t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}><i style={{ width: `${(timeLeft / mode.timeMs) * 100}%` }} /></div>}
          <div className="qz-hud"><span>{mode?.rounds ? t('qzQuestionOf', { n: s.index, total: mode.rounds }) : t('qzQuestion', { n: s.index })}</span>{timeLeft !== null && <span>{t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}</span>}</div>
          <p className="qz-prompt" role="heading" aria-level={2}>{q.prompt}</p>
          {q.stimulus && <Flag id={q.stimulus.id} label={t('qzFlag')} />}
          {mode?.dont && !fb && <p className="qz-bobr">{t('qzBobrHidden')}</p>}

          {q.answer.kind === 'choice' ? (
            <div className="qz-choices" role="group" aria-label={q.prompt}>
              {q.answer.flags
                ? q.answer.flags.map((f, i) => <PixelButton key={f} scale={1} className="qz-flagbtn" disabled={!!fb} aria-label={t('qzOption', { n: i + 1 })} onClick={() => answer(String(i))}><span>{i + 1}.</span><Flag id={f} /></PixelButton>)
                : q.answer.options.map((o, i) => <PixelButton key={o} scale={1} disabled={!!fb} onClick={() => answer(String(i))}>{`${i + 1}. ${o}`}</PixelButton>)}
            </div>
          ) : q.answer.kind === 'multi' || q.answer.kind === 'order' || q.answer.kind === 'match' ? (
            <TapInput key={q.id} a={q.answer} disabled={!!fb} onSubmit={answer} />
          ) : (
            <form className="qz-form" onSubmit={e => { e.preventDefault(); if (fb) goNext(); else if (typed.trim()) answer(typed); }}>
              <input ref={inputRef} className="qz-input" value={typed} onChange={e => setTyped(e.target.value)} readOnly={!!fb} aria-label={t('qzTypeHere')} placeholder={t('qzTypeHere')}
                inputMode={wantsNumber(q.answer) ? 'numeric' : 'text'} key={q.id} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
              <PixelButton scale={1} type="submit" disabled={!!fb || !typed.trim()}>{t('qzCheck')}</PixelButton>
            </form>
          )}

          {fb && (
            <div role="status" aria-live="polite" className="qz-card">
              <p className={`qz-fb ${fb.v === 'right' ? 'ok' : 'no'}`}>{fb.v === 'right' ? `✓ ${t('qzCorrect')}` : fb.v === 'matched' ? `✗ ${t('qzMatched')}` : `✗ ${t('qzWrong')}`}</p>
              {fb.v !== 'right' && fb.mine && <p className="qz-fb">{t('qzYourAnswer', { a: fb.mine })}</p>}
              {fb.v !== 'right' && fb.v !== 'matched' && <p className="qz-fb">{t(q.answer.kind === 'word' ? 'qzForExample' : 'qzAnswerWas', { a: fb.text })}</p>}
              {s.q && mode?.dont && s.bobrPick && <p className="qz-bobr">{t('qzBobrPicked', { a: q.answer.kind === 'set' ? (q.answer.show?.[s.bobrPick] ?? s.bobrPick) : s.bobrPick })}</p>}
              <p className="qz-why">{q.explanation}</p>
              <PixelButton scale={1} onClick={goNext}>{s.over ? t('qzDone') : t('qzNext')}</PixelButton>
            </div>
          )}
        </PixelFrame>
      )}

      {s?.over && !fb && (
        <PixelFrame theme={STONE} scale={1} className="qz-card" role="status">
          <h1 className="title">{t('qzDone')}</h1>
          <div className="qz-sum">
            <span>{t('qzSummary', { correct: s.correct, n: s.answered })}</span>
            <span>{t('qzScore', { n: s.score })}</span>
            <span>{t('qzStreak', { n: s.bestStreak })}</span>
            {paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}
            {paid !== null && finishMind(s) > 0 && <span className="qz-gold">{t('qzMindPaid', { n: finishMind(s) })}</span>}
            {paid === 0 && s.correct > 0 && <span className="small">{t('qzXpCapped')}</span>}
            {s.score > prevBest.current && s.score > 0 && <span className="qz-gold">{t('qzNewBest')}</span>}
          </div>
          <div className="row">
            <PixelButton scale={1} onClick={() => begin(s.mode)}>{t('qzAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={() => setS(null)}>{t('qzMenu')}</PixelButton>
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
