import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { bobrFrame, bobrSize, frameAt, type BobrAge } from './bobrModel';
import { createPortal } from 'react-dom';
import { FIELD_H, FIELD_W } from '../domain';
import { penView } from './penView';

const FADE_MS = 300;
const reduced = () => document.documentElement.dataset.motion === 'reduce' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

export interface Geo { left: number; width: number; height: number }   // the field inside the game layer (px)
/** Where Bóbr stands in a game: his feet in CSS pixels inside the field. */
export type Spot = (g: Geo, nh: number) => { x: number; y: number };

/**
 * A game played in Bóbr's pen. The pen's scenery (with its leaves and pollen) carries on behind the play, the pen's other contents go, Bóbr's
 * sprite runs to the spot he has in the game, and then the game fades in over him and starts. `fill`: the game takes the whole card instead of
 * a field of the rock game's proportions (text and buttons need the room). `card` is the pen card.
 */
export function PenHost({ card, spot, fill, still = false, onClose, children }: { card: HTMLElement; spot: Spot; fill?: boolean; /** the scenery behind it does not move (penView.holdStill) */ still?: boolean; onClose: () => void; children: (p: { hold: boolean; exit: () => void; geo: Geo }) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState(true);
  const [geo, setGeo] = useState<Geo | null>(null);
  const clone = useRef<HTMLCanvasElement | null>(null);
  const spotRef = useRef(spot);
  /** the pen's ground goes where he stands in the game */
  const ground = (g: Geo, high: number) => {
    const sprite = card.querySelector<HTMLCanvasElement>('canvas.bobr-img');
    penView.holdFeet = high - g.height + spotRef.current(g, sprite?.height ?? bobrSize('adult').height).y;
  };
  useLayoutEffect(() => { penView.hold = true; penView.holdStill = still; return () => { penView.hold = penView.holdStill = false; penView.holdFeet = -1; }; }, [still]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const er = el.getBoundingClientRect();
    const Wf = fill ? er.width : Math.min(er.width, er.height * (FIELD_W / FIELD_H)), Hf = fill ? er.height : Wf * (FIELD_H / FIELD_W);
    const g: Geo = { left: (er.width - Wf) / 2, width: Wf, height: Hf };
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    setGeo(g);
    ground(g, er.height);

    const sprite = card.querySelector<HTMLCanvasElement>('canvas.bobr-img');
    const face = Number(card.querySelector<HTMLElement>('.pen')?.dataset.face ?? 1) || 1;
    card.classList.add('pen-playing');   // the pen's own contents (Bóbr, items, buttons) go; the sprite flown below stands in for him
    const cleanup = () => { timers.forEach(clearTimeout); clone.current?.remove(); clone.current = null; card.classList.remove('pen-playing'); };
    const age = sprite?.dataset.age as BobrAge | undefined;
    if (reduced() || !sprite || !age) { setHold(false); return cleanup; }

    // Use the same native canvas for the entire journey.
    const nw = sprite.width, nh = sprite.height, sr = sprite.getBoundingClientRect();
    const at = spotRef.current(g, nh);
    const from = { x: sr.left + sr.width / 2, y: sr.bottom };
    const to = { x: er.left + g.left + at.x, y: er.top + (er.height - Hf) + at.y };
    const img = document.createElement('canvas');
    img.width = sprite.width; img.height = sprite.height;
    const g2 = img.getContext('2d');
    g2?.drawImage(sprite, 0, 0);
    img.style.filter = getComputedStyle(sprite).filter;
    img.className = 'pen-game-bobr'; img.setAttribute('aria-hidden', 'true');
    img.style.width = `${nw}px`; img.style.height = `${nh}px`; img.style.transformOrigin = '50% 100%';
    const put = (x: number, y: number, direction: number) => { img.style.transform = `translate(${Math.round(x - nw / 2)}px, ${Math.round(y - nh)}px) scaleX(${direction})`; };
    put(from.x, from.y, face);
    document.body.appendChild(img);
    clone.current = img;
    let step = -1;

    // Run facing the direction of travel, then flip without stretching the artwork.
    const dist = Math.hypot(to.x - from.x, to.y - from.y), RUN = Math.min(1700, Math.max(900, 600 + dist * 1.6)), TURN = 180, dir = to.x < from.x - 2 ? -1 : 1;
    const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);   // eases in and out
    let raf = 0, t0 = 0;
    const frame = (now: number) => {
      if (!t0) t0 = now + 80;   // a breath before he sets off
      const el = now - t0;
      if (el < 0) { raf = requestAnimationFrame(frame); return; }
      if (el < RUN) {
        const f = frameAt('walk', el);
        if (f !== step) { step = f; g2?.clearRect(0, 0, nw, nh); g2?.drawImage(bobrFrame(age, 'walk', f), 0, 0); }
        const u = el / RUN, e = ease(u);
        const x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e;
        put(x, y, dir);
      } else if (el < RUN + TURN) {
        const u = (el - RUN) / TURN;
        put(to.x, to.y, u < 0.5 ? dir : 1);   // turns round on the spot
      } else {
        put(to.x, to.y, 1);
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
      const g: Geo = { left: (r.width - width) / 2, width, height };
      setGeo(g);
      ground(g, r.height);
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
