#!/usr/bin/env node
/**
 * Pen wind probe: checks the meadow renderer (WebGL path) in a real browser, with software WebGL (SwiftShader), Bóbr asleep so that nothing but the wind moves.
 *
 *   a  roots stay      the bottom rows of the nearest grass strip are pixel-identical between frames, the tips move
 *   b  wind switched   with reduced motion turned on while the page is open, nothing in the grass moves any more; turned off again, it does
 *   c  context lost    one canvas loses its WebGL context: the page's own pictures take over, the scene is not blank, nothing is left over
 *   d  mount / unmount leaving the pen and coming back, five times, leaves exactly three scene canvases and three contexts
 *   e  fallback        with WebGL refused from the start, the page's pictures are shown and move
 *
 *   npm run dev            (in another terminal; or set PROBE_URL)
 *   node scripts/pen-wind-probe.mjs                 PROBE_URL=http://localhost:5199/  PROBE_SIZE=400x900  CHROME=/path/to/chrome
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

if (typeof WebSocket === 'undefined') {
  const r = spawnSync(process.execPath, ['--experimental-websocket', ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const URL_ = process.env.PROBE_URL ?? 'http://localhost:5199/';
const [W, H] = (process.env.PROBE_SIZE ?? '400x900').split('x').map(Number), PORT = 9446;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = process.env.CHROME ?? ['chromium', 'chromium-browser', 'google-chrome'].map(c => spawnSync('which', [c], { encoding: 'utf8' })).find(r => r.status === 0)?.stdout.trim();
if (!chrome) { console.error('no Chromium found (set CHROME)'); process.exit(1); }
const profile = mkdtempSync(join(tmpdir(), 'pen-wind-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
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

// ---- a tiny PNG reader (8-bit RGBA / RGB, no interlace): the frames are compared pixel by pixel
function decodePng(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len); if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; } if (type === 'IDAT') idat.push(data); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(w * h * 4), stride = w * bpp;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      line[x] = (line[x] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (() => { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; })() : 0)) & 255;
    }
    for (let x = 0; x < w; x++) { out[(y * w + x) * 4] = line[x * bpp]; out[(y * w + x) * 4 + 1] = line[x * bpp + 1]; out[(y * w + x) * 4 + 2] = line[x * bpp + 2]; out[(y * w + x) * 4 + 3] = bpp === 4 ? line[x * bpp + 3] : 255; }
    prev = line;
  }
  return { w, h, px: out };
}
const shot = async clip => decodePng(Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } })).result.data, 'base64'));
const diffIn = (a, b, y0, y1) => { let n = 0; for (let y = Math.floor(y0); y < Math.floor(y1); y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4; if (a.px[i] !== b.px[i] || a.px[i + 1] !== b.px[i + 1] || a.px[i + 2] !== b.px[i + 2]) n++; } return n; };
const diffBox = (a, b, y0, y1) => { let x0 = 1e9, x1 = -1, yy0 = 1e9, yy1 = -1; for (let y = Math.floor(y0); y < Math.floor(y1); y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4; if (a.px[i] !== b.px[i] || a.px[i + 1] !== b.px[i + 1] || a.px[i + 2] !== b.px[i + 2]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); yy0 = Math.min(yy0, y); yy1 = Math.max(yy1, y); } } return x1 < 0 ? 'none' : `x ${x0}-${x1}, y ${yy0}-${yy1}`; };
const distinctColours = (a, y0, y1) => { const s = new Set(); for (let y = Math.floor(y0); y < Math.floor(y1); y++) for (let x = 0; x < a.w; x += 3) { const i = (y * a.w + x) * 4; s.add((a.px[i] >> 3) << 10 | (a.px[i + 1] >> 3) << 5 | a.px[i + 2] >> 3); } return s.size; };

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const hourZone = hour => { const n = (hour - new Date().getUTCHours() + 24) % 24; return n === 0 ? 'Etc/GMT' : n <= 14 ? `Etc/GMT-${n}` : `Etc/GMT+${24 - n}`; };

await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__penPerf = { applyMs: [], frames: 0, stageDraws: 0, layerDraws: 0, contexts: 0 }; window.IntersectionObserver = undefined; if (location.search.includes("nogl")) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return String(t).includes("webgl") ? null : g.call(this, t, ...a); }; }' });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 });
await send('Emulation.setTimezoneOverride', { timezoneId: hourZone(12) });   // (midday: the meadow is bright; Bóbr is put to sleep below by the state, not the clock)
const stateJs = `localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}})); 1`;
const load = async (qs = '') => { await send('Page.navigate', { url: URL_ + qs }); await sleep(2500); await run(stateJs); await send('Page.navigate', { url: URL_ + qs }); await sleep(4500); };
// only the wind may move: Bóbr stands still (the page is held by an open trade), and the particles, fireflies and speech bubble are hidden
const still = `(() => { const st = document.createElement('style'); st.textContent = '.scene-fx, .ff-rig, .bobr-say, .pen-choice, .emoticon { display: none !important; } .pen[data-act] .bobr-img { animation: none !important; }'; document.head.appendChild(st); window.__penHold = true; return 1; })()`;
const geom = () => run(`JSON.stringify((() => { const card = document.querySelector('.pen-card').getBoundingClientRect(); const near = [...document.querySelectorAll('.scene-layer')].sort((a, b) => b.dataset.i - a.dataset.i)[0].getBoundingClientRect();   /* (the nearest strip: the last layer, wherever it sits in the page) */ return { x: card.left, y: card.top, width: card.width, height: card.height, nearTop: near.top - card.top, nearBottom: near.bottom - card.top }; })())`).then(JSON.parse);
const frames = async (g, n, gap) => { const out = []; for (let k = 0; k < n; k++) { out.push(await shot({ x: g.x, y: g.y, width: g.width, height: g.height })); await sleep(gap); } return out; };

// ---- a: roots stay, tips move
await load();
await run(still);
await send('Emulation.setTimezoneOverride', { timezoneId: hourZone(2) });   // (night: he sleeps, so the ground is still; the pictures are darker but the comparison is frame against frame)
await load('?t=a'); await run(still);
let g = await geom();
const info = JSON.parse(await run(`JSON.stringify({ gl: document.querySelectorAll('canvas.scene-gl').length, dataGl: document.querySelectorAll('.scene[data-gl]').length, act: document.querySelector('.pen').dataset.act, contexts: window.__penPerf.contexts })`));
check('WebGL path is on: 3 scene canvases, 3 live contexts', info.gl === 3 && info.dataGl === 3 && info.contexts === 3, JSON.stringify(info));
const w0 = await run(`JSON.stringify(window.__penPerf.nearWind)`);
const fs1 = await frames(g, 8, 350);
console.log('   wind on the nearest strip (push, turbulence, wave):', w0, '->', await run(`JSON.stringify(window.__penPerf.nearWind)`));
const h = g.nearBottom - g.nearTop, rootRows = [g.nearBottom - h * 0.25, g.nearBottom - 1], tipRows = [g.nearTop, g.nearTop + h * 0.3];
const rootDiff = fs1.slice(1).reduce((n, f) => n + diffIn(fs1[0], f, ...rootRows), 0), tipDiff = fs1.slice(1).reduce((n, f) => n + diffIn(fs1[0], f, ...tipRows), 0);
check('a  roots stay: bottom rows of the nearest strip are identical in 8 frames', rootDiff === 0, `${rootDiff} pixels differ`);
check('a  tips move: top rows of the nearest strip change', tipDiff > 20, `${tipDiff} pixels differ over 7 frame pairs`);

// ---- b: reduced motion switched on and off while the page is open
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
// the browser tells the page about the changed setting a little later (how much later varies): wait until the page itself reports it, then until the strip has stopped, then watch it
for (let k = 0; k < 40 && !(await run(`matchMedia('(prefers-reduced-motion: reduce)').matches`)); k++) await sleep(250);
await sleep(800);
{ let last = '', calm = 0; for (let k = 0; k < 40 && calm < 4; k++) { await sleep(500); const cur = await run(`JSON.stringify(window.__penPerf.nearWind)`); calm = cur === last ? calm + 1 : 0; last = cur; } }   // (the scene says itself when the wind has stopped: its numbers stand still for two seconds. Capturing pictures slows the page a lot, so the pictures are not used to tell)
await sleep(1500);   // (and one more drawing of the strip, which may be slow too)
await shot({ x: g.x, y: g.y, width: g.width, height: g.height }); await sleep(900);   // (the first picture after a pause can still show the compositor's previous frame: it is taken and thrown away)
const fs2 = await frames(g, 5, 400);
const stillDiff = fs2.slice(1).reduce((n, f) => n + diffIn(fs2[0], f, g.nearTop, g.nearBottom), 0);
check('b  reduced motion on: the nearest strip does not move at all', stillDiff === 0, `${stillDiff} pixels differ` + (stillDiff ? '; where: ' + fs2.slice(1).map(f => diffBox(fs2[0], f, g.nearTop, g.nearBottom)).join(' | ') + `; strip rows ${Math.round(g.nearTop)}-${Math.round(g.nearBottom)}` : ''));
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); await sleep(1200);
const fs3 = await frames(g, 6, 350);
const againDiff = fs3.slice(1).reduce((n, f) => n + diffIn(fs3[0], f, g.nearTop, g.nearBottom), 0);
check('b  reduced motion off again: it moves again', againDiff > 20, `${againDiff} pixels differ`);

// ---- d: leaving the pen and coming back
let ok = true, last = '';
for (let k = 0; k < 5; k++) {
  await run(`location.hash = '#/tasks'; 1`); await sleep(700);
  const away = JSON.parse(await run(`JSON.stringify({ gl: document.querySelectorAll('canvas.scene-gl').length, contexts: window.__penPerf.contexts })`));
  await run(`location.hash = '#/'; 1`); await sleep(1500);
  const back = JSON.parse(await run(`JSON.stringify({ gl: document.querySelectorAll('canvas.scene-gl').length, contexts: window.__penPerf.contexts })`));
  last = JSON.stringify({ away, back });
  if (away.gl !== 0 || away.contexts !== 0 || back.gl !== 3 || back.contexts !== 3) ok = false;
}
check('d  five trips away and back: nothing is left over (0 canvases away, exactly 3 back)', ok, last);

// ---- c: a context is lost
await run(still); g = await geom();
await run(`(() => { const c = document.querySelector('canvas.scene-gl'); c.getContext('webgl').getExtension('WEBGL_lose_context').loseContext(); return 1; })()`); await sleep(1200);
const lost = JSON.parse(await run(`JSON.stringify({ gl: document.querySelectorAll('canvas.scene-gl').length, dataGl: document.querySelectorAll('.scene[data-gl]').length, visible: getComputedStyle(document.querySelector('.scene-layer')).visibility, over: document.querySelectorAll('.scene-over > .scene-layer').length, top: document.querySelectorAll('.scene-top > .scene-layer').length, contexts: window.__penPerf.contexts })`));
const sh = await shot({ x: g.x, y: g.y, width: g.width, height: g.height });
const colours = distinctColours(sh, g.height * 0.7, g.height * 0.97);
check('c  context lost: the page pictures take over, nothing left over, scene not blank', lost.gl === 0 && lost.dataGl === 0 && lost.visible === 'visible' && lost.top === 1 && colours > 60 && lost.contexts === 0, `${JSON.stringify(lost)}, ${colours} colours in the meadow`);

// ---- e: no WebGL at all
await load('?nogl'); await run(still);
const fb = JSON.parse(await run(`JSON.stringify({ gl: document.querySelectorAll('canvas.scene-gl').length, dataGl: document.querySelectorAll('.scene[data-gl]').length, visible: getComputedStyle(document.querySelector('.scene-layer')).visibility, top: document.querySelectorAll('.scene-top > .scene-layer').length })`));
g = await geom();
const fbShots = await frames(g, 2, 300);
check('e  no WebGL: the page pictures show and the nearest strip is in the top scene', fb.gl === 0 && fb.dataGl === 0 && fb.visible === 'visible' && fb.top === 1 && distinctColours(fbShots[0], g.height * 0.7, g.height * 0.97) > 60, JSON.stringify(fb));

console.log(results.every(r => r.ok) ? '\nall checks passed' : '\nSOME CHECKS FAILED');
done(results.every(r => r.ok) ? 0 : 1);
