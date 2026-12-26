/**
 * Measuring the pen (nothing here runs unless the address has `?perf` or `?pen=`).
 *
 * `?perf` shows a small readout (frame gaps, what `apply` costs, WebGL draws and texture uploads a second, React renders) and keeps the same text in `window.__penPerfTxt`.
 * For the native pen it lists every part of a frame (`penMark` in NativePen.tsx): its time, its share, how many drawings and how much picture they covered, and says what draws the canvas.
 * The pen draws, and paints its oaks, in a worker where the browser can (penWorkerClient.ts); `?pen=noworker` keeps it all on the page.
 * (nopollen: only the pollen and leaves, nofly: only the fireflies)
 * `?pen=a,b,c` switches parts of the pen off, to see which one the choppiness comes from (the flags are also data attributes on <html>, which app.css reads):
 *   wild (birds with compiled texture pages, penWildlife.ts, plus the hare, fox and frog: ON by default now; `nowild` turns it off), nobirdupload (the old bird canvases are not sent to the GPU again: birds only, unlike noupload),
 *   nofx (fireflies, pollen, leaves), nofilter (the night CSS filter), noblend (mix-blend-mode), noupload (oaks and birds are not sent to the GPU again), halfres (WebGL canvases at half the pixel ratio),
 *   onpage (the meadow, Arthur and Bóbr are painted by the page, not by their workers),
 *   blocks (outlines what Arthur cannot walk through, penSolids.ts).
 */
import { PerfPanel, tone, v, type Part, type Section } from '../screens/perfpanel';
import type { PenPerf } from './penGl';

export type PenFlag = 'noworker' | 'nofx' | 'nopollen' | 'nofly' | 'nofilter' | 'noblend' | 'noupload' | 'halfres' | 'wild' | 'nowild' | 'eco' | 'nobirdupload' | 'vindex' | 'noenvlru' | 'nogrow' | 'nopondplants' | 'oldclouds' | 'blocks' | 'caves' | 'onpage';
const search = typeof location === 'undefined' ? '' : location.search;
const params = new URLSearchParams(search);
export const penFlags: ReadonlySet<string> = new Set((params.get('pen') ?? '').split(',').filter(Boolean));
export const penFlag = (f: PenFlag) => penFlags.has(f);
/** the wildlife (birds and the hare, fox and frog drawn from compiled texture pages) is on for everyone; `?pen=nowild` is the way back to the old canvas birds and no ground animals (`?pen=wild` still works and means the same as nothing) */
export const wildOn = !penFlags.has('nowild');
/** `?pen=eco`: the hare, fox and frogs live in a closed ecosystem (domain/foodweb, penEcology.ts) instead of wandering alone */
export const ecoOn = wildOn && penFlags.has('eco');
/** `?pen=lod2` pins every tree to a level of detail (penLod.ts), for A/B runs; undefined: by size */
export const lodPin: 0 | 1 | 2 | 3 | undefined = ([0, 1, 2, 3] as const).find(n => penFlags.has(`lod${n}`));
/** how often the fireflies' picture is redrawn at night (`?lifehz=30` to try another; the pen is pixel art, so a stepped drift looks right, and every redraw of a full-size canvas costs the browser a composite) */
/** the wildlife texture budget, in MiB (`?wildmb=4` to try a small one; 16 is the roadmap's start for a phone) */
export const wildBudgetMiB = Math.max(1, Number(params.get('wildmb')) || 16);
export const lifeHz = Math.max(4, Math.min(60, Number(params.get('lifehz')) || 8));
export const perfOn = params.has('perf') || (typeof location !== 'undefined' && /[?&]perf\b/.test(location.hash));   // (`?perf` before the # or after it)

/** counters bumped by the pen's own code (a plain object: nothing happens when nobody reads them) */
export const penCount = { renders: 0, /** the governor's level now (0 full) and its density, for the readout */ quality: 0, density: 1 };

if (typeof document !== 'undefined') for (const f of penFlags) document.documentElement.setAttribute(`data-pen-${f}`, '');

/** what has been painted on any 2D canvas of the page so far, counted only with `?perf`: drawing calls, and the picture area they covered (in pixels) */
const painted = { calls: 0, px: 0 };
if (perfOn && typeof CanvasRenderingContext2D !== 'undefined') {
  const P = CanvasRenderingContext2D.prototype, area = (c: HTMLCanvasElement, w: number, h: number) => { painted.calls++; painted.px += Math.min(Math.abs(w), c.width) * Math.min(Math.abs(h), c.height); };
  const { drawImage, fillRect, clearRect, putImageData } = P;
  P.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
    const src = a[0] as { width: number; height: number };
    if (a.length >= 9) area(this.canvas, a[7] as number, a[8] as number); else if (a.length >= 5) area(this.canvas, a[3] as number, a[4] as number); else area(this.canvas, src.width, src.height);
    return (drawImage as (...a: unknown[]) => void).apply(this, a);
  } as typeof drawImage;
  P.fillRect = function (x, y, w, h) { area(this.canvas, w, h); fillRect.call(this, x, y, w, h); };
  P.clearRect = function (x, y, w, h) { area(this.canvas, w, h); clearRect.call(this, x, y, w, h); };
  P.putImageData = function (this: CanvasRenderingContext2D, ...a: unknown[]) { const d = a[0] as ImageData; area(this.canvas, d.width, d.height); return (putImageData as (...a: unknown[]) => void).apply(this, a); } as typeof putImageData;
}
/** the native pen's frame, part by part: [ms, drawing calls, pixels] since the readout last took them, the frame now being drawn, and the last whole one */
let frameParts: Record<string, [number, number, number]> = {}, frameNow: Record<string, number> = {}, frameLast: { ms: number; parts: Record<string, number> } | null = null, markAt = 0, markCalls = 0, markPx = 0;
/** The time and the drawing since the last mark go to this part of the frame; with no name, a frame begins; `end`: that was the last part of it. (With `?perf` only.) */
export function penMark(part = '', end = false) {
  if (!perfOn) return;
  const t = performance.now();
  if (!part) frameNow = {};
  else {
    const sum = frameParts[part] ??= [0, 0, 0], ms = t - markAt;
    sum[0] += ms; sum[1] += painted.calls - markCalls; sum[2] += painted.px - markPx; frameNow[part] = (frameNow[part] ?? 0) + ms;
  }
  if (end) frameLast = { ms: Object.values(frameNow).reduce((a, b) => a + b, 0), parts: frameNow };
  markAt = performance.now(); markCalls = painted.calls; markPx = painted.px;
}
/** What the browser says draws WebGL (a name like "llvmpipe" is the processor, not a graphics card). */
const rendererName = () => { try { const gl = document.createElement('canvas').getContext('webgl'); if (!gl) return 'none'; const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return name; } catch { return '?'; } };

const pct = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);

if (perfOn && typeof window !== 'undefined') {
  const w = window as { __penPerf?: PenPerf; __penPerfTxt?: string };
  const pf: PenPerf = w.__penPerf ?? (w.__penPerf = { applyMs: [], frames: 0, stageDraws: 0, layerDraws: 0, contexts: 0, uploads: 0 });
  let panel: PerfPanel | null = null, renderer: string | undefined;
  let last = 0, t0 = 0, gaps: number[] = [], worst = 0, seenFrames = 0, seenStage = 0, seenLayer = 0, seenUp = 0, seenRenders = 0, seenAnimal = 0, seenBmp = 0, seenPages = 0, seenBytes = 0, hitches: string[] = [];
  const raf = (now: number) => {
    requestAnimationFrame(raf);
    if (last) { const g = now - last; gaps.push(g); if (g > worst) worst = g; if (g > 50) { const f = frameLast, top = f ? Object.entries(f.parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, ms]) => `${k} ${ms.toFixed(0)}`).join(', ') : ''; hitches = [`${g.toFixed(0)} ms gap at ${(now / 1000).toFixed(1)} s${f ? `: drawing ${f.ms.toFixed(0)} (${top}), rest ${Math.max(0, g - f.ms).toFixed(0)}` : ''}`, ...hitches].slice(0, 6); } frameLast = null; }
    last = now;
    if (!t0) { t0 = now; return; }
    if (now - t0 < 2000) return;
    const secs = (now - t0) / 1000;
    t0 = now;
    const ap = pf.applyMs.splice(0), fr = pf.frames - seenFrames, sd = pf.stageDraws - seenStage, ld = pf.layerDraws - seenLayer, up = (pf.uploads ?? 0) - seenUp, rn = penCount.renders - seenRenders;
    const vy = pf.valley, vq = vy?.queries ?? 0, vc = vy?.candidates ?? 0, vr = vy?.returned ?? 0, vs = vy?.sortMs ?? 0; const vrp = vy?.repaints ?? {}, vib = vy?.imageBytes ?? 0, vie = vy?.imageEvictions ?? 0; if (vy) pf.valley = { queries: 0, candidates: 0, returned: 0, sortMs: 0 };
    const an = (pf.animalDraws ?? 0) - seenAnimal, bm = (pf.bitmapTransfers ?? 0) - seenBmp, pu = (pf.pageUploads ?? 0) - seenPages, ub = (pf.uploadedBytes ?? 0) - seenBytes;
    seenAnimal = pf.animalDraws ?? 0; seenBmp = pf.bitmapTransfers ?? 0; seenPages = pf.pageUploads ?? 0; seenBytes = pf.uploadedBytes ?? 0;
    seenFrames = pf.frames; seenStage = pf.stageDraws; seenLayer = pf.layerDraws; seenUp = pf.uploads ?? 0; seenRenders = penCount.renders;
    const gp95 = pct(gaps, 0.95), fps = gaps.length / secs;
    const ecoTxt = (w as { __penEco?: { text(): string } }).__penEco?.text();
    const sections: Section[] = [
      { id: 'frame', title: 'Pen frames', open: true, head: [v(fps, tone(fps, 55, 30, true)), ' fps  gap p95 ', v(gp95, tone(gp95, 20, 34), 1), ' max ', v(worst, tone(worst, 34, 60))], rows: [
        ['frames ', v(gaps.length), '  worst gap ', v(worst, tone(worst, 34, 60), 1), ' ms'],
        ['gap p50 ', v(pct(gaps, 0.5), 'n', 1), ' p95 ', v(gp95, tone(gp95, 20, 34), 1), ' p99 ', v(pct(gaps, 0.99), tone(pct(gaps, 0.99), 34, 60), 1)],
      ] },
      { id: 'js', title: 'Pen JS', open: true, head: [v(pct(ap, 0.95), tone(pct(ap, 0.95), 2, 5), 2), ' ms p95'], rows: [
        ['apply p50 ', v(pct(ap, 0.5), 'n', 2), ' p95 ', v(pct(ap, 0.95), tone(pct(ap, 0.95), 2, 5), 2), ' max ', v(pct(ap, 1), 'n', 2), ' ms (', v(fr / secs, 'n', 0), ' a second)'],
        ['React renders of the scene ', v(rn / secs, tone(rn / secs, 0.2, 1), 2), ' a second'],
      ] },
      { id: 'gpu', title: 'Pen GPU', open: true, head: [v(sd / secs, 'n', 0), ' draws, ', v(up / secs, tone(up / secs, 20, 60), 0), ' uploads a second'], rows: [
        ['stage draws ', v(sd / secs, 'n', 1), ' a second, layer draws ', v(ld / Math.max(1, sd), 'n', 1), ' each (', v(ld / secs, 'n', 0), ' a second)'],
        ['texture uploads ', v(up / secs, tone(up / secs, 20, 60), 1), ' a second; contexts ', v(pf.contexts, 'n', 0)],
        ['animals: draws ', v(an / secs, 'n', 1), ' a second, bird bitmap transfers ', v(bm / secs, tone(bm / secs, 1, 5), 1), ' a second, page uploads ', v(pu, 'n', 0), ' (', v(ub / 1024, 'n', 0), ' KiB) page loads ', v(pf.pageLoads ?? 0, 'n', 0)],
        ['valley rows: queries ', v(vq, 'n', 0), ', ', v(vq ? vc / vq : 0, 'n', 1), ' candidates each, ', v(vq ? vr / vq : 0, 'n', 1), ' returned, sort ', v(vs, 'n', 2), ' ms'],
        ['valley pictures ', v(vib / 1048576, 'n', 1), ' MiB, ', v(vie, 'n', 0), ' let go'],
        ['valley repaints: ' + (Object.entries(vrp).map(([k, n]) => `${k} ${n}`).join(', ') || 'none')],
        ...(ecoTxt ? [[['ecosystem ' + ecoTxt, 'dim'] as const]] : []),
        ['flags ', [[...penFlags].join(',') || 'none', 'dim'], '  quality level ', v(penCount.quality, penCount.quality > 0 ? 'warn' : 'good'), ' density ', v(penCount.density, 'n', 2)],
      ] },
    ];
    // the native pen: every part of its frame, the dearest first
    const whole = Object.entries(frameParts); frameParts = {};
    if (whole.length && fr > 0) {
      renderer ??= rendererName();
      const total = whole.reduce((a, [, p]) => a + p[0], 0) / fr, between = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length), calls = whole.reduce((a, [, p]) => a + p[1], 0) / fr, mpx = whole.reduce((a, [, p]) => a + p[2], 0) / fr / 1e6;
      const cv = document.querySelector<HTMLCanvasElement>('canvas.scene-gl'), sky = whole.find(([k]) => k === 'sky')?.[1], pace = sky && sky[2] / fr > 5e5 ? sky[0] / (sky[2] / 1e6) : NaN;   // (the sky is big plain fills: next to nothing for a graphics card, milliseconds for the processor)
      const cell = (n: number, w: number, digits = 0) => n.toFixed(digits).padStart(w);
      sections.push({ id: 'native', title: 'Pen frame, part by part', open: true, head: [v(total, tone(total, 10, 25), 1), ' ms drawing, ', v(Math.max(0, between - total), tone(Math.max(0, between - total), 12, 30), 1), ' ms the rest'], rows: [
        ['part                         ms    %  draws   Mpx'],
        ...whole.sort((a, b) => b[1][0] - a[1][0]).map(([k, [ms, n, px]]): Part[] => { const m = ms / fr; return [k.padEnd(25), v(cell(m, 6, 1), tone(m, 3, 10)), cell(total ? m / total * 100 : 0, 5), cell(n / fr, 7), cell(px / fr / 1e6, 6, 1)]; }),
        ['all'.padEnd(25), v(cell(total, 6, 1)), cell(100, 5), cell(calls, 7), cell(mpx, 6, 1)],
        ['the rest is the browser putting the page together, waiting for the screen or the graphics card, and other code'],
        ['picture ', v(cv ? `${cv.width}x${cv.height}` : '?'), ' (', v(cv ? cv.width * cv.height / 1e6 : 0, 'n', 1), ' Mpx), each pixel ', v(cv ? +(cv.getBoundingClientRect().width * devicePixelRatio / cv.width).toFixed(2) + '' : '?'), ' dots of the screen wide (display scale ', v(devicePixelRatio, 'n', 2), ')'],
        ['drawn by ', isNaN(pace) ? v('? (sky too small to tell)', 'dim') : pace > 1.5 ? v('the processor: slow', 'bad') : v('the graphics card', 'good'), isNaN(pace) ? '' : `, judged by the sky (${pace.toFixed(1)} ms a Mpx)`],
        ['WebGL on ', v(renderer)],
      ] });
    }
    const parts = pf.parts ?? {}; pf.parts = {};
    const per = (k: string) => (fr > 0 ? (parts[k] ?? 0) / fr : 0);
    if (!whole.length) sections.push({ id: 'parts', title: 'Pen update parts', open: true, head: [v(Object.values(parts).reduce((a, b) => a + b, 0) / Math.max(1, fr), 'n', 2), ' ms a frame'], rows: [
      ['place ', v(per('place'), tone(per('place'), 0.5, 1.5), 2), ' flies ', v(per('flies'), tone(per('flies'), 0.5, 1.5), 2), ' stages ', v(per('stages'), tone(per('stages'), 0.5, 1.5), 2), ' haze ', v(per('haze'), 'n', 2)],
      ['birds ', v(per('birds'), tone(per('birds'), 1, 3), 2), ' trees ', v(per('trees'), tone(per('trees'), 1, 3), 2), ' wind+life ', v(per('wind+life'), tone(per('wind+life'), 0.5, 1.5), 2), ' gl ', v(per('tail+gl'), tone(per('tail+gl'), 1, 3), 2), ' (ms a frame)'],
    ] });
    w.__penPerfTxt = sections.map(s => `[${s.title}] ` + s.rows.map(r => r.map(p => (typeof p === 'string' ? p : p[0])).join('')).join(' | ')).join('\n') + (hitches.length ? '\n[Hitches] ' + hitches.join('; ') : '');
    if (!panel && document.body) panel = new PerfPanel('monospace');
    panel?.update(sections, hitches);
    gaps = []; worst = 0;
  };
  requestAnimationFrame(raf);
}
