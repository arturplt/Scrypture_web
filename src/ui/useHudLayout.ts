/**
 * Puts the Paperplane HUD layout (domain/hudlayout.ts) on the screen: every control is found by a selector, tagged `data-lay="<id>"`, shifted with the CSS `translate` property (which composes
 * with the transforms the HUD already has) and hidden with `data-lay-off` when the layout leaves it out. A MutationObserver tags controls that appear later (the altitude bar, the guide...).
 */
import { useCallback, useEffect, type RefObject } from 'react';
import { HUD_IDS, clampOffset, orientOf, resolveLayout, type Ctx, type HudId, type LayoutPrefs } from '../domain/hudlayout';

/** The controls as the stylesheet knows them (the four look buttons carry `data-lay` in the JSX). */
export const HUD_SELECTORS: Record<HudId, string> = {
  exit: '.wui-tl', menu: '.wui-tl2', minimap: '.wui-tr', eye: '.wui-hide > .wui-btn:not(.wui-lookbtn)', sky: '[data-lay="sky"]', node: '[data-lay="node"]', lock: '[data-lay="lock"]', chase: '[data-lay="chase"]',
  rocket: '.wui-rocket .wui-rocketbtn', rocketauto: '.wui-rocket .wui-autobtn',
  gauge: '.world-instwrap > .world-inst, .world-instwrap > .world-mousebtn', keys: '.wui-keysbtn, [data-lay="keys"]', pattern: '.wui-pattern, [data-lay="pattern"]', sas: '.wui-sas, [data-lay="sas"]', acro: '.wui-acro', boost: '.wui-boostside, .wui-boost, .world-fjboost',
  throw: '.wui-throw', orbitreadout: '.wui-orbit', altbar: '.wui-altbar', guide: '.wui-guide', fps: '.wui-bl, .world-fjfps', photo: '[data-lay="photo"]',
  // the sticks (the free view's two, and the pair either side of the throw column on foot), and the two camera sliders
  stickL: '.world-fjrow > :nth-child(1), .wui-throw .wui-row > :first-child:not(.world-throwcol)', stickR: '.world-fjrow > :nth-child(2), .wui-throw .wui-row > :last-child:not(.world-throwcol)', zoomsl: '.wui-camsl > .wui-zoom:not(.wui-tiltsl)', tiltsl: '.wui-camsl > .wui-tiltsl', score: '.wui-score', best: '.wui-best', height: '.wui-height',
};
export const HUD_LABEL_KEY = (id: HudId) => `lay_${id}`;

export function useHudLayout(root: RefObject<HTMLElement | null>, prefs: LayoutPrefs, ctx: Ctx = 'fly') {
  const apply = useCallback(() => {
    const r = root.current; if (!r) return;
    const vw = window.innerWidth, vh = window.innerHeight, res = resolveLayout(prefs, orientOf(vw, vh, ctx), vw, vh);
    for (const id of HUD_IDS) {
      const off = res.offsets[id], hid = res.hidden.includes(id), hor = res.horiz.includes(id);
      r.querySelectorAll<HTMLElement>(HUD_SELECTORS[id]).forEach(el => {
        el.dataset.lay = id; el.style.translate = off ? `${off[0]}px ${off[1]}px` : '';
        if (off && el.offsetWidth) {   // a moved control is kept on the screen (a layout made on a bigger screen, or turned the other way, can put it past the edge)
          const b = el.getBoundingClientRect(), c = clampOffset({ x: b.left, y: b.top, w: b.width, h: b.height }, off, off, vw, vh, 2);
          if (c[0] !== off[0] || c[1] !== off[1]) el.style.translate = `${c[0]}px ${c[1]}px`;
        }
        if (hid) el.setAttribute('data-lay-off', ''); else el.removeAttribute('data-lay-off');
        if (hor) el.setAttribute('data-lay-h', ''); else el.removeAttribute('data-lay-h');
      });
    }
  }, [root, prefs, ctx]);
  useEffect(() => {
    apply(); let raf: ReturnType<typeof setTimeout> | undefined; const soon = () => { clearTimeout(raf); raf = setTimeout(apply, 30); };   // (a timer, not a frame: it must also run while the page is not drawing)
    const r = root.current, mo = r ? new MutationObserver(soon) : null; if (r && mo) mo.observe(r, { childList: true, subtree: true });
    window.addEventListener('resize', soon);
    return () => { mo?.disconnect(); window.removeEventListener('resize', soon); clearTimeout(raf); };
  }, [apply, root]);
  return apply;
}
