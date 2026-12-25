import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { actions, useAppState } from '../../data/hooks';
import { useI18n } from '../../i18n/useT';
import type { Key } from '../../i18n';
import { PixelButton } from '../../ui/PixelButton';
import { PixelFrame } from '../../ui/PixelFrame';
import { Fit } from '../../ui/Fit';
import { wnSfx } from '../../audio/wnSounds';
import { rngFrom } from '../../quiz/rng';
import { loadWords } from '../../quiz/words';
import { adapt, MAX_LEVEL, median, newTally, NUMBER_GAMES, WORD_GAMES, type GameId, type Outcome, type Tally } from '../../quiz/wn/core';
import { genEstimate, genMaths, genPattern, genTarget, SPRINT_SECONDS } from '../../quiz/wn/numbergames';
import { genAllAna, genAnagram, genBuilder, genGrid, genLadder, genMarathon } from '../../quiz/wn/wordgames';
import { makeKit, type Kit } from '../../quiz/wn/words';
import type { BoardCtx } from './ctx';
import { AllAnaBoard, AnagramBoard, BuilderBoard, GridBoard, LadderBoard } from './WnWordBoards';
import { EstimateBoard, MathsBoard, PatternBoard, SprintBoard, TargetBoard } from './WnNumberBoards';

const STONE = 'grey_stone_chiseld';
export const NAME: Record<GameId, [Key, Key]> = {
  anagram: ['wnAnagram', 'wnAnagramD'], ladder: ['wnLadder', 'wnLadderD'], grid: ['wnGrid', 'wnGridD'], maths: ['wnMaths', 'wnMathsD'],
  target: ['wnTarget', 'wnTargetD'], estimate: ['wnEstimate', 'wnEstimateD'], pattern: ['wnPattern', 'wnPatternD'],
  allana: ['wnAllAna', 'wnAllAnaD'], marathon: ['wnMarathon', 'wnMarathonD'], builder: ['wnBuilder', 'wnBuilderD'], sprint: ['wnSprint', 'wnSprintD'],
};
/** After a right answer these move on by themselves; the ones that need reading (a ladder, a grid, a target) wait for Next. */
const AUTO: Record<GameId, boolean> = { anagram: true, maths: true, estimate: true, pattern: true, ladder: false, grid: false, target: false, allana: false, marathon: false, builder: false, sprint: false };

let kitPromise: Promise<Kit> | null = null;
export const loadKit = () => (kitPromise ??= loadWords().then(makeKit).catch(e => { kitPromise = null; throw e; }));

type Made = { game: 'anagram'; p: ReturnType<typeof genAnagram> } | { game: 'ladder'; p: ReturnType<typeof genLadder> } | { game: 'grid'; p: ReturnType<typeof genGrid> }
  | { game: 'allana'; p: ReturnType<typeof genAllAna> } | { game: 'marathon'; p: ReturnType<typeof genMarathon> } | { game: 'builder'; p: ReturnType<typeof genBuilder> } | { game: 'sprint'; p: { time: number } }
  | { game: 'maths'; p: ReturnType<typeof genMaths> } | { game: 'target'; p: ReturnType<typeof genTarget> } | { game: 'estimate'; p: ReturnType<typeof genEstimate> } | { game: 'pattern'; p: ReturnType<typeof genPattern> };
function make(game: GameId, kit: Kit | null, level: number, seed: string): Made {
  const r = rngFrom(seed);
  switch (game) {
    case 'anagram': return { game, p: genAnagram(kit!, level, r) };
    case 'ladder': return { game, p: genLadder(kit!, level, r) };
    case 'grid': return { game, p: genGrid(kit!, level, r) };
    case 'allana': return { game, p: genAllAna(kit!, level, r) };
    case 'marathon': return { game, p: genMarathon(kit!, level, r) };
    case 'builder': return { game, p: genBuilder(kit!, level, r) };
    case 'sprint': return { game, p: { time: SPRINT_SECONDS } };
    case 'maths': return { game, p: genMaths(level, r) };
    case 'target': return { game, p: genTarget(level, r) };
    case 'estimate': return { game, p: genEstimate(level, r) };
    case 'pattern': return { game, p: genPattern(level, r) };
  }
}

export function Session({ game, kit, startLevel, onExit, frame }: { game: GameId; kit: Kit | null; startLevel: number; onExit: () => void; /** the pen draws its own surroundings round the game */ frame?: (body: ReactNode, ok: boolean | null) => ReactElement }) {
  const { t } = useI18n();
  const [level, setLevel] = useState(startLevel), [tally, setTally] = useState<Tally>(newTally), [n, setN] = useState(0);
  const [res, setRes] = useState<{ o: Outcome; change: -1 | 0 | 1 } | null>(null), [note, setNote] = useState(''), [expired, setExpired] = useState(false);
  const [clock, setClock] = useState({ left: 0, ms: 0 });
  const [paused, setPaused] = useState(false);
  const live = res === null;
  const levelR = useRef(level), tallyR = useRef(tally), liveR = useRef(true), doneAt = useRef(0), paid = useRef(false), start = useRef(0), msR = useRef(0), pausedR = useRef(0);
  levelR.current = level; tallyR.current = tally;
  const item = useMemo(() => make(game, kit, levelR.current, `${Date.now()}#${n}`), [game, kit, n]);
  const limit = (item.p.time + (item.game === 'estimate' ? item.p.flash ?? 0 : 0)) * 1000;

  useEffect(() => {   // the clock of one item
    start.current = performance.now(); setClock({ left: limit / 1000, ms: 0 });
    let tick = -1;
    const id = setInterval(() => {
      if (!liveR.current || pausedR.current) return;
      const el = performance.now() - start.current, rem = limit - el;
      msR.current = el; setClock({ left: Math.max(0, rem / 1000), ms: el });
      const s = Math.ceil(rem / 1000);
      if (rem > 0 && s <= 5 && s !== tick) { tick = s; wnSfx.tick(); }
      if (rem <= 0) { clearInterval(id); setExpired(true); }
    }, 100);
    return () => clearInterval(id);
  }, [limit, n]);

  const togglePause = () => {
    if (!liveR.current) return;
    if (pausedR.current) { start.current += performance.now() - pausedR.current; pausedR.current = 0; setPaused(false); }
    else { pausedR.current = performance.now(); setPaused(true); }
  };
  const done = useCallback((o: Outcome) => {
    if (!liveR.current) return;
    liveR.current = false; doneAt.current = Date.now();
    const a = adapt(levelR.current, tallyR.current, { ...o, ms: o.ms != null ? msR.current : null });
    setTally(a.tally); setLevel(a.level); setRes({ o, change: a.change });
    try { localStorage.setItem(`wnLast.${game}`, String(a.level)); } catch { /* private mode */ }
    if (a.change > 0) actions.setWnLevel(game, a.level);
    if (a.change) { setTimeout(a.change > 0 ? wnSfx.up : wnSfx.down, a.change > 0 ? 320 : 420); }
  }, [game]);

  const next = useCallback(() => { liveR.current = true; pausedR.current = 0; setPaused(false); msR.current = 0; setRes(null); setNote(''); setExpired(false); setN(x => x + 1); }, []);
  useEffect(() => { if (res?.o.ok && AUTO[game]) { const id = setTimeout(next, 1400); return () => clearTimeout(id); } }, [res, game, next]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (liveR.current || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLElement && /^(BUTTON|INPUT)$/.test(e.target.tagName)) return;
      if ((e.key === 'Enter' || e.key === ' ') && Date.now() - doneAt.current > 250) { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [next]);

  /** Leaving pays out what was played (nothing when nothing was answered). */
  const pay = useCallback(() => {
    const tl = tallyR.current;
    if (paid.current || tl.n === 0) return;
    paid.current = true;
    const xp = actions.finishQuiz({ mode: `wn-${game}`, score: tl.pts, answered: tl.n, correct: tl.ok, bestStreak: tl.best, tally: { [`wn.${game}`]: [tl.n, tl.ok] } });
    actions.bobrSays(t('chatQuizDone', { correct: tl.ok, n: tl.n, xp }));
  }, [game, t]);
  const payR = useRef(pay); payR.current = pay;
  useEffect(() => () => payR.current(), []);

  const ctx: BoardCtx = { kit: kit!, level, left: clock.left, ms: clock.ms, live: live && !paused, expired, streak: tally.streak, done, say: setNote };
  const pct = Math.max(0, Math.min(100, clock.left * 1000 / limit * 100));
  const body = (
    <>
        <div className="qz-hud"><span className="wn-lvl">{t('wnLevel', { n: level })}/{MAX_LEVEL}</span><span>{t('wnStreak', { n: tally.streak })}</span><span>{t('qzScore', { n: tally.pts })}</span></div>
        <div className="wn-bar" aria-hidden="true"><div className="qz-clock"><i className={clock.left <= 5 && live ? 'hot' : ''} style={{ width: `${pct}%` }} /></div><span className="small">{Math.ceil(clock.left)}</span></div>
        <h2 className="small">{item.game === 'estimate' ? (item.p.kind === 'dots' ? t('wnHowMany') : item.p.kind === 'line' ? t('wnWhere', { n: item.p.ans.toLocaleString('en-GB') }) : t('wnRoughly')) : t(askKey(item.game))}</h2>
        {live && <div className="row"><PixelButton scale={1} size="compact" onClick={togglePause}>{t('wnPause')}</PixelButton></div>}
        <div hidden={paused} data-no-click>
        {item.game === 'allana' && <AllAnaBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'marathon' && <GridBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'builder' && <BuilderBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'sprint' && <SprintBoard key={n} ctx={ctx} />}
        {item.game === 'anagram' && <AnagramBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'ladder' && <LadderBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'grid' && <GridBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'maths' && <MathsBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'target' && <TargetBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'estimate' && <EstimateBoard key={n} p={item.p} ctx={ctx} />}
        {item.game === 'pattern' && <PatternBoard key={n} p={item.p} ctx={ctx} />}
        </div>
        {paused && <div className="qz-card" role="status"><p className="qz-fb">{t('wnPaused')}</p><PixelButton scale={1} onClick={togglePause}>{t('wnResume')}</PixelButton></div>}
        {note && live && <p className="qz-hint" role="status" aria-live="polite">{note}</p>}
        {res && (
          <div className="qz-card" role="status">
            <p className={`qz-fb ${res.o.ok ? 'ok' : 'no'}`}>{res.o.ok ? '+' : res.o.pts ? '~' : 'x'} {t(res.o.ok ? 'wnRight' : res.o.pts ? 'wnClose' : 'wnMiss')}{res.o.pts ? ` +${res.o.pts}` : ''}</p>
            <p className="small">{res.o.msg}</p>
            {res.change !== 0 && <p className="qz-gold small">{t(res.change > 0 ? 'wnUp' : 'wnDown', { n: level })}</p>}
            <PixelButton scale={1} onClick={next}>{t('wnNext')}</PixelButton>
          </div>
        )}
        {tally.n > 0 && <p className="small">{t('wnSession', { ok: tally.ok, n: tally.n, s: tally.best })}{tally.ms.length ? ` - ${(median(tally.ms) / 1000).toFixed(1)}s` : ''}</p>}
    </>
  );
  if (frame) return frame(<><div className="row between"><span className="qz-hud">{t(NAME[game][0])}</span><PixelButton scale={1} size="compact" variant="red" aria-label={t('back')} onClick={() => { pay(); onExit(); }}>X</PixelButton></div>{body}</>, res ? res.o.ok : null);
  return (
    <div className="screen qz wc">
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={() => { pay(); onExit(); }}>{t('back')}</PixelButton>
        <span className="qz-hud">{t(NAME[game][0])}</span>
      </div>
      <PixelFrame theme={STONE} scale={1} className="qz-card">
        {body}
      </PixelFrame>
    </div>
  );
}
const askKey = (g: GameId): Key => ({ anagram: 'wnUnscramble', ladder: 'wnLadder', grid: 'wnFindWords', marathon: 'wnFindWords', builder: 'wnBuild', allana: 'wnAllAnaAsk', sprint: 'wnSolveIt', maths: 'wnSolveIt', target: 'wnHitTarget', estimate: 'wnRoughly', pattern: 'wnWhatNext' } as Record<GameId, Key>)[g];

export const readLast = (g: GameId): number | null => { try { const v = Number(localStorage.getItem(`wnLast.${g}`)); return v >= 1 ? v : null; } catch { return null; } };

/** Word & Number: short adaptive games. The word games load the dictionary first (the same list as Word Climb). */
export function WordNumber({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const wn = useAppState(s => s.quiz.wn), best = useAppState(s => s.quiz.best);
  const [game, setGame] = useState<GameId | null>(null), [card, setCard] = useState<GameId | null>(null), [pick, setPick] = useState(1), [kit, setKit] = useState<Kit | null>(null), [failed, setFailed] = useState(false);
  const [info, setInfo] = useState(() => { try { return localStorage.getItem('quizInfo') === '1'; } catch { return false; } });
  useEffect(() => { loadKit().then(setKit).catch(() => setFailed(true)); }, []);
  if (game) return <Session game={game} kit={kit} startLevel={pick} onExit={() => setGame(null)} />;
  if (card) {
    const top = wn[card] ?? 1;
    return (
      <div className="screen qz">
        <div className="row between qz-top"><PixelButton scale={1} variant="red" onClick={() => setCard(null)}>{t('back')}</PixelButton></div>
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t(NAME[card][0])}</h1>
          <p className="small">{t(NAME[card][1])}</p>
          <p className="small wn-lvl">{t('wnTop', { n: top })}</p>
          {top > 1 && <div className="wn-seg" role="group" aria-label={t('wnStartAt')}>
            <span className="small">{t('wnStartAt')}</span>
            {Array.from({ length: top }, (_, i) => i + 1).map(n => <button type="button" key={n} className={`seg ${n === pick ? 'on' : ''}`} aria-pressed={n === pick} onClick={() => setPick(n)}>{n}</button>)}
          </div>}
          <PixelButton scale={1} onClick={() => { wnSfx.start(); setGame(card); }}>{t('qzStart')}</PixelButton>
        </PixelFrame>
      </div>
    );
  }
  const row = (g: GameId) => (
    <div key={g} className="qz-mrow">
      <PixelButton scale={1} className="qz-mode" disabled={WORD_GAMES.includes(g) && !kit} onClick={() => { const top = wn[g] ?? 1; setPick(Math.min(top, readLast(g) ?? top)); setCard(g); }}>
        <Fit className="qz-mode-line"><span>{t(NAME[g][0])}</span></Fit>
        <Fit as="small">{t('wnLevel', { n: wn[g] ?? 1 })}{best[`wn-${g}`] ? ` - ${t('qzBest', { n: best[`wn-${g}`] })}` : ''}</Fit>
      </PixelButton>
      {info && <Fit as="p" className="small qz-desc">{t(NAME[g][1])}</Fit>}
    </div>
  );
  return (
    <div className="screen qz">
      <div className="row between qz-top"><PixelButton scale={1} variant="red" onClick={onExit}>{t('back')}</PixelButton></div>
      <PixelFrame theme={STONE} scale={1} className="qz-card">
        <div className="qz-titlerow"><h1 className="title">{t('wnMenu')}</h1><PixelButton scale={1} size="compact" variant={info ? 'red' : 'green'} className="qz-info" aria-label={t('qzInfo')} aria-pressed={info} onClick={() => { setInfo(!info); try { localStorage.setItem('quizInfo', info ? '0' : '1'); } catch { /* private mode */ } }}>i</PixelButton></div>
        {info && <Fit as="p" className="small">{t('wnMenuD')}</Fit>}
        {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
        <h2 className="small wn-group">{t('wnGroupWords')}</h2>
        <div className="wn-pick">{WORD_GAMES.map(row)}</div>
        <h2 className="small wn-group">{t('wnGroupNumbers')}</h2>
        <div className="wn-pick">{NUMBER_GAMES.map(row)}</div>
        {!kit && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
      </PixelFrame>
    </div>
  );
}
