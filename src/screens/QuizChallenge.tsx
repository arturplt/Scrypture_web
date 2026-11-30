import { useState } from 'react';
import { useI18n } from '../i18n/useT';
import type { Challenge } from '../domain';
import type { Question } from '../quiz/types';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { lookUp, PROVIDERS, readProvider, saveProvider, type Provider } from './lookup';

/** The choice of search site (kept on this device). */
export function ProviderPick({ value, onChange }: { value: Provider; onChange: (p: Provider) => void }) {
  const { t } = useI18n();
  return (
    <div className="qz-topics" role="radiogroup" aria-label={t('qzChSearchWith')}>
      <span className="small">{t('qzChSearchWith')}</span>
      {PROVIDERS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={value === id} className={`seg ${value === id ? 'on' : ''}`} onClick={() => { saveProvider(id); onChange(id); }}>{name}</button>)}
    </div>
  );
}

/**
 * Challenge an answer: look it up, say what is wrong with it, and leave a note. "My answer is also right" (for typed answers) counts the answer
 * from now on; the other two put the question on the Challenges list to be checked.
 */
export function QuizChallenge({ open, q, shown, mine, canAlso, onClose, onSend }: { open: boolean; q: Question; shown: string; mine: string; canAlso: boolean; onClose: () => void; onSend: (v: Challenge['v'], note: string) => void }) {
  const { t } = useI18n();
  const [v, setV] = useState<Challenge['v']>(canAlso && mine ? 'also' : 'wrong'), [note, setNote] = useState(''), [prov, setProv] = useState<Provider>(readProvider);
  return (
    <Modal open={open} onClose={onClose} title={t('qzChTitle')} theme="app">
      <div className="qz-ch">
        <p className="qz-prompt">{q.prompt}</p>
        <p className="small">{t('qzChQuiz', { a: shown })}</p>
        {mine && <p className="small">{t('qzChYour', { a: mine })}</p>}
        <p className="qz-why">{q.explanation}</p>
        <ProviderPick value={prov} onChange={setProv} />
        <PixelButton scale={1} onClick={() => lookUp(prov, q.prompt, shown)}>{t('qzChLookUp')}</PixelButton>
        <div className="qz-topics" role="radiogroup" aria-label={t('qzChTitle')}>
          {(['also', 'wrong', 'unclear'] as const).filter(x => x !== 'also' || (canAlso && mine)).map(x => (
            <button type="button" key={x} role="radio" aria-checked={v === x} className={`seg ${v === x ? 'on' : ''}`} onClick={() => setV(x)}>{t(x === 'also' ? 'qzChAlso' : x === 'wrong' ? 'qzChWrong' : 'qzChUnclear')}</button>
          ))}
        </div>
        <input className="qz-input" value={note} maxLength={120} onChange={e => setNote(e.target.value)} aria-label={t('qzChNote')} placeholder={t('qzChNote')} autoComplete="off" spellCheck={false} data-predict="off" />
        <p className="small muted">{t('qzChWhere')}</p>
        <div className="row"><PixelButton scale={1} onClick={() => onSend(v, note.trim())}>{t('qzChSave')}</PixelButton><PixelButton scale={1} variant="red" onClick={onClose}>{t('cancel')}</PixelButton></div>
      </div>
    </Modal>
  );
}
