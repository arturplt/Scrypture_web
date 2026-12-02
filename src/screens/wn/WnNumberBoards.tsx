import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/useT';
import { PixelButton } from '../../ui/PixelButton';
import { wnSfx } from '../../audio/wnSounds';
import { rngFrom } from '../../quiz/rng';
import { closestReach, combine, genMaths, sprintGoal, sprintOutcome, estJudge, estOutcome, mathsOutcome, patternOutcome, targetOutcome, type EstPuzzle, type MathsPuzzle, type PatternPuzzle, type TargetPuzzle } from '../../quiz/wn/numbergames';
import type { BoardCtx } from './ctx';
import { NumberEntry } from './WnKeypad';

const useKeys = (h: (e: KeyboardEvent) => void) => {
  const ref = useRef(h); ref.current = h;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return; ref.current(e); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, []);
};
const useExpire = (ctx: BoardCtx, f: () => void) => { const ref = useRef(f); ref.current = f; useEffect(() => { if (ctx.expired && ctx.live) ref.current(); }, [ctx.expired, ctx.live]); };
const fmt = (n: number) => n.toLocaleString('en-GB');

/* ---------------- Speed Maths ---------------- */
export function MathsBoard({ p, ctx }: { p: MathsPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [v, setV] = useState(''), [st, setSt] = useState<'' | 'ok' | 'no'>('');
  const finish = (ok: boolean) => { setSt(ok ? 'ok' : 'no'); if (ok) wnSfx.ok(ctx.streak + 1); else wnSfx.bad(); ctx.done(mathsOutcome(p, ctx.level, ok, ctx.left, ctx.ms)); };
  useExpire(ctx, () => finish(false));
  return (
    <div className="qz-card">
      <div className="wn-big" aria-label={t('wnSolveIt')}>{p.q} = ?</div>
      <NumberEntry value={v} state={st} live={ctx.live} onChange={x => { setV(x); wnSfx.key(); if (+x === p.a) finish(true); }} onEnter={x => finish(+x === p.a)} />
    </div>
  );
}

/* ---------------- Number Patterns ---------------- */
export function PatternBoard({ p, ctx }: { p: PatternPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [v, setV] = useState(''), [st, setSt] = useState<'' | 'ok' | 'no'>(''), [shown, setShown] = useState(false);
  const finish = (ok: boolean) => { setSt(ok ? 'ok' : 'no'); setShown(true); if (ok) wnSfx.ok(ctx.streak + 1); else wnSfx.bad(); ctx.done(patternOutcome(p, ctx.level, ok, ctx.left, ctx.ms)); };
  useExpire(ctx, () => finish(false));
  return (
    <div className="qz-card">
      <div className="wn-seq" role="list" aria-label={t('wnWhatNext')}>
        {p.shown.map((n, i) => <span key={i} role="listitem" className="wn-cell">{n}</span>)}
        <span className="wn-cell q" role="listitem">{shown ? p.a : '?'}</span>
      </div>
      <NumberEntry value={v} state={st} live={ctx.live} onChange={x => { setV(x); wnSfx.key(); if (+x === p.a) finish(true); }} onEnter={x => finish(+x === p.a)} />
    </div>
  );
}

/* ---------------- Number Target ---------------- */
interface Tile { v: number; id: number; used: boolean; orig: boolean }
interface Step { a: Tile; b: Tile; op: string; r: Tile }
const OPS = ['+', '-', 'x', '/'];
export function TargetBoard({ p, ctx }: { p: TargetPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [tiles, setTiles] = useState<Tile[]>(() => p.nums.map((v, i) => ({ v, id: i, used: false, orig: true })));
  const [steps, setSteps] = useState<Step[]>([]), [sel, setSel] = useState<number | null>(null), [op, setOp] = useState<string | null>(null), [over, setOver] = useState(false);
  const live = tiles.filter(x => !x.used);
  const finish = (all = tiles) => {
    if (!ctx.live) return;
    const l = all.filter(x => !x.used);
    const best = l.reduce((b, x) => (Math.abs(x.v - p.target) < Math.abs(b - p.target) ? x.v : b), l[0].v);
    setOver(true); setSel(null); setOp(null);
    const reach = best === p.target ? undefined : closestReach(p.nums, p.target);
    const o = targetOutcome(p, ctx.level, best, ctx.left, ctx.ms, reach);
    if (o.ok) wnSfx.fan(); else if (o.pts) wnSfx.acc(.5); else wnSfx.soft();
    ctx.done(o);
  };
  const tap = (id: number) => {
    if (!ctx.live) return;
    if (sel == null || sel === id) { setSel(sel === id ? null : id); setOp(null); wnSfx.note(2); return; }
    if (!op) { setSel(id); wnSfx.note(2); return; }
    const a = tiles.find(x => x.id === sel)!, b = tiles.find(x => x.id === id)!, r = combine(a.v, b.v, op);
    if (r == null) { wnSfx.soft(); ctx.say(t(op === '/' ? 'wnNoDivide' : 'wnAboveZero')); setOp(null); return; }
    ctx.say('');
    const nt: Tile = { v: r, id: Math.max(...tiles.map(x => x.id)) + 1, used: false, orig: false };
    const next = [...tiles.map(x => (x === a || x === b ? { ...x, used: true } : x)), nt];
    setTiles(next); setSteps([...steps, { a, b, op, r: nt }]); setSel(nt.id); setOp(null);
    wnSfx.clack(Math.max(0, 1 - Math.abs(p.target - r) / p.target));
    if (r === p.target) finish(next);
  };
  const undo = () => {
    const s = steps[steps.length - 1];
    if (!s || !ctx.live) return;
    setTiles(tiles.filter(x => x.id !== s.r.id).map(x => (x.id === s.a.id || x.id === s.b.id ? { ...x, used: false } : x)));
    setSteps(steps.slice(0, -1)); setSel(null); setOp(null); wnSfx.back();
  };
  const reset = () => { if (!ctx.live) return; setTiles(p.nums.map((v, i) => ({ v, id: i, used: false, orig: true }))); setSteps([]); setSel(null); setOp(null); };
  const pickOp = (o: string) => { if (!ctx.live || sel == null) { wnSfx.soft(); return; } setOp(op === o ? null : o); wnSfx.key(); };
  useKeys(e => {
    if (!ctx.live) return;
    if (/^[1-9]$/.test(e.key) && live[+e.key - 1]) { e.preventDefault(); tap(live[+e.key - 1].id); }
    else if ('+-*x/'.includes(e.key) && e.key.length === 1) { e.preventDefault(); pickOp(e.key === '*' ? 'x' : e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    else if (e.key === 'Enter') { e.preventDefault(); finish(); }
  });
  useExpire(ctx, () => finish());
  return (
    <div className="qz-card">
      <div className="wn-tgt" aria-label={t('wnHitTarget')}><b>{p.target}</b></div>
      <div className="wn-nts">{live.map((x, i) => <button type="button" key={x.id} className={`wn-nt ${x.orig ? '' : 'new'} ${sel === x.id ? 'sel' : ''}`} aria-pressed={sel === x.id} disabled={over} onClick={() => tap(x.id)}>{x.v}<small className="small"> {i + 1}</small></button>)}</div>
      <div className="wn-ops" role="group">{OPS.map(o => <button type="button" key={o} className={`wn-op ${op === o ? 'sel' : ''}`} aria-pressed={op === o} disabled={over} onClick={() => pickOp(o)}>{o}</button>)}</div>
      <ul className="wn-steps">{steps.map((s, i) => <li key={i}>{s.a.v} {s.op} {s.b.v} = {s.r.v}</li>)}</ul>
      {!over && <div className="row">
        <PixelButton scale={1} onClick={undo}>{t('wnUndo')}</PixelButton>
        <PixelButton scale={1} onClick={reset}>{t('wnReset')}</PixelButton>
        <PixelButton scale={1} variant="red" onClick={() => finish()}>{t('wnSubmit')}</PixelButton>
      </div>}
    </div>
  );
}

/* ---------------- Estimation ---------------- */
export function EstimateBoard({ p, ctx }: { p: EstPuzzle; ctx: BoardCtx }) {
  const { t } = useI18n();
  const [v, setV] = useState(''), [st, setSt] = useState<'' | 'ok' | 'no'>(''), [flashing, setFlashing] = useState(p.kind === 'dots'), [guess, setGuess] = useState<number | null>(null), [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (p.kind !== 'dots') return; const id = setTimeout(() => { setFlashing(false); wnSfx.key(); }, p.flash! * 1000); return () => clearTimeout(id); }, [p]);
  const finish = (g: number | null) => {
    if (!ctx.live) return;
    const j = estJudge(p, ctx.level, g);
    setGuess(g); setOver(true); setSt(j.ok ? 'ok' : 'no'); setFlashing(false);
    wnSfx.acc(j.closeness);
    ctx.done(estOutcome(p, ctx.level, g, ctx.ms));
  };
  useExpire(ctx, () => finish(null));
  const live = ctx.live && !flashing;
  if (p.kind === 'line') {
    const M = p.max!, X = (n: number) => 20 + 260 * n / M;
    return (
      <div className="qz-card">
        <div ref={box} className="wn-est nl" role="img" aria-label={t('wnWhere', { n: fmt(p.ans) })}
          onPointerDown={e => { if (!ctx.live) return; const r = box.current!.getBoundingClientRect(), f = ((e.clientX - r.left) / r.width * 300 - 20) / 260; finish(Math.round(Math.max(0, Math.min(1, f)) * M)); }}>
          <svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMid meet" fontFamily="inherit">
            <line x1="20" x2="280" y1="60" y2="60" stroke="#fff" strokeWidth="3" /><line x1="20" x2="20" y1="46" y2="74" stroke="#fff" strokeWidth="3" /><line x1="280" x2="280" y1="46" y2="74" stroke="#fff" strokeWidth="3" />
            <text x="20" y="96" textAnchor="middle" fontSize="9" fill="#fff">0</text><text x="280" y="96" textAnchor="middle" fontSize="9" fill="#fff">{fmt(M)}</text>
            {guess != null && <g><line x1={X(guess)} x2={X(guess)} y1="30" y2="68" stroke="#e07a5f" strokeWidth="4" /><text x={X(guess)} y="22" textAnchor="middle" fontSize="8" fill="#e07a5f">{fmt(guess)}</text></g>}
            {over && <g><line x1={X(p.ans)} x2={X(p.ans)} y1="52" y2="90" stroke="#8fd17a" strokeWidth="4" /><text x={X(p.ans)} y="108" textAnchor="middle" fontSize="8" fill="#8fd17a">{fmt(p.ans)}</text></g>}
          </svg>
        </div>
        <p className="small" style={{ textAlign: 'center' }}>{t('wnTapLine', { n: fmt(p.ans) })}</p>
      </div>
    );
  }
  return (
    <div className="qz-card">
      {p.kind === 'dots'
        ? <div className="wn-est" role="img" aria-label={t('wnHowMany')}><svg viewBox="0 0 200 100">{(flashing || over) && p.dots!.map((d, i) => <circle key={i} cx={d[0]} cy={d[1]} r={d[2]} fill="#fff" />)}</svg></div>
        : <div className="wn-big">{p.q} ~ ?</div>}
      {p.kind === 'dots' && !flashing && !over && <p className="small" style={{ textAlign: 'center' }}>{t('wnTypeSeen')}</p>}
      <NumberEntry value={v} state={st} live={live} onChange={x => { setV(x); wnSfx.key(); }} onEnter={x => finish(+x)} />
    </div>
  );
}

/* ---------------- Maths sprint ---------------- */
/** One minute of sums, one after another. A wrong answer moves on to the next sum; the round pays at the end. */
export function SprintBoard({ ctx }: { ctx: BoardCtx }) {
  const { t } = useI18n();
  const [count, setCount] = useState({ right: 0, wrong: 0 }), [v, setV] = useState(''), [st, setSt] = useState<'' | 'ok' | 'no'>('');
  const [q, setQ] = useState(() => genMaths(ctx.level, rngFrom(`sprint${Date.now()}`)));
  const answer = (ok: boolean) => {
    const c = { right: count.right + (ok ? 1 : 0), wrong: count.wrong + (ok ? 0 : 1) };
    setCount(c); setSt(ok ? 'ok' : 'no'); if (ok) wnSfx.found(2); else wnSfx.bad();
    setTimeout(() => setSt(''), 160);
    setV(''); setQ(genMaths(ctx.level, rngFrom(`sprint${Date.now()}#${c.right + c.wrong}`)));
  };
  const finish = () => { if (!ctx.live) return; const o = sprintOutcome(ctx.level, count.right, count.wrong); if (o.ok) wnSfx.fan(); else wnSfx.soft(); ctx.done(o); };
  useExpire(ctx, finish);
  return (
    <div className="qz-card">
      <p className="small" style={{ textAlign: 'center' }}>{count.right} / {sprintGoal(ctx.level)}</p>
      <div className="wn-big" aria-label={t('wnSolveIt')}>{q.q} = ?</div>
      <NumberEntry value={v} state={st} live={ctx.live} onChange={x => { setV(x); wnSfx.key(); if (+x === q.a) answer(true); }} onEnter={x => answer(+x === q.a)} />
    </div>
  );
}
