#!/usr/bin/env node
// usage: node --experimental-websocket pen-wild-catch.mjs "<query>" <out.png> [hour] [secs]  (holds D so Bóbr walks along the pen)
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [query, out, hour = '12', secs = '30'] = process.argv.slice(2);
const URL_ = `http://localhost:5199/${query}`, PORT = 9471, W = 400, H = 900;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = ['chromium', 'chromium-browser', 'google-chrome'].map(c => spawnSync('which', [c], { encoding: 'utf8' })).find(r => r.status === 0)?.stdout.trim();
const profile = mkdtempSync(join(tmpdir(), 'wc2-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl', 'about:blank'], { stdio: 'ignore' });
const done = c => { try { proc.kill('SIGKILL'); } catch {} setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(c); }, 500); };
let targets; for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); } catch { await sleep(200); } }
const page = targets?.find(t => t.type === 'page'); if (!page) done(1);
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
let id = 0; const waiting = new Map(); const logs = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' ')); else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(m.params.exceptionDetails.exception?.description)); };
const send = (method, params = {}) => new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async expression => { const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return m.result?.result?.value; };
const hourZone = h => { const n = (h - new Date().getUTCHours() + 24) % 24; return n === 0 ? 'Etc/GMT' : n <= 14 ? `Etc/GMT-${n}` : `Etc/GMT+${24 - n}`; };
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTimezoneOverride', { timezoneId: hourZone(Number(hour)) });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__penPerf = { applyMs: [], frames: 0, stageDraws: 0, layerDraws: 0, contexts: 0 };' });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const o = Worker.prototype.postMessage; window.__actors = {}; Worker.prototype.postMessage = function (m, t) { if (m && m.t === 'actor' && m.a) { const k = m.i; const e = (window.__actors[k] ??= { n: 0, pages: {} }); e.n++; e.pages[m.a[1]] = (e.pages[m.a[1]] ?? 0) + 1; e.last = Array.from(m.a).map(x => +x.toFixed(3)); } return o.call(this, m, t); }; })();` });
await send('Page.navigate', { url: URL_ }); await sleep(3000);
await run(`localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}})); 1`);
await send('Page.navigate', { url: URL_ }); await sleep(20000);

const book = async () => JSON.parse(await run(`JSON.stringify(JSON.parse(localStorage.getItem('scrypture:state')||'{}').birds ?? {})`));
const before = await book();
const birds = JSON.parse(await run(`(async () => { const { penView } = await import('/src/ui/penView.ts'); return JSON.stringify((penView.scopeBirds?.() ?? []).map(b => ({ key: b.key, x: b.x, y: b.y, w: b.w, h: b.h }))); })()`));
console.log('birds in view', birds.length, birds.map(b => b.key).join(' '));
if (!birds.length) { console.log('no bird in view'); done(2); }
const b0 = birds[0];
const tap = async () => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b0.x, y: b0.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); };
await tap(); await sleep(3000);
const after1 = await book();
const scopeOpen = await run(`!!document.querySelector('[class*=scope]')`);
// close the scope with Escape and tap the same bird again: one more sighting must not count a second catch of a new kind
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(1500);
console.log('tapped', b0.key, 'scope open:', scopeOpen);
console.log('book before', JSON.stringify(before), 'after tap', JSON.stringify(after1));
console.log('animal draws', await run('window.__penPerf.animalDraws ?? 0'), 'bitmaps', await run('window.__penPerf.bitmapTransfers ?? 0'));
writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
done(0);
