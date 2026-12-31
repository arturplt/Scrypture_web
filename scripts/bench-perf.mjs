#!/usr/bin/env node
/**
 * Phase 0 benchmark of the 3D view (docs/archive/SCRYPTURE_TERRAIN_OPTIMISATION_ROADMAP.md): opens Paperplane with `?perf` in headless Chromium, starts a Hills world, lets the plane
 * cruise for BENCH_SECS and writes the page's `window.__perfLog` (one row per 2 s: frame p50/p95/p99, draws, triangles, passes, upload bytes, GPU ms, worker latency...)
 * plus the GL renderer string to JSON. It starts the Vite dev server itself unless BENCH_URL is given.
 *
 *   node scripts/bench-perf.mjs                       real GPU if headless Chromium can use it (the renderer string in the output says which)
 *   BENCH_GPU=swiftshader node scripts/bench-perf.mjs software GL (slow, but works anywhere: GPU timer usually unavailable)
 *   BENCH_SECS=60 BENCH_SIZE=1280x720 BENCH_OUT=bench-results/run.json BENCH_URL=http://localhost:5197 CHROME=/path/to/chrome
 *   BENCH_FLAGS=coarse    adds ?dbg= switches for A/B runs
 *   BENCH_EVAL='<js>'                runs JS in the page 3 s after the world starts (e.g. wrap `__wgl.drawFar` to skip a pass)
 *   BENCH_READ='<js>'                prints the value of this expression at the end
 *   BENCH_QUERY='faceup=1&x=y'       more address parameters
 *   BENCH_SHOT=file.png              saves a screenshot at the end
 *   BENCH_WORLD=real                 the terraced Lake District (real map, endless: all far rings) instead of the Hills planet
 *   BENCH_LABEL=name                 stored in the JSON's meta
 *
 * The flight test (a fixed route over a fixed world, so runs can be compared; src/domain/flightRoute.ts):
 *   BENCH_ROUTE=1 node scripts/bench-perf.mjs         flies it twice: cold (a new browser profile), then warm (the same one again)
 *   BENCH_RUNS=5                     how many times (the first is the cold one)
 *   BENCH_REPLAY=dir                 then once more, filming: one short video of each change of phase (needs ffmpeg; its frame times are not kept)
 *   BENCH_AGAINST=old.json           prints the change from an earlier result, using the middle one of the warm runs
 *   BENCH_ANDROID=1                  on a phone on USB (adb, USB debugging on) in its Chrome, instead of here; its cold run is only as cold as that browser's cache
 * On any phone it can also be flown by hand: open /?#/games/paperplane/play/perf-flight on the app and press Copy at the end.
 *
 * Without BENCH_ROUTE the world is a fresh random Hills world each run (the plane's route is the sim's own cruise), so compare runs by scenario and repeat them; see BENCHMARKS.md.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

if (typeof WebSocket === 'undefined') { const r = spawnSync(process.execPath, ['--experimental-websocket', ...process.argv.slice(1)], { stdio: 'inherit' }); process.exit(r.status ?? 1); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SECS = +(process.env.BENCH_SECS ?? 30), [W, H] = (process.env.BENCH_SIZE ?? '1280x720').split('x').map(Number), SOFT = process.env.BENCH_GPU === 'swiftshader';
const PORT = 5197, ORIGIN = process.env.BENCH_URL ?? `http://localhost:${PORT}`, DBG = (process.env.BENCH_FLAGS ? `&dbg=${process.env.BENCH_FLAGS}` : '') + (process.env.BENCH_QUERY ? `&${process.env.BENCH_QUERY}` : '');
const OUT = process.env.BENCH_OUT ?? join(ROOT, 'bench-results', `perf-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const procs = []; let profile = null;
const cleanup = () => { for (const p of procs) try { p.kill('SIGKILL'); } catch { /* gone */ } if (profile) try { rmSync(profile, { recursive: true, force: true }); } catch { /* tmp */ } };
process.on('exit', cleanup);
const fail = m => { console.error('\n✗ ' + m); process.exit(1); };
async function waitHttp(url, ms) { const t0 = Date.now(); for (;;) { try { if ((await fetch(url)).ok) return; } catch { /* not yet */ } if (Date.now() - t0 > ms) fail(`${url} did not answer`); await sleep(250); } }
function cdp(ws0) {
  const ws = new WebSocket(ws0), waiting = new Map(), hear = new Map(); let next = 1;
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { const { ok, ko } = waiting.get(m.id); waiting.delete(m.id); m.error ? ko(new Error(m.error.message)) : ok(m.result); } else if (m.method) hear.get(m.method)?.(m.params); };
  return { open: new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('DevTools connection failed')); }),
    on: (method, fn) => hear.set(method, fn),
    send: (method, params = {}) => new Promise((ok, ko) => { const id = next++; waiting.set(id, { ok, ko }); ws.send(JSON.stringify({ id, method, params })); }) };
}

if (!process.env.BENCH_URL) { procs.push(spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })); }
await waitHttp(ORIGIN + '/', 60000);
let chrome = process.env.CHROME; if (!chrome) for (const c of ['chromium', 'chromium-browser', 'google-chrome']) { const r = spawnSync('which', [c], { encoding: 'utf8' }); if (r.status === 0) { chrome = r.stdout.trim(); break; } }
if (!chrome) fail('No Chromium found: set CHROME=');
profile = mkdtempSync(join(tmpdir(), 'bench-perf-'));
const gpuFlags = SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=gl', '--enable-webgl-draft-extensions'];
const ANDROID = process.env.BENCH_ANDROID === '1';
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8' }); if (r.status !== 0) fail(`adb ${a.join(' ')}: ${(r.stderr || r.stdout || 'is adb installed?').trim()}`); return r.stdout; };
if (ANDROID) {   // (the phone reaches this machine's dev server as its own localhost, and we reach its Chrome's DevTools)
  if (!/\tdevice\b/.test(adb('devices'))) fail('no phone found by adb: connect it with USB debugging on and allow this computer');
  adb('reverse', `tcp:${new URL(ORIGIN).port || 80}`, `tcp:${new URL(ORIGIN).port || 80}`);
  adb('shell', 'am', 'start', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main', '-d', 'about:blank'); await sleep(2500);
  adb('forward', 'tcp:9344', 'localabstract:chrome_devtools_remote');
} else procs.push(spawn(chrome, ['--headless=new', '--no-sandbox', `--user-data-dir=${profile}`, '--remote-debugging-port=9344', `--window-size=${W},${H}`, '--ignore-gpu-blocklist', ...gpuFlags, 'about:blank'], { stdio: 'ignore' }));
await waitHttp('http://127.0.0.1:9344/json/version', 20000);
const tab = ANDROID ? await (await fetch('http://127.0.0.1:9344/json/new?about:blank', { method: 'PUT' })).json() : (await (await fetch('http://127.0.0.1:9344/json')).json()).find(t => t.type === 'page');
const c = cdp(tab.webSocketDebuggerUrl); await c.open;
await c.send('Page.enable'); await c.send('Runtime.enable'); if (!ANDROID) await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const ev = async expr => { const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'page error'); return r.result.value; };
const go = async url => { await c.send('Page.navigate', { url }); await sleep(2500); };

if (process.env.BENCH_ROUTE) { await flightTest(); process.exit(0); }
/** The fixed route, cold then warm. */
async function flightTest() {
  const RUNS = Math.max(1, +(process.env.BENCH_RUNS ?? 2)), url = extra => `${ORIGIN}/?flight=${Date.now()}${extra}${DBG}#/games/paperplane/play/perf-flight`, runs = [];
  const fly = async extra => {   // (a query of its own each time: with only the hash changed the page would not load again)
    await c.send('Page.navigate', { url: url(extra) });
    for (let i = 0; ; i++) { await sleep(1000); const r = await ev('window.__flightReport ? JSON.stringify(window.__flightReport) : ""').catch(() => ''); if (r) return JSON.parse(r); if (i === 90 && !await ev('!!window.__flight').catch(() => false)) fail('the flight test did not open: ' + await ev('document.body.innerText.slice(0, 200)').catch(() => '')); if (i > 420) fail('the flight test did not finish: stopped at ' + await ev('window.__flight?.t').catch(() => '?')); }
  };
  // (before the page's own scripts on every load: written after a load, the app can save its empty state over it, and the flight opens on the welcome screen)
  if (!ANDROID) { await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.origin === ${JSON.stringify(ORIGIN)}) localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}}))` }); await c.send('Network.enable'); await c.send('Network.clearBrowserCache'); await go('about:blank'); }
  for (let i = 0; i < RUNS; i++) {
    console.log(`flight ${i + 1} of ${RUNS} (${i ? 'warm' : 'cold'})`);
    const r = await fly(''); runs.push({ cache: i ? 'warm' : 'cold', ...r }); printRun(r);
  }
  const mid = middle(runs.filter(r => r.cache === 'warm').length ? runs.filter(r => r.cache === 'warm') : runs);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ meta: { when: new Date().toISOString(), route: 'perf-flight', device: ANDROID ? adb('shell', 'getprop', 'ro.product.model').trim() : 'desktop', size: ANDROID ? 'phone' : `${W}x${H}`, dbg: process.env.BENCH_FLAGS ?? '', query: process.env.BENCH_QUERY ?? '', label: process.env.BENCH_LABEL ?? '' }, runs }, null, 1));
  console.log('-> ' + OUT);
  if (process.env.BENCH_AGAINST) {
    const old = middle(JSON.parse(readFileSync(process.env.BENCH_AGAINST, 'utf8')).runs.filter(r => r.cache === 'warm')), line = (n, a, b, d = 1) => console.log(`  ${n.padEnd(26)} ${a.toFixed(d).padStart(8)} -> ${b.toFixed(d).padStart(8)}   ${a ? ((b / a - 1) * 100).toFixed(0) + '%' : ''}`);
    console.log('\nagainst ' + process.env.BENCH_AGAINST);
    line('ready to fly, s', old.readyMs / 1000, mid.readyMs / 1000);
    for (const [n, a, b] of [['all', old.all, mid.all], ...Object.keys(mid.phases).filter(p => old.phases[p]).map(p => [p, old.phases[p], mid.phases[p]])]) { line(n + ' p95 ms', a.frame.p95, b.frame.p95); line(n + ' slow frames', a.slow, b.slow, 0); line(n + ' coarse %', a.coarsePct, b.coarsePct); }
    line('worst upload ms', old.all.uploadMaxMs, mid.all.uploadMaxMs); line('peak chunks held', old.peak.chunks, mid.peak.chunks, 0); line('peak textures', old.peak.tex, mid.peak.tex, 0);
  }
  if (process.env.BENCH_REPLAY) await replay(process.env.BENCH_REPLAY, fly);
}
/** The run in the middle by its 95th percentile frame. */
function middle(runs) { return [...runs].sort((a, b) => a.all.frame.p95 - b.all.frame.p95)[Math.floor((runs.length - 1) / 2)]; }
function printRun(r) {
  const row = (n, p) => console.log(`  ${n.padEnd(10)} p50 ${p.frame.p50.toFixed(1).padStart(6)}  p95 ${p.frame.p95.toFixed(1).padStart(6)}  max ${p.frame.max.toFixed(0).padStart(5)} ms   slow ${String(p.slow).padStart(4)}/${String(p.frames).padEnd(5)} upload ${p.uploadMaxMs.toFixed(1).padStart(5)} ms   coarse ${p.coarsePct.toFixed(0).padStart(3)}%   ${(p.tris / 1000).toFixed(0).padStart(5)}k tris   work p95 ${p.workP95.toFixed(0).padStart(3)}  gpu ${p.gpuMs === null ? 'n/a' : p.gpuMs.toFixed(0) + ' ms'}`);
  console.log(`  ready in ${(r.readyMs / 1000).toFixed(1)} s (${(r.pageReadyMs / 1000).toFixed(1)} s from opening the page)   ${r.size}   ${r.renderer}${r.spoiled ? '   NOT COMPARABLE: ' + r.spoiled : ''}`);
  row('all', r.all); for (const [n, p] of Object.entries(r.phases)) row(n, p);
}
/** One more flight, filmed: a video of the 2 s either side of every change of phase. */
async function replay(dir, fly) {
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'bench-replay-')), shots = []; let on = true;
  c.on('Page.screencastFrame', async m => { c.send('Page.screencastFrameAck', { sessionId: m.sessionId }).catch(() => {}); if (!on) return; const f = join(tmp, `${shots.length}.jpg`); writeFileSync(f, Buffer.from(m.data, 'base64')); shots.push({ f, at: m.metadata.timestamp }); });
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 80 });
  const marks = []; let last = '';
  const poll = (async () => { while (on) { const v = await ev(`window.__flight ? window.__flight.phase + '|' + window.__flight.t + '|' + Date.now() : ''`).catch(() => ''); const [p, t, ms] = v.split('|'); if (p && p !== last && +t > 0 && (last || p === 'takeoff')) { marks.push({ p, at: +ms / 1000 }); last = p; } await sleep(50); } })();
  await fly(''); on = false; await poll; await c.send('Page.stopScreencast');
  for (const [i, m] of marks.entries()) {
    if (!i) continue;
    const part = shots.filter(s => s.at > m.at - 2 && s.at < m.at + 2); if (part.length < 2) continue;
    const list = join(tmp, m.p + '.txt'); writeFileSync(list, part.map((s, k) => `file '${s.f}'\nduration ${((part[k + 1]?.at ?? s.at + 0.05) - s.at).toFixed(3)}`).join('\n'));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', join(dir, `${String(i).padStart(2, '0')}-${marks[i - 1].p}-to-${m.p}.mp4`)], { encoding: 'utf8' });
    if (r.status !== 0) console.error('ffmpeg: ' + (r.stderr || 'not installed?'));
  }
  rmSync(tmp, { recursive: true, force: true }); console.log('replays -> ' + dir);
}

await go(ORIGIN + '/');
await ev(`localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}}))`);
await go('about:blank'); await go(`${ORIGIN}/?perf${DBG}#/games/paperplane`);
const clickBtn = re => ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test((b.getAttribute('aria-label')||b.textContent||'').trim())&&!b.disabled);if(b)b.click();return !!b})()`);
let started = false;
const REAL = process.env.BENCH_WORLD === 'real';   // BENCH_WORLD=real: the Lake District cut into terraces (an endless world with all six far rings, no cube planet)
const tickTerraced = () => ev(`(()=>{const e=[...document.querySelectorAll('label,button,[role=checkbox],div,span')].filter(n=>/Terraced: cut into layers/.test(n.textContent||'')&&n.children.length<4).pop();if(e){e.click();return true}return false})()`);
for (let i = 0; i < 40 && !started; i++) { if (REAL) { await clickBtn('/^Lake District$/'); await sleep(400); await tickTerraced(); } else await clickBtn('/hills/i'); await sleep(400); started = await clickBtn('/create and fly/i'); await sleep(600); }
if (!started) fail('could not start a Hills world (the menu labels may have changed)');
if (process.env.BENCH_WORLD === 'endless') {   // an older Hills world without a planet size (endless: all six far rings): make a Hills world, strip its size from the save, reopen it
  await sleep(4000); await go(ORIGIN + '/assets/raw/airplane.png');   // (leaving the app flushes the save)
  const id = await ev(`(()=>{const s=JSON.parse(localStorage.getItem('scrypture:state'));const w=s.worlds.list[0];delete w.size;localStorage.setItem('scrypture:state',JSON.stringify(s));return w.id})()`);
  await go(`${ORIGIN}/?perf${DBG}#/games/paperplane/play/${id}`); await sleep(1500);
  await go('about:blank'); await go(`${ORIGIN}/?perf${DBG}#/games/paperplane/play/${id}`);
}
if (process.env.BENCH_EVAL) { for (let i = 0; i < 120 && !(await ev('!!window.__wgl')); i++) await sleep(500); await sleep(3000); await ev(process.env.BENCH_EVAL); }   // (experiments: JS run in the page once the world is up; dev server only, `__wgl` is the renderer)
console.log(`flying: ${SECS} s at ${W}x${H} (${SOFT ? 'software GL' : 'real GPU if available'})`);
await sleep(SECS * 1000);
if (process.env.BENCH_SHOT) { const { data } = await c.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(process.env.BENCH_SHOT, Buffer.from(data, 'base64')); }
const out = await ev(`JSON.stringify({ log: window.__perfLog ?? [], txt: window.__perfTxt ?? '', ua: navigator.userAgent, renderer: (()=>{ const c=document.createElement('canvas'), g=c.getContext('webgl2'), e=g&&g.getExtension('WEBGL_debug_renderer_info'); return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'; })() })`);
const res = JSON.parse(out);
if (!res.log.length) fail('no ?perf rows came back: the 3D view did not start (is WebGL available?)');
const meta = { when: new Date().toISOString(), secs: SECS, size: `${W}x${H}`, gpu: SOFT ? 'swiftshader' : 'default', dbg: process.env.BENCH_FLAGS ?? '', eval: process.env.BENCH_EVAL ?? '', label: process.env.BENCH_LABEL ?? '', renderer: res.renderer, ua: res.ua };
mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify({ meta, rows: res.log }, null, 1));
const rows = res.log.slice(Math.min(5, res.log.length - 1)), med = f => { const a = rows.map(f).filter(v => v != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; }, f1 = v => v == null ? 'n/a' : v.toFixed(1);
console.log(`renderer ${res.renderer}\n${rows.length} windows: frame p50 ${f1(med(r => r.frame.p50))} p95 ${f1(med(r => r.frame.p95))} p99 ${f1(med(r => r.frame.p99))} ms, draws ${f1(med(r => r.draws))}, tris ${f1(med(r => r.tris))}, gpu ${f1(med(r => r.gpuMs))} ms\n-> ${OUT}`);
if (process.env.BENCH_READ) console.log('BENCH_READ:', await ev(process.env.BENCH_READ));
process.exit(0);
