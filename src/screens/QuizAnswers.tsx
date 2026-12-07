import type { RefObject } from 'react';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { mapData } from '../quiz/maps';
import type { Answer, Question } from '../quiz/types';
import { Flag, TapInput } from './quizinputs';
import { MapGuard, QuizMapInput } from './QuizMap';

/** An answer made of digits only (a number, or a set of whole numbers such as the primes): the field asks for the big number pad. */
const wantsNumber = (a: Answer) => a.kind === 'number' || (a.kind === 'set' && a.valid.every(v => /^\d+$/.test(v)));

/** The controls that answer one question: choices, a map, taps or a typed field. `fb`: the verdict, once answered. */
export function QuizAnswers({ q, fb, typed, setTyped, answer, goNext, inputRef }: { q: Question; fb: { raw: string } | null; typed: string; setTyped: (v: string) => void; answer: (v: string) => void; goNext: () => void; inputRef: RefObject<HTMLInputElement> }) {
  const { t } = useI18n();
  return (
    <>
      {q.answer.kind === 'choice' ? (
            <div className="qz-choices" role="group" aria-label={q.prompt}>
              {(() => {
                // after the answer: the right option is marked (and outlined), a wrong pick is red; the marks are written too, not only coloured
                const ca = q.answer, chosen = fb ? Number(fb.raw) : -1, right = (i: number) => !!fb && i === ca.correct, wrong = (i: number) => !!fb && i === chosen && i !== ca.correct;
                const look = (i: number) => ({ variant: wrong(i) ? 'red' as const : 'green' as const, className: right(i) ? 'qz-right' : '', 'aria-disabled': fb ? true as const : undefined, 'aria-label': ca.flags ? `${right(i) ? t('qzCorrect') + ' ' : wrong(i) ? t('qzWrong') + ' ' : ''}${t('qzOption', { n: i + 1 })}` : undefined });
                return ca.flags
                  ? ca.flags.map((f, i) => { const l = look(i); return <PixelButton key={f} scale={1} variant={l.variant} className={`qz-flagbtn ${l.className}`} aria-disabled={l['aria-disabled']} aria-label={l['aria-label']} onClick={() => answer(String(i))}><span>{right(i) ? '✓' : wrong(i) ? '✗' : ''}{i + 1}.</span><Flag id={f} /></PixelButton>; })
                  : ca.options.map((o, i) => { const l = look(i); return <PixelButton key={o} scale={1} variant={l.variant} className={l.className} aria-disabled={l['aria-disabled']} onClick={() => answer(String(i))}>{`${right(i) ? '✓ ' : wrong(i) ? '✗ ' : ''}${i + 1}. ${o}`}</PixelButton>; });
              })()}
            </div>
          ) : (q.answer.kind === 'country' || q.answer.kind === 'pin') && mapData() ? (
            <MapGuard key={q.id} fallback={<div className="qz-ch"><p className="qz-fb no" role="alert">{t('qzMapBroke')}</p><PixelButton scale={1} disabled={!!fb} onClick={() => answer('')}>{t('qzMapSkip')}</PixelButton></div>}><QuizMapInput key={q.id} a={q.answer} map={mapData()!} disabled={!!fb} given={fb?.raw ?? ''} onSubmit={answer} /></MapGuard>
          ) : q.answer.kind === 'multi' || q.answer.kind === 'order' || q.answer.kind === 'match' ? (
            <TapInput key={q.id} a={q.answer} disabled={!!fb} given={fb?.raw ?? ''} onSubmit={answer} />
          ) : (
            <form className="qz-form" onSubmit={e => { e.preventDefault(); if (fb) goNext(); else if (typed.trim()) answer(typed); }}>
              <input ref={inputRef} className="qz-input" value={typed} onChange={e => setTyped(e.target.value)} readOnly={!!fb} aria-label={t('qzTypeHere')} placeholder={t('qzTypeHere')}
                inputMode={wantsNumber(q.answer) ? 'numeric' : 'text'} key={q.id} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
              <PixelButton scale={1} type="submit" disabled={!!fb || !typed.trim()}>{t('qzCheck')}</PixelButton>
            </form>
          )}
    </>
  );
}
