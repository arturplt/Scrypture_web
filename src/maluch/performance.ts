import { lightingStats, type Detail } from './lighting';

export const weathers = ['clear', 'rain', 'snow', 'fog'] as const;
export type Weather = typeof weathers[number];
export interface DisplaySettings { weather: Weather; spectators: boolean; monitor: boolean; gpu: boolean; /** device pixels per sprite pixel: 0 picks by screen density, 1 is sharpest, 3 is chunkiest and fastest */ resolution: 0 | 1 | 2 | 3 }
const settingsKey = 'maluchrite.display', reportKey = 'maluchrite.lastRun';
let session: DisplaySettings | undefined;
export function displaySettings(): DisplaySettings {
  if (session) return session;
  try {
    const value = JSON.parse(localStorage.getItem(settingsKey) || '{}');
    return { weather: weathers.includes(value.weather) ? value.weather : 'clear',
      spectators: value.spectators === true, monitor: value.monitor === true, gpu: value.gpu === true,
      resolution: value.resolution === 1 || value.resolution === 2 || value.resolution === 3 ? value.resolution : 0 };
  } catch { return { weather: 'clear', spectators: false, monitor: false, gpu: false, resolution: 0 }; }
}
export function saveDisplay(settings: DisplaySettings) {
  try { localStorage.setItem(settingsKey, JSON.stringify(settings)); session = undefined; } catch { session = settings; }
}

/** Only reduce decoration after sustained misses. Hysteresis prevents quality
 * switching back and forth on the edge of the frame budget. */
export class FramePacing {
  detail: Detail = 2;
  private slow = 0;
  private fast = 0;
  sample(ms: number) {
    if (ms <= 0 || ms > 250) return;
    this.slow = Math.max(0, this.slow + (ms > 22 ? ms : -ms * 0.7));
    this.fast = Math.max(0, this.fast + (ms < 19 ? ms : -ms * 4));
    if (this.slow > 1300 && this.detail > 0) {
      this.detail = this.detail === 2 ? 1 : 0;
      this.reset();
    } else if (this.fast > 5500 && this.detail < 2) {
      this.detail = this.detail === 0 ? 1 : 2;
      this.reset();
    }
  }
  reset() { this.slow = this.fast = 0; }
}

// Millisecond histogram with bounded memory even during an endless run.
class Samples {
  bins = new Uint32Array(252);
  count = 0; time = 0; hitches = 0; worst = 0;
  add(ms: number) {
    this.bins[Math.min(251, Math.round(ms))]++;
    this.time += ms; this.count++;
    if (ms > 50) this.hitches++;
    this.worst = Math.max(ms, this.worst);
  }
  summary() {
    let rest = this.count * 0.95, p95 = 0;
    while (p95 < 251 && rest > this.bins[p95]) rest -= this.bins[p95++];
    return { frames: this.count, fps: this.time ? Math.round(1000 * this.count / this.time) : 0,
      p95, over50: this.hitches, max: Math.round(this.worst) };
  }
}
export class RunMonitor {
  private total = new Samples();
  private startup = new Samples();
  private opening = new Samples();
  private window = new Samples();
  private lastMinute = new Float32Array(18000);
  private start = { ...lightingStats };
  private step = 0; private draw = 0;
  private windowStep = 0; private windowDraw = 0;
  private previous = { ...lightingStats };

  record(ms: number, step: number, draw: number, detail: Detail) {
    if (ms <= 0) return;
    const elapsed = this.total.time;
    if (elapsed < 2000) this.startup.add(ms);
    if (elapsed >= 5000 && elapsed < 20000) this.opening.add(ms);
    this.lastMinute[this.total.count % this.lastMinute.length] = ms;
    this.total.add(ms); this.window.add(ms);
    this.step += step; this.draw += draw;
    this.windowStep += step; this.windowDraw += draw;
    if (this.window.time < 500) return;
    const { frames, fps, p95 } = this.window.summary(), stats = lightingStats, prev = this.previous;
    const line = `${fps} FPS · p95 ${p95} ms · Q${detail} · ${stats.gpu > prev.gpu ? 'GL' : '2D'}\n` +
      `Sim ${(this.windowStep / frames).toFixed(1)} ms · Draw ${(this.windowDraw / frames).toFixed(1)} ms\n` +
      `R ${stats.reads - prev.reads} · B ${stats.bases - prev.bases} · L ${stats.reflections - prev.reflections} · ${Math.round((stats.pixels - prev.pixels) / 1000)} kpx`;
    this.previous = { ...stats };
    this.window = new Samples(); this.windowStep = this.windowDraw = 0;
    return line;
  }
  summary() {
    const tail = new Samples();
    for (let n = 1; n <= Math.min(this.total.count, this.lastMinute.length) && tail.time < 60000; n++)
      tail.add(this.lastMinute[(this.total.count - n) % this.lastMinute.length]);
    const frames = this.total.count || 1;
    const material = { ...lightingStats };
    for (const k of Object.keys(material) as (keyof typeof material)[]) material[k] -= this.start[k];
    return { ...this.total.summary(), simulationMs: this.step / frames, drawingMs: this.draw / frames, material,
      first2s: this.startup.summary(), seconds5to20: this.opening.summary(), lastMinute: tail.summary() };
  }
  save() {
    if (!this.total.count) return;
    try { localStorage.setItem(reportKey, JSON.stringify(this.summary())); } catch { /* optional diagnostics */ }
  }
}
export function lastReport(): ReturnType<RunMonitor['summary']> | null {
  try {
    const report = JSON.parse(localStorage.getItem(reportKey) || 'null');
    return [report?.fps, report?.p95, report?.over50].every(Number.isFinite) ? report : null;
  } catch { return null; }
}
