import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLongPress } from './misc';
import { useUi } from './useUi';

/** One of Bóbr's choices, shown as an icon on his disc: a sprite in /assets/raw, its name (for screen readers and the tooltip: the disc shows only icons), and what it does. `from`: the icon that was tapped (a screen that animates out of it can use it). `onHold`: press and hold. */
export interface PenChoice { icon: string; label: string; onClick: (from: HTMLElement) => void; onHold?: () => void; /** stands in the middle of the disc, not on its rim */ center?: boolean }


/** The natural size of each sprite the disc shows (width, height), in sprite pixels: the icons are drawn at whole multiples of it, never stretched to a box. */
const SPRITE_SIZE: Record<string, readonly [number, number]> = {
  quiz: [116, 146], rhythm: [106, 102], joystick: [90, 93], trade: [73, 67], airplane: [109, 99], stone: [64, 64], arcade: [82, 75], timetrial: [92, 87], maluch: [69, 60],
  binoculars: [64, 64], chat_bubble_blue: [18, 18], arrow_stone_left: [16, 16],
  symbol_play: [16, 16], thropy: [78, 78], symbol_reset: [32, 32], symbol_eye: [16, 16], symbol_hand: [36, 36], pencil_yellow: [16, 16], body_active: [32, 16],
};
/** How big an icon is drawn: the sprite's own size (1x, times the interface scale `ui`); the small ones (the chat bubble, the back arrow) twice that; the quiz scroll, which is a big sprite, and every big one on a compact screen, half (but not the trade stall: at half size the little beaver in it cannot be made out). */
function iconSize(icon: string, ui: number, compact: boolean): [number, number] {
  const [w, h] = SPRITE_SIZE[icon] ?? [32, 32];
  const k = w <= 24 || icon === 'calendar' || icon === 'body_active' ? 2 * ui : (compact && icon !== 'trade') || icon === 'quiz' ? ui / 2 : ui;
  return [Math.round(w * k), Math.round(h * k)];
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function DiscIcon({ c, w, h, style, out }: { c: PenChoice; w: number; h: number; style: React.CSSProperties; out: boolean }) {
  const held = useRef(false);
  const hold = useLongPress(c.onHold && (() => { held.current = true; c.onHold!(); }));
  return (
    <button type="button" className={`disc-item ${out ? 'out' : ''}`} style={style} disabled={out} aria-label={c.label} title={c.label} {...hold}
      onClick={e => { e.stopPropagation(); if (held.current) { held.current = false; return; } c.onClick(e.currentTarget); }}>
      <img className="pixel" src={`/assets/raw/${c.icon}.png`} width={w} height={h} alt="" draggable={false} />
    </button>
  );
}

/**
 * Bóbr's choices: when he is tapped the choices pop up round him as icons only, on a ring lying on the ground at a slant under him. Tap anywhere else to close it. The icons are spread evenly round the rim, so more can be added; the front of it, where Arthur stands, stays free (an icon there is lost against him).
 * It lies over the whole pen card (it is put there through a portal) and is centred in the middle of the pen.
 */
export function PenDisc({ open, items, onClose, pen }: { open: boolean; items: PenChoice[]; onClose: () => void; /** the pen (Bóbr's own box) */ pen: React.RefObject<HTMLElement> }) {
  const { px, layout } = useUi();
  const [mounted, setMounted] = useState(open);   // (it stays on while it plays its leaving animation)
  useEffect(() => {
    if (open) { setMounted(true); return; }
    const id = setTimeout(() => setMounted(false), reducedMotion() ? 0 : 250);
    return () => clearTimeout(id);
  }, [open]);
  const [card, setCard] = useState<Element | null>(null);
  useEffect(() => { setCard(pen.current?.closest('.pen-card') ?? null); }, [pen]);
  const layer = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<{ cx: number; cy: number; w: number; h: number } | null>(null);
  useEffect(() => {   // where he stands (his feet) and how big the card is: he is still settling when the disc opens, so it is read a few times a second while it is up
    if (!mounted) { setGeo(null); return; }
    const measure = () => {
      const L = layer.current, img = pen.current?.querySelector('.bobr-img');
      if (!L || !img) return;
      const l = L.getBoundingClientRect(), r = img.getBoundingClientRect();
      const g = { cx: Math.round(r.left + r.width / 2 - l.left), cy: Math.round(r.bottom - l.top), w: Math.round(l.width), h: Math.round(l.height) };
      setGeo(p => (p && p.cx === g.cx && p.cy === g.cy && p.w === g.w && p.h === g.h ? p : g));
    };
    measure();
    const id = setInterval(measure, 120);
    return () => clearInterval(id);
  }, [mounted, pen, card]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, onClose]);
  useEffect(() => {   // (while the disc is up, Bóbr's row stands above its floor)
    if (!mounted || !card) return;
    card.setAttribute('data-disc', '');
    return () => card.removeAttribute('data-disc');
  }, [mounted, card]);
  if (!mounted || !card) return null;
  // the disc is a circle laid down at a slant: seen from the front its height is about 0.41 of its width; it is kept inside the card, with room for the icons standing on it
  const mid = items.find(c => c.center), rim = items.filter(c => !c.center);
  const n = rim.length, W = geo?.w ?? 0, H = geo?.h ?? 0;
  const dims = rim.map(c => iconSize(c.icon, px(1), layout === 'compact')), midDim = mid ? iconSize(mid.icon, px(1), layout === 'compact') : null;
  const maxW = Math.max(...dims.map(d => d[0])), maxH = Math.max(...dims.map(d => d[1]));
  const rx = Math.min(W * 0.36, W / 2 - maxW / 2 - 6), ry = rx * 0.41;
  const cx = geo ? Math.min(Math.max(W / 2, rx + maxW / 2), W - rx - maxW / 2) : 0, cy = geo ? Math.min(Math.max(H / 2 + ry * 0.5, ry + maxH), H - ry - maxH * 0.3) : 0;   // (the ring is centred in the middle of the pen, not under his feet)
  return <>
    {createPortal(   /* the floor: a faint veil over the scenery, under Bóbr (the card puts his row above it while the choices are up) */
      <div className={`disc-floor ${open ? '' : 'out'}`} aria-hidden />, card)}
    {createPortal(   /* the icons, over everything; a tap anywhere else closes the disc */
      <div className={`disc-layer ${open ? '' : 'out'}`} ref={layer} onClick={onClose}>
        {geo && mid && midDim && <DiscIcon key={`mid-${mid.icon}`} c={mid} w={midDim[0]} h={midDim[1]} out={!open} style={{ left: cx, top: cy, ['--ox' as string]: '0px', ['--oy' as string]: '0px', animationDelay: '0ms' }} />}
        {geo && rim.map((c, i) => {
          const a = -Math.PI / 2 + ((i + (n % 2 ? 0 : .5)) * 2 * Math.PI) / n, ox = Math.cos(a) * rx, oy = Math.sin(a) * ry;
          return <DiscIcon key={c.icon + i} c={c} w={dims[i][0]} h={dims[i][1]} out={!open} style={{ left: cx + ox, top: cy + oy, ['--ox' as string]: `${ox}px`, ['--oy' as string]: `${oy}px`, animationDelay: `${i * 60}ms` }} />;
        })}
      </div>, card)}
  </>;
}
