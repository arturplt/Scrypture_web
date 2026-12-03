import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { newWalker, stepWalker } from '../domain/wander';
import { frameClock, quantize, snap } from '../domain/snap';
import { DEPTH_DROP, penView, SIGN_FAR } from './penView';
import { ITEM_SPRITE, MAX_SPAWNED, SPAWN_MAX_MS, SPAWN_MIN_MS, SPAWN_TTL_MS, HOME_ITEMS, type BobrStage, type Emotion, type ItemId } from '../domain';
import { actions, useAppState } from '../data/hooks';
import { useT } from '../i18n/useT';
import { BobrView } from './BobrView';
import { Slot } from './Inventory';
import { useUi } from './useUi';
import { useLongPress } from './misc';

/** The Start Here sign stands on the ground and slides with it; it loops once the pen plus the sign's own width has gone by, so it leaves fully out of sight on one side and walks in from the other (no jump on screen). */
const SIGN_AT = 0.25;
/** Forward in the meadow he is drawn this much lower (of the card's height) and this much bigger at depth 1; the sign stands at SIGN_DEPTH. */
/** Forward in the meadow he grows in this many clean sizes per whole unit of scale (never in fractions, which make pixel art crawl). */
const DEPTH_STEPS = 16;
/** At the back of the meadow he is this big (a share of his full pen size) and at the front he is DEPTH_FAR + DEPTH_GROW as big. */
const DEPTH_FAR = 0.55, DEPTH_GROW = 0.95;
const SIGN_DEPTH = 0.64;   // (the sign's base is at 0.87 of the card's height: see app.css; his feet are at --g, 0.69, and go DEPTH_DROP further down)

/** One of Bóbr's choices: a sprite (`wide`: shown at 2x), its label, and what it does. */
export interface PenChoice { icon: string; label: string; onClick: () => void; wide?: boolean; text?: string; /** press and hold */ onHold?: () => void }

interface Spawned { id: number; itemId: ItemId; x: number; /** which layer of the meadow it lies on (0 the back, 1 the front, as Bóbr's own depth): he picks it up only on that layer */ depth: number }   // x: where it lies, in pen widths along the pen's endless ground

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Bóbr wanders (see domain/wander.ts) and items appear on the ground ahead of him every 8-15s, gone after 20s unless he reaches
 * them or they are tapped. The scenery follows `penView.pos`; the items slide with the ground, so they come closer as he walks.
 */
function usePen(root: React.RefObject<HTMLDivElement>, held: boolean, mood: Emotion, food: boolean) {
  const foodRef = useRef(food); foodRef.current = food;
  const moodRef = useRef(mood); moodRef.current = mood;   // (his mood sways what he does while he rests)
  const heldRef = useRef(held); heldRef.current = held;   // Bóbr stands still while he is being asked something, and while he sleeps
  const [items, setItems] = useState<Spawned[]>([]);
  const itemsRef = useRef<Spawned[]>([]); itemsRef.current = items;
  const els = useRef(new Map<number, HTMLElement>());
  const walker = useRef(newWalker());
  const counter = useRef(0);

  const collect = useCallback((it: Spawned) => {
    setItems(cur => cur.filter(i => i.id !== it.id));
    actions.collectItem(it.itemId);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const ttls = new Set<ReturnType<typeof setTimeout>>();
    const still = reducedMotion();
    const schedule = () => {
      timer = setTimeout(() => {
        const side = Math.random() < 0.7 ? walker.current.dir : -walker.current.dir, away = still ? 0.12 + Math.random() * 0.25 : 0.55 + Math.random() * 0.25;   // just past the edge of the pen, mostly the way he is heading
        const item: Spawned = { id: counter.current++, itemId: HOME_ITEMS[Math.floor(Math.random() * HOME_ITEMS.length)], x: walker.current.pos + side * away, depth: Math.round(Math.random() * 9) / 10 };
        setItems(cur => (cur.length >= MAX_SPAWNED ? cur : [...cur, item]));
        const ttl = setTimeout(() => { ttls.delete(ttl); setItems(cur => cur.filter(i => i.id !== item.id)); }, SPAWN_TTL_MS);
        ttls.add(ttl);
        schedule();
      }, SPAWN_MIN_MS + Math.random() * (SPAWN_MAX_MS - SPAWN_MIN_MS));
    };
    schedule();

    // What is measured is measured once and again only when something changes size (a layout read every frame is what made frames late): the card, the scene, the sign.
    const dims = { dirty: true, W: 300, H: 333, sceneW: 0, signHalf: 0, itemHalf: 0, sign: null as HTMLElement | null };
    const card0 = root.current?.closest('.pen-card') ?? null;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { dims.dirty = true; }) : null;
    if (card0) ro?.observe(card0); if (root.current) ro?.observe(root.current);
    const onResize = () => { dims.dirty = true; };
    addEventListener('resize', onResize);
    const ratio = () => (typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1);
    const tick = frameClock();
    let raf = 0, shown = '', lastPos = NaN, lastW = 0, lastN = -1, gLine: number | undefined;
    const frame = (now: number) => {
      const dt = tick(now);
      const el = root.current, w = walker.current, list = itemsRef.current;
      if (el) {
        const card = el.closest('.pen-card');
        if (!dims.sign || !dims.sign.isConnected) { dims.sign = card?.querySelector<HTMLElement>('.scene-mid .pen-sign') ?? el.querySelector<HTMLElement>('.pen-sign') ?? null; if (dims.sign) { ro?.observe(dims.sign); dims.dirty = true; } }
        if (dims.dirty) {
          dims.dirty = false;
          dims.W = card?.clientWidth || el.clientWidth || 300; dims.H = card?.clientHeight || dims.W * 1.11;
          dims.sceneW = card?.querySelector('.scene')?.getBoundingClientRect().width ?? 0; dims.signHalf = (dims.sign?.offsetWidth ?? 0) / 2; dims.itemHalf = 0;
        }
        const W = dims.W;
        if (heldRef.current && w.act !== 'idle') { w.act = 'idle'; w.t = 0.6; }   // (stops the wiggle too)
        if (!still && !penView.hold && !heldRef.current) {
          const got = stepWalker(w, dt, list.map(i => ({ x: i.x, depth: i.depth })), Math.random, moodRef.current, foodRef.current);
          if (got >= 0) collect(list[got]);
        }
        penView.pos = w.pos; penView.width = W; penView.items = list; penView.ground = gLine ?? -1;
        if (!penView.hold) {   // forward in the meadow: lower and bigger (he is drawn from his feet); in front of the Start Here sign once he is past where it stands
          const H = dims.H, z = quantize(DEPTH_FAR + w.depth * DEPTH_GROW, DEPTH_STEPS), r = ratio();
          if (gLine === undefined && card) gLine = parseFloat(getComputedStyle(card).getPropertyValue('--g')) || -1;   // (only the home pen has the ground line)
          penView.feet = gLine && gLine > 0 ? 1 - gLine - w.depth * DEPTH_DROP : -1;
          el.style.setProperty('--dy', `${snap(w.depth * DEPTH_DROP * H, r)}px`); el.style.setProperty('--zs', z.toFixed(4));
          const front = w.depth > SIGN_DEPTH;
          if (el.dataset.front !== String(front)) { el.dataset.front = String(front); const hit = el.querySelector<HTMLElement>('.pen-hit'); if (hit) hit.style.zIndex = front ? '2' : '0'; (card as HTMLElement | null)?.style.setProperty('--row-z', front ? '5' : '1'); }   // (past the sign, he is drawn over the sign's layer too)
        }
        const look = `${w.act} ${w.face}`;
        if (look !== shown) { shown = look; el.dataset.act = w.act; el.dataset.face = String(w.face); }
        // standing still: nothing on the ground has moved, so the sign and the items are not placed again
        const unmoved = (heldRef.current || penView.hold) && lastPos === w.pos && lastW === W && lastN === list.length;
        lastPos = w.pos; lastW = W; lastN = list.length;
        const sign = unmoved ? null : dims.sign;
        if (sign) {   // it lives in the scenery's own layer (between the grass strips, behind the nearest one), so the scenery's edges clip it: it wraps once it is wholly out of sight on one side, to come in from the other
          const half = dims.signHalf + 8, r = ratio();
          const span = (dims.sceneW || W) + half * 2, lo = -span / 2;   // (measured from the scene's middle, where the sign's box is centred)
          const x = lo + ((((SIGN_AT - w.pos) * W * SIGN_FAR - lo) % span) + span) % span;   // it slides with the ground it stands on (the grass strip at SIGN_FAR times Bóbr's own speed); the wrap is exactly one pen plus the sign's width, so it never jumps on screen
          sign.style.transform = `translate3d(${snap(x - dims.signHalf, r)}px, 0, 0)`;   // (whole device pixels, centred by hand: -50% of an odd width is half a pixel)
          penView.signX = x;
        }
        if (!unmoved && list.length) {
          const r = ratio();
          list.forEach(it => { const e = els.current.get(it.id); if (e) { if (!dims.itemHalf) dims.itemHalf = e.offsetWidth / 2; e.style.transform = `translate3d(${snap((it.x - w.pos) * W - dims.itemHalf, r)}px, 0, 0)`; } });
        }
        penView.drivenAt = now; penView.apply?.(now);   // (the scenery, from this very position)
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { clearTimeout(timer); ttls.forEach(clearTimeout); cancelAnimationFrame(raf); ro?.disconnect(); removeEventListener('resize', onResize); };
  }, [root, collect]);

  return { items, collect, els };
}

function PenChoiceButton({ side, c, open, lift }: { side: 'left' | 'right' | 'top' | 'rhythm'; c: PenChoice; open: boolean; /** how high Bóbr's head is (the top choice floats above it) */ lift: number }) {
  const held = useRef(false);
  const hold = useLongPress(c.onHold && (() => { held.current = true; c.onHold!(); }));
  return (
    <button type="button" className={`pen-choice ${side} ${c.wide ? 'wide' : ''} ${open ? '' : 'out'}`} data-icon={c.icon} style={side === 'top' || side === 'rhythm' ? ({ '--quiz-lift': lift } as React.CSSProperties) : undefined} disabled={!open} aria-label={c.label} title={c.label} {...hold}
      onClick={() => { if (held.current) { held.current = false; return; } c.onClick(); }}>
      <img className="pixel" src={`/assets/raw/${c.icon}.png`} alt="" />{c.text && <span className="pen-choice-text">{c.text}</span>}
    </button>
  );
}

export function BobrPen({ stage, emotion, onChat, chatLabel, onBobr, bobrLabel, bobrOn, onFly, onFlyHold, flyLabel, onSign, signLabel, choice }: { /** tapping Bóbr offers two things, one each side of him (first trade or play, then which game) */ choice?: { open: boolean; left: PenChoice; right: PenChoice; /** above him: the quiz, offered together with trade and games */ top?: PenChoice; /** above him, to the right of the quiz: the Rhythm drum */ rhythm?: PenChoice }; /** the Start Here sign on the ground */ onSign?: () => void; signLabel?: string; /** a paper plane in the corner: straight back into the flying world */ onFly?: (from: HTMLElement) => void; /** press and hold on the plane: pick a world instead */ onFlyHold?: () => void; flyLabel?: string; /** tapping Bóbr (opens / closes the trade) */ onBobr?: () => void; bobrLabel?: string; bobrOn?: boolean; stage: BobrStage; emotion: Emotion; /** a speech bubble over Bóbr that opens the chat */ onChat?: () => void; chatLabel?: string }) {
  const flyHeld = useRef(false);
  const flyHold = useLongPress(onFlyHold && (() => { flyHeld.current = true; onFlyHold(); }));
  const root = useRef<HTMLDivElement>(null);
  const t = useT(), inv = useAppState(s => s.inventory), hay = inv.hay ?? 0, berry = inv.berry ?? 0;   // (a hungry Bóbr who has come to the front shows what he could be fed)
  const { items, collect, els } = usePen(root, !!bobrOn || emotion === 'SLEEPY', emotion, hay > 0 || berry > 0);
  const { px } = useUi();
  const open = !!choice?.open;
  // the quiz scroll floats just above Bóbr's head: measured when the choices open (he has stopped by then; where he stands and how big he is depends on how far forward in the meadow he was)
  const [lift, setLift] = useState(60);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => {
      const img = root.current?.querySelector<HTMLElement>('.bobr-img'), pen = root.current;
      if (!img || !pen) return;
      const h = (pen.getBoundingClientRect().bottom - img.getBoundingClientRect().top) / px(1);
      if (h > 0 && Number.isFinite(h)) setLift(Math.round(h) + 2);
    }));
    return () => cancelAnimationFrame(id);
  }, [open, px]);
  const [signHost, setSignHost] = useState<Element | null>(null);   // the Start Here sign stands in the scenery's own layer, between the grass strips
  useEffect(() => { setSignHost(root.current?.closest('.pen-card')?.querySelector('.scene-mid') ?? null); }, []);
  const signBtn = onSign && <button type="button" className="pen-sign" aria-label={signLabel} title={signLabel} onClick={onSign}><img className="pixel" src="/assets/raw/starthere.png" width={px(90)} alt="" /></button>;
  const [mounted, setMounted] = useState(open);   // the choices stay on while they play their leaving animation
  useEffect(() => {
    if (open) { setMounted(true); return; }
    const id = setTimeout(() => setMounted(false), reducedMotion() ? 0 : 250);
    return () => clearTimeout(id);
  }, [open]);
  return (
    <div className="pen" ref={root} data-act="idle" data-face="1">
      {onBobr
        ? <div className="pen-hit" role="button" tabIndex={0} aria-label={bobrLabel} aria-pressed={bobrOn} onClick={onBobr} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onBobr(); } }}><BobrView stage={stage} emotion={emotion} /></div>
        : <BobrView stage={stage} emotion={emotion} />}
      {emotion === 'HUNGRY' && (hay > 0 || berry > 0) && (
        <div className="bobr-food">
          {hay > 0 && <Slot id="hay" n={hay} as="button" aria-label={t('feedAria')} title={t('feedAria')} onClick={() => actions.feedBobr()} />}
          {berry > 0 && <Slot id="berry" n={berry} as="button" aria-label={t('feedBerryAria')} title={t('feedBerryAria')} onClick={() => actions.feedBerry()} />}
        </div>
      )}
      {onSign && (signHost ? createPortal(signBtn, signHost) : signBtn)}
      {choice && mounted && ([['left', choice.left], ['right', choice.right], ...(choice.top ? [['top', choice.top] as const] : []), ...(choice.rhythm ? [['rhythm', choice.rhythm] as const] : [])] as const).map(([side, c]) => <PenChoiceButton key={side} side={side} c={c} open={open} lift={lift} />)}
      {onFly && <button type="button" className="pen-fly" aria-label={flyLabel} title={flyLabel} {...flyHold} onClick={e => { if (flyHeld.current) { flyHeld.current = false; return; } onFly(e.currentTarget); }}><img className="pixel" src="/assets/raw/airplane.png" width={px(36)} alt="" /></button>}
      {onChat && <button type="button" className="pen-chat" aria-label={chatLabel} title={chatLabel} onClick={onChat}><img className="pixel" src="/assets/raw/chat_bubble_blue.png" width={px(36)} alt="" /></button>}
      {items.map(it => {
        const btn = (
        <button key={it.id} ref={e => { if (e) els.current.set(it.id, e); else els.current.delete(it.id); }} className="spawn ground" aria-label={`Collect ${it.itemId}`}
          style={{ transform: 'translate3d(0, 0, 0)', ['--idepth' as string]: it.depth, ['--iz' as string]: quantize(0.65 + 0.75 * it.depth, 8) }} onClick={() => collect(it)}>
          <img className="pixel" src={`/assets/raw/${ITEM_SPRITE[it.itemId]}.png`} width={px(32)} height={px(32)} alt="" />
        </button>);
        return signHost ? createPortal(btn, signHost, String(it.id)) : btn;   // (things on the ground lie in the scenery's own layer, like the sign: over the grass strips, under the nearest)
      })}
    </div>
  );
}
