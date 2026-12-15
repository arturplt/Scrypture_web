import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { penView, type ScopeBird } from './penView';
import { FRAME_H, FRAME_W, frameHole, frameSprite, iconSprite, inHole, onRim } from './penScopeFrame';

/** Whether the binoculars are up (Bóbr's disc turns them on; a tap on the dimmed pen, or Escape, turns them off). */
let scopeOn = false;
const subs = new Set<() => void>();
export const scopeIsOn = () => scopeOn;
let startFollow: string | null = null;   // (a bird tapped in the pen: the binoculars open on it and follow it)
export const setScope = (on: boolean, follow?: string) => { startFollow = on ? follow ?? null : null; if (on === scopeOn) return; scopeOn = on; subs.forEach(f => f()); };
export const useScopeOn = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, scopeIsOn, () => false);

/** device pixels in one sprite pixel of the frame: a whole number (crisp), as big as fits in about 70% of the pen's width, between the screen's pixel ratio and twice it (so on a phone it is not huge) */
const frameScale = (widthDev: number, dpr: number) => { const r = Math.max(1, Math.round(dpr)); return Math.max(r, Math.min(2 * r, Math.floor(0.7 * widthDev / FRAME_W))); };
/** the frame's middle may go to the pen's edge (half the frame is then off the screen), so a bird by the edge can still be in the middle of it */
const centre = (v: number, max: number) => Math.min(Math.max(v, 0), max);
const DWELL = 0.7, ZOOM = 2, SHOW = 3;   // seconds a bird must stay in view to be observed; how much bigger it is inside; seconds its label stays
const DIM = 'rgba(6, 12, 8, 0.66)';

/** What the magnified view is made of, found in the page (and refreshed a few times a second, not every frame: reading where things are makes the browser lay the page out) */
interface Piece { el: HTMLCanvasElement | HTMLImageElement; x: number; y: number; w: number; h: number; filter: string; alpha: number; /** the part of the picture shown, in its own pixels, when the page crops it to fill its box (`object-fit: cover`: the night sky) */ crop?: { x: number; y: number; w: number; h: number } }
interface Geo { L: DOMRect; base: { sky: Piece | null; ground: DOMRect | null; scene: DOMRect | null; filter: string; sky2: Piece[] }; pieces: Piece[]; at: number }
/** how bright a CSS filter leaves things (its `brightness(x)`; the night's darkening): drawn by hand, as a canvas filter over big pictures is slow and went wrong in places */
const darkOf = (f: string) => { const m = /brightness\(([\d.]+)\)/.exec(f); return m ? Math.max(0, Math.min(1, +m[1])) : 1; };
const filterOf = (el: Element) => { const f = getComputedStyle(el.closest('.scene') ?? el).filter; return f && f !== 'none' ? f : 'none'; };

/**
 * The binoculars: the pen dims, except inside a figure-eight viewfinder that can be dragged about. Everything in the opening is twice its size (the pen's pictures drawn again, magnified about the middle of the frame, so nothing of the live scene shows through). A bird that stays in view for a moment is observed (the same sighting as tapping it); tap a bird to follow it with the frame. A tap on the dimmed pen puts the binoculars away.
 */
export function PenScope({ pen }: { pen: React.RefObject<HTMLElement> }) {
  const on = useScopeOn();
  const [card, setCard] = useState<Element | null>(null);
  useEffect(() => { setCard(pen.current?.closest('.pen-card, .ob-sprite') ?? null); /* (the home pen's card, or the onboarding's picture) */ }, [pen]);
  const layer = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), dimEl = useRef<HTMLDivElement>(null);
  const st = useRef({ fx: -1, fy: -1, drag: null as null | { dx: number; dy: number; id: number; sx: number; sy: number; moved: boolean }, follow: null as string | null, lost: 0, tapAt: null as null | [number, number] });
  useEffect(() => {   // (while the binoculars are up Bóbr and his speech are put away: the card says so)
    if (!on || !card) return;
    card.setAttribute('data-scope', '');
    return () => card.removeAttribute('data-scope');
  }, [on, card]);
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setScope(false); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [on]);
  useEffect(() => {
    if (!on || !card) return;
    const L = layer.current, c = cv.current, dimDiv = dimEl.current; if (!L || !c || !dimDiv) return;
    const g = c.getContext('2d'); if (!g) return;
    const S = st.current; S.fx = -1; S.follow = startFollow; S.lost = 0; startFollow = null; S.tapAt = null;
    // the rest of the page is dimmed too: a cover over everything but the pen's own layer (which dims itself, and has the opening); a tap on it puts the binoculars away
    const cover = document.createElement('div');
    cover.style.cssText = `position:fixed;inset:0;z-index:2000;background:${DIM};touch-action:none;`;
    cover.addEventListener('pointerdown', e => { e.stopPropagation(); setScope(false); });
    document.body.appendChild(cover);
    let coverKey = '';
    const regCv = document.createElement('canvas'), tmpCv = document.createElement('canvas');
    let dimKey = '', canvasKey = '', LW = 0, LH = 0, maskUrl = '', maskFor: unknown = null, lastDraw = 0;
    const dwell = new Map<string, number>(), done = new Set<string>();
    let raf = 0, last = performance.now(), W = 0, H = 0, dpr = 1, text = '', textAge = 99, textBird: string | null = null, geo: Geo | null = null;
    const measure = (): Geo => {
      const sceneEl = card.querySelector<HTMLElement>(':scope .scene');
      const pieces: Piece[] = [];
      for (const el of card.querySelectorAll<HTMLCanvasElement | HTMLImageElement>('canvas.scene-gl, canvas.scene-flyby, .scene-mid img')) {
        const r = el.getBoundingClientRect(), w = (el as HTMLCanvasElement).width || (el as HTMLImageElement).naturalWidth;
        if (!w || !r.width) continue;
        pieces.push({ el, x: r.left, y: r.top, w: r.width, h: r.height, filter: filterOf(el), alpha: 1 });
      }
      // drawn the way the page stacks them: scene by scene, and inside a scene by z-index (the birds flying over have one, above the scenery's canvas)
      const scenes = Array.from(card.querySelectorAll('.scene')), order = new Map<Piece, number[]>();
      pieces.forEach((p, i) => order.set(p, [scenes.indexOf(p.el.closest('.scene') as Element), +(getComputedStyle(p.el).zIndex === 'auto' ? 0 : getComputedStyle(p.el).zIndex), i]));
      pieces.sort((a, b) => { const x = order.get(a)!, y = order.get(b)!; return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
      const sky2: Piece[] = [];
      for (const el of card.querySelectorAll<HTMLCanvasElement | HTMLImageElement>('.scene-sky .scene-stars, .scene-sky .scene-moon, .scene-sky .scene-sun')) {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (!r.width || cs.display === 'none') continue;
        const iw = (el as HTMLImageElement).naturalWidth || (el as HTMLCanvasElement).width, ih = (el as HTMLImageElement).naturalHeight || (el as HTMLCanvasElement).height;
        let crop: Piece['crop'];
        if (cs.objectFit === 'cover' && iw && ih) { const k = Math.max(r.width / iw, r.height / ih), cw = r.width / k, ch = r.height / k; crop = { x: (iw - cw) / 2, y: (ih - ch) / 2, w: cw, h: ch }; }
        sky2.push({ el, x: r.left, y: r.top, w: r.width, h: r.height, filter: filterOf(el), alpha: +cs.opacity, crop });
      }
      const ground = card.querySelector('.scene-ground')?.getBoundingClientRect() ?? null;
      return { L: L.getBoundingClientRect(), base: { sky: null, ground, scene: sceneEl?.getBoundingClientRect() ?? null, filter: sceneEl ? filterOf(sceneEl) : 'none', sky2 }, pieces, at: performance.now() };
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 30) return;   // (about 30 a second: the magnified view is redrawn from big canvases, which costs on a big screen)
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const d = window.devicePixelRatio || 1;
      if (!geo || now - geo.at > 500) geo = measure();
      const r = geo.L;
      const ck = `${r.left},${r.top},${r.right},${r.bottom}`;
      if (ck !== coverKey) { coverKey = ck; cover.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${r.left}px ${r.top}px, ${r.right}px ${r.top}px, ${r.right}px ${r.bottom}px, ${r.left}px ${r.bottom}px, ${r.left}px ${r.top}px)`; }
      if (r.width !== W || r.height !== H || d !== dpr) { W = r.width; H = r.height; dpr = d; LW = Math.round(W * dpr); LH = Math.round(H * dpr); dimKey = ''; canvasKey = ''; }
      const sc = frameScale(LW, dpr), fw = FRAME_W * sc, fh = FRAME_H * sc;
      const birds: ScopeBird[] = penView.scopeBirds?.() ?? [];
      const at = (b: ScopeBird) => [(b.x - r.left) * dpr, (b.y - r.top) * dpr] as const;
      if (S.fx < 0) {   // (the frame starts on the bird that was tapped, or in the middle of the pen)
        const f = S.follow ? birds.find(q => q.key === S.follow) : null;
        if (f) { [S.fx, S.fy] = at(f); } else { S.fx = LW / 2; S.fy = LH / 2; }
      }
      // following a bird: the frame glides to it (a drag lets go); a tap puts it on the bird tapped
      if (S.tapAt) {
        const [tx, ty] = S.tapAt; S.tapAt = null;
        const cx0 = centre(S.fx, LW), cy0 = centre(S.fy, LH);
        let best: ScopeBird | null = null, bd = 44 * dpr;
        for (const b of birds) { const [px, py] = at(b), mx = cx0 + (px - cx0) * ZOOM, my = cy0 + (py - cy0) * ZOOM, dd = Math.hypot(mx - tx, my - ty); if (dd < bd) { bd = dd; best = b; } }
        if (best) S.follow = best.key;
      }
      if (S.follow) {
        const b = birds.find(q => q.key === S.follow);
        if (!b) { if ((S.lost += dt) > 0.6) setScope(false); }   // (the bird has gone, off the screen: the binoculars are put away; a moment's grace, it may only be between two pictures)
        else { S.lost = 0; if (!S.drag) { const [px, py] = at(b), k = Math.min(1, dt * 9); S.fx += (px - S.fx) * k; S.fy += (py - S.fy) * k; } }
      }
      const cx = centre(S.fx, LW), cy = centre(S.fy, LH);
      const x0 = Math.round(cx - fw / 2), y0 = Math.round(cy - fh / 2);
      // the canvas is only as big as the frame and the label round it (the whole pen's worth of dimming is a plain element under it, with the frame's opening masked out of it)
      const M = Math.round(170 * dpr), Mv = Math.round(60 * dpr), CW = fw + 2 * M, CH = fh + 2 * Mv, ox = x0 - M, oy = y0 - Mv;
      const cKey = `${CW}x${CH}`;
      if (cKey !== canvasKey) { canvasKey = cKey; c.width = CW; c.height = CH; c.style.width = `${CW / dpr}px`; c.style.height = `${CH / dpr}px`; }
      c.style.transform = `translate(${ox / dpr}px, ${oy / dpr}px)`;
      const hole = frameHole(), img = frameSprite(), icon = iconSprite();
      g.setTransform(1, 0, 0, 1, -ox, -oy); g.clearRect(ox, oy, CW, CH); g.imageSmoothingEnabled = false;
      const key = `${x0},${y0},${fw},${fh},${hole ? 1 : 0}`;
      if (key !== dimKey) {
        dimKey = key;
        if (hole) {
          if (maskFor !== hole) { maskFor = hole; try { maskUrl = `url(${hole.canvas.toDataURL()})`; } catch { maskUrl = ''; } }
          const m = maskUrl ? `${maskUrl}, linear-gradient(#000, #000)` : 'none';
          Object.assign(dimDiv.style, { maskImage: m, webkitMaskImage: m, maskSize: `${fw / dpr}px ${fh / dpr}px, 100% 100%`, webkitMaskSize: `${fw / dpr}px ${fh / dpr}px, 100% 100%`, maskPosition: `${x0 / dpr}px ${y0 / dpr}px, 0 0`, webkitMaskPosition: `${x0 / dpr}px ${y0 / dpr}px, 0 0`, maskRepeat: 'no-repeat', webkitMaskRepeat: 'no-repeat', maskComposite: 'exclude', webkitMaskComposite: 'xor' });
        }
      }
      // inside the opening everything is twice its size: the pen's own pictures, drawn again about the middle of the frame, on a canvas the size of the frame (and opaque, so nothing of the live scene shows through)
      if (regCv.width !== fw || regCv.height !== fh) { regCv.width = fw; regCv.height = fh; }
      const rg0 = regCv.getContext('2d')!;
      let rg = rg0;
      rg.globalCompositeOperation = 'source-over'; rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, fw, fh); rg.imageSmoothingEnabled = false;
      // a piece at client rect (px, py, pw, ph) of this canvas/picture: only what lands inside the frame is drawn
      const put = (el: CanvasImageSource, iw: number, ih: number, px: number, py: number, pw: number, ph: number, filter: string, alpha: number, crop?: Piece['crop']) => {
        const ox = (px - r.left) * dpr, oy = (py - r.top) * dpr, ow = pw * dpr, oh = ph * dpr;
        const sx0 = cx + (x0 - cx) / ZOOM, sy0 = cy + (y0 - cy) / ZOOM, sw = fw / ZOOM, sh = fh / ZOOM;
        const ax = Math.max(sx0, ox), ay = Math.max(sy0, oy), bx = Math.min(sx0 + sw, ox + ow), by = Math.min(sy0 + sh, oy + oh);
        if (bx <= ax || by <= ay) return;
        const cr = crop ?? { x: 0, y: 0, w: iw, h: ih }, kx = cr.w / ow, ky = cr.h / oh;
        const dark = darkOf(filter);
        if (dark < 1) { if (tmpCv.width !== fw || tmpCv.height !== fh) { tmpCv.width = fw; tmpCv.height = fh; } const tg = tmpCv.getContext('2d')!; tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, fw, fh); tg.imageSmoothingEnabled = false; rg = tg; }
        rg.globalAlpha = alpha;
        try { rg.drawImage(el, cr.x + (ax - ox) * kx, cr.y + (ay - oy) * ky, (bx - ax) * kx, (by - ay) * ky, Math.round(cx + (ax - cx) * ZOOM) - x0, Math.round(cy + (ay - cy) * ZOOM) - y0, Math.round((bx - ax) * ZOOM), Math.round((by - ay) * ZOOM)); } catch { /* (nothing to read yet) */ }
        rg.globalAlpha = 1;
        if (dark < 1) { rg.globalCompositeOperation = 'source-atop'; rg.fillStyle = `rgba(0, 0, 0, ${1 - dark})`; rg.fillRect(0, 0, fw, fh); rg.globalCompositeOperation = 'source-over'; rg = rg0; rg.drawImage(tmpCv, 0, 0); }
      };
      const B = geo.base;
      if (B.scene) {   // the sky's colour and the soil: the page's own, not canvases of the scenery
        const sr = B.scene, ox = (sr.left - r.left) * dpr, oy = (sr.top - r.top) * dpr, ow = sr.width * dpr, oh = sr.height * dpr;
        const dark = darkOf(B.filter);
        if (dark < 1) { if (tmpCv.width !== fw || tmpCv.height !== fh) { tmpCv.width = fw; tmpCv.height = fh; } const tg = tmpCv.getContext('2d')!; tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, fw, fh); rg = tg; }
        rg.setTransform(ZOOM, 0, 0, ZOOM, Math.round(cx - ZOOM * cx) - x0, Math.round(cy - ZOOM * cy) - y0);
        const sky = rg.createLinearGradient(0, oy, 0, oy + oh); sky.addColorStop(0, '#5b7fc4'); sky.addColorStop(0.78, '#c9b3a6'); sky.addColorStop(1, '#c9b3a6');
        rg.fillStyle = sky; rg.fillRect(ox, oy, ow, oh);
        if (B.ground) { const gr = B.ground, gy = (gr.top - r.top) * dpr, gh = gr.height * dpr, gg = rg.createLinearGradient(0, gy, 0, gy + gh); gg.addColorStop(0, '#476013'); gg.addColorStop(0.6, '#2c4814'); gg.addColorStop(1, '#183011'); rg.fillStyle = gg; rg.fillRect(ox, gy, ow, gh); }
        rg.setTransform(1, 0, 0, 1, 0, 0);
        if (dark < 1) { rg.globalCompositeOperation = 'source-atop'; rg.fillStyle = `rgba(0, 0, 0, ${1 - dark})`; rg.fillRect(0, 0, fw, fh); rg.globalCompositeOperation = 'source-over'; rg = rg0; rg.drawImage(tmpCv, 0, 0); }
      }
      for (const p of B.sky2) put(p.el, (p.el as HTMLCanvasElement).width || (p.el as HTMLImageElement).naturalWidth, (p.el as HTMLCanvasElement).height || (p.el as HTMLImageElement).naturalHeight, p.x, p.y, p.w, p.h, p.filter, p.alpha, p.crop);
      for (const p of geo.pieces) put(p.el, (p.el as HTMLCanvasElement).width || (p.el as HTMLImageElement).naturalWidth, (p.el as HTMLCanvasElement).height || (p.el as HTMLImageElement).naturalHeight, p.x, p.y, p.w, p.h, p.filter, 1);
      if (hole) { rg.globalCompositeOperation = 'destination-in'; rg.drawImage(hole.canvas, 0, 0, fw, fh); }
      g.drawImage(regCv, x0, y0);
      if (img) g.drawImage(img, x0, y0, fw, fh);
      // the birds whose magnified place is in the opening
      const seen = new Set<string>();
      let target: ScopeBird | null = null, td = 1e9;
      for (const b of birds) {
        const [px, py] = at(b), bx = cx + (px - cx) * ZOOM, by = cy + (py - cy) * ZOOM;
        if (!hole || !inHole(hole, (bx - x0) / sc, (by - y0) / sc)) continue;
        seen.add(b.key);
        const dd = Math.hypot(bx - cx, by - cy); if (dd < td) { td = dd; target = b; }
      }
      // observing: the bird nearest the middle that stays in view
      for (const k of dwell.keys()) if (!seen.has(k)) { dwell.delete(k); done.delete(k); }
      let progress = 0;
      if (target) {
        const k = (target as ScopeBird).key;
        if (!done.has(k)) {
          const t = (dwell.get(k) ?? 0) + dt; dwell.set(k, t); progress = t / DWELL;
          if (t >= DWELL) { done.add(k); const l = (target as ScopeBird).observe(); if (l) { text = l; textAge = 0; textBird = k; } }
        }
      }
      textAge += dt;
      if (textBird && !seen.has(textBird)) textAge = Math.max(textAge, SHOW - 0.4);
      // a small meter under the frame while a bird is being looked at, and the label over it once it has been
      const fs = Math.round(8 * dpr);
      if (progress > 0 && progress < 1) { g.fillStyle = 'rgba(20, 38, 24, 0.86)'; g.fillRect(Math.round(cx - 30 * dpr), y0 + fh + 4 * dpr, Math.round(60 * dpr), Math.round(6 * dpr)); g.fillStyle = '#ffe982'; g.fillRect(Math.round(cx - 29 * dpr), y0 + fh + 5 * dpr, Math.round(58 * dpr * progress), Math.round(4 * dpr)); }
      if (textAge < SHOW) {
        g.save(); g.globalAlpha = Math.min(1, (SHOW - textAge) / 0.4);
        g.font = `${fs}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const ic = icon ? 32 * Math.max(1, Math.round(dpr)) : 0, tw = g.measureText(text).width, gap = 4 * dpr, bh = Math.max(fs + 6 * dpr, ic), bw = tw + (ic ? ic + gap : 0) + 8 * dpr;
        const above = cy > LH / 2, by = above ? Math.max(0, y0 - bh - 4 * dpr) : Math.min(LH - bh, y0 + fh + 4 * dpr), bx = Math.min(Math.max(cx - bw / 2, 0), LW - bw);
        g.fillStyle = 'rgba(20, 38, 24, 0.86)'; g.fillRect(Math.round(bx), Math.round(by), Math.round(bw), Math.round(bh));
        if (icon) g.drawImage(icon, Math.round(bx + 4 * dpr), Math.round(by + (bh - ic) / 2), ic, ic);
        g.fillStyle = '#ffe982'; g.fillText(text, Math.round(bx + 4 * dpr + (ic ? ic + gap : 0) + tw / 2), Math.round(by + bh / 2));
        g.restore();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); cover.remove(); };
  }, [on, card]);

  if (!on || !card) return null;
  const down = (e: React.PointerEvent) => {
    const L = layer.current; if (!L) return;
    const r = L.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, sc = frameScale(r.width * dpr, dpr), fw = FRAME_W * sc, fh = FRAME_H * sc;
    const px = (e.clientX - r.left) * dpr, py = (e.clientY - r.top) * dpr, s = st.current;
    const cx = centre(s.fx, r.width * dpr), cy = centre(s.fy, r.height * dpr);
    const hole = frameHole(), inside = hole ? inHole(hole, (px - (cx - fw / 2)) / sc, (py - (cy - fh / 2)) / sc) : Math.abs(px - cx) < fw / 2 && Math.abs(py - cy) < fh / 2;
    const ring = hole ? onRim(hole, (px - (cx - fw / 2)) / sc, (py - (cy - fh / 2)) / sc) : false;   // (the frame's own rim is part of it: it can be taken hold of there too)
    e.stopPropagation();
    if (!inside && !ring) { setScope(false); return; }   // (the dimmed pen: put the binoculars away)
    s.drag = { dx: cx - px, dy: cy - py, id: e.pointerId, sx: px, sy: py, moved: false }; s.fx = cx; s.fy = cy;
    L.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current, L = layer.current; if (!s.drag || !L || e.pointerId !== s.drag.id) return;
    const r = L.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, px = (e.clientX - r.left) * dpr, py = (e.clientY - r.top) * dpr;
    if (!s.drag.moved && Math.hypot(px - s.drag.sx, py - s.drag.sy) > 8 * dpr) { s.drag.moved = true; s.follow = null; }   // (a drag takes the frame off a bird it was following)
    if (s.drag.moved) { s.fx = px + s.drag.dx; s.fy = py + s.drag.dy; }
  };
  const up = (e: React.PointerEvent) => {
    const s = st.current, L = layer.current;
    if (s.drag && e.pointerId === s.drag.id) {
      if (!s.drag.moved && L) s.tapAt = [s.drag.sx, s.drag.sy];   // (a tap, not a drag: the bird under it, if any, is followed)
      s.drag = null;
    }
  };
  return createPortal(
    <div className="scope-layer" ref={layer} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={e => e.preventDefault()} onMouseDown={e => e.preventDefault()}>
      <div ref={dimEl} className="scope-dim" />
      <canvas ref={cv} className="scope-canvas" />
    </div>, card);
}
