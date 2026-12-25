import { uiPlay } from '../audio/uiSound';
import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { useReveal, useScrollTop } from './useReveal';
import { CHANCES, keyMarks, lengthOf, MAX_LEN, newRound, pickSecret, play, roundPoints, START_LEN, unlockedStart, type GuessError, type Mark, type Round } from '../quiz/wordclimb';
import { loadWords, type WordData } from '../quiz/words';

const STONE = 'grey_stone_chiseld';
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const ERR: Record<GuessError, Key> = { short: 'qzClimbShort', unknown: 'qzClimbUnknown', over: 'qzClimbShort' };
const MARK_KEY: Record<Mark, Key> = { hit: 'qzClimbHit', near: 'qzClimbNear', miss: 'qzClimbMiss' };

interface Game { start: number; n: number; round: Round; used: string[]; score: number; won: number; tally: Record<string, [number, number]>; over: boolean }

/** Word Climb: guess the hidden word in 5 tries; every solved round the word gets one letter longer, and the game ends at the first word you miss. */
export function WordClimb({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const [data, setData] = useState<WordData | null>(null), [failed, setFailed] = useState(false);
  const [g, setG] = useState<Game | null>(null);
  const [typed, setTyped] = useState(''), [msg, setMsg] = useState<Key | null>(null);
  const [paid, setPaid] = useState<number | null>(null);
  const saved = useRef(false);
  useScrollTop(g?.n);
  const wonRef = useReveal<HTMLDivElement>(g?.round.status === 'won');   // a solved word: scroll to Next
  const climb = useAppState(s => s.quiz.climb), open = unlockedStart(climb);
  const [start, setStartState] = useState<number>(() => { try { return Number(localStorage.getItem('climbStart')) || START_LEN; } catch { return START_LEN; } });
  const from = Math.min(Math.max(start, START_LEN), open);   // what you picked, never above what you have unlocked
  const setStart = (n: number) => { setStartState(n); try { localStorage.setItem('climbStart', String(n)); } catch { /* private mode */ } };

  useEffect(() => { loadWords().then(setData).catch(() => setFailed(true)); }, []);

  const deal = (n: number, used: string[], base?: Game) => {
    const len = lengthOf(n, base?.start ?? from), secret = pickSecret(data!.common, len, `${Date.now()}#${n}`, new Set(used)) ?? pickSecret(data!.common, len, `${Date.now()}#${n}`)!;
    setTyped(''); setMsg(null);
    setG({ start: base?.start ?? from, n, round: newRound(len, secret), used: [...used, secret], score: base?.score ?? 0, won: base?.won ?? 0, tally: base?.tally ?? {}, over: false });
  };
  const begin = () => { saved.current = false; setPaid(null); deal(0, []); };

  /** The game is saved once, when it ends (a miss). Leaving before that pays nothing. */
  const save = (game: Game, lost: boolean) => {
    if (saved.current) return;
    const answered = game.won + (lost ? 1 : 0);
    if (answered === 0) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: 'wordle', longest: game.won > 0 ? lengthOf(game.won - 1, game.start) : 0, score: game.score, answered, correct: game.won, bestStreak: game.won, tally: game.tally });
    setPaid(xp);
    actions.bobrSays(t('chatQuizDone', { correct: game.won, n: answered, xp }));
  };

  const submit = () => {
    if (!g || !data || g.round.status !== 'play') return;
    const r = play(g.round, typed, w => data.all.has(w));
    if (r.error) { setMsg(ERR[r.error]); return; }
    setMsg(null); setTyped('');
    const round = r.round;
    uiPlay(round.status === 'won' ? 'right' : round.status === 'lost' ? 'wrong' : 'knock', g.won / 8);
    if (round.status === 'won') {
      const tries = round.guesses.length, key = `wordle.${round.len}`, [a, c] = g.tally[key] ?? [0, 0];
      setG({ ...g, round, score: g.score + roundPoints(round.len, tries), won: g.won + 1, tally: { ...g.tally, [key]: [a + 1, c + 1] } });
    } else if (round.status === 'lost') {
      const key = `wordle.${round.len}`, [a, c] = g.tally[key] ?? [0, 0], done: Game = { ...g, round, over: true, tally: { ...g.tally, [key]: [a + 1, c] } };
      setG(done); save(done, true);
    } else setG({ ...g, round });
  };
  const next = () => { if (g && g.round.status === 'won') deal(g.n + 1, g.used, g); };
  const leave = () => onExit();   // (leaving a game that is not over pays nothing)

  // physical keyboard: letters, Backspace, Enter (which also moves on after a solved word)
  const press = (k: string) => {
    if (!g || g.over) return;
    if (g.round.status === 'won') { if (k === 'Enter') next(); return; }
    if (k === 'Enter') submit();
    else if (k === 'Backspace') { setTyped(x => x.slice(0, -1)); setMsg(null); }
    else if (/^[a-z]$/.test(k)) { setTyped(x => (x.length < g.round.len ? x + k : x)); setMsg(null); }
  };
  const ref = useRef(press); ref.current = press;
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLButtonElement) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === 'Enter' || k === 'Backspace' || /^[a-z]$/.test(k)) { e.preventDefault(); ref.current(k); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);

  const r = g?.round, marks = r ? keyMarks(r) : {};
  return (
    <div className="screen qz wc">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={leave}>{t('back')}</PixelButton>
        {g && !g.over && <span className="qz-hud">{t('qzScore', { n: g.score })}</span>}
      </div>

      {!g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('qzClimb')}</h1>
          <p className="small">{t('qzClimbIntro', { tries: CHANCES })}</p>
          {open > START_LEN && <div className="qz-topics" role="group" aria-label={t('qzClimbStart')}>
            <span className="small">{t('qzClimbStart')}</span>
            {Array.from({ length: open - START_LEN + 1 }, (_, i) => START_LEN + i).map(n => (
              <button type="button" key={n} className={`seg ${n === from ? 'on' : ''}`} aria-pressed={n === from} aria-label={t('qzClimbLetters', { n })} onClick={() => setStart(n)}>{n}</button>
            ))}
          </div>}
          {open < MAX_LEN && <p className="small">{t('qzClimbUnlock', { n: open + 1 })}</p>}
          {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          {!data && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
          <PixelButton scale={1} disabled={!data} onClick={begin}>{t('qzStart')}</PixelButton>
        </PixelFrame>
      )}

      {g && r && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-hud"><span>{t('qzClimbRound', { n: g.n + 1, len: r.len })}</span><span>{t('qzClimbTries', { n: CHANCES - r.guesses.length })}</span></div>
          <div className="wc-grid" style={{ '--n': r.len } as React.CSSProperties} role="table" aria-label={t('qzClimbRound', { n: g.n + 1, len: r.len })}>
            {Array.from({ length: CHANCES }, (_, row) => {
              const guess = r.guesses[row], live = row === r.guesses.length && r.status === 'play';
              return (
                <div key={row} className="wc-row" role="row">
                  {Array.from({ length: r.len }, (_, col) => {
                    const m = guess ? r.marks[row][col] : null, ch = guess ? guess[col] : live ? typed[col] : undefined;
                    return <span key={col} role="cell" className={`wc-tile ${m ?? ''} ${live && ch ? 'typing' : ''}`} aria-label={ch ? `${ch}${m ? ', ' + t(MARK_KEY[m]) : ''}` : undefined}>{ch?.toUpperCase()}</span>;
                  })}
                </div>
              );
            })}
          </div>
          <p className="qz-fb no wc-msg" role="status" aria-live="polite">{msg ? t(msg) : ''}</p>

          {r.status === 'won' && (
            <div className="qz-card" role="status" ref={wonRef}>
              <p className="qz-fb ok">✓ {t('qzClimbWon', { n: r.guesses.length })}</p>
              <PixelButton scale={1} onClick={next}>{t('qzClimbNext', { len: lengthOf(g.n + 1, g.start) })}</PixelButton>
            </div>
          )}
          {r.status === 'lost' && <p className="qz-fb no" role="status">✗ {t('qzClimbLost', { w: r.secret.toUpperCase() })}</p>}

          {g.over && (
            <div className="qz-card" role="status">
              <div className="qz-sum">
                <span>{t('qzClimbSummary', { n: g.won })}</span>
                <span>{t('qzScore', { n: g.score })}</span>
                {paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}
                {paid !== null && g.won > 0 && <span className="qz-gold">{t('qzMindPaid', { n: g.won })}</span>}
              </div>
              <div className="row"><PixelButton scale={1} onClick={begin}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={onExit}>{t('qzMenu')}</PixelButton></div>
            </div>
          )}

          {r.status === 'play' && (
            <div className="wc-keys" role="group" aria-label={t('qzClimb')}>
              {ROWS.map((row, i) => (
                <div key={row} className="wc-keyrow">
                  {i === 2 && <button type="button" className="wc-key wide" onClick={submit} aria-label="Enter">↵</button>}
                  {[...row].map(c => <button type="button" key={c} className={`wc-key ${marks[c] ?? ''}`} aria-label={marks[c] ? `${c}, ${t(MARK_KEY[marks[c]])}` : c} onClick={() => press(c)}>{c.toUpperCase()}</button>)}
                  {i === 2 && <button type="button" className="wc-key wide" onClick={() => press('Backspace')} aria-label="Backspace">⌫</button>}
                </div>
              ))}
            </div>
          )}
        </PixelFrame>
      )}
    </div>
  );
}
