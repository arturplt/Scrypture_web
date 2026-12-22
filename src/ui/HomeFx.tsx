import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { prefersReducedMotion } from './CompleteFx';
import { penView } from './penView';

/** How long the XP stars take to fly from Bóbr to the level bar (the bar fills when they land), ms. */
export const XP_FLY_MS = 750;
const STAGGER_MS = 45;

/** The XP the Home level bar last showed, kept while the app is open: coming back to Home with more makes the stars fly. */
let seenXp: number | null = null;

/**
 * The XP the level bar should show right now, and the flight of stars that brings it up to `xp`: when XP grew since Home last
 * showed it (a task done on another screen, a game won in the pen), stars fly from `from` to the bar and the bar fills as they
 * land. `paused` (a game covering the pen) holds the flight until it is gone.
 */
export function useXpRush(xp: number, paused: boolean) {
  const [shown, setShown] = useState(() => (seenXp != null && seenXp < xp ? seenXp : xp));
  const [rush, setRush] = useState<{ gain: number; key: number } | null>(null);
  useEffect(() => {
    if (xp <= shown) { if (xp < shown) setShown(xp); seenXp = xp; return; }   // (an undo takes XP back: no stars for that)
    if (paused || rush) return;
    if (prefersReducedMotion()) { setShown(xp); seenXp = xp; return; }
    setRush({ gain: xp - shown, key: Date.now() });
  }, [xp, shown, paused, rush]);
  useEffect(() => {
    if (!rush) return;
    const land = setTimeout(() => { setShown(s => s + rush.gain); seenXp = (seenXp ?? 0) + rush.gain; }, XP_FLY_MS + STAGGER_MS * 4);
    const done = setTimeout(() => setRush(null), XP_FLY_MS + STAGGER_MS * starCount(rush.gain) + 200);
    return () => { clearTimeout(land); clearTimeout(done); };
  }, [rush]);
  useEffect(() => () => { seenXp = Math.max(seenXp ?? 0, shown); }, [shown]);
  return { shown, rush };
}

const starCount = (gain: number) => Math.max(3, Math.min(14, Math.ceil(gain / 4)));

/** The stars themselves: four-point pixel stars on an arc from `from` (Bóbr's pen) to `to` (the level bar), drawn over everything. */
export function XpStars({ gain, from, to }: { gain: number; from: HTMLElement | null; to: HTMLElement | null }) {
  const [pts, setPts] = useState<CSSProperties[]>([]);
  useLayoutEffect(() => {
    if (!from || !to) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const sx = a.left + a.width / 2, sy = a.top + a.height * 0.55;
    const n = starCount(gain);
    setPts(Array.from({ length: n }, (_, i) => {
      const k = n > 1 ? i / (n - 1) : 0.5;
      const ex = b.left + b.width * (0.15 + 0.7 * k), ey = b.top + b.height / 2;
      const spread = (k - 0.5) * a.width * 0.5;
      const mx = (sx + ex) / 2 + spread, my = Math.min(sy, ey) - 30 - (i % 3) * 12;   // up and over, fanning out a little
      return { '--sx': `${Math.round(sx)}px`, '--sy': `${Math.round(sy)}px`, '--mx': `${Math.round(mx)}px`, '--my': `${Math.round(my)}px`, '--ex': `${Math.round(ex)}px`, '--ey': `${Math.round(ey)}px`, '--d': `${i * STAGGER_MS}ms`, '--t': `${XP_FLY_MS}ms` } as CSSProperties;
    }));
  }, [gain, from, to]);
  return createPortal(<>{pts.map((s, i) => <i key={i} className="xp-star" style={s} aria-hidden />)}</>, document.body);
}

/** What a bubble is about: it picks the frame (colour and border style, see `.bobr-say[data-kind]` in app.css). */
export type SayKind = 'say' | 'xp' | 'stage' | 'nudge' | 'event' | 'task' | 'habit' | 'joke' | 'quote' | 'fact' | 'fallacy' | 'tip';

/**
 * Bóbr's speech bubble over the pen: a short line every half minute; tapping it opens the chat. It stands directly above Bóbr, following him as he
 * walks about the pen, and its frame says what kind of thing it is: a joke, a fact, an appointment, a task, a habit ...
 */
export function BobrBubble({ text, onClick, label, live, kind = 'say', onDismiss }: { text: string; onClick: () => void; label: string; live?: boolean; kind?: SayKind; /** swiped sideways: send it away */ onDismiss?: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number; done: boolean } | null>(null), swiped = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current, card = el?.closest<HTMLElement>('.pen-card');
    if (!el || !card) return;
    // placed over him once he has stopped (he stands still while he talks, see BobrPen `talking`), and again if the window changes size: the bubble itself never moves about
    let raf = 0;
    /** Bóbr behind Arthur (ui/arthurLayer.ts): the ground may slide under him while he talks, so the bubble goes with him */
    const follow = (layer: HTMLElement) => {
      const op = (el.offsetParent ?? card) as HTMLElement, c = op.getBoundingClientRect(), r = layer.getBoundingClientRect();
      const left = r.left - c.left - op.clientLeft, foot = c.bottom - (op.offsetHeight - op.clientHeight - op.clientTop) - r.top, half = el.offsetWidth / 2 + 4, W = op.clientWidth;
      let was = '';
      const frame = () => {
        const a = penView.actors;
        if (!a?.live) { place(); return; }
        const h = a.head(), x = Math.round(Math.max(half, Math.min(W - half, left + h.x))), y = Math.round(foot - h.y + 8);
        if (was !== `${x} ${y}`) { was = `${x} ${y}`; el.style.left = `${x}px`; el.style.top = 'auto'; el.style.bottom = `${y}px`; }
        raf = requestAnimationFrame(frame);
      };
      frame();
    };
    const place = () => {
      cancelAnimationFrame(raf);
      const layer = penView.actors?.live && card.querySelector<HTMLElement>('.arthur-layer');
      if (layer) { follow(layer); return; }
      const img = card.querySelector<HTMLElement>('.bobr-img'); if (!img) return;
      const c = (el.offsetParent ?? card).getBoundingClientRect(), r = img.getBoundingClientRect();
      const op = (el.offsetParent ?? card) as HTMLElement, bl = op.clientLeft, bb = op.offsetHeight - op.clientHeight - op.clientTop;   // (left and bottom are measured from the padding box: inside the frame's border)
      const head = r.top + r.height * 0.1, half = el.offsetWidth / 2, margin = 4;
      const x = Math.max(half + margin, Math.min(op.clientWidth - half - margin, r.left + r.width / 2 - c.left - bl));
      el.style.left = `${x}px`; el.style.top = 'auto'; el.style.bottom = `${Math.round(c.bottom - bb - head + 8)}px`;   // (its tail, 8 px under it, points at his head)
    };
    place();
    const later = window.setTimeout(place, 250);   // (once he has settled: he may have been mid-step when it opened)
    window.addEventListener('resize', place);
    // the pen itself changes size without the window doing so: full screen, and back
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null, company = card.querySelector('.arthur-layer');
    ro?.observe(card); if (company) ro?.observe(company);
    return () => { ro?.disconnect(); clearTimeout(later); cancelAnimationFrame(raf); window.removeEventListener('resize', place); };
  }, [text, kind]);
  return <button ref={ref} type="button" className={live ? 'bobr-say bobr-say-live' : 'bobr-say'} data-kind={kind} role="status" aria-label={`${label}: ${text}`}
    style={onDismiss ? { touchAction: 'none' } : undefined}
    onPointerDown={onDismiss ? e => { swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }; swiped.current = false; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.style.transition = 'none'; } : undefined}
    onPointerMove={onDismiss ? e => {   // (it follows a finger sliding to the right)
      const w = swipe.current, el = ref.current; if (!w || !el || e.pointerId !== w.id) return;
      const dx = Math.max(0, e.clientX - w.x);
      if (dx > 8) swiped.current = true;
      el.style.translate = `${dx}px 0`; el.style.opacity = String(Math.max(0.25, 1 - dx / 220));
    } : undefined}
    onPointerUp={onDismiss ? e => {   // (far enough: it slides off to the right and goes; not far: it slides back)
      const w = swipe.current, el = ref.current; swipe.current = null;
      if (!w || !el || e.pointerId !== w.id) return;
      const dx = e.clientX - w.x;
      el.style.transition = 'translate .2s ease-out, opacity .2s ease-out';
      if (dx > 56) { el.style.translate = '320px 0'; el.style.opacity = '0'; window.setTimeout(onDismiss, 200); }
      else { el.style.translate = ''; el.style.opacity = ''; }
    } : undefined}
    onPointerCancel={onDismiss ? () => { swipe.current = null; const el = ref.current; if (el) { el.style.transition = 'translate .2s, opacity .2s'; el.style.translate = ''; el.style.opacity = ''; } } : undefined}
    onClick={e => { if (swiped.current) { swiped.current = false; e.preventDefault(); return; } onClick(); }}><span>{text}</span></button>;
}
