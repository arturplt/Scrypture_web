#!/usr/bin/env node
/**
 * Pen performance probe: how much a frame of the pen's scenery costs, in a real browser, in three situations: Bóbr asleep (the scene idle but for the
 * wind), Bóbr walking, and night. Per situation it reports the time between frames (p50 / p95 / p99), the time the scene itself spends per frame
 * (PenScene's `apply`, which includes the WebGL drawing: JS/driver time on the main thread, not GPU time), and the drawing done per frame.
 *
 *   npm run dev                                  (in another terminal; or set PROBE_URL)
 *   PROBE_GL=1 node scripts/pen-perf-probe.mjs      software WebGL (SwiftShader): numbers are only good for comparing before and after
 *   PROBE_GPU=1 node scripts/pen-perf-probe.mjs     this machine's real GPU through ANGLE/GL (when the browser can use it)
 *   PROBE_SECS=10  PROBE_SIZE=400x900  PROBE_URL=http://localhost:5199/  CHROME=/path/to/chrome
 *   PROBE_QUERY='?pen=wild&quality=0'  appended to the address (the same flags the page reads); PROBE_SEED=7  makes Math.random repeatable, so the same birds and wandering come back (the clock is the machine's: set the scenario hour instead)
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (typeof WebSocket === 'undefined') {
  const r = spawnSync(process.execPath, ['--experimental-websocket', ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const URL_ = (process.env.PROBE_URL ?? 'http://localhost:5199/') + (process.env.PROBE_QUERY ?? ''), SECS = Number(process.env.PROBE_SECS ?? 10);
const [W, H] = (process.env.PROBE_SIZE ?? '400x900').split('x').map(Number), PORT = 9445;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = process.env.CHROME ?? ['chromium', 'chromium-browser', 'google-chrome'].map(c => spawnSync('which', [c], { encoding: 'utf8' })).find(r => r.status === 0)?.stdout.trim();
if (!chrome) { console.error('no Chromium found (set CHROME)'); process.exit(1); }
const flags = process.env.PROBE_GPU ? ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl'] : process.env.PROBE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [];
const profile = mkdtempSync(join(tmpdir(), 'pen-perf-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, ...flags, 'about:blank'], { stdio: 'ignore' });
const done = code => { try { proc.kill('SIGKILL'); } catch { /* gone */ } try { rmSync(profile, { recursive: true, force: true }); } catch { /* left behind */ } process.exit(code); };

let targets;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); } catch { await sleep(200); } }
const page = targets?.find(t => t.type === 'page');
if (!page) { console.error('Chromium did not start'); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => (ws.onopen = r));
let id = 0; const waiting = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async expression => { const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails)); return m.result?.result?.value; };

const hourZone = hour => { const n = (hour - new Date().getUTCHours() + 24) % 24; return n === 0 ? 'Etc/GMT' : n <= 14 ? `Etc/GMT-${n}` : `Etc/GMT+${24 - n}`; };
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 });
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__penPerf = { applyMs: [], frames: 0, stageDraws: 0, layerDraws: 0, contexts: 0 };' });
if (process.env.PROBE_SEED) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let a = ${Number(process.env.PROBE_SEED) >>> 0}; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();` });
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return +(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0).toFixed(2); };

// Bóbr sleeps at night (the scene is idle but for the wind); at midday he walks about; at 22:00 it is dark but he is awake
const scenarios = [['idle (asleep)', 2], ['walking (day)', 12], ['night, walking', 21]];
const out = {};
for (const [name, hour] of scenarios) {
  await send('Emulation.setTimezoneOverride', { timezoneId: hourZone(hour) });
  await send('Page.navigate', { url: URL_ }); await sleep(2500);
  await run(`localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}})); 1`);
  await send('Page.navigate', { url: URL_ }); await sleep(4000);
  const r = JSON.parse(await run(`(async () => {
    const pf = window.__penPerf; pf.applyMs.length = 0; pf.frames = 0; pf.stageDraws = 0; pf.layerDraws = 0;
    const gaps = []; let last = performance.now(); const t0 = last;
    await new Promise(res => { const f = t => { gaps.push(t - last); last = t; if (t - t0 < ${SECS * 1000}) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return JSON.stringify({ gaps: gaps.slice(1), applyMs: pf.applyMs, frames: pf.frames, stageDraws: pf.stageDraws, layerDraws: pf.layerDraws, contexts: pf.contexts, animal: { draws: pf.animalDraws ?? 0, bitmapTransfers: pf.bitmapTransfers ?? 0, pageUploads: pf.pageUploads ?? 0, uploadedBytes: pf.uploadedBytes ?? 0, pageLoads: pf.pageLoads ?? 0, evictions: pf.evictions ?? 0, residentBytes: pf.residentBytes ?? 0 }, canvases: [...document.querySelectorAll('canvas.scene-gl')].map(c => c.width + 'x' + c.height), gl: document.querySelectorAll('.scene[data-gl]').length });
  })()`));
  out[name] = {
    seconds: SECS, webglStages: r.gl, canvases: r.canvases.join(' '), contexts: r.contexts,
    frame_interval_ms: { p50: pct(r.gaps, 0.5), p95: pct(r.gaps, 0.95), p99: pct(r.gaps, 0.99) },
    scene_ms_per_frame: { p50: pct(r.applyMs, 0.5), p95: pct(r.applyMs, 0.95), p99: pct(r.applyMs, 0.99), mean: +(r.applyMs.reduce((n, x) => n + x, 0) / (r.applyMs.length || 1)).toFixed(2) },
    scene_frames_per_second: +(r.frames / SECS).toFixed(1),
    animals_since_page_load: r.animal,
    stage_draws_per_second: +(r.stageDraws / SECS).toFixed(1), layer_draws_per_second: +(r.layerDraws / SECS).toFixed(0),
  };
}
console.log(JSON.stringify({ mode: process.env.PROBE_GPU ? 'real GPU (ANGLE/GL)' : process.env.PROBE_GL ? 'software WebGL' : 'default flags', ...out }, null, 1));
done(0);
