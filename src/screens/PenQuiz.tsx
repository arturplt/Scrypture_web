import { useCallback } from 'react';
import { useScrollTop } from './useReveal';
import { useI18n } from '../i18n/useT';
import { mapData } from '../quiz/maps';
import { MODES } from '../quiz/session';
import { PixelButton } from '../ui/PixelButton';
import { PenBoard } from '../ui/PenBoard';
import { ArcadeLoading } from './ArcadeLoading';
import { Flag } from './quizinputs';
import { ShapeView } from './QuizMap';
import { QuizAnswers } from './QuizAnswers';
import { NAME, useQuizRun } from './useQuizRun';
import './mindarcade.css';

/** The Mind Arcade quiz on Bóbr's signboard (the topic is the one chosen in Mind Arcade). Challenging an answer is done there too. */
export function PenQuiz({ hold, onExit }: { hold: boolean; onExit: () => void }) {
  const { t } = useI18n();
  const { save, s, fb, typed, setTyped, loading, loadErr, paid, inputRef, mode, begin, timeLeft, saveRound, answer, goNext, q, toMenu } = useQuizRun();
  useScrollTop(s?.index);
  /** The board is small: after an answer it scrolls so the verdict and Next are on it. */
  const reveal = useCallback((el: HTMLDivElement | null) => { el?.querySelector('button')?.scrollIntoView?.({ block: 'nearest' }); }, []);
  const over = !!s?.over && !fb;
  const back = () => { if (s?.over) saveRound(s); if (s) toMenu(); else onExit(); };
  return (
    <PenBoard backed hold={hold} ok={fb ? fb.v === 'right' : null}>
      <div className="row between">
        <span className="qz-hud">{!s ? t('quiz') : t('qzScore', { n: s.score })}</span>
        <PixelButton scale={1} size="compact" variant="red" aria-label={t('back')} onClick={back}>X</PixelButton>
      </div>
      {!s && <>
        {loading && <ArcadeLoading />}
        {loadErr && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
        <div className="pen-pick">{MODES.map(m => <PixelButton key={m.id} scale={1} disabled={loading} onClick={() => begin(m.id)}>{t(NAME[m.id][0])}{m.id !== 'daily' && save.best[m.id] ? ` · ${save.best[m.id]}` : ''}</PixelButton>)}</div>
      </>}
      {s && q && !over && <>
        {timeLeft !== null && mode?.timeMs && <div className="qz-clock" role="timer" aria-label={t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}><i style={{ width: `${(timeLeft / mode.timeMs) * 100}%` }} /></div>}
        <div className="qz-hud small">{mode?.rounds ? t('qzQuestionOf', { n: s.index, total: mode.rounds }) : t('qzQuestion', { n: s.index })}</div>
        <p className="qz-prompt" role="heading" aria-level={2}>{q.prompt}</p>
        {q.stimulus?.kind === 'flag' && <Flag id={q.stimulus.id} label={t('qzFlag')} />}
        {q.stimulus?.kind === 'shape' && mapData() && <ShapeView id={q.stimulus.id} map={mapData()!} label={t('qzShape')} />}
        {mode?.dont && !fb && <p className="qz-bobr">{t('qzBobrHidden')}</p>}
        <QuizAnswers q={q} fb={fb} typed={typed} setTyped={setTyped} answer={answer} goNext={goNext} inputRef={inputRef} />
        {fb && <div role="status" aria-live="polite" className="pen-verdict" ref={reveal}>
          <p className={`qz-fb ${fb.v === 'right' ? 'ok' : 'no'}`}>{fb.v === 'right' ? `✓ ${t('qzCorrect')}` : fb.v === 'matched' ? `✗ ${t('qzMatched')}` : `✗ ${t('qzWrong')}`}</p>
          {fb.v !== 'right' && fb.v !== 'matched' && <p className="qz-fb">{t(q.answer.kind === 'word' ? 'qzForExample' : 'qzAnswerWas', { a: fb.text })}</p>}
          {mode?.dont && s.bobrPick && <p className="qz-bobr">{t('qzBobrPicked', { a: q.answer.kind === 'set' ? (q.answer.show?.[s.bobrPick] ?? s.bobrPick) : s.bobrPick })}</p>}
          <PixelButton scale={1} onClick={goNext}>{s.over ? t('qzDone') : t('qzNext')}</PixelButton>
          <p className="qz-why">{q.explanation}</p>
        </div>}
      </>}
      {s && over && <div role="status" className="qz-sum">
        <span>{t('qzSummary', { correct: s.correct, n: s.answered })}</span>
        <span>{t('qzStreak', { n: s.bestStreak })}</span>
        {paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}
        <div className="row"><PixelButton scale={1} onClick={() => begin(s.mode === 'daily' ? 'classic' : s.mode)}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={toMenu}>{t('qzMenu')}</PixelButton></div>
      </div>}
    </PenBoard>
  );
}
