import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { RigStage } from '../domain/rig/rig';
import { penCanvas } from './penBobr';
import { frameAt, SPRITE_SCALE } from './rigSprites';
import { createPortal } from 'react-dom';
import { FIELD_H, FIELD_W } from '../domain';
import { penView } from './penView';

const FADE_MS = 300;
const reduced = () => document.documentElement.dataset.motion === 'reduce' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

export interface Geo { left: number; width: number; height: number }   // the field inside the game layer (px)
/** Where Bóbr stands in a game: his feet (px inside the field) and the size of one sprite pixel (px). */
export type Spot = (g: Geo, nh: number) => { x: number; y: number; s: number };

/**
 * A game played in Bóbr's pen. The pen's scenery (with its leaves and pollen) carries on behind the play, the pen's other contents go, Bóbr's
 * sprite runs to the spot he has in the game, and then the game fades in over him and starts. `fill`: the game takes the whole card instead of
 * a field of the rock game's proportions (text and buttons need the room). `card` is the pen card.
 */
export function PenHost({ card, spot, fill, onClose, children }: { card: HTMLElement; spot: Spot; fill?: boolean; onClose: () => void; children: (p: { hold: boolean; exit: () => void; geo: Geo }) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState(true);
  const [geo, setGeo] = useState<Geo | null>(null);
  const clone = useRef<HTMLCanvasElement | null>(null);
  const spotRef = useRef(spot);
  useLayoutEffect(() => { penView.hold = true; return () => { penView.hold = false; }; }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const er = el.getBoundingClientRect();
    const Wf = fill ? er.width : Math.min(er.width, er.height * (FIELD_W / FIELD_H)), Hf = fill ? er.height : Wf * (FIELD_H / FIELD_W);
    const g: Geo = { left: (er.width - Wf) / 2, width: Wf, height: Hf };
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    setGeo(g);

    const sprite = card.querySelector<HTMLCanvasElement>('canvas.bobr-img');
    const face = Number(card.querySelector<HTMLElement>('.pen')?.dataset.face ?? 1) || 1;
    card.classList.add('pen-playing');   // the pen's own contents (Bóbr, items, buttons) go; the sprite flown below stands in for him
    const cleanup = () => { timers.forEach(clearTimeout); clone.current?.remove(); clone.current = null; card.classList.remove('pen-playing'); };
    const rig = sprite?.dataset.rig as RigStage | undefined;
    if (reduced() || !sprite || !rig) { setHold(false); return cleanup; }

    // where his feet are now and where the game puts them; his size follows the way the meadow recedes: smaller towards the horizon, bigger towards the bottom edge
    const nw = sprite.width * SPRITE_SCALE[rig], nh = sprite.height * SPRITE_SCALE[rig], sr = sprite.getBoundingClientRect();
    const at = spotRef.current(g, nh);
    const from = { x: sr.left + sr.width / 2, y: sr.bottom, s: sr.width / nw };
    const to = { x: er.left + g.left + at.x, y: er.top + (er.height - Hf) + at.y, s: at.s };
    const img = document.createElement('canvas');
    img.width = sprite.width; img.height = sprite.height;
    img.getContext('2d')?.drawImage(sprite, 0, 0);
    img.style.filter = getComputedStyle(sprite).filter;
    img.className = 'pen-game-bobr'; img.setAttribute('aria-hidden', 'true');
    img.style.width = `${nw}px`; img.style.height = `${nh}px`; img.style.transformOrigin = '50% 100%';
    const put = (x: number, y: number, sx: number, sy: number, rot: number) => { img.style.transform = `translate(${x - nw / 2}px, ${y - nh}px) rotate(${rot}deg) scale(${sx}, ${sy})`; };
    put(from.x, from.y, face * from.s, from.s, 0);
    document.body.appendChild(img);
    clone.current = img;
    let walk: Awaited<ReturnType<typeof penCanvas>> | undefined;
    void penCanvas(rig, img).then(paint => { walk = paint; }).catch(() => {}); // keep the initial pose on failure

    // he runs there (wiggling as he does, facing the way he goes), then turns to face the game
    const dist = Math.hypot(to.x - from.x, to.y - from.y), RUN = Math.min(1700, Math.max(900, 600 + dist * 1.6)), TURN = 180, dir = to.x < from.x - 2 ? -1 : 1;
    const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);   // eases in and out
    let raf = 0, t0 = 0;
    const frame = (now: number) => {
      if (!t0) t0 = now + 80;   // a breath before he sets off
      const el = now - t0;
      if (el < 0) { raf = requestAnimationFrame(frame); return; }
      if (el < RUN) {
        walk?.('walk', frameAt('walk', el), dir, penView.light);
        const u = el / RUN, e = ease(u);
        const x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e;
        const sc = from.s + (to.s - from.s) * e;   // the size follows how far down he is (the same law as on the way: bigger the nearer the bottom)
        put(x, y, dir * sc, sc, Math.sin(el / 1000 * Math.PI * 2 * 3.2) * 3.5 * Math.sin(Math.PI * u));
      } else if (el < RUN + TURN) {
        const u = (el - RUN) / TURN;
        put(to.x, to.y, to.s * (dir + (1 - dir) * u), to.s, 0);   // turns round on the spot
      } else {
        put(to.x, to.y, to.s, to.s, 0);
        setHold(false);   // the game fades in over him and starts
        later(() => { img.remove(); clone.current = null; }, 450);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    later(() => { setHold(false); img.remove(); clone.current = null; }, 80 + RUN + TURN + 1500);   // (a page that is not being drawn runs no frames: the game must still start)
    return () => { cancelAnimationFrame(raf); cleanup(); };
  }, [card, fill]);

  useLayoutEffect(() => {   // the card changes size when the browser goes full screen (or the phone is turned): the field follows
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const width = fill ? r.width : Math.min(r.width, r.height * (FIELD_W / FIELD_H)), height = fill ? r.height : width * (FIELD_H / FIELD_W);
      setGeo({ left: (r.width - width) / 2, width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill]);

  const exit = () => {   // the game fades, then the pen is Bóbr's again
    const el = box.current;
    if (reduced() || !el) { onClose(); return; }
    el.style.transition = `opacity ${FADE_MS}ms ease-out`; el.style.opacity = '0';
    window.setTimeout(onClose, FADE_MS);
  };

  return createPortal(
    <div className="pen-game" ref={box}>
      {geo && <div className="pen-game-field" style={{ left: geo.left, width: geo.width, height: geo.height }}>{children({ hold, exit, geo })}</div>}
    </div>,
    card,
  );
}
