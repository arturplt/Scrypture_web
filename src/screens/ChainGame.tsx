import { uiPlay } from '../audio/uiSound';
import { useEffect, useRef, useState } from 'react';
import { actions } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { borderMoves, borderStep, letterStep, startCountry, startWord, type ChainError, type ChainKind } from '../quiz/chain';
import { countryIndex, loadGeo, type Country, type GeoData } from '../quiz/geo';
import { loadWords, type WordData } from '../quiz/words';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';

const STONE = 'grey_stone_chiseld', LIVES = 3;
const ERR: Record<ChainError, Key> = { unknown: 'qzChainUnknown', unrelated: 'qzChainUnrelated', used: 'qzChainUsed' };
interface Game { kind: ChainKind; chain: string[]; used: string[]; last: string; lives: number; links: number; wrong: number; over: boolean; why: 'lives' | 'quit' | 'stuck' }

/** Category Chain: each answer has to follow the last: a neighbouring country, or a word that starts with the last letter. Nothing twice. */
export function ChainGame({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const [geo, setGeo] = useState<GeoData | null>(null), [words, setWords] = useState<WordData | null>(null), [failed, setFailed] = useState(false);
  const [g, setG] = useState<Game | null>(null), [typed, setTyped] = useState(''), [msg, setMsg] = useState<Key | null>(null), [paid, setPaid] = useState<number | null>(null);
  const saved = useRef(false), input = useRef<HTMLInputElement>(null);
  const byId = geo ? new Map(geo.countries.map(c => [c.id, c])) : null, idx = geo ? countryIndex(geo.countries) : null;

  useEffect(() => { Promise.all([loadGeo(), loadWords()]).then(([a, b]) => { setGeo(a); setWords(b); }).catch(() => setFailed(true)); }, []);
  useEffect(() => { if (g && !g.over) input.current?.focus(); }, [g?.links, g?.over]);

  const begin = (kind: ChainKind) => {
    saved.current = false; setPaid(null); setTyped(''); setMsg(null);
    const seed = `${Date.now()}`;
    if (kind === 'borders') { const c = startCountry(geo!.countries, seed); setG({ kind, chain: [c.name], used: [c.id], last: c.id, lives: LIVES, links: 0, wrong: 0, over: false, why: 'lives' }); }
    else { const w = startWord(words!.common, seed); setG({ kind, chain: [w], used: [w], last: w, lives: LIVES, links: 0, wrong: 0, over: false, why: 'lives' }); }
  };
  const save = (x: Game) => {
    if (saved.current || x.links + x.wrong === 0) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: 'chain', score: x.links * 10, answered: x.links + x.wrong, correct: x.links, bestStreak: x.links, tally: { [`chain.${x.kind}`]: [x.links + x.wrong, x.links] } });
    setPaid(xp); actions.bobrSays(t('chatQuizDone', { correct: x.links, n: x.links + x.wrong, xp }));
  };
  const finish = (x: Game, why: Game['why']) => { const f = { ...x, over: true, why }; setG(f); save(f); };

  const submit = () => {
    if (!g || g.over || !typed.trim() || !geo || !words) return;
    const used = new Set(g.used);
    const r = g.kind === 'borders' ? borderStep(idx!, byId!, byId!.get(g.last)!, typed, used) : letterStep(words.all, g.last, typed, used);
    setTyped('');
    if (r.error !== 'used') uiPlay(r.error ? 'wrong' : 'right', (g.links + 1) / 8);
    if (r.error) {
      setMsg(ERR[r.error]);
      const lives = g.lives - 1, nx = { ...g, lives, wrong: g.wrong + 1 };
      if (r.error === 'used') { setG({ ...g }); return; }   // naming one twice is a slip, not a mistake
      if (lives <= 0) finish(nx, 'lives'); else setG(nx);
      return;
    }
    setMsg(null);
    const name = g.kind === 'borders' ? (r.ok as Country).name : (r.ok as string), key = g.kind === 'borders' ? (r.ok as Country).id : (r.ok as string);
    const nx: Game = { ...g, chain: [...g.chain, name], used: [...g.used, key], last: key, links: g.links + 1 };
    if (g.kind === 'borders' && borderMoves(byId!, r.ok as Country, new Set(nx.used)).length === 0) finish(nx, 'stuck'); else setG(nx);
  };
  const leave = () => onExit();   // (leaving a game that is not over pays nothing)

  const lastName = g ? (g.kind === 'borders' ? byId?.get(g.last)?.name ?? '' : g.last) : '';
  return (
    <div className="screen qz">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={leave}>{t('back')}</PixelButton>
        {g && !g.over && <span className="qz-hud">{t('qzChainLinks', { n: g.links })} · {t('qzLives', { n: g.lives })}</span>}
      </div>
      {!g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('qzChain')}</h1>
          <p className="small">{t('qzChainIntro', { lives: LIVES })}</p>
          {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          {!geo && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
          <div className="qz-modes">
            <PixelButton scale={1} className="qz-mode" disabled={!geo || !words} onClick={() => begin('borders')}><span>{t('qzChainBorders')}</span><small>{t('qzChainBordersD')}</small></PixelButton>
            <PixelButton scale={1} className="qz-mode" disabled={!geo || !words} onClick={() => begin('letters')}><span>{t('qzChainLetters')}</span><small>{t('qzChainLettersD')}</small></PixelButton>
          </div>
        </PixelFrame>
      )}
      {g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <p className="qz-why" aria-label={t('qzChain')}>{g.chain.join(' > ')}</p>
          {!g.over && (
            <>
              <p className="qz-prompt" role="heading" aria-level={2}>{g.kind === 'borders' ? t('qzChainNextBorder', { c: lastName }) : t('qzChainNextLetter', { l: lastName.slice(-1).toUpperCase(), w: lastName.toUpperCase() })}</p>
              <form className="qz-form" onSubmit={e => { e.preventDefault(); submit(); }}>
                <input ref={input} className="qz-input" value={typed} onChange={e => { setTyped(e.target.value); setMsg(null); }} aria-label={t('qzTypeHere')} placeholder={t('qzTypeHere')} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
                <div className="row"><PixelButton scale={1} type="submit" disabled={!typed.trim()}>{t('qzCheck')}</PixelButton><PixelButton scale={1} variant="red" onClick={() => finish(g, 'quit')}>{t('qzNameGiveUp')}</PixelButton></div>
              </form>
              <p className="qz-fb no" role="status" aria-live="polite">{msg ? t(msg) : ''}</p>
            </>
          )}
          {g.over && (
            <div className="qz-card" role="status">
              <h2 className="subtitle">{g.why === 'stuck' ? t('qzChainStuck') : t('qzDone')}</h2>
              <div className="qz-sum"><span>{t('qzChainLinks', { n: g.links })}</span><span>{t('qzScore', { n: g.links * 10 })}</span>{paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}</div>
              <div className="row"><PixelButton scale={1} onClick={() => setG(null)}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={onExit}>{t('qzMenu')}</PixelButton></div>
            </div>
          )}
        </PixelFrame>
      )}
    </div>
  );
}
