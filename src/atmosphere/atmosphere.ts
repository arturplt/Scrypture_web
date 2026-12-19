/**
 * The shared sky. One `Atmosphere` holds the weather controller, the cloud simulation, the shadow mask and the light state, and answers the
 * queries other systems ask. Scenes (the pen, Paperplane) do not run weather of their own: they tell it where they are looking and what the sun
 * and moon are doing, and draw what it says.
 */
import { loadCloudAtlas, type CloudAtlas } from './atlas';
import { windFactor, atmosAt, newAtmos, steer, type Atmos, type Env } from './weather';
import { classify, WeatherController, type ControllerState, type Preset } from './weatherController';
import { CloudSim, STAGE_NAMES, Stage, type View } from './simulation';
import { alphaFromImage, coverageAt, ShadowMask, sunVisibility, type FrameAlpha, type SunVec } from './shadows';
import { computeLight, newLight, type LightInput, type LightState } from './lighting';
import { QUALITY, QualityGovernor, type Quality, type QualityName } from './quality';
import { clamp, hash01, smooth } from './rng';

export interface AtmosphereInit {
  seed: number; hourAt(t: number): number; season: number;
  terrain?: Env['terrain']; water?: Env['water']; ridge?: Env['ridge']; biome?: Env['biome']; windGain?: number;
  quality?: QualityName; /** let the governor choose, from the cost (ms) the host reports each frame: change down above `slowMs`, up below `fastMs` */ auto?: boolean | { slowMs: number; fastMs: number };
  /** weather time at start (s) */ t0?: number;
}
/** What a scene says about the sky each frame. */
export interface SkyInput extends Omit<LightInput, 'sunVisibility' | 'storm' | 'bands' | 'flash' | 'flashX'> { /** the sun's direction on the ground (east, north, up) */ sunWorld: SunVec }

export interface LocalWeather { preset: Preset; atmos: Atmos; coverage: number; precipitation: number; snow: boolean; storm: boolean; sunVisibility: number; light: number; wind: [number, number] }
export interface SaveState { v: 1; seed: number; t: number; controller: ControllerState }

export class Atmosphere {
  readonly env: Env; readonly controller = new WeatherController(); readonly sim: CloudSim; readonly atlas: CloudAtlas;
  readonly light: LightState = newLight(); mask: ShadowMask; alphas: FrameAlpha[];
  quality: Quality; readonly governor: QualityGovernor | null;
  sky: SkyInput | null = null; focus = { x: 0, y: 0 };
  /** lightning at the moment, 0..1 */ flash = 0;
  private tMask = -1e9; private tSun = -1e9; private sunVis = 1; private maskUntil = 0;
  private readonly tmpA = newAtmos(); private readonly tmpW: [number, number] = [0, 0];
  timers = { sim: 0, shadow: 0, light: 0 };
  /** manual nudges (the inspector): hours added to the clock the weather uses, and additive offsets to the air */
  hourOffset = 0; readonly offset = { humidity: 0, instability: 0, temperature: 0, front: 0 };

  private constructor(init: AtmosphereInit, atlas: CloudAtlas, alphas?: FrameAlpha[]) {
    const c = this.controller;
    const hourAt = init.hourAt;
    this.env = { seed: init.seed, hourAt: t => (((hourAt(t) + this.hourOffset) % 24) + 24) % 24, offset: this.offset, season: init.season, terrain: init.terrain, water: init.water, ridge: init.ridge, biome: init.biome, windGain: init.windGain, bias: t => c.biasAt(t) };
    this.atlas = atlas; this.quality = QUALITY[init.quality ?? 'high'];
    this.governor = init.auto ? new QualityGovernor(this.quality.name, 'low', 'ultra', typeof init.auto === 'object' ? init.auto.slowMs : 22, typeof init.auto === 'object' ? init.auto.fastMs : 12) : null;
    this.sim = new CloudSim(this.env, atlas.manifest, { budget: this.quality.spriteBudget, layers: this.quality.layers });
    this.sim.t = init.t0 ?? 0;
    this.alphas = alphas ?? alphaFromImage(atlas.manifest, atlas.color);
    this.mask = new ShadowMask(this.quality.shadowMask);
  }

  static async create(init: AtmosphereInit): Promise<Atmosphere> {
    const quality = QUALITY[init.quality ?? 'high'];
    return new Atmosphere(init, await loadCloudAtlas({ lighting: quality.normals }));
  }

  /** For tests and tools: build from an atlas and alpha tables that are already in hand (no image decoding). */
  static withAtlas(init: AtmosphereInit, atlas: CloudAtlas, alphas: FrameAlpha[]): Atmosphere { return new Atmosphere(init, atlas, alphas); }

  setQuality(q: QualityName) {
    this.quality = QUALITY[q]; this.sim.opts.budget = this.quality.spriteBudget; this.sim.opts.layers = this.quality.layers; this.mask.resize(this.quality.shadowMask); this.tMask = -1e9;
    if (this.quality.normals && !this.atlas.normal) void loadCloudAtlas({ lighting: true });
  }
  setView(v: View) { this.sim.setView(v); }
  setSky(s: SkyInput) { this.sky = s; }

  /** Per frame. `dt` is real seconds since the last call, `frameMs` the last frame's cost (for the governor). */
  update(dt: number, now = performance.now(), frameMs = 0) {
    const t0 = performance.now();
    this.sim.advance(dt, now); this.controller.tick(this.sim.t);
    this.timers.sim = performance.now() - t0;
    const t1 = performance.now();
    if (this.sky) {
      const s = this.sky, q = this.quality;
      if (Math.abs(this.sim.t - this.tSun) >= 1 / q.shadowHz || this.sim.t < this.tSun) { this.tSun = this.sim.t; this.sunVis = sunVisibility(this.sim, this.alphas, this.focus.x, this.focus.y, s.sunWorld); }
      if (performance.now() < this.maskUntil && (Math.abs(this.sim.t - this.tMask) >= 1 / q.shadowHz || this.sim.t < this.tMask)) this.refreshMask();
      this.updateFlash();
      computeLight({ ...s, sunVisibility: this.sunVis, storm: this.stormness(), flash: q.lightning === 'basic' ? Math.round(this.flash) : this.flash, flashX: 0.5, bands: q.bands }, this.light);
    }
    this.timers.shadow = performance.now() - t1;
    this.governor && frameMs > 0 && this.governor.sample(frameMs, dt) && this.setQuality(this.governor.name);
  }

  /** The ground-shadow mask is the costliest thing here, so it is kept only while someone asks for it (a query, the inspector): `wantMask` keeps it for three more seconds. */
  wantMask() { const now = performance.now(); if (now >= this.maskUntil && this.sky) { this.maskUntil = now + 3000; this.refreshMask(); } else this.maskUntil = now + 3000; }
  private refreshMask() {
    const s = this.sky; if (!s) return;
    this.tMask = this.sim.t;
    const strength = clamp(s.sunWorld[2] * 4) * (1 - (s.night ?? 0)) + 0.25 * s.moonLit * (s.night ?? 0) * clamp(s.moon.up * 4);
    this.mask.update(this.sim, this.alphas, s.sunWorld, strength, this.focus.x, this.focus.y, this.mask.half);
  }

  /** How stormy the sky near the focus looks, 0..1 (overcast and storm clouds count; high thin cloud does not). */
  private stormness(): number {
    const R = this.sim.records; let s = 0;
    for (let i = 0; i < R.n; i++) { const d = R.density[i] * R.reveal[i]; if (d > 0.8) s += d * 0.12; }
    return clamp(s + this.sim.precipN * 0.04);
  }
  private updateFlash() {
    const t = this.sim.t; let f = 0;
    for (let i = 0; i < this.sim.precipN; i++) {
      const c = this.sim.precip[i]; if (c.lightning <= 0.05) continue;
      for (let k = 0; k < 2; k++) {   // (strikes land on whole seconds: one in a few per second per active storm; a flash dims over about half a second)
        const n = Math.floor(t) - k;
        if (hash01(n, i, this.env.seed, 77) < c.lightning * 0.09) f = Math.max(f, Math.exp(-(t - n) * 7) * (0.6 + 0.4 * hash01(n, i, 3, 5)));
      }
    }
    this.flash = f;
  }

  // ---------------------------------------------------------------- the query API -----------------------------------------------------------
  /** Cloud cover overhead, 0..1 (accurate near the view; elsewhere the weather's own estimate). */
  getCloudCoverage(x: number, y: number): number {
    if (this.inView(x, y)) return coverageAt(this.sim, x, y);
    const a = atmosAt(this.env, this.sim.t, x, y, this.tmpA);
    return clamp((a.humidity - 0.45) * 1.6 + a.front * 0.5 - (1 - a.instability) * 0.05);
  }
  /** How much direct sun reaches the point, 0..1. */
  getSunVisibility(x: number, y: number): number { return this.sky ? sunVisibility(this.sim, this.alphas, x, y, this.sky.sunWorld) : 1; }
  /** The light at a point as one number: 0 dark night .. 1 bright open day. Shadows, overcast and the hour all count. */
  getLocalLightLevel(x: number, y: number): number {
    const l = this.light, sh = this.getCloudShadow(x, y);
    return clamp(l.ambK * 0.45 * (1 - this.getCloudCoverage(x, y) * 0.35) + l.sunK * (1 - sh) * 0.62 + l.moonK * 0.12 * (1 - sh) + l.flash * 0.3);
  }
  /** Rain or snow strength at the point, 0..1. */
  /** `reach` (m) widens the search: "is it raining under any cloud within this far of here" (a side-view scene asks for what is on screen). */
  getPrecipitation(x: number, y: number, reach = 0): number {
    let p = 0; const P = this.sim.precip;
    for (let i = 0; i < this.sim.precipN; i++) { const c = P[i], d = Math.max(0, Math.hypot(c.x - x, c.y - y) - reach); if (d < c.r) p = Math.max(p, c.intensity * (1 - smooth(c.r * 0.55, c.r, d))); }
    return p;
  }
  isSnowing(x: number, y: number, reach = 0): boolean { return this.getPrecipitation(x, y, reach) > 0.02 && atmosAt(this.env, this.sim.t, x, y, this.tmpA).temperature < 1; }
  /** The wind (m/s) at an altitude (m), as x, y and its speed. */
  getWindAtAltitude(alt: number): { x: number; y: number; speed: number } {
    const s = steer(this.env.seed, this.sim.t, this.tmpW), k = windFactor(alt) * (this.env.windGain ?? 1);
    return { x: s[0] * k, y: s[1] * k, speed: Math.hypot(s[0], s[1]) * k };
  }
  /** Everything about the weather at a point. */
  getWeatherAt(x: number, y: number): LocalWeather {
    const a = atmosAt(this.env, this.sim.t, x, y, newAtmos()), coverage = this.getCloudCoverage(x, y), pr = this.getPrecipitation(x, y);
    let storm = false; const R = this.sim.records; for (let i = 0; i < R.n && !storm; i++) if (R.fam[i] === 7 && Math.hypot(R.x[i] - x, R.y[i] - y) < 5000) storm = true;
    const w = this.getWindAtAltitude(1000);
    return { preset: classify(a, coverage, pr, storm), atmos: a, coverage, precipitation: pr, snow: a.temperature < 1, storm, sunVisibility: this.getSunVisibility(x, y), light: this.getLocalLightLevel(x, y), wind: [w.x, w.y] };
  }
  /** Cloud shadow strength at a world point, 0..1. */
  getCloudShadow(x: number, y: number): number { this.wantMask(); return this.mask.sample(x, y); }

  private inView(x: number, y: number) { const v = this.sim.view; return x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1; }

  // ---------------------------------------------------------------- saving ----------------------------------------------------------------------
  save(): SaveState { return { v: 1, seed: this.env.seed, t: this.sim.t, controller: this.controller.state }; }
  load(s: SaveState | undefined | null) {
    if (!s || s.v !== 1 || s.seed !== this.env.seed) return;
    this.controller.load(s.controller); this.sim.regenerate(); this.sim.seek(s.t);
  }
  /** Makes the sky the preset's *now*: the pull is dated far enough back that every cloud already obeys it (a development tool: the natural way is `controller.set`, which eases in). */
  forceWeather(p: Preset | null) { this.controller.set(p, this.sim.t - 4800, 1); this.regenerate(); }
  /** Forced regeneration (the inspector): forget every plan so the sky is built again from the same rules. */
  regenerate() { this.sim.regenerate(); this.sim.seek(this.sim.t); }
  stageName(s: Stage) { return STAGE_NAMES[s]; }
}
