import { ArthurMoves } from './ArthurMoves';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEPTH_SPEED, newWalker, PICK_DEPTH, REACH, stepWalker, WALK_SPEED } from '../domain/wander';
import { frameClock, quantize, snap } from '../domain/snap';
import { DEPTH_DROP, penView, SIGN_FAR } from './penView';
import { DOUBLE_TAP, secondFinger, steerOf } from './penLook';
import { playEffect } from '../audio/effects';
import { buzz } from '../audio/haptics';
import { ITEM_SPRITE, MAX_SPAWNED, SPAWN_MAX_MS, SPAWN_MIN_MS, SPAWN_TTL_MS, HOME_ITEMS, type BobrStage, type Emotion, type ItemId } from '../domain';
import { actions, store, useAppState } from '../data/hooks';
import { meadowBack } from '../domain/penMeadow';
import { CHUNK } from '../domain/penWorld';
import { greenAt } from '../domain/valley';
import { ArthurWardrobe } from './ArthurWardrobe';
import { mountArthur, type ArthurLayer } from './arthurLayer';
import { rigStageOf } from './rigSprites';
import { useT } from '../i18n/useT';
import { BobrView } from './BobrView';
import { Slot } from './Inventory';
import { PenDisc, type PenChoice } from './PenDisc';
import { PenScope, useScopeOn } from './PenScope';
import { useUi } from './useUi';

/** The Start Here sign stands on the ground and slides with it; it loops once the pen plus the sign's own width has gone by, so it leaves fully out of sight on one side and walks in from the other (no jump on screen). */
const SIGN_AT = 0.25;
/** where the pond lies in the meadow, in pen widths, on the sign's strip (ui/PenPond.tsx) */
const POND_AT = -0.3;
const SIGN_DEPTH = 0.25;   // (the sign's base is at 0.87 of the card's height: see app.css; his feet are at --g, 0.69, and go DEPTH_DROP further down)

export type { PenChoice };

interface Spawned { id: number; itemId: ItemId; x: number; /** which layer of the meadow it lies on (0 the back, 1 the front, as Bóbr's own depth): he picks it up only on that layer */ depth: number }   // x: where it lies, in pen widths along the pen's endless ground

/** The arrow keys steer Arthur as W A S D do. */
const ARROWS: Record<string, string> = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Bóbr wanders (see domain/wander.ts) and items appear on the ground ahead of him every 8-15s, gone after 20s unless he reaches
 * them or they are tapped. The scenery follows `penView.pos`; the items slide with the ground, so they come closer as he walks.
 * With Arthur in the pen (`arthur`) it is he who is steered and whom the scenery follows, and Bóbr goes after him; `away`: his menu is open or the binoculars are up, so Arthur waits (`scoped`: and is out of sight).
 */
function usePen(root: React.RefObject<HTMLDivElement>, held: boolean, mood: Emotion, food: boolean, arthur: React.RefObject<ArthurLayer | null>, away: boolean, talking: boolean, scoped: boolean) {
  const scopedRef = useRef(scoped); scopedRef.current = scoped;
  const talkRef = useRef(talking); talkRef.current = talking;
  const awayRef = useRef(away); awayRef.current = away;
  const foodRef = useRef(food); foodRef.current = food;
  const moodRef = useRef(mood); moodRef.current = mood;   // (his mood sways what he does while he rests)
  const heldRef = useRef(held); heldRef.current = held;   // Bóbr stands still while he is being asked something, and while he sleeps
  const [items, setItems] = useState<Spawned[]>([]);
  const itemsRef = useRef<Spawned[]>([]); itemsRef.current = items;
  const els = useRef(new Map<number, HTMLElement>());
  const walker = useRef((() => { const w = newWalker(); w.pos = store.getState().valley.pos; w.depth = w.depthTo = .85; return w; })());   // (where he was along the valley last time)
  const counter = useRef(0);

  const collect = useCallback((it: Spawned) => {
    setItems(cur => cur.filter(i => i.id !== it.id));
    actions.collectItem(it.itemId);
    playEffect('collect', .5, 'rewards');
  }, []);

  // the map sent him somewhere: he is there, and what lay about where he was is left behind
  const trip = useAppState(s => s.valley.trip), tripWas = useRef(trip);
  useEffect(() => {
    if (trip === tripWas.current) return;
    tripWas.current = trip; walker.current.pos = store.getState().valley.pos; setItems([]);
  }, [trip]);
  // where he is along the valley is kept now and then as he walks, and when the pen closes
  useEffect(() => {
    const save = () => actions.setValleyPos(walker.current.pos);
    const id = setInterval(save, 5000);
    addEventListener('pagehide', save);
    return () => { clearInterval(id); removeEventListener('pagehide', save); save(); };
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const ttls = new Set<ReturnType<typeof setTimeout>>();
    const still = reducedMotion();
    const schedule = () => {
      timer = setTimeout(() => {
        const side = Math.random() < 0.7 ? walker.current.dir : -walker.current.dir, away = still ? 0.12 + Math.random() * 0.25 : 0.55 + Math.random() * 0.25;   // just past the edge of the pen, mostly the way he is heading
        const at = { x: walker.current.pos + side * away, depth: Math.round(Math.random() * 9) / 10 }, free = penView.worldUnit ? arthur.current?.free(at) ?? at : at;   // (not under a tree or a house, where nobody can get to it)
        const item: Spawned = { id: counter.current++, itemId: HOME_ITEMS[Math.floor(Math.random() * HOME_ITEMS.length)], ...free };
        setItems(cur => (cur.length >= MAX_SPAWNED ? cur : [...cur, item]));
        const ttl = setTimeout(() => { ttls.delete(ttl); setItems(cur => cur.filter(i => i.id !== item.id)); }, SPAWN_TTL_MS);
        ttls.add(ttl);
        schedule();
      }, SPAWN_MIN_MS + Math.random() * (SPAWN_MAX_MS - SPAWN_MIN_MS));
    };
    schedule();

    // What is measured is measured once and again only when something changes size (a layout read every frame is what made frames late): the card, the scene, the sign.
    const dims = { dirty: true, W: 300, H: 333, sceneW: 0, signHalf: 0, itemHalf: 0, sign: null as HTMLElement | null };
    const card0 = (root.current?.closest('.pen-card') ?? null) as HTMLElement | null;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { dims.dirty = true; }) : null;
    if (card0) ro?.observe(card0); if (root.current) ro?.observe(root.current);
    const onResize = () => { dims.dirty = true; };
    addEventListener('resize', onResize);
    const ratio = () => (typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1);
    const tick = frameClock();
    const keys = new Set<string>(); let steered = false, lastTaken = -1;
    const keyOf = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; if (e.ctrlKey || e.metaKey || e.altKey || t?.closest('input, textarea, select, [contenteditable="true"]')) return ''; const k = e.key.toLowerCase(); return k.length === 1 && 'wasd'.includes(k) ? k : ''; };
    /** Arthur's own keys: the arrows, Shift to run, Space to jump, E for what the triangle is over (a door, else the crate), C to crouch (or slide, running), X to roll, T for the torch, F to fish (at the water), Escape to stop. */
    const arthurKey = (e: KeyboardEvent) => {
      const a = arthur.current, t = e.target as HTMLElement | null, k = e.key.toLowerCase();
      if (!a || !penView.actors?.live || awayRef.current || (penView.exploring && !a.indoors) || e.ctrlKey || e.metaKey || e.altKey || t?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (ARROWS[k]) keys.add(ARROWS[k]);
      else if (k === 'e') { if (!e.repeat) a.use(); }
      else if (k === 'c') { if (!e.repeat) a.perform('Crouch'); }
      else if (k === 'x') { if (!e.repeat) a.perform('Roll'); }
      else if (k === 't') { if (!e.repeat) a.perform('Torch'); }
      else if (k === 'f') { if (!e.repeat) a.perform('Fish'); }
      else if (k === ' ' && !t?.closest('button, a, [role="button"]')) { if (!e.repeat) a.jump(); }
      else if (k === 'escape' && a.stop()) e.stopImmediatePropagation();   // (it only stops him: the pen stays full screen)
      else return;
      e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => { const k = keyOf(e); if (k) keys.add(k); if (e.key === 'Shift') keys.add('shift'); };
    const onKeyUp = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); keys.delete(ARROWS[k] ?? k); };
    const onBlur = () => keys.clear();
    addEventListener('keydown', arthurKey, true); addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur);
    // tap and slide: press on the pen and drag, and he walks the way the finger has gone from where it touched (left or right along the valley, up or down into the meadow); lift to let him go. A second finger tapped meanwhile: he jumps; tapped twice: he runs until the first is lifted (twice again: he walks).
    // A mouse dragged up or down moves the view instead, and so does a finger while the view is off the ground (the stone arrows take it there: NativePen).
    const SLIDE = 12, second = secondFinger();
    let pid = -1, ox = 0, oy = 0, prevX = 0, prevY = 0, vertical = false, slid = false, both = false, dash = false, drop: ReturnType<typeof setTimeout> | undefined;
    const inRoom = () => !!penView.actors?.live && penView.actors.indoors;   // (Arthur walks the room's floor: a slide steers him there too)
    const setTouch = (k: string, on: boolean) => { if (on) keys.add(k); else keys.delete(k); };
    /** the click that a slide or a second finger would end in is nobody's */
    const eatClick = (ms: number) => { const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; card0?.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => card0?.removeEventListener('click', eat, true), ms); };
    const secondTap = (at: number) => {   // (`at`: when the finger came down, not when a busy phone got round to it)
      const a = arthur.current;
      if (!a || !penView.actors?.live || awayRef.current || (penView.exploring && !inRoom())) return;
      both = true;
      clearTimeout(drop);
      if (second(at) === 'run') { dash = !dash; buzz('tap'); }
      else if (a.state.holding) drop = setTimeout(() => a.jump(), DOUBLE_TAP);   // (with the crate in his arms a jump puts it down: not if he is only being told to hurry)
      else a.jump();
    };
    const onDown = (e: PointerEvent) => { const t = e.target as Element | null, more = pid >= 0 && e.pointerId !== pid; if (e.button > 0 || (t?.closest('button, a, input, select, textarea, [role="button"], .emoticon, .disc-layer, .disc-floor, .pen-inv, .pen-needs, .pen-hit') && !(more && t.closest('.pen-sign, .spawn')))) return;   /* (the sign and what lies about go by under the second finger as he walks: it is not meant for them) */ if (more) secondTap(e.timeStamp); if (pid >= 0) return; pid = e.pointerId; prevX = ox = e.clientX; prevY = oy = e.clientY; vertical = slid = both = dash = false; };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pid || penView.actors?.angling) return;   // (a thumb that slips is still a tap for the rod)
      const dx = e.clientX - ox, dy = e.clientY - oy;
      if (!slid && Math.hypot(dx, dy) < SLIDE) return;
      const px = prevX - e.clientX, py = prevY - e.clientY;
      prevX = e.clientX; prevY = e.clientY;
      if (!slid) { vertical = !inRoom() && !!penView.pan && Math.abs(dy) > Math.abs(dx) && (e.pointerType === 'mouse' || penView.exploring || penView.build.open || !penView.actors?.live); slid = true; try { card0?.setPointerCapture(pid); } catch { /* gone */ } }
      if (vertical) { penView.pan?.(py); return; }
      if (penView.exploring && !inRoom()) { penView.panX?.(px); return; }
      const { x, y } = steerOf(dx, dy, SLIDE);
      setTouch('d', x > 0); setTouch('a', x < 0); setTouch('s', y > 0); setTouch('w', y < 0);
    };
    const onUp = (e: PointerEvent) => { if (e.pointerId !== pid) { if (both) eatClick(50); return; } pid = -1; for (const k of 'wasd') keys.delete(k); if (slid || both) eatClick(both ? 50 : 0); slid = dash = false; };
    card0?.addEventListener('pointerdown', onDown); card0?.addEventListener('pointermove', onMove); card0?.addEventListener('pointerup', onUp); card0?.addEventListener('pointercancel', onUp);
    const touchWas = (card0 as HTMLElement | null)?.style.touchAction ?? ''; if (card0) (card0 as HTMLElement).style.touchAction = 'none';
    let lastG = 0, raf = 0, shown = '', shownDy = '', spots: { x: number; depth: number }[] = [], lastPos = NaN, lastW = 0, lastN = -1, gLine: number | undefined, tall: string | undefined;
    const frame = (now: number) => {
      const dt = tick(now);
      const el = root.current, w = walker.current, list = itemsRef.current;
      if (el) {
        const card = el.closest('.pen-card');
        if (!dims.sign || !dims.sign.isConnected) { dims.sign = card?.querySelector<HTMLElement>('.scene-mid .pen-sign') ?? el.querySelector<HTMLElement>('.pen-sign') ?? null; if (dims.sign) { ro?.observe(dims.sign); dims.dirty = true; } }
        if (dims.dirty) {
          dims.dirty = false; gLine = undefined;   // (the layout changed, full screen perhaps: the ground line and the drop are read again)
                    dims.W = card?.clientWidth || el.clientWidth || 300; dims.H = card?.clientHeight || dims.W * 1.11;
          dims.sceneW = card?.querySelector('.scene')?.getBoundingClientRect().width ?? 0; dims.signHalf = (dims.sign?.offsetWidth ?? 0) / 2; dims.itemHalf = 0;
        }
        const W = penView.worldUnit ? CHUNK * penView.worldUnit : dims.W;
        const a = arthur.current, leads = !!a && !!penView.worldUnit && !penView.hold && !awayRef.current;
        a?.suspend(!!penView.hold || scopedRef.current);
        if ((leads || heldRef.current || penView.exploring) && w.act !== 'idle') { w.act = 'idle'; w.t = 0.6; }   // (stops the wiggle too)
        /** what lies where he has been steered to is picked up, once */
        const pickUp = () => {
          const at = list.findIndex(it => Math.abs(it.x - w.pos) <= REACH && Math.abs(it.depth - w.depth) <= PICK_DEPTH);
          if (at >= 0 && list[at].id !== lastTaken) { lastTaken = list[at].id; collect(list[at]); arthur.current?.stoop(); }
        };
        if (leads) {
          if (a.pos !== w.pos) a.place(w.pos, w.depth);   // (just come in, or the map sent them somewhere)
          if (!penView.exploring || a.indoors) {
            const dx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), dz = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
            a.drowsy(moodRef.current === 'SLEEPY');
            const got = a.step(dt, { dx, dz, run: dash || keys.has('shift') }, penView.maxDepth, talkRef.current, list);
            const found = got >= 0 && got !== lastTaken ? list.find(it => it.id === got) : undefined;
            if (found) { lastTaken = found.id; collect(found); }
          }
          if (!penView.exploring) {
            if (a.pos !== w.pos) { w.dir = w.face = a.pos > w.pos ? 1 : -1; }
            w.pos = a.pos; w.depth = w.depthTo = a.depth; w.goal = null;
            pickUp();
          }
        } else if (a && penView.actors?.live && awayRef.current) {
          a.step(dt, { dx: 0, dz: 0, run: false }, penView.maxDepth, true);   // (his menu is open: they stay where they are, still breathing)
        } else if (!still && !penView.hold && !heldRef.current && !penView.exploring) {
          while (spots.length < list.length) spots.push({ x: 0, depth: 0 }); spots.length = list.length;   // (one list reused every frame, not a new one)
          list.forEach((i, k) => { spots[k].x = i.x; spots[k].depth = i.depth; });
          const dx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), dz = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
          if (dx || dz) {   // W A S D: he walks where he is steered (A left, D right, W back into the meadow, S forward); the wandering waits until he is let go
            steered = true;
            if (dx) { w.dir = dx as 1 | -1; w.face = w.dir; w.pos += dx * WALK_SPEED * dt; }
            w.depth = Math.min(1, Math.max(0, w.depth + dz * DEPTH_SPEED * dt)); w.depthTo = w.depth; w.goal = null;
            w.act = 'walk'; w.t = 1;
            pickUp();
          } else {
            if (steered) { steered = false; w.act = 'idle'; w.t = 0.4; }
            const got = stepWalker(w, dt, spots, Math.random, moodRef.current, foodRef.current);
            if (got >= 0) collect(list[got]);
          }
        }
        if (w.depth > penView.maxDepth) w.depth = w.depthTo = penView.maxDepth;
        penView.depth = w.depth; penView.pos = w.pos; penView.width = W; penView.items = list; penView.ground = gLine ?? -1;
        if (!penView.hold) {   // forward in the meadow: lower (he is drawn from his feet); in front of the Start Here sign once he is past where it stands
          const H = dims.H, r = ratio();
          const nh = (card as HTMLElement | null)?.dataset.nh;
          if (nh !== tall) { tall = nh; gLine = undefined; }   // (another picture of him, so another ground line)
          if (gLine === undefined && card) gLine = parseFloat(getComputedStyle(card).getPropertyValue('--g')) || -1;   // (only the home pen has the ground line)
          if (gLine && gLine > 0 && lastG !== gLine) { lastG = gLine; penView.drop = gLine <= 0.7 ? DEPTH_DROP : (1 - gLine) * 0.8; (card as HTMLElement | null)?.style.setProperty('--drop', String(penView.drop)); }   // (a low ground line, on a phone: less ground to walk down, so the drop is smaller and he stops above the inventory)
          penView.feet = gLine && gLine > 0 ? 1 - gLine - w.depth * penView.drop : -1;
          const dy = `${snap(w.depth * penView.drop * H, r)}px`;   // (written only when they change: each write dirties the style of everything inside)
          if (dy !== shownDy) { shownDy = dy; el.style.setProperty('--dy', dy); }
          const front = penView.worldUnit ? meadowBack(w.depth) * penView.worldUnit < 12 : w.depth > SIGN_DEPTH;
          if (el.dataset.front !== String(front)) { el.dataset.front = String(front); const hit = el.querySelector<HTMLElement>('.pen-hit'); if (hit) hit.style.zIndex = front ? '2' : '0'; (card as HTMLElement | null)?.style.setProperty('--row-z', front ? '7' : '1'); }   // (past the sign, he is drawn over the sign's layer too)
        }
        const look = `${w.act} ${w.face}`;
        if (look !== shown) { shown = look; el.dataset.act = w.act; el.dataset.face = String(w.face); }
        // standing still: nothing on the ground has moved, so the sign and the items are not placed again
        const unmoved = (heldRef.current || penView.hold) && lastPos === w.pos && lastW === W && lastN === list.length;
        lastPos = w.pos; lastW = W; lastN = list.length;
        if (!dims.sign) penView.signOn = false;
        const sign = unmoved ? null : dims.sign;
        const pond = unmoved ? null : card?.querySelector<HTMLElement>('.scene-mid .pen-pond');
        if (sign || pond) {   // it lives in the scenery's own layer (between the grass strips, behind the nearest one), so the scenery's edges clip it: it wraps once it is wholly out of sight on one side, to come in from the other
          const r = ratio(), P = penView.signPeriod, off = penView.signOff;
          let slide = snap(-w.pos * W * SIGN_FAR, r);
          if (P > 0) { const raw = w.pos * W * SIGN_FAR + off * P, k = Math.floor(raw / P); slide = snap(-(raw - k * P), r) - k * P + off * P; }   // (rounded exactly as the strip's own x is, then shifted back whole periods: continuous, but stepping in the same frames)
          /** the box of `half` half-width standing at `at` on the strip: its middle, from the scene's middle; it wraps once wholly out of sight on one side, to come in from the other */
          const place = (at: number, half: number) => { const span = (dims.sceneW || W) + (half + 8) * 2, lo = -span / 2; return lo + (((snap(at * W * SIGN_FAR - lo, r) + slide) % span) + span) % span; };
          if (sign) {
            const x = penView.worldUnit ? (Math.round((0.46 - w.pos + 3 * Math.round((w.pos - 0.46) / 3)) * CHUNK) * penView.worldUnit) : place(SIGN_AT, dims.signHalf);
            sign.style.transform = `translate3d(${snap(x - dims.signHalf, r)}px, 0, 0)`;   // (whole device pixels, centred by hand: -50% of an odd width is half a pixel)
            penView.signX = x; penView.signOn = true;
          }
          if (pond) { const half = pond.offsetWidth / 2; pond.style.transform = `translate3d(${snap(place(POND_AT, half) - half, r)}px, 0, 0)`; const g = greenAt(w.pos).toFixed(2); if (pond.dataset.green !== g) { pond.dataset.green = g; pond.style.opacity = g; pond.style.visibility = g === '0.00' ? 'hidden' : ''; } }   // (the pond lies only in the green parts of the valley)
        }
        if (!unmoved && list.length) {
          const r = ratio(), step = penView.worldUnit ? CHUNK * penView.worldUnit : W;   // (they keep to the ground: a pen width of it is a chunk)
          list.forEach(it => { const e = els.current.get(it.id); if (e) { if (!dims.itemHalf) dims.itemHalf = e.offsetWidth / 2; e.style.transform = `translate3d(${snap((it.x - w.pos) * step - dims.itemHalf, r)}px, 0, 0)`; } });
        }
        penView.drivenAt = now; penView.apply?.(now);   // (the scenery, from this very position)
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { clearTimeout(timer); clearTimeout(drop); ttls.forEach(clearTimeout); cancelAnimationFrame(raf); ro?.disconnect(); removeEventListener('resize', onResize); removeEventListener('keydown', arthurKey, true); removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur); card0?.removeEventListener('pointerdown', onDown); card0?.removeEventListener('pointermove', onMove); card0?.removeEventListener('pointerup', onUp); card0?.removeEventListener('pointercancel', onUp); if (card0) (card0 as HTMLElement).style.touchAction = touchWas; };
  }, [root, collect, arthur]);

  return { items, collect, els };
}

/** the empty rows below each thing's picture, in world pixels (it is drawn 32 wide) */
const ITEM_SINK: Record<ItemId, number> = { bcoin: 3.5, stone: 7, hay: 3, stick: 3, berry: 1, moonrock: 7 };
export function BobrPen({ stage, emotion, onBobr, bobrLabel, bobrOn, talking, onSign, signLabel, choice }: { /** a speech bubble is up over him: he stands still while he talks */ talking?: boolean;  /** tapping Bóbr opens his disc: the choices stand round it as icons */ choice?: { open: boolean; items: PenChoice[]; onClose: () => void }; /** the Start Here sign on the ground */ onSign?: () => void; signLabel?: string; /** tapping Bóbr (opens / closes his disc) */ onBobr?: () => void; bobrLabel?: string; bobrOn?: boolean; stage: BobrStage; emotion: Emotion }) {
  const root = useRef<HTMLDivElement>(null);
  const level = useAppState(s => s.stats.level), t = useT(), inv = useAppState(s => s.inventory), hay = inv.hay ?? 0, berry = inv.berry ?? 0;   // (a hungry Bóbr who has come to the front shows what he could be fed)
  const scopeOn = useScopeOn();   // (the binoculars are up: Bóbr stands still, out of sight)
  const sleepy = emotion === 'SLEEPY', away = !!bobrOn || scopeOn;   // (at bedtime Arthur and Bóbr stay, and lie down to sleep)
  const arthur = useRef<ArthurLayer | null>(null), arthurCanvas = useRef<HTMLCanvasElement>(null);
  const canArthur = !!onBobr && !reducedMotion();   // (with reduced motion nobody walks in the pen)
  const { items, collect, els } = usePen(root, away || sleepy || !!talking, emotion, hay > 0 || berry > 0, arthur, away, !!talking, scopeOn);
  const { px } = useUi();
  const [signHost, setSignHost] = useState<Element | null>(null);   // the Start Here sign stands in the scenery's own layer, between the grass strips
  useEffect(() => { setSignHost(root.current?.closest('.pen-card')?.querySelector('.scene-mid') ?? null); });
  // Bóbr's click area: exactly his picture as drawn, wherever he has walked and whatever is drawn over him (the hit box of his picture does not follow him forward). A click on the card inside it, that is not on a button or the emoticon, counts as a tap on him.
  const onBobrRef = useRef(onBobr); onBobrRef.current = onBobr;
  useEffect(() => {
    if (!canArthur || !arthurCanvas.current || !root.current) return;
    const layer = mountArthur(arthurCanvas.current, () => onBobrRef.current?.());
    arthur.current = penView.actors = layer;
    return () => { arthur.current = penView.actors = null; layer.destroy(); };
  }, [canArthur]);
  // Bóbr grows with the level (the pack's Adult F is not used: nothing says which he is).
  const grown = { hatchling: 0, baby: 1, young: 2, adult: 3, ancient: 5 }[rigStageOf(stage, level)];
  useEffect(() => { arthur.current?.grow(grown); }, [grown, canArthur]);
  const [card, setCard] = useState<Element | null>(null);
  useEffect(() => { setCard(root.current?.closest('.pen-card') ?? null); }, []);
  useEffect(() => {
    if (!onBobr) return;
    const card = root.current?.closest('.pen-card');
    if (!card) return;
    const tap = (e: Event) => {
      if (penView.actors?.live) return;   // (his picture is put away: NativePen finds the Bóbr who follows Arthur)
      const t = e.target as Element | null, img = root.current?.querySelector('.bobr-img'), m = e as MouseEvent;
      if (!t || !img || t.closest('.pen-hit, button, a, input, select, textarea, [role="button"], .emoticon, .disc-layer, .disc-floor, .pen-inv, .pen-needs')) return;
      const b = img.getBoundingClientRect();
      if (m.clientX >= b.left && m.clientX <= b.right && m.clientY >= b.top && m.clientY <= b.bottom) onBobrRef.current?.();
    };
    card.addEventListener('click', tap);
    return () => card.removeEventListener('click', tap);
  }, [onBobr]);
  const signBtn = onSign && <button type="button" className="pen-sign" aria-label={signLabel} title={signLabel} onClick={onSign}><img className="pixel" src="/assets/raw/starthere.png" width={px(90)} alt="" /></button>;
  return (
    <div className="pen" ref={root} data-act="idle" data-face="1" data-company={canArthur || undefined}>   {/* (with Arthur's company in the pen Bóbr's own rigged picture is never shown) */}
      {onBobr
        ? <div className="pen-hit" role="button" tabIndex={0} aria-label={bobrLabel} aria-pressed={bobrOn} onClick={onBobr} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onBobr(); } }}><BobrView stage={stage} emotion={emotion} talking={talking} /></div>
        : <BobrView stage={stage} emotion={emotion} talking={talking} />}
      {canArthur && <canvas className="arthur-layer" ref={arthurCanvas} role="img" aria-label={t('penArthur')} />}
      {canArthur && card && !away && createPortal(<ArthurMoves arthur={arthur} />, card)}
      {canArthur && card && !away && createPortal(<ArthurWardrobe arthur={arthur} />, card)}
      {canArthur && card && !away && createPortal(<button type="button" className="pen-fish-stop" onClick={e => { e.stopPropagation(); arthur.current?.stop(); }}>{t('fishStop')}</button>, card)}   {/* (seen only while he fishes: app.css) */}
      {emotion === 'HUNGRY' && (hay > 0 || berry > 0) && (
        <div className="bobr-food">
          {hay > 0 && <Slot id="hay" n={hay} as="button" aria-label={t('feedAria')} title={t('feedAria')} onClick={() => actions.feedBobr()} />}
          {berry > 0 && <Slot id="berry" n={berry} as="button" aria-label={t('feedBerryAria')} title={t('feedBerryAria')} onClick={() => actions.feedBerry()} />}
        </div>
      )}
      {onSign && (signHost ? createPortal(signBtn, signHost) : signBtn)}
      {choice && <PenDisc open={choice.open} items={choice.items} onClose={choice.onClose} pen={root} />}
      <PenScope pen={root} />
      {items.map(it => {
        const btn = (
        <button key={it.id} ref={e => { if (e) els.current.set(it.id, e); else els.current.delete(it.id); }} className="spawn ground" aria-label={`Collect ${it.itemId}`}
          style={{ transform: 'translate3d(0, 0, 0)', ['--idepth' as string]: it.depth, ['--sink' as string]: ITEM_SINK[it.itemId], ['--iz' as string]: quantize(0.65 + 0.75 * it.depth, 8) }} onClick={() => collect(it)}>
          <img className="pixel" src={`/assets/raw/${ITEM_SPRITE[it.itemId]}.png`} width={px(32)} height={px(32)} alt="" />
        </button>);
        return signHost ? createPortal(btn, signHost, String(it.id)) : btn;   // (things on the ground lie in the scenery's own layer, like the sign: over the grass strips, under the nearest)
      })}
    </div>
  );
}
