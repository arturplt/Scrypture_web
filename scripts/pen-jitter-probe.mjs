#!/usr/bin/env node
/**
 * Pen jitter probe: loads the app in headless Chromium (fresh profile, onboarding skipped) and, for a while, records every animation frame the on-screen
 * position of the Start Here sign, the grass strip that moves at Bóbr's own speed, and Bóbr himself. Then it reports what makes pixel art look unsteady:
 *
 *   fractional   share of frames where a thing sits on a part of a pixel (pixel art shimmers when it does)
 *   in_step      while walking: how often the sign and the strip it stands on take the same step in the same frame (a strip a frame behind makes the sign slip)
 *   slip         how many pixels a frame the sign slides on the ground it stands on (near 0 is right; a layer a frame behind makes it as large as one step)
 *   subpixel     how many different fractions of a pixel Bóbr is drawn at (few is steady: a constant fraction does not crawl, a changing one does)
 *   stepCV       how uneven the sign's step is from frame to frame while walking (0 is perfectly even)
 *   dt           the time between frames
 *
 *   npm run dev            (in another terminal; or set PROBE_URL)
 *   node scripts/pen-jitter-probe.mjs                 PROBE_URL=http://localhost:5199/  PROBE_SECS=15  PROBE_SIZE=400x900
 *   CHROME=/path/to/chrome node scripts/pen-jitter-probe.mjs
 *   PROBE_GL=1 node scripts/pen-jitter-probe.mjs     (software WebGL: the pen's shader path, where the grass and clouds sway)
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (typeof WebSocket === 'undefined') {
  const r = spawnSync(process.execPath, ['--experimental-websocket', ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const URL_ = process.env.PROBE_URL ?? 'http://localhost:5199/', SECS = Number(process.env.PROBE_SECS ?? 15);
const [W, H] = (process.env.PROBE_SIZE ?? '400x900').split('x').map(Number), PORT = 9444;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = process.env.CHROME ?? ['chromium', 'chromium-browser', 'google-chrome'].map(c => spawnSync('which', [c], { encoding: 'utf8' })).find(r => r.status === 0)?.stdout.trim();
if (!chrome) { console.error('no Chromium found (set CHROME)'); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'pen-probe-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, ...(process.env.PROBE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []), 'about:blank'], { stdio: 'ignore' });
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

// Bóbr sleeps (and stands still) at night, and the sky changes with the clock: the page runs in a time zone where it is about midday
const north = (12 - new Date().getUTCHours() + 24) % 24;
await send('Emulation.setTimezoneOverride', { timezoneId: north === 0 ? 'Etc/GMT' : north <= 14 ? `Etc/GMT-${north}` : `Etc/GMT+${24 - north}` });
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__penPerf = { applyMs: [], frames: 0, stageDraws: 0, layerDraws: 0, contexts: 0 };' });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 });
await send('Page.navigate', { url: URL_ }); await sleep(2500);
await run(`localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}})); 1`);
await send('Page.navigate', { url: URL_ }); await sleep(3500);

const rows = await run(`(async () => {
  const sign = document.querySelector('.pen-sign'), strip = document.querySelector('.scene-signline .scene-track'), bobr = document.querySelector('.pen .bobr-img'), pen = document.querySelector('.pen');
  if (!sign || !strip || !bobr) return null;
  const out = [], t0 = performance.now();
  await new Promise(res => { const f = t => { const a = sign.getBoundingClientRect(), c = bobr.getBoundingClientRect(), bl = window.__penPerf && window.__penPerf.signStripX !== undefined ? window.__penPerf.signStripX : strip.getBoundingClientRect().left; out.push([t, a.left, bl, c.left, c.top, pen.dataset.act]); if (t - t0 < ${SECS * 1000}) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return out;
})()`);
if (process.env.PROBE_DEBUG) console.log(await run(`JSON.stringify({rm: matchMedia('(prefers-reduced-motion: reduce)').matches, hour: new Date().getHours(),  emo: document.querySelector('.emoticon')?.getAttribute('aria-label'), act: document.querySelector('.pen')?.dataset.act, hash: location.hash})`));
if (!rows) { console.error('the pen is not on the page (sign, strip or Bóbr missing)'); done(1); }

const frac = x => Math.abs(x - Math.round(x)) > 0.01;
const share = i => (rows.filter(r => frac(r[i])).length / rows.length * 100).toFixed(0) + '%';
const step = i => rows.slice(1).map((r, k) => r[i] - rows[k][i]);
const dts = step(0), ds = step(1), dg = step(2);
// walking frames: both the sign and the strip moved, and neither wrapped around
const idx = ds.map((s, k) => k).filter(k => Math.abs(ds[k]) > 0.2 && Math.abs(dg[k]) > 0.2 && Math.abs(ds[k]) < 30 && Math.abs(dg[k]) < 30 && k + 2 < ds.length && k > 0);
const same = (x, y) => Math.abs(x - y) < 0.05, inStep = idx.filter(k => same(ds[k], dg[k])), behind = idx.filter(k => !same(ds[k], dg[k]) && same(ds[k], dg[k + 1])), ahead = idx.filter(k => !same(ds[k], dg[k]) && same(ds[k], dg[k - 1]));
const pct = a => (a.length / (idx.length || 1) * 100).toFixed(0) + '%';
const walk = idx.map(k => Math.abs(ds[k])), mean = walk.reduce((n, x) => n + x, 0) / (walk.length || 1), cv = Math.sqrt(walk.reduce((n, x) => n + (x - mean) ** 2, 0) / (walk.length || 1)) / (mean || 1);
if (process.env.PROBE_DEBUG) { const k0 = idx[5] ?? 0; console.log('sign steps ', ds.slice(k0, k0 + 14).map(x => +x.toFixed(2)).join(' ')); console.log('strip steps', dg.slice(k0, k0 + 14).map(x => +x.toFixed(2)).join(' ')); console.log('dt         ', dts.slice(k0, k0 + 14).map(x => +x.toFixed(0)).join(' ')); }
// how much the sign slips on the ground it stands on: the change from frame to frame of (sign - strip), on walking frames (0 or 1 px is rounding; more is a layer out of step)
const rel = idx.map(k => (rows[k + 1][1] - rows[k + 1][2]) - (rows[k][1] - rows[k][2])).map(Math.abs), slip = rel.reduce((n, x) => n + x, 0) / (rel.length || 1);
const ratio = idx.reduce((n, k) => n + Math.abs(ds[k]), 0) / (idx.reduce((n, k) => n + Math.abs(dg[k]), 0) || 1);
const phases = i => new Set(rows.map(r => Math.round(((r[i] % 1) + 1) % 1 * 100) / 100)).size;
const sorted = [...dts].sort((a, b) => a - b);
console.log(JSON.stringify({
  frames: rows.length, walkingFrames: idx.length, acts: [...new Set(rows.map(r => r[5]))],
  dt_ms: { median: +sorted[sorted.length >> 1].toFixed(1), max: +sorted[sorted.length - 1].toFixed(1) },
  fractional: { sign: share(1), strip: share(2), bobrLeft: share(3), bobrTop: share(4) },
  walking_frames_in_step_with_the_ground: idx.length < 10 ? 'not enough walking' : { inStep: pct(inStep), stripOneFrameBehind: pct(behind), stripOneFrameAhead: pct(ahead) },
  sign_speed_vs_its_ground_strip: +ratio.toFixed(3),
  sign_slip_px_per_frame: +slip.toFixed(2),
  bobr_distinct_subpixel_positions: { left: phases(3), top: phases(4) },
  stepCV: +cv.toFixed(2),
}, null, 1));
done(0);
