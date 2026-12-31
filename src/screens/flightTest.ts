/**
 * The recorder of the flight test (domain/flightRoute.ts): keeps one row per frame while the plane flies the route, and sums them up per phase at the end.
 * The result is on the screen (with a copy button, for a phone) and in `window.__flightReport` (for scripts/bench-perf.mjs).
 *
 *  - `?step=30` flies by frames instead of by the clock (each frame is 1/30 s of the route): for looking at a ridge one frame at a time. Its frame times mean nothing.
 *  - `?at=26` holds the plane at that second of the route.
 *  - `window.__flight.seek(s)` / `.hold(on)` do the same from the console.
 */
import { PHASES, ROUTE_END, phaseAt, type Phase } from '../domain/flightRoute';
import { summarize, type FrameSummary } from './glprofile';

export interface FlightFrame {
  /** route time when the frame was drawn, s */ t: number;
  /** ms from this frame to the next one: what the player waits for */ gap: number;
  /** ms of script in the frame */ work: number;
  /** the longest single upload call in the frame, ms, and all the bytes sent */ upMs: number; upKB: number;
  /** how much of the close ring of real ground is there, 0..1 (null: none is wanted this high up) */ near: number | null;
  /** how many levels coarser than wanted the far ground under the plane is */ rings: number;
  tris: number; gpuMs: number | null; tex: number; chunks: number; heapMB: number;
}
/** A frame longer than this is a slow one: it missed even 30 a second. (A screen at 60 Hz shows every frame for 16.7, 33.3 or 50 ms, so the limit stands clear of all of them.) */
export const SLOW_MS = 40;
/** Under this share of the close ring, or with a far level missing, the ground near the plane counts as coarse. */
export const NEAR_OK = 0.5;
export interface PhaseReport { frames: number; secs: number; frame: FrameSummary; slow: number; workP95: number; uploadMaxMs: number; uploadMaxKB: number; coarsePct: number; tris: number; gpuMs: number | null }
export interface FlightReport {
  /** ms from the world screen starting to the plane being free to fly, and from the page opening */ readyMs: number; pageReadyMs: number;
  all: PhaseReport; phases: Partial<Record<Phase, PhaseReport>>;
  peak: { tex: number; chunks: number; heapMB: number };
  /** why the numbers should not be compared (the tab was hidden, stepped, held), or '' */ spoiled: string;
  size: string; ua: string; renderer: string;
}

export function summarizeFrames(rows: readonly FlightFrame[]): PhaseReport {
  const work = rows.map(r => r.work).sort((a, b) => a - b), ms = rows.reduce((a, r) => a + r.gap, 0), gpu = rows.map(r => r.gpuMs).filter((x): x is number => x !== null);
  const max = (f: (r: FlightFrame) => number) => rows.reduce((a, r) => Math.max(a, f(r)), 0);
  return {
    frames: rows.length, secs: ms / 1000, frame: summarize(rows.map(r => r.gap)), slow: rows.filter(r => r.gap >= SLOW_MS).length,
    workP95: work.length ? work[Math.min(work.length - 1, Math.ceil(work.length * 0.95) - 1)] : 0, uploadMaxMs: max(r => r.upMs), uploadMaxKB: max(r => r.upKB),
    coarsePct: ms ? (100 * rows.reduce((a, r) => a + ((r.near !== null && r.near < NEAR_OK) || r.rings > 0 ? r.gap : 0), 0)) / ms : 0,   // (by time, not by frame: a long frame at coarse detail is seen for longer)
    tris: rows.length ? rows.reduce((a, r) => a + r.tris, 0) / rows.length : 0, gpuMs: gpu.length ? gpu.reduce((a, b) => a + b, 0) / gpu.length : null,
  };
}

export class FlightTest {
  /** Route time, s. */
  t = 0;
  done = false;
  report: FlightReport | null = null;
  readonly rows: FlightFrame[] = [];
  private from = NaN; private held = false; private readyMs = 0; private pageReadyMs = 0; private spoiled = '';
  private step: number; private box: HTMLDivElement | null = null;
  constructor(search: string, private info: () => { size: string; renderer: string }, private font: string) {
    const q = new URLSearchParams(search), at = q.get('at'), step = Number(q.get('step'));
    this.step = step > 0 ? 1 / step : 0;
    if (this.step) this.spoiled = 'stepped';
    if (at !== null && Number.isFinite(Number(at))) { this.t = Math.max(0, Number(at)); this.hold(true); }
  }
  get phase(): Phase { return phaseAt(this.t); }
  hold(on: boolean) { this.held = on; if (on) this.spoiled ||= 'held'; }
  seek(t: number) { this.t = Math.max(0, Math.min(ROUTE_END, t)); this.from = NaN; this.spoiled ||= 'held'; }
  /** Once a frame, from the moment the world is ready to fly: the route time to draw. By the real clock, so a long frame takes the plane as much further. */
  clock(now: number, startedAt: number): number {
    if (!this.readyMs) { this.readyMs = performance.now() - startedAt; this.pageReadyMs = performance.now(); }
    if (typeof document !== 'undefined' && document.hidden) this.spoiled ||= 'the tab was hidden';
    if (this.held || this.done) return this.t;
    if (this.step) this.t += this.step;
    else { if (Number.isNaN(this.from)) this.from = now - this.t * 1000; this.t = (now - this.from) / 1000; }
    if (this.t >= ROUTE_END) { this.t = ROUTE_END; this.finish(); }
    return this.t;
  }
  add(r: FlightFrame) { if (!this.done && !this.held && this.readyMs) this.rows.push(r); }
  private finish() {
    this.done = true;
    const by: Partial<Record<Phase, PhaseReport>> = {};
    for (const p of PHASES) { const rows = this.rows.filter(r => phaseAt(r.t) === p); if (rows.length) by[p] = summarizeFrames(rows); }
    const top = (f: (r: FlightFrame) => number) => this.rows.reduce((a, r) => Math.max(a, f(r)), 0);
    this.report = { readyMs: this.readyMs, pageReadyMs: this.pageReadyMs, all: summarizeFrames(this.rows), phases: by, peak: { tex: top(r => r.tex), chunks: top(r => r.chunks), heapMB: top(r => r.heapMB) }, spoiled: this.spoiled, ua: navigator.userAgent, ...this.info() };
    (window as unknown as { __flightReport?: FlightReport }).__flightReport = this.report;
    this.show(this.report);
  }
  private show(r: FlightReport) {
    const box = this.box = document.createElement('div'), pre = document.createElement('div'), copy = document.createElement('button'), again = document.createElement('button');
    box.style.cssText = `position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100vw - 8px);max-height:calc(100vh - 8px);overflow:auto;background:rgba(0,0,0,.88);color:#fff;padding:8px;font:8px/13px ${this.font};z-index:2147483001;white-space:pre;`;
    pre.textContent = reportText(r);
    for (const [b, label, act] of [[copy, 'Copy', () => { void navigator.clipboard?.writeText(JSON.stringify(r)).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Could not copy'; }); }], [again, 'Fly again', () => location.reload()]] as const) {
      b.textContent = label; b.style.cssText = `font:8px/13px ${this.font};color:#fff;background:#234;border:1px solid #9ab;padding:8px;margin:8px 8px 0 0;cursor:pointer;`; b.addEventListener('click', act);
    }
    box.append(pre, copy, again); document.body.appendChild(box);
  }
  dispose() { this.box?.remove(); this.box = null; }
}

/** The report as a small table, for the screen and for a terminal. */
export function reportText(r: FlightReport): string {
  const cell = (x: string | number, w: number) => String(x).padStart(w), row = (name: string, p: PhaseReport) =>
    name.padEnd(9) + cell(p.frame.p50.toFixed(0), 5) + cell(p.frame.p95.toFixed(0), 5) + cell(p.frame.max.toFixed(0), 6) + cell(p.slow, 6) + cell(p.uploadMaxMs.toFixed(1), 8) + cell(p.coarsePct.toFixed(0) + '%', 8);
  return [
    `Ready to fly in ${(r.readyMs / 1000).toFixed(1)} s${r.spoiled ? `   (not comparable: ${r.spoiled})` : ''}`, r.size, '',
    'ms/frame   p50  p95   max  slow  upload  coarse', row('all', r.all), ...PHASES.filter(p => r.phases[p]).map(p => row(p, r.phases[p]!)),
  ].join('\n');
}
