import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/useT';
import { PixelButton } from '../../ui/PixelButton';
import { wnSfx } from '../../audio/wnSounds';
import { mix } from '../../quiz/wn/core';
import { rngFrom } from '../../quiz/rng';
import { allAnaOutcome, anagramAccepts, anagramOutcome, builderJudge, builderOutcome, builderPoints, gridJudge, gridOutcome, gridPoints, gridTrace, ladderHint, ladderOutcome, ladderStep, type AllAnaPuzzle, type AnagramPuzzle, type BuilderPuzzle, type GridPuzzle, type LadderPuzzle } from '../../quiz/wn/wordgames';
import type { BoardCtx } from './ctx';

const useKeys = (h: (e: KeyboardEvent) => void) => {
  const ref = useRef(h); ref.current = h;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return; ref.current(e); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, []);
};
const useExpire = (ctx: BoardCtx, f: () => void) => { const ref = useRef(f); ref.current = f; useEffect(() => { if (ctx.expired && ctx.live) ref.current(); }, [ctx.expired, ctx.live]); };

/* ---------------- Anagrams ---------------- */
export function AnagramBoard({ p, ctx }: { p: AnagramPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [order, setOrder] = useState(() => p.tiles.map((_, i) => i));
  const [slots, setSlots] = useState<{ i: number; h?: boolean }[]>([]);
  const [hints, setHints] = useState(0), [bad, setBad] = useState(false), [shown, setShown] = useState<{ w: string; won: boolean } | null>(null);
  const used = (i: number) => slots.some(s => s.i === i);
  const finish = (got: string | null) => {
    setShown({ w: got ?? p.word, won: !!got });
    if (got) wnSfx.ok(ctx.streak + 1); else wnSfx.soft();
    ctx.done(anagramOutcome(p, ctx.kit, ctx.level, got, hints, ctx.left, ctx.ms));
  };
  const pick = (i: number) => {
    if (!ctx.live || used(i) || slots.length >= p.n) return;
    const next = [...slots, { i }];
    setSlots(next); wnSfx.note(next.length - 1);
    if (next.length === p.n) {
      const guess = next.map(s => p.tiles[s.i]).join('');
      if (anagramAccepts(p, ctx.kit, guess)) finish(guess);
      else { wnSfx.bad(); setBad(true); setTimeout(() => { setBad(false); setSlots(s => s.filter(x => x.h)); }, 380); }
    }
  };
  const back = () => { if (!ctx.live || bad || !slots.length || slots[slots.length - 1].h) return; setSlots(slots.slice(0, -1)); wnSfx.back(); };
  const shuffle = () => { if (!ctx.live) return; setOrder(o => mix(rngFrom(`${Date.now()}`), o)); wnSfx.key(); };
  const hint = () => {
    if (!ctx.live || hints >= p.n - 1) return;
    const h = hints + 1, next: { i: number; h: boolean }[] = [];
    for (let k = 0; k < h; k++) next.push({ i: p.tiles.findIndex((c, j) => c === p.word[k] && !next.some(s => s.i === j)), h: true });
    setSlots(next); setHints(h); wnSfx.dup();
  };
  useKeys(e => {
    if (!ctx.live || bad) return;
    const k = e.key.toLowerCase();
    if (/^[a-z]$/.test(k)) { e.preventDefault(); const i = order.find(j => !used(j) && p.tiles[j] === k); if (i != null) pick(i); else wnSfx.soft(); }
    else if (e.key === 'Backspace') { e.preventDefault(); back(); }
    else if (e.key === ' ') { e.preventDefault(); shuffle(); }
  });
  useExpire(ctx, () => finish(null));
  return (
    <div className="qz-card">
      <div className={`wn-row ${bad ? 'bad' : ''}`} aria-label={t('wnUnscramble')}>
        {Array.from({ length: p.n }, (_, i) => {
          const ch = shown ? shown.w[i] : slots[i] ? p.tiles[slots[i].i] : '';
          return <span key={i} className={`wn-tile slot ${ch ? 'f' : ''} ${!shown && slots[i]?.h ? 'h' : ''} ${shown?.won ? 'win' : ''} ${bad ? 'bad' : ''}`}>{ch}</span>;
        })}
      </div>
      {!shown && <div className="wn-row" role="group" aria-label={t('wnUnscramble')}>
        {order.map(i => <button type="button" key={i} className={`wn-tile ${used(i) ? 'used' : ''}`} disabled={used(i)} onClick={() => pick(i)}>{p.tiles[i]}</button>)}
      </div>}
      {!shown && <div className="row">
        <PixelButton scale={1} onClick={shuffle}>{t('wnShuffle')}</PixelButton>
        <PixelButton scale={1} onClick={hint} disabled={hints >= p.n - 1}>{t('wnHint')}</PixelButton>
        <PixelButton scale={1} variant="red" onClick={() => finish(null)}>{t('wnSkip')}</PixelButton>
      </div>}
    </div>
  );
}

/* ---------------- Word Ladder ---------------- */
const Rung = ({ w, prev, cls }: { w: string; prev?: string; cls: string }) => (
  <div className={`wn-rung ${cls}`}>{[...w].map((c, i) => <span key={i} className={`wn-tile ${prev && prev[i] !== c ? 'c' : ''}`}>{c}</span>)}</div>
);
export function LadderBoard({ p, ctx }: { p: LadderPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [chain, setChain] = useState([p.start]);
  const [over, setOver] = useState<'won' | 'lost' | null>(null);
  const hints = useRef(0), input = useRef<HTMLInputElement>(null);
  const n = p.start.length;
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, [over]);
  const finish = (won: boolean, ch: string[]) => {
    setOver(won ? 'won' : 'lost');
    const o = ladderOutcome(p, ctx.level, ch, won, hints.current, ctx.ms);
    if (won) o.msg = t('wnSteps', { n: ch.length - 1, p: p.par });
    if (won) wnSfx.ok(ctx.streak + 1); else wnSfx.soft();
    ctx.done(o);
  };
  const submit = (raw: string) => {
    if (!ctx.live) return;
    const w = raw.trim().toLowerCase();
    const err = ladderStep(ctx.kit, chain, w, n);
    if (err) { ctx.say(t(err === 'len' ? 'wnNeedLetters' : err === 'diff' ? 'wnOneLetter' : err === 'unknown' ? 'wnNotWord' : 'wnOnLadder', { n })); wnSfx.soft(); return; }
    const next = [...chain, w];
    setChain(next); ctx.say(''); wnSfx.note(next.length);
    if (input.current) input.current.value = '';
    if (w === p.goal) finish(true, next);
  };
  const undo = () => { if (ctx.live && chain.length > 1) { setChain(chain.slice(0, -1)); wnSfx.back(); ctx.say(''); } };
  const hint = () => {
    if (!ctx.live) return;
    const h = ladderHint(ctx.kit, chain, p.goal);
    if (!h) { ctx.say(t('wnNoRoute')); wnSfx.soft(); return; }
    hints.current++; submit(h);
  };
  useExpire(ctx, () => finish(false, chain));
  const shownChain = over === 'lost' ? p.route : chain;
  return (
    <div className="qz-card">
      <p className="small" style={{ textAlign: 'center' }}>{p.start.toUpperCase()} &gt; {p.goal.toUpperCase()} - {t('wnPar', { n: p.par })}</p>
      <div className="wn-ladder">
        {shownChain.map((w, i) => <Rung key={i} w={w} prev={shownChain[i - 1]} cls={i === 0 ? 'start' : ''} />)}
        {over === null && <input ref={input} className="wn-in" maxLength={n} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={t('wnNext')}
          onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit((e.target as HTMLInputElement).value); } else if (e.key === 'Backspace' && !(e.target as HTMLInputElement).value) undo(); else if (/^[a-z]$/i.test(e.key)) wnSfx.key(); }} />}
        {over !== 'lost' && over !== 'won' && <Rung w={p.goal} cls="goal" />}
        {over === 'won' && <Rung w={p.goal} cls="goal done" />}
      </div>
      {over === null && <div className="row">
        <PixelButton scale={1} onClick={hint}>{t('wnHint')}</PixelButton>
        <PixelButton scale={1} onClick={undo}>{t('wnUndo')}</PixelButton>
        <PixelButton scale={1} variant="red" onClick={() => finish(false, chain)}>{t('wnGiveUp')}</PixelButton>
      </div>}
    </div>
  );
}

/* ---------------- Letter Grid ---------------- */
export function GridBoard({ p, ctx }: { p: GridPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [path, setPath] = useState<number[]>([]), [typed, setTyped] = useState(''), [found, setFound] = useState<string[]>([]), [score, setScore] = useState(0);
  const [hints, setHints] = useState(0), [flash, setFlash] = useState(''), [last, setLast] = useState(''), [ended, setEnded] = useState(false), [line, setLine] = useState('');
  const drag = useRef(false), rects = useRef<DOMRect[]>([]), tiles = useRef<(HTMLDivElement | null)[]>([]), wrap = useRef<HTMLDivElement>(null), flashT = useRef(0);
  const shownPath = path.length ? path : typed ? gridTrace(p, typed) ?? [] : [];
  const word = shownPath.length ? shownPath.map(i => p.tiles[i]).join('') : typed;
  const say = (m: string) => { setFlash(m); clearTimeout(flashT.current); flashT.current = window.setTimeout(() => setFlash(''), 900); };
  const submitWord = (w: string) => {
    if (!w || !ctx.live) return;
    const v = gridJudge(p, found, w);
    if (v === 'short') { wnSfx.soft(); say(t('wnTooShort')); }
    else if (v === 'dup') { wnSfx.dup(); say(t('wnDupe')); }
    else if (v === 'ok') { const pts = gridPoints(w); setFound(f => [...f, w]); setScore(s => s + pts); setLast(w); wnSfx.found(w.length); say(`${w.toUpperCase()} +${pts}`); }
    else { wnSfx.soft(); say(t('wnNotListed')); }
  };
  const finish = () => {
    if (!ctx.live) return;
    setEnded(true); setPath([]); setTyped('');
    const o = gridOutcome(p, ctx.level, found, score);
    o.msg = `${t('wnWords', { n: found.length })}, ${score}/${p.total}`;
    if (o.ok) wnSfx.fan(); else wnSfx.soft();
    ctx.done(o);
  };
  useLayoutEffect(() => {
    const w = wrap.current;
    if (!w || shownPath.length < 2) { setLine(''); return; }
    const wr = w.getBoundingClientRect();
    setLine(shownPath.map(i => { const r = tiles.current[i]!.getBoundingClientRect(); return `${r.left - wr.left + r.width / 2},${r.top - wr.top + r.height / 2}`; }).join(' '));
  }, [shownPath.join(','), ended]);
  const hit = (x: number, y: number) => rects.current.findIndex(r => (x - (r.left + r.width / 2)) ** 2 + (y - (r.top + r.height / 2)) ** 2 < (r.width * .42) ** 2);
  const NB = (a: number, b: number) => { const s = p.size; return a !== b && Math.abs(((a / s) | 0) - ((b / s) | 0)) <= 1 && Math.abs((a % s) - (b % s)) <= 1; };
  useKeys(e => {
    if (!ctx.live || drag.current) return;
    const k = e.key.toLowerCase();
    if (/^[a-z]$/.test(k)) { e.preventDefault(); setTyped(x => x + k); wnSfx.key(); }
    else if (e.key === 'Backspace') { e.preventDefault(); setTyped(x => x.slice(0, -1)); }
    else if (e.key === 'Enter' && typed) {
      e.preventDefault();
      if (!gridTrace(p, typed)) { wnSfx.soft(); say(t('wnNoTrace')); } else submitWord(typed);
      setTyped('');
    }
  });
  useExpire(ctx, finish);
  const missed = ended ? p.common.filter(w => !found.includes(w)).sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, 60) : [];
  const longest = [...p.sol].sort((a, b) => b.length - a.length)[0];
  return (
    <div className="qz-card wn-gbox">
      <div className="wn-cw" aria-live="polite">{flash || word.toUpperCase() || ' '}</div>
      <div className="wn-gwrap" ref={wrap}
        onPointerDown={e => {
          if (!ctx.live) return;
          rects.current = tiles.current.map(x => x!.getBoundingClientRect());
          const i = hit(e.clientX, e.clientY); if (i < 0) return;
          e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = true; setTyped(''); setPath([i]); wnSfx.note(0);
        }}
        onPointerMove={e => {
          if (!drag.current) return;
          const i = hit(e.clientX, e.clientY); if (i < 0) return;
          setPath(pp => {
            if (i === pp[pp.length - 2]) { wnSfx.back(); return pp.slice(0, -1); }
            if (!pp.includes(i) && NB(pp[pp.length - 1], i)) { wnSfx.note(pp.length); return [...pp, i]; }
            return pp;
          });
        }}
        onPointerUp={() => { if (!drag.current) return; drag.current = false; submitWord(path.map(i => p.tiles[i]).join('')); setPath([]); }}
        onPointerCancel={() => { drag.current = false; setPath([]); }}>
        <div className="wn-grid" style={{ gridTemplateColumns: `repeat(${p.size}, minmax(0, 1fr))` }}>
          {p.tiles.map((c, i) => <div key={i} ref={el => { tiles.current[i] = el; }} className={`wn-gt ${shownPath.includes(i) ? 'on' : ''} ${shownPath[shownPath.length - 1] === i ? 'last' : ''}`}>{c === 'qu' ? 'Qu' : c}</div>)}
        </div>
        <svg aria-hidden="true">{line && <polyline points={line} fill="none" stroke="#ffd0b0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity=".6" />}</svg>
      </div>
      <p className="small">{found.length} / {p.common.length} - {score} / {p.total}</p>
      {ended && longest && <p className="small">{t('wnLongest', { w: longest.toUpperCase() })}</p>}
      <p className="small">{ended ? t('wnMissed') : t('wnFoundHere')}</p>
      <div className="wn-chips">
        {[...found].reverse().map(w => <span key={w} className={`wn-chip ${w === last ? 'new' : ''}`}>{w}</span>)}
        {missed.map(w => <span key={w} className="wn-chip miss">{w}</span>)}
      </div>
      {!ended && <div className="row">
        <PixelButton scale={1} disabled={hints >= 3} onClick={() => {
          const left = p.common.filter(w => !found.includes(w));
          if (!left.length) return;
          const w = left[Math.floor(Math.random() * left.length)];
          setHints(hints + 1); wnSfx.dup(); ctx.say(t('wnGridHint', { a: w.slice(0, 2).toUpperCase(), n: w.length }));
        }}>{t('wnHint')} {3 - hints}</PixelButton>
        <PixelButton scale={1} onClick={finish}>{t('wnFinish')}</PixelButton>
      </div>}
    </div>
  );
}

/* ---------------- Word Builder ---------------- */
export function BuilderBoard({ p, ctx }: { p: BuilderPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n(), k = p.letters.length;
  const [typed, setTyped] = useState(''), [found, setFound] = useState<string[]>([]), [score, setScore] = useState(0), [order, setOrder] = useState(p.letters);
  const [last, setLast] = useState(''), [flash, setFlash] = useState(''), [ended, setEnded] = useState(false);
  const flashT = useRef(0);
  const say = (m: string) => { setFlash(m); clearTimeout(flashT.current); flashT.current = window.setTimeout(() => setFlash(''), 900); };
  const submit = () => {
    if (!ctx.live || !typed) return;
    const v = builderJudge(p, found, typed);
    if (v === 'ok') {
      const pts = builderPoints(typed, k);
      setFound(f => [...f, typed]); setScore(x => x + pts); setLast(typed); wnSfx.found(typed.length);
      say(`${typed.toUpperCase()} +${pts}${new Set(typed).size === k ? ' ' + t('wnPangram') : ''}`);
    } else if (v === 'dup') { wnSfx.dup(); say(t('wnDupe')); }
    else { wnSfx.soft(); say(t(v === 'short' ? 'wnTooShort' : v === 'centre' ? 'wnNeedCentre' : v === 'letters' ? 'wnBadLetter' : 'wnNotListed')); }
    setTyped('');
  };
  const add = (c: string) => { if (ctx.live && typed.length < 16) { setTyped(x => x + c); wnSfx.key(); } };
  const finish = () => {
    if (!ctx.live) return;
    setEnded(true); setTyped('');
    const o = builderOutcome(p, found, score);
    o.msg = `${t('wnWords', { n: found.length })}, ${score}/${p.total}`;
    if (o.ok) wnSfx.fan(); else wnSfx.soft();
    ctx.done(o);
  };
  useKeys(e => {
    if (!ctx.live) return;
    const c = e.key.toLowerCase();
    if (/^[a-z]$/.test(c)) { e.preventDefault(); add(c); }
    else if (e.key === 'Backspace') { e.preventDefault(); setTyped(x => x.slice(0, -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === ' ') { e.preventDefault(); setOrder(o => mix(rngFrom(`${Date.now()}`), o)); }
  });
  useExpire(ctx, finish);
  const missed = ended ? p.common.filter(w => !found.includes(w)).sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, 60) : [];
  return (
    <div className="qz-card wn-gbox">
      <div className="wn-cw" aria-live="polite">{flash || typed.toUpperCase() || '\u00a0'}</div>
      <div className="wn-row" role="group" aria-label={t('wnBuild')}>
        {order.map(c => <button type="button" key={c} className={`wn-tile ${c === p.centre ? 'centre' : ''}`} aria-label={c === p.centre ? `${c}, ${t('wnCentre')}` : c} onClick={() => add(c)}>{c}</button>)}
      </div>
      <p className="small">{t('wnCentre')}: {p.centre.toUpperCase()} - {found.length} / {p.common.length} - {score} / {p.total}</p>
      {!ended && <div className="row">
        <PixelButton scale={1} onClick={() => { setTyped(x => x.slice(0, -1)); wnSfx.back(); }}>{t('wnDelete')}</PixelButton>
        <PixelButton scale={1} onClick={() => setOrder(o => mix(rngFrom(`${Date.now()}`), o))}>{t('wnShuffle')}</PixelButton>
        <PixelButton scale={1} onClick={submit}>{t('wnEnter')}</PixelButton>
      </div>}
      {ended && p.pangrams.length > 0 && <p className="small">{t('wnPangram')} {p.pangrams.slice(0, 3).map(w => w.toUpperCase()).join(', ')}</p>}
      <p className="small">{ended ? t('wnMissed') : t('wnFoundHere')}</p>
      <div className="wn-chips">
        {[...found].reverse().map(w => <span key={w} className={`wn-chip ${w === last ? 'new' : ''}`}>{w}</span>)}
        {missed.map(w => <span key={w} className="wn-chip miss">{w}</span>)}
      </div>
      {!ended && <div className="row"><PixelButton scale={1} variant="red" onClick={finish}>{t('wnFinish')}</PixelButton></div>}
    </div>
  );
}

/* ---------------- All anagrams ---------------- */
export function AllAnaBoard({ p, ctx }: { p: AllAnaPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [found, setFound] = useState<string[]>([]), [ended, setEnded] = useState(false), [order, setOrder] = useState(p.tiles), input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, [ended]);
  const finish = (f = found) => {
    if (!ctx.live) return;
    setEnded(true);
    const o = allAnaOutcome(p, f);
    if (o.ok) wnSfx.fan(); else wnSfx.soft();
    ctx.done(o);
  };
  const submit = (raw: string) => {
    if (!ctx.live) return;
    const w = raw.trim().toLowerCase();
    if (!w) return;
    if (found.includes(w)) { wnSfx.dup(); ctx.say(t('wnDupe')); }
    else if (p.words.includes(w)) {
      const f = [...found, w];
      setFound(f); ctx.say(''); wnSfx.found(w.length);
      if (f.length === p.words.length) finish(f);
    } else { wnSfx.soft(); ctx.say(t('wnNotListed')); }
    if (input.current) input.current.value = '';
  };
  useExpire(ctx, () => finish());
  return (
    <div className="qz-card">
      <div className="wn-row" aria-label={t('wnAllAnaAsk')}>{order.map((c, i) => <span key={i} className="wn-tile slot f">{c}</span>)}</div>
      <p className="small" style={{ textAlign: 'center' }}>{found.length} / {p.words.length}</p>
      {!ended && <div className="wn-ladder"><input ref={input} className="wn-in" maxLength={p.tiles.length} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={t('wnAllAnaAsk')}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit((e.target as HTMLInputElement).value); } else if (/^[a-z]$/i.test(e.key)) wnSfx.key(); }} /></div>}
      <div className="wn-chips" style={{ justifyContent: 'center' }}>
        {found.map(w => <span key={w} className="wn-chip new">{w}</span>)}
        {ended && p.words.filter(w => !found.includes(w)).map(w => <span key={w} className="wn-chip miss">{w}</span>)}
      </div>
      {!ended && <div className="row">
        <PixelButton scale={1} onClick={() => { setOrder(o => mix(rngFrom(`${Date.now()}`), o)); wnSfx.key(); }}>{t('wnShuffle')}</PixelButton>
        <PixelButton scale={1} variant="red" onClick={() => finish()}>{t('wnFinish')}</PixelButton>
      </div>}
    </div>
  );
}
