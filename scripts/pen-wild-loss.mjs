#!/usr/bin/env node
// kills the worker mid-run and checks the page falls back cleanly. usage: node --experimental-websocket pen-wild-loss.mjs "<query>" <out.png> [hour] [secs]  (holds D so Bóbr walks along the pen)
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
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__workers = []; const W = window.Worker; window.Worker = class extends W { constructor(...a) { super(...a); window.__workers.push(this); } };` });
await send('Page.navigate', { url: URL_ }); await sleep(3000);
await run(`localStorage.setItem('scrypture:state', JSON.stringify({version:1,user:{name:'Pilot',onboarded:true,tutorialSeen:true}})); 1`);
await send('Page.navigate', { url: URL_ }); await sleep(20000);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 });
const snap = async () => JSON.parse(await run(`(() => { const p = window.__penPerf; return JSON.stringify({ animalDraws: p.animalDraws ?? 0, bitmapTransfers: p.bitmapTransfers ?? 0, pageUploads: p.pageUploads ?? 0, uploadedBytes: p.uploadedBytes ?? 0, pageLoads: p.pageLoads ?? 0, uploads: p.uploads ?? 0, contexts: p.contexts ?? 0, stageDraws: p.stageDraws ?? 0, evictions: p.evictions ?? 0, resident: p.residentBytes ?? 0 }); })()`));
const a = await snap();
for (let i = 0; i < Number(secs) / 5; i++) { await sleep(5000); const t = await snap(); console.log(` t+${(i + 1) * 5}s animalDraws=${t.animalDraws} bitmaps=${t.bitmapTransfers} pageUploads=${t.pageUploads} KiB=${t.uploadedBytes / 1024} loads=${t.pageLoads} evict=${t.evictions} residentMiB=${(t.resident/1048576).toFixed(1)}`); }
console.log('workers', await run('window.__workers.length'));
await run("window.__workers.forEach(w => { w.terminate(); w.dispatchEvent(new ErrorEvent('error', { message: 'simulated loss' })); }); 1");
await sleep(2000); const mid = await snap();
await sleep(10000);
console.log('exceptions', logs.filter(l => /EXC|exception|Uncaught/i.test(l)).length);
console.log('after loss', JSON.stringify(mid), 'workers now', await run('window.__workers.length'));
const b = await snap();
console.log('draws after loss', b.animalDraws - mid.animalDraws, 'bitmaps after loss', b.bitmapTransfers - mid.bitmapTransfers, 'stageDraws', b.stageDraws - mid.stageDraws);
const diff = {}; for (const k of Object.keys(b)) diff[k] = b[k] - a[k];
console.log('over', secs + 's', JSON.stringify(diff));
console.log('actors', JSON.stringify(await run('window.__actors')));
console.log('totals', JSON.stringify(b));
writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
console.log('console:', logs.filter(l => /pen|wild|error|EXC/i.test(l)).slice(0, 10).join('\n'));
done(0);
