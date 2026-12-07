import { useEffect, useRef, useState } from 'react';
import { actions } from '../data/hooks';
import { finishMind } from '../domain';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { ArcadeLoading } from './ArcadeLoading';
import { Fit } from '../ui/Fit';
import { PixelButton } from '../ui/PixelButton';
import { ChainGame } from './ChainGame';
import { Learn } from './Learn';
import { MysteryGame } from './MysteryGame';
import { NameThemAll } from './NameThemAll';
import { WhereGame } from './WhereGame';
import { WordClimb } from './WordClimb';
import { WordNumber } from './wn/WordNumber';
import { Flag } from './quizinputs';
import { ShapeView } from './QuizMap';
import { useReveal, useScrollTop } from './useReveal';
import { mapData } from '../quiz/maps';
import { ChallengeReview } from './ChallengeReview';
import { QuizChallenge } from './QuizChallenge';
import { canon } from '../quiz/check';
import { PASS_PCT } from '../quiz/lore/curriculum';
import { hintFor } from '../quiz/hints';
import { Notepad } from './Notepad';
import type { Answer } from '../quiz/types';
import { forgive, MODES, questionKey, promptKey } from '../quiz/session';
import { NAME, UNIT_QUESTIONS, useQuizRun, type Topic } from './useQuizRun';
import { QuizAnswers } from './QuizAnswers';
import './mindarcade.css';

const STONE = 'grey_stone_chiseld';
const TOPICS: [Topic, Key][] = [['mix', 'qzTopicMix'], ['math', 'qzTopicMath'], ['geo', 'qzTopicGeo'], ['science', 'qzTopicSci'], ['general', 'qzTopicGen'], ['fallacies', 'qzTopicFal'], ['thinking', 'qzTopicThink'], ['words', 'qzTopicWords']];
/** Answers the player types (a challenge "my answer is also right" only makes sense for those). */
const typedKind = (a: Answer) => a.kind === 'set' || a.kind === 'number' || a.kind === 'word';
/** One game in the menu: a one-line button (the name; a best score, streak or points on a line of their own under it), its description under it when the title's "i" is on, and extra lines only where a game has live numbers (the Daily's streak and points). */
function ModeRow({ title, best, lines, desc, showDesc, onClick, disabled }: { title: string; best?: string; lines?: string[]; desc: string; showDesc: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="qz-mrow">
      <PixelButton scale={1} className="qz-mode" disabled={disabled} onClick={onClick}>
        <Fit className="qz-mode-line"><span>{title}</span></Fit>
        {[...(lines ?? []), ...(best ? [best] : [])].map((l, i) => <Fit as="small" key={i}>{l}</Fit>)}
      </PixelButton>
      {showDesc && <Fit as="p" className="small qz-desc">{desc}</Fit>}
    </div>
  );
}

/** Mind Arcade: quick questions with Bóbr. The engine (src/quiz) is loaded with this screen, not with the app. */
export function MindArcade() {
  const { t } = useI18n();
  const { save, s, setS, fb, setFb, typed, setTyped, topic, setTopic, loading, loadErr, uq, paid, prevBest, inputRef, mode, utcDay, streakNow, begin, beginUnit: startUnit, timeLeft, saveRound, answer, goNext, q, toMenu: endRun } = useQuizRun();
  const [padId, setPadId] = useState<string | null>(null);   // the question whose scratch pad is open
  const [hintId, setHintId] = useState<string | null>(null);   // the question whose [i] hint is open (free: it is not part of the score)
  const [view, setView] = useState<null | 'climb' | 'wn' | 'nameall' | 'chain' | 'mystery' | 'where' | 'challenges' | 'learn' | 'learnMath'>(null);
  useScrollTop(s?.index);   // a new question starts at the top
  const nextRow = useReveal<HTMLDivElement>(!!fb);   // after an answer, scroll so the Next button is on screen
  const [challenging, setChallenging] = useState(false), [challenged, setChallenged] = useState<string | null>(null);   // the games that are screens of their own
  const [info, setInfo] = useState(() => { try { return localStorage.getItem('quizInfo') === '1'; } catch { return false; } });   // the menu's descriptions, all on or all off
  // The topic row scrolls sideways: the mouse wheel and a mouse drag move it too (touch already does), and it opens with the chosen topic in view (once, not on every render)
  const topicRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = topicRow.current;
    if (!row) return;
    row.querySelector<HTMLElement>('.seg.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const wheel = (e: WheelEvent) => { if (row.scrollWidth > row.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); } };
    let down = 0, from = 0, moved = false;
    const pd = (e: PointerEvent) => { if (e.pointerType === 'mouse') { down = e.clientX; from = row.scrollLeft; moved = false; } };
    const pm = (e: PointerEvent) => { if (down && e.buttons) { const d = e.clientX - down; if (Math.abs(d) > 4) moved = true; row.scrollLeft = from - d; } };
    const pu = () => { down = 0; };
    const click = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };   // (a drag is not a pick)
    row.addEventListener('wheel', wheel, { passive: false });
    row.addEventListener('pointerdown', pd); row.addEventListener('pointermove', pm); addEventListener('pointerup', pu);
    row.addEventListener('click', click, true);
    return () => { row.removeEventListener('wheel', wheel); row.removeEventListener('pointerdown', pd); row.removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); row.removeEventListener('click', click, true); };
  }, [s === null]);   // (the row exists only on the menu)
  const toggleInfo = () => setInfo(v => { try { localStorage.setItem('quizInfo', v ? '0' : '1'); } catch { /* private mode */ } return !v; });
  useEffect(() => { if (!fb) setChallenged(null); }, [fb]);
  const beginUnit = (id: string, counts: boolean) => { setView(null); startUnit(id, counts); };
  const toMenu = () => { const unit = endRun(); if (unit) setView(unit.id.startsWith('ma-') ? 'learnMath' : 'learn'); };
  const sendChallenge = (v: 'also' | 'wrong' | 'unclear', note: string) => {
    if (!s?.q || !fb) return;
    const typed = typedKind(s.q.answer) && fb.v === 'wrong' && v === 'also';
    actions.challengeQuiz({ f: promptKey(s.q), k: questionKey(s.q), t: s.q.templateId, p: s.q.prompt.slice(0, 140), a: fb.text.slice(0, 100), m: fb.mine.slice(0, 80), v, n: note }, typed ? canon(fb.mine) : undefined);
    setChallenging(false); setChallenged(v);
    if (typed) { setS(forgive(s)); setFb({ ...fb, v: 'right' }); }   // "my answer is also right": the miss is taken back
  };
  // Back: a round that is over is paid first; a round still running is quit, and a quit round pays nothing (no Mind points, no XP, nothing saved)
  const back = () => { if (s && s.over) saveRound(s); if (s) toMenu(); else navigate('/apps'); };
  const over = !!s?.over && !fb;   // the verdict on the last question is read first

  if (view === 'wn') return <WordNumber onExit={() => setView(null)} />;
  if (view === 'climb') return <WordClimb onExit={() => setView(null)} />;
  if (view === 'nameall') return <NameThemAll onExit={() => setView(null)} />;
  if (view === 'where') return <WhereGame onExit={() => setView(null)} />;
  if (view === 'chain') return <ChainGame onExit={() => setView(null)} />;
  if (view === 'mystery') return <MysteryGame onExit={() => setView(null)} />;
  if (view === 'challenges') return <ChallengeReview onExit={() => setView(null)} />;
  if (view === 'learn') return <Learn onExit={() => setView(null)} onQuiz={beginUnit} />;
  if (view === 'learnMath') return <Learn math onExit={() => setView(null)} onQuiz={beginUnit} />;
  return (
    <div className={`screen qz ${fb ? 'qz-has-bar' : ''}`}>
      {s && <div className="row between qz-top">   {/* (the menu has no Back at the top: it is at the end of the list) */}
        <PixelButton scale={1} variant="red" onClick={back}>{t('back')}</PixelButton>
        {!s.over && <span className="qz-hud" aria-live="off">{t('qzScore', { n: s.score })} · {t('qzStreak', { n: s.streak })}</span>}
      </div>}

      {!s && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-titlerow"><h1 className="title">{t('quiz')}</h1><PixelButton scale={1} size="compact" variant={info ? 'red' : 'green'} className="qz-info" aria-label={t('qzInfo')} aria-pressed={info} onClick={toggleInfo}>i</PixelButton></div>
          {info && <Fit as="p" className="small">{t('qzIntro')}</Fit>}
          <PixelFrame as="section" theme="gold_thin" scale={1} className="qz-sec qz-sec-topic" aria-labelledby="qz-sec-topic">
            <h2 id="qz-sec-topic" className="qz-sec-h">{t('qzSecTopics')}</h2>
            {info && <Fit as="p" className="small qz-sec-d">{t('qzSecTopicsD')}</Fit>}
            <PixelFrame theme="gold_thin" scale={1} className="qz-topicbar">   {/* (all the topics in one row that scrolls sideways, in a frame of its own that reaches past the group's frame) */}
              <div className="qz-topics" role="group" aria-label={t('qzTopic')} ref={topicRow}>
                {TOPICS.map(([v, k]) => <button type="button" key={v} className={`seg ${v === topic ? 'on' : ''}`} aria-pressed={v === topic} onClick={() => setTopic(v)}>{t(k)}</button>)}
              </div>
            </PixelFrame>
            {loading && <ArcadeLoading />}
            {loadErr && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
            <div className="qz-modes">
              {MODES.filter(m => m.id !== 'daily').map(m => (
                <ModeRow key={m.id} title={t(NAME[m.id][0])} best={save.best[m.id] ? t('qzBest', { n: save.best[m.id] }) : undefined} desc={t(NAME[m.id][1])} showDesc={info} disabled={loading} onClick={() => begin(m.id)} />
              ))}
            </div>
          </PixelFrame>

          <PixelFrame as="section" theme="grey_gun" scale={1} className="qz-sec qz-sec-other" aria-labelledby="qz-sec-other">
            <h2 id="qz-sec-other" className="qz-sec-h">{t('qzSecOther')}</h2>
            {info && <Fit as="p" className="small qz-sec-d">{t('qzSecOtherD')}</Fit>}
            <div className="qz-modes">
              <ModeRow title={t('qzDaily')} lines={[...(streakNow > 0 ? [t('qzStreak', { n: streakNow })] : []), ...(save.dayDone === utcDay ? [t('qzDailyPts', { n: save.dayScore })] : [])]} desc={t('qzDailyD')} showDesc={info} disabled={loading} onClick={() => begin('daily')} />
              <ModeRow title={t('qzClimb')} best={save.best.wordle ? t('qzBest', { n: save.best.wordle }) : undefined} desc={t('qzClimbD')} showDesc={info} disabled={loading} onClick={() => setView('climb')} />
              <ModeRow title={t('wnMenu')} best={Object.keys(save.best).some(k => k.startsWith('wn-')) ? t('qzBest', { n: Math.max(...Object.entries(save.best).filter(([k]) => k.startsWith('wn-')).map(([, v]) => v)) }) : undefined} desc={t('wnMenuD')} showDesc={info} onClick={() => setView('wn')} />
              {([['nameall', 'qzNameAll', 'qzNameAllD'], ['chain', 'qzChain', 'qzChainD'], ['mystery', 'qzMystery', 'qzMysteryD'], ['where', 'qzWhere', 'qzWhereD']] as const).map(([v, n, d]) => (
                <ModeRow key={v} title={t(n)} best={save.best[v] ? t('qzBest', { n: save.best[v] }) : undefined} desc={t(d)} showDesc={info} disabled={loading} onClick={() => setView(v)} />
              ))}
              <ModeRow title={t('lrnMenu')} desc={t('lrnMenuD', { n: Object.keys(save.course).filter(k => !k.startsWith('ma-') && !k.startsWith('rh-') && (save.course[k]?.[1] ?? 0) >= PASS_PCT).length })} showDesc={info} disabled={loading} onClick={() => setView('learn')} />
              <ModeRow title={t('lrnMathMenu')} desc={t('lrnMathMenuD', { n: Object.keys(save.course).filter(k => k.startsWith('ma-') && (save.course[k]?.[1] ?? 0) >= PASS_PCT).length })} showDesc={info} disabled={loading} onClick={() => setView('learnMath')} />
              {save.flags.length > 0 && <ModeRow title={t('qzChMenu', { n: save.flags.filter(c => c.s === 'open').length })} desc={t('qzChReviewHint')} showDesc={info} onClick={() => setView('challenges')} />}
            </div>
          </PixelFrame>
          <PixelButton scale={1} variant="red" className="qz-back-bottom" onClick={back}>{t('back')}</PixelButton>   {/* (the list is long: Back is also at its end) */}
        </PixelFrame>
      )}

      {s && q && !over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          {timeLeft !== null && mode?.timeMs && <div className="qz-clock" role="timer" aria-label={t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}><i style={{ width: `${(timeLeft / mode.timeMs) * 100}%` }} /></div>}
          <div className="qz-hud"><span>{mode?.rounds ? t('qzQuestionOf', { n: s.index, total: mode.rounds }) : t('qzQuestion', { n: s.index })}</span>{timeLeft !== null && <span>{t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}</span>}
            {!fb && q.domain === 'math' && <PixelButton scale={1} size="compact" variant={padId === q.id ? 'red' : 'green'} aria-label={t('qzPad')} aria-pressed={padId === q.id} onClick={() => setPadId(padId === q.id ? null : q.id)}>{t('qzPad')}</PixelButton>}
            {!fb && hintFor(q) && <PixelButton scale={1} size="compact" variant={hintId === q.id ? 'red' : 'green'} className="qz-info" aria-label={t('qzHint')} aria-pressed={hintId === q.id} onClick={() => setHintId(hintId === q.id ? null : q.id)}>i</PixelButton>}
          </div>
          <p className="qz-prompt" role="heading" aria-level={2}>{q.prompt}</p>
          {!fb && hintId === q.id && <p className="qz-hint" role="note">{hintFor(q)}</p>}
          {!fb && padId === q.id && <Notepad key={q.id} />}
          {q.stimulus?.kind === 'flag' && <Flag id={q.stimulus.id} label={t('qzFlag')} />}
          {q.stimulus?.kind === 'shape' && mapData() && <ShapeView id={q.stimulus.id} map={mapData()!} label={t('qzShape')} />}
          {mode?.dont && !fb && <p className="qz-bobr">{t('qzBobrHidden')}</p>}

          <QuizAnswers q={q} fb={fb} typed={typed} setTyped={setTyped} answer={answer} goNext={goNext} inputRef={inputRef} />

          {fb && (
            <div role="status" aria-live="polite" className="qz-card qz-feedback" ref={nextRow}>
              <div className="row between qz-verdict">
                <p className={`qz-fb ${fb.v === 'right' ? 'ok' : 'no'}`}>{fb.v === 'right' ? `✓ ${t('qzCorrect')}` : fb.v === 'matched' ? `✗ ${t('qzMatched')}` : `✗ ${t('qzWrong')}`}</p>
                {fb.v !== 'right' && !challenged && <PixelButton scale={1} variant="red" size="compact" onClick={() => setChallenging(true)}>{t('qzChallenge')}</PixelButton>}
              </div>
              {fb.v !== 'right' && fb.mine && <p className="qz-fb">{t('qzYourAnswer', { a: fb.mine })}</p>}
              {fb.v !== 'right' && fb.v !== 'matched' && <p className="qz-fb">{t(q.answer.kind === 'word' ? 'qzForExample' : 'qzAnswerWas', { a: fb.text })}</p>}
              {s.q && mode?.dont && s.bobrPick && <p className="qz-bobr">{t('qzBobrPicked', { a: q.answer.kind === 'set' ? (q.answer.show?.[s.bobrPick] ?? s.bobrPick) : s.bobrPick })}</p>}
              <p className="qz-why">{q.explanation}</p>
              {challenged && <p className="small qz-bobr">{t(challenged === 'also' ? 'qzChAlsoDone' : 'qzChSaved')}</p>}
              <div className="qz-nextbar">
                <PixelButton scale={1} onClick={goNext}>{s.over ? t('qzDone') : t('qzNext')}</PixelButton>
              </div>
              <QuizChallenge key={q.id} open={challenging} q={q} shown={fb.text} mine={fb.mine} canAlso={typedKind(q.answer) && fb.v === 'wrong'} onClose={() => setChallenging(false)} onSend={sendChallenge} />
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
            {s.score > prevBest.current && s.score > 0 && <span className="qz-gold">{t('qzNewBest')}</span>}
            {uq?.counts && s.answered >= UNIT_QUESTIONS && (() => { const pct = Math.round((100 * s.correct) / s.answered); return <span className={`qz-fb ${pct >= PASS_PCT ? 'ok' : 'no'}`}>{pct >= PASS_PCT ? t('lrnPassed', { n: pct }) : t('lrnFailed', { n: pct, pass: PASS_PCT })}</span>; })()}
          </div>
          <div className="row">
            <PixelButton scale={1} onClick={() => (uq ? beginUnit(uq.id, uq.counts) : begin(s.mode === 'daily' ? 'classic' : s.mode))}>{t('qzAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={toMenu}>{t('qzMenu')}</PixelButton>
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
