import { useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { challengeReport } from '../domain';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { lookUp, readProvider, type Provider } from './lookup';
import { ProviderPick } from './QuizChallenge';

const STONE = 'grey_stone_chiseld';

/**
 * The contested answers: look each one up (with the search site you chose), mark it checked, delete it, or copy the open ones to say what needs
 * correcting. Once you have looked a contest up and it is confirmed, you can fix the answer on this device.
 */
export function ChallengeReview({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const flags = useAppState(s => s.quiz.flags), accept = useAppState(s => s.quiz.accept), fixes = useAppState(s => s.quiz.fixes);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null), [prov, setProv] = useState<Provider>(readProvider);
  const [fixing, setFixing] = useState<string | null>(null), [text, setText] = useState(''), [sure, setSure] = useState(false);
  const open = flags.filter(c => c.s === 'open').length;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); setCopied('yes'); } catch { setCopied('no'); } };
  const label = { also: 'qzChAlso', wrong: 'qzChWrong', unclear: 'qzChUnclear' } as const;
  return (
    <div className="screen qz">
      <div className="row between qz-top"><PixelButton scale={1} variant="red" onClick={onExit}>{t('back')}</PixelButton></div>
      <PixelFrame theme={STONE} scale={1} className="qz-card">
        <h1 className="title">{t('qzChReview')}</h1>
        <p className="small">{t('qzChReviewHint')}</p>
        {flags.length === 0 && <p className="small">{t('qzChNone')}</p>}
        <ProviderPick value={prov} onChange={setProv} />
        <div className="row">
          <PixelButton scale={1} disabled={open === 0} onClick={() => copy(challengeReport(flags))}>{t('qzChCopy', { n: open })}</PixelButton>
          <PixelButton scale={1} variant="red" disabled={!flags.some(c => c.s === 'checked')} onClick={() => actions.clearCheckedChallenges()}>{t('qzChClear')}</PixelButton>
        </div>
        {copied && <p className={`qz-fb ${copied === 'yes' ? 'ok' : 'no'}`} role="status">{copied === 'yes' ? t('qzChCopied') : t('qzChCopyFail')}</p>}
        {copied === 'no' && <textarea className="qz-input" readOnly rows={5} value={challengeReport(flags)} aria-label={t('qzChReview')} onFocus={e => e.currentTarget.select()} data-predict="off" />}   {/* (the clipboard is not always allowed: the text can be selected and copied by hand) */}
      </PixelFrame>
      {flags.map(c => {
        const id = `${c.k}/${c.v}`, fixed = c.f !== undefined ? fixes[String(c.f)] : undefined, canFix = c.f !== undefined && c.v !== 'also';
        return (
          <PixelFrame key={id} theme={STONE} scale={1} className={`qz-card ${c.s === 'checked' ? 'qz-dim' : ''}`}>
            <p className="qz-prompt">{c.p}</p>
            <p className="small">{t('qzChQuiz', { a: c.a })}</p>
            {c.m && <p className="small">{t('qzChYour', { a: c.m })}</p>}
            <p className="small qz-bobr">{t(label[c.v])}{c.v === 'also' && accept[String(c.k)]?.length ? ` · ${t('qzChAccepted')}` : ''}{c.s === 'checked' ? ` · ${t('qzChChecked')}` : ''}</p>
            {c.n && <p className="qz-why">{c.n}</p>}
            {fixed && <p className="qz-fb ok">{t('qzChFixed', { a: fixed })}</p>}
            <p className="small muted">{c.t} · {c.d}</p>
            <div className="row">
              <PixelButton scale={1} onClick={() => lookUp(prov, c.p, c.a)}>{t('qzChLookUp')}</PixelButton>
              {canFix && !fixed && <PixelButton scale={1} onClick={() => { setFixing(fixing === id ? null : id); setText(''); setSure(false); }}>{t('qzChFix')}</PixelButton>}
              {fixed && <PixelButton scale={1} variant="red" onClick={() => actions.fixQuiz(c.f!, null)}>{t('qzChUnfix')}</PixelButton>}
              <PixelButton scale={1} onClick={() => actions.setQuizChallenge(c.k, c.v, c.s === 'open' ? 'checked' : 'open')}>{c.s === 'open' ? t('qzChCheck') : t('qzChReopen')}</PixelButton>
              <PixelButton scale={1} variant="red" onClick={() => actions.setQuizChallenge(c.k, c.v, null)}>{t('qzChDelete')}</PixelButton>
            </div>
            {fixing === id && (
              <div className="qz-ch">
                <input className="qz-input" value={text} maxLength={80} onChange={e => setText(e.target.value)} aria-label={t('qzChFixTitle')} placeholder={t('qzChFixTitle')} autoComplete="off" spellCheck={false} data-predict="off" />
                <button type="button" role="checkbox" aria-checked={sure} className={`seg ${sure ? 'on' : ''}`} onClick={() => setSure(!sure)}>{sure ? '[x]' : '[ ]'} {t('qzChFixConfirm')}</button>
                <p className="small muted">{t('qzChFixWhat')} {t('qzChFixNote')}</p>
                <div className="row"><PixelButton scale={1} disabled={!sure || !text.trim()} onClick={() => { actions.fixQuiz(c.f!, text); setFixing(null); }}>{t('qzChFixApply')}</PixelButton><PixelButton scale={1} variant="red" onClick={() => setFixing(null)}>{t('cancel')}</PixelButton></div>
              </div>
            )}
          </PixelFrame>
        );
      })}
    </div>
  );
}
