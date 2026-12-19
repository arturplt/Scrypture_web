/**
 * The development inspector: a collapsible panel for steering the weather and looking inside the sky. Plain DOM, no React, nothing in production
 * (only imported behind `import.meta.env.DEV`). Open any page with `?clouds=debug`.
 */
import { debug, VIEWS, type ViewName } from './cloudDebug';
import { PRESETS, SEQUENCES, type Preset } from './weatherController';
import { QUALITY, QUALITY_ORDER, type QualityName } from './quality';
import { FAMILY_IDS } from './defs';
import { STRIDE } from './instances';
import { STAGE_NAMES } from './simulation';
import { atmosAt, newAtmos, windTweak } from './weather';
import type { Atmosphere } from './atmosphere';

const hue = (n: number, s = 70, l = 55) => `hsl(${(Math.imul(n | 0, 2654435761) >>> 0) % 360} ${s}% ${l}%)`;

export function installCloudInspector(getAtmo: () => Atmosphere | null): () => void {
  const root = document.createElement('details');
  root.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;background:rgba(10,14,22,.92);color:#cfe;font:11px/1.35 monospace;padding:4px 8px;max-width:310px;max-height:92vh;overflow:auto;border:1px solid #356;border-radius:4px;';
  root.open = true;
  const sum = document.createElement('summary'); sum.textContent = 'Cloud inspector'; sum.style.cursor = 'pointer'; root.append(sum);
  const body = document.createElement('div'); root.append(body);
  const overlay = document.createElement('canvas'); overlay.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:99998;image-rendering:pixelated;';
  document.body.append(root, overlay);
  debug.on = true;

  const row = (label: string, el: HTMLElement) => { const r = document.createElement('label'); r.style.cssText = 'display:flex;gap:6px;align-items:center;margin:2px 0;'; const t = document.createElement('span'); t.textContent = label; t.style.cssText = 'width:96px;flex:none'; r.append(t, el); body.append(r); return r; };
  const select = (opts: readonly string[], on: (v: string) => void, cur?: string) => { const s = document.createElement('select'); s.style.cssText = 'flex:1;background:#123;color:#cfe;'; for (const o of opts) { const e = document.createElement('option'); e.value = e.textContent = o; s.append(e); } if (cur) s.value = cur; s.onchange = () => on(s.value); return s; };
  const slider = (min: number, max: number, step: number, val: number, on: (v: number) => void, show?: (v: number) => string) => {
    const w = document.createElement('span'); w.style.cssText = 'display:flex;flex:1;gap:4px;align-items:center'; const i = document.createElement('input'); i.type = 'range'; i.min = String(min); i.max = String(max); i.step = String(step); i.value = String(val); i.style.flex = '1';
    const o = document.createElement('span'); o.style.cssText = 'width:44px;text-align:right'; const upd = () => { o.textContent = show ? show(+i.value) : i.value; }; i.oninput = () => { upd(); on(+i.value); }; upd(); w.append(i, o); return w;
  };
  const button = (text: string, on: () => void) => { const b = document.createElement('button'); b.textContent = text; b.onclick = on; b.style.cssText = 'background:#235;color:#cfe;border:1px solid #468;margin:2px 2px 2px 0;cursor:pointer;'; return b; };

  const A = () => getAtmo();
  row('weather', select(['(natural)', ...PRESETS], v => { const a = A(); if (a) a.controller.set(v === '(natural)' ? null : v as Preset, a.sim.t, 240); }));
  row('', button('apply now (no easing)', () => { const a = A(); const sel = body.querySelector('select') as HTMLSelectElement | null; if (a && sel) a.forceWeather(sel.value === '(natural)' ? null : sel.value as Preset); }));
  row('sequence', select(['(none)', ...Object.keys(SEQUENCES)], v => { const a = A(); if (!a) return; if (v === '(none)') a.controller.stopSequence(); else a.controller.runSequence(v, a.sim.t); }));
  row('time of day', slider(0, 24, 0.25, 12, v => { debug.hour = v; const a = A(); if (a) a.hourOffset = 0; }, v => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')}`));
  row('', button('clock: scene', () => { debug.hour = null; }));
  row('wind speed', slider(0, 3, 0.05, 1, v => { windTweak.scale = v; A()?.regenerate(); }, v => `×${v.toFixed(2)}`));
  row('wind dir', slider(-3.14, 3.14, 0.05, 0, v => { windTweak.rot = v; A()?.regenerate(); }, v => `${Math.round(v * 57.3)}°`));
  row('humidity', slider(-0.5, 0.5, 0.02, 0, v => { const a = A(); if (a) { a.offset.humidity = v; } }));
  row('temperature', slider(-20, 20, 1, 0, v => { const a = A(); if (a) a.offset.temperature = v; }, v => `${v}°`));
  row('instability', slider(-0.5, 0.5, 0.02, 0, v => { const a = A(); if (a) a.offset.instability = v; }));
  row('front', slider(-0.5, 0.5, 0.02, 0, v => { const a = A(); if (a) a.offset.front = v; }));
  row('coverage', slider(0, 3, 0.05, 1, v => { const a = A(); if (a) { a.env.coverage = v; } }, v => `×${v.toFixed(2)}`));
  const seed = document.createElement('input'); seed.type = 'number'; seed.style.cssText = 'flex:1;background:#123;color:#cfe;width:80px'; row('formation seed', seed);
  row('', button('regenerate', () => { const a = A(); if (!a) return; if (seed.value !== '') a.env.seed = +seed.value; a.regenerate(); }));
  row('quality', select(QUALITY_ORDER, v => { const a = A(); if (a) { a.setQuality(v as QualityName); } }));
  row('sim speed', slider(0, 200, 1, 1, v => { const a = A(); if (a) a.sim.speed = v; }, v => `×${v}`));
  const fz = document.createElement('input'); fz.type = 'checkbox'; fz.onchange = () => { const a = A(); if (a) a.sim.frozen = fz.checked; }; row('freeze', fz);
  row('view', select(VIEWS, v => { debug.view = v as ViewName; }, 'final'));
  const stats = document.createElement('pre'); stats.style.cssText = 'margin:4px 0 0;white-space:pre-wrap'; body.append(stats);

  let last = performance.now(), frames = 0, acc = 0, timer = 0;
  const loop = () => {
    const now = performance.now(); frames++; acc += now - last; last = now;
    if (acc >= 500) { debug.fps = frames * 1000 / acc; debug.frameMs = acc / frames; frames = 0; acc = 0; render(); }
    timer = requestAnimationFrame(loop);
  };
  if (!seed.value && A()) seed.value = String(A()!.env.seed);
  loop();

  function render() {
    const a = A(), h = debug.host; if (!a || !h) { stats.textContent = 'waiting for a sky…'; return; }
    if (!seed.value) seed.value = String(a.env.seed);
    const s = a.sim.stats, w = a.getWeatherAt(0, 0), at = atmosAt(a.env, a.sim.t, 0, 0, newAtmos());
    stats.textContent = [
      `now: ${w.preset}   coverage ${(w.coverage * 100).toFixed(0)}%   rain ${w.precipitation.toFixed(2)}`,
      `T ${at.temperature.toFixed(1)}°  RH ${at.humidity.toFixed(2)}  inst ${at.instability.toFixed(2)}  front ${at.front.toFixed(2)}`,
      `wind ${a.getWindAtAltitude(3000).speed.toFixed(1)} m/s @3km   hour ${at.hour.toFixed(1)}`,
      `fps ${debug.fps.toFixed(0)}  frame ${debug.frameMs.toFixed(1)} ms`,
      `formations ${s.formations}  sprites ${s.drawn}/${s.records}  culled ${s.culled}`,
      `draw calls ${h.drawer.stats.drawCalls} (${h.drawer.kind})  tex ${(h.drawer.stats.textureBytes / 1048576).toFixed(2)} MB`,
      `sim ${a.timers.sim.toFixed(2)} ms  shadow+light ${a.timers.shadow.toFixed(2)} ms  render ${debug.renderMs.toFixed(2)} ms`,
      `quality ${a.quality.name} (${QUALITY[a.quality.name].spriteBudget} sprites)  mask ${a.mask.size}²`,
    ].join('\n');
  }

  // overlays: drawn over the page from the sprites the scene drew last
  const og = overlay.getContext('2d')!;
  const draw = () => {
    const h = debug.host, a = A(); requestAnimationFrame(draw);
    const v = debug.view;
    og.clearRect(0, 0, overlay.width, overlay.height);
    if (!h || !a || !['shadow mask', 'cloud bounds', 'formation groups', 'altitude layers', 'lifecycle states', 'precipitation'].includes(v)) return;
    const cv = h.drawer.kind === 'webgl2' || true ? (h.overlay ?? null) : null; if (!cv) return;
    const r = cv.getBoundingClientRect(), sx = r.width / h.params.width, sy = r.height / h.params.height;
    overlay.width = innerWidth; overlay.height = innerHeight;
    if (v === 'shadow mask') {
      a.wantMask(); const m = a.mask, img = og.createImageData(m.size, m.size);
      for (let i = 0; i < m.data.length; i++) { img.data[i * 4 + 3] = m.data[i] * 0.8; img.data[i * 4 + 2] = 30; }
      const t = document.createElement('canvas'); t.width = t.height = m.size; t.getContext('2d')!.putImageData(img, 0, 0);
      og.imageSmoothingEnabled = false; og.drawImage(t, r.left, r.top, Math.min(r.width, 256), Math.min(r.width, 256)); og.strokeStyle = '#fff'; og.strokeRect(r.left, r.top, Math.min(r.width, 256), Math.min(r.width, 256)); return;
    }
    const d = h.buf.data, R = a.sim.records;
    og.lineWidth = 1; og.font = '9px monospace';
    for (let k = 0; k < h.buf.count; k++) {
      const o = k * STRIDE, rec = h.buf.rec[k], sc = Math.abs(d[o + 2]) * h.params.pxScale, flip = d[o + 2] < 0, rw = d[o + 6] * sc, rh = d[o + 7] * sc;
      const px = (flip ? d[o + 6] - d[o + 8] : d[o + 8]) * sc, x = r.left + (d[o] - px) * sx, y = r.top + (d[o + 1] - d[o + 9] * sc) * sy;
      const fo = a.sim.formationOf(R.form[rec]);
      const col = v === 'formation groups' ? hue(R.form[rec]) : v === 'altitude layers' ? hue(R.layer[rec] * 60 + 7, 80, 60) : v === 'lifecycle states' ? hue((fo?.stage ?? 0) * 70 + 20, 85, 55) : v === 'precipitation' ? ((fo?.precip ?? 0) > 0.02 ? '#4af' : '#345') : '#0f0';
      og.strokeStyle = col; og.strokeRect(x, y, rw * sx, rh * sy);
      if (v !== 'cloud bounds') { og.fillStyle = col; og.fillText(v === 'lifecycle states' ? STAGE_NAMES[fo?.stage ?? 0] : v === 'altitude layers' ? `L${R.layer[rec]} ${Math.round(R.alt[rec])}m` : v === 'precipitation' ? ((fo?.precip ?? 0) > 0 ? `rain ${(fo!.precip).toFixed(2)}` : FAMILY_IDS[R.fam[rec]]) : `#${(R.form[rec] >>> 0).toString(16).slice(-4)}`, x + 2, y + 10); }
    }
  };
  draw();
  return () => { cancelAnimationFrame(timer); root.remove(); overlay.remove(); debug.on = false; debug.view = 'final'; debug.hour = null; windTweak.rot = 0; windTweak.scale = 1; };
}
