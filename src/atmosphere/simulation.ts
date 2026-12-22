/**
 * The cloud simulation: which formations exist near the view, what stage of life each is in, where each sprite is, and what falls from them.
 * It owns no pictures and no React state. Different parts run at different rates (formations 1 Hz, life stages 4 Hz, movement 15 Hz) and the
 * renderer interpolates between movement steps. Positions are closed-form functions of weather time, so a long pause, a hidden tab or a
 * quality change cannot make the sky differ: the next step simply asks "where is everything at t".
 */
import { FAMILIES, FAMILY_IDS, layerOf, type FamilyId } from './defs';
import { buildCatalog, cellSizeOf, EPOCH, MAX_CHILDREN, MAX_LIFE, planFormation, SLOTS, type Catalog, type Plan } from './generator';
import type { CloudManifest } from './atlas';
import { frameShift, windFactor, type Env } from './weather';
import { clamp, hash32, smooth } from './rng';

export const enum Stage { Dormant = 0, Forming, Growing, Mature, Precipitating, Dissipating }
export const STAGE_NAMES = ['dormant', 'forming', 'growing', 'mature', 'precipitating', 'dissipating'] as const;

export interface View { x0: number; y0: number; x1: number; y1: number }
export interface SimOptions { /** most sprites drawn at once (quality) */ budget: number; /** how many of the six layers are drawn */ layers: number; /** the most formations kept alive */ maxFormations: number }
export const DEFAULT_SIM: SimOptions = { budget: 96, layers: 6, maxFormations: 320 };

/** One formation alive near the view. Pooled: never allocated in the update loops. */
export class Formation {
  plan!: Plan; stage: Stage = Stage.Dormant; /** 0..1 through its life */ u = 0;
  /** overall reveal 0..1: rises as it forms and grows, falls as it dissolves */ reveal = 0;
  /** rain / snow strength 0..1 */ precip = 0; wx = 0; wy = 0; px = 0; py = 0; seen = 0;
  /** the drift of this formation's frame at the last movement step */ sx = 0; sy = 0;
}

/** Sprite records, structure-of-arrays: the cloud sprites near the view this step. */
export class Records {
  n = 0; cap: number;
  x: Float64Array; y: Float64Array; px: Float64Array; py: Float64Array; alt: Float32Array;
  frame: Int16Array; flip: Uint8Array; reveal: Float32Array; density: Float32Array; layer: Uint8Array; form: Int32Array; fam: Uint8Array; order: Float32Array; seed: Uint32Array;
  constructor(cap: number) {
    this.cap = cap;
    this.x = new Float64Array(cap); this.y = new Float64Array(cap); this.px = new Float64Array(cap); this.py = new Float64Array(cap); this.alt = new Float32Array(cap);
    this.frame = new Int16Array(cap); this.flip = new Uint8Array(cap); this.reveal = new Float32Array(cap); this.density = new Float32Array(cap); this.layer = new Uint8Array(cap);
    this.form = new Int32Array(cap); this.fam = new Uint8Array(cap); this.order = new Float32Array(cap); this.seed = new Uint32Array(cap);
  }
}

export interface PrecipCell { x: number; y: number; r: number; intensity: number; snow: boolean; lightning: number; family: FamilyId }

export interface SimStats { formations: number; records: number; drawn: number; culled: number; stepMs: number; lastStep: number }

/** how many plans are kept before the older ones start to go */
const PLANS = 12000;

export class CloudSim {
  t = 0;
  readonly env: Env; readonly manifest: CloudManifest; readonly catalog: Catalog;
  opts: SimOptions;
  view: View = { x0: -4000, y0: -4000, x1: 4000, y1: 4000 };
  /** a view of its own for each altitude layer (a side-view scene slides each layer by its own parallax); null: every layer uses `view` */
  layerViews: readonly View[] | null = null;
  readonly records = new Records(512);
  /** indexes into `records` of the sprites to draw (within the budget), sorted far to near */
  draw: Int32Array = new Int32Array(512); drawN = 0;
  readonly precip: PrecipCell[] = []; precipN = 0;
  readonly stats: SimStats = { formations: 0, records: 0, drawn: 0, culled: 0, stepMs: 0, lastStep: 0 };
  frozen = false; speed = 1;
  private plans = new Map<number, Plan | null>();
  /** the plans before the last clear-out: one still in use is taken over from here instead of being made again */
  private older = new Map<number, Plan | null>();
  /** per family, the plans of the cells its view covers, for as long as it covers the same ones */
  private near: { range: number[]; plans: Plan[] }[] = FAMILY_IDS.map(() => ({ range: [], plans: [] }));
  private active = new Map<number, Formation>();
  private pool: Formation[] = [];
  /** the active formations in a fixed order (by id), so the records come out the same however the sky was reached */
  private list: Formation[] = [];
  private tRefresh = -1e9; private tLife = -1e9; private tMove = -1e9; private moveAt = 0; private prevMoveAt = 0;
  private tick = 0;
  private famIndex: Record<FamilyId, number>;
  private sortKey = new Float64Array(512);
  private shift: [number, number] = [0, 0];

  constructor(env: Env, manifest: CloudManifest, opts: Partial<SimOptions> = {}) {
    this.env = env; this.manifest = manifest; this.catalog = buildCatalog(manifest); this.opts = { ...DEFAULT_SIM, ...opts };
    this.famIndex = {} as Record<FamilyId, number>; FAMILY_IDS.forEach((f, i) => { this.famIndex[f] = i; });
  }

  setView(v: View) { this.view = v; this.layerViews = null; }
  setLayerViews(v: readonly View[]) { this.layerViews = v; }
  private viewOf(layer: number): View { return this.layerViews?.[layer] ?? this.view; }
  /** Forget every plan and formation (a new seed, or a forced regeneration). */
  regenerate() { this.plans.clear(); this.older.clear(); for (const n of this.near) n.range = []; for (const f of this.active.values()) this.pool.push(f); this.active.clear(); this.list.length = 0; this.tRefresh = this.tLife = this.tMove = -1e9; }

  /** Moves weather time on by `dt` seconds of real time (a huge dt is fine: it is just a later `t`) and brings whatever is due up to date. */
  advance(dt: number, now = performance.now()) {
    if (!this.frozen) this.t += Math.max(0, dt) * this.speed;
    this.step(now);
  }
  /** Jumps to an exact weather time (loading a save, the inspector's time scrubber). */
  seek(t: number) { this.t = t; this.tRefresh = this.tLife = this.tMove = -1e9; this.step(performance.now()); }

  private step(now: number) {
    const t0 = performance.now(), t = this.t;
    let did = false;
    if (Math.abs(t - this.tRefresh) >= 1 || this.tRefresh < -1e8) { this.refresh(t); this.tRefresh = t; did = true; }
    if (Math.abs(t - this.tLife) >= 0.25 || did) { this.lifecycle(t); this.tLife = t; did = true; }
    if (Math.abs(t - this.tMove) >= 1 / 15 || did) { this.move(t); this.tMove = t; this.moveAt = now; }
    this.stats.stepMs = performance.now() - t0; this.stats.lastStep = now;
  }

  // ---- 1 Hz: which formations exist around the view ---------------------------------------------------------------------------------------
  private refresh(t: number) {
    const act = this.active; this.tick++;
    const e0 = Math.floor((t - MAX_LIFE) / EPOCH), e1 = Math.floor(t / EPOCH);
    for (const fam of FAMILY_IDS) {
      const def = FAMILIES[fam], cell = cellSizeOf(def), k = def.windInfluence * windFactor((def.altitude[0] + def.altitude[1]) / 2);
      frameShift(this.env, t, k, this.shift);
      const margin = Math.max(...def.kinds.map(kd => kd.spread[1])) * 0.6 + 4000, v = this.familyView(fam);
      const cx0 = Math.floor((v.x0 - this.shift[0] - margin) / cell), cx1 = Math.floor((v.x1 - this.shift[0] + margin) / cell);
      const cy0 = Math.floor((v.y0 - this.shift[1] - margin) / cell), cy1 = Math.floor((v.y1 - this.shift[1] + margin) / cell);
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 400) continue;   // (a view this wide is a planning mistake; skip rather than stall)
      const fi = this.famIndex[fam], near = this.near[fi], range = [e0, e1, cx0, cx1, cy0, cy1];
      if (range.some((n, i) => n !== near.range[i])) {
        near.range = range; near.plans.length = 0;
        for (let e = e0; e <= e1; e++) for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) for (let s = 0; s < (fam === 'cumulonimbus' ? 1 : SLOTS); s++) {
          const p = this.planOf(fam, fi, cx, cy, e, s);
          if (p) near.plans.push(p);
        }
      }
      for (const p of near.plans) {
        if (t < p.birth || t > p.birth + p.life) continue;
        if (this.layerViews) { frameShift(this.env, t, p.k, this.shift); const lv = this.layerViews[p.layer]; if (p.fx + this.shift[0] + p.radius < lv.x0 || p.fx + this.shift[0] - p.radius > lv.x1 || p.fy + this.shift[1] + p.radius < lv.y0 || p.fy + this.shift[1] - p.radius > lv.y1) continue; }
        let f = act.get(p.id);
        if (!f) {
          if (act.size >= this.opts.maxFormations) continue;
          f = this.pool.pop() ?? new Formation(); f.plan = p; f.stage = Stage.Dormant; f.reveal = 0; f.precip = 0; f.px = f.py = NaN; act.set(p.id, f);
        }
        f.seen = this.tick;
      }
    }
    for (const [id, f] of act) if (f.seen !== this.tick) { act.delete(id); this.pool.push(f); }
    this.list.length = 0; for (const f of act.values()) this.list.push(f); this.list.sort((a, b) => a.plan.id - b.plan.id);
  }

  /** The plan for one cell, from memory if it is there. What has gone out of use is forgotten in two steps, so the plans of the present view (over six thousand, full screen) are never made again all at once. */
  private planOf(fam: FamilyId, fi: number, cx: number, cy: number, e: number, s: number): Plan | null {
    const key = hash32(fi, cx, cy, e * 8 + s) * 2097152 + (hash32(e * 8 + s, cy, cx, fi + 91) & 0x1fffff);   // (a 53-bit key: no allocation, collisions of no concern)
    let p = this.plans.get(key);
    if (p !== undefined) return p;
    p = this.older.get(key);
    if (p === undefined) p = planFormation(this.env, this.catalog, this.manifest, fam, cx, cy, e, s);
    if (this.plans.size >= PLANS) { this.older = this.plans; this.plans = new Map(); }
    this.plans.set(key, p);
    return p;
  }

  /** The area a family's cells must cover: the whole view, or (per-layer views) the union of the views of the layers it can live in. */
  private familyView(fam: FamilyId): View {
    if (!this.layerViews) return this.view;
    const def = FAMILIES[fam], lo = layerOf(def.altitude[1]), hi = layerOf(def.altitude[0]);
    const u = { ...this.layerViews[lo] };
    for (let l = lo + 1; l <= hi; l++) { const w = this.layerViews[l]; u.x0 = Math.min(u.x0, w.x0); u.y0 = Math.min(u.y0, w.y0); u.x1 = Math.max(u.x1, w.x1); u.y1 = Math.max(u.y1, w.y1); }
    return u;
  }

  // ---- 4 Hz: the stage of life, how much is revealed, what falls ----------------------------------------------------------------------------
  private lifecycle(t: number) {
    this.precipN = 0;
    for (const f of this.list) {
      const p = f.plan, def = FAMILIES[p.family], u = clamp((t - p.birth) / p.life);
      const [pf, pg, pm] = def.phases, b1 = pf, b2 = pf + pg, b3 = pf + pg + pm;
      f.u = u;
      if (u < b1) { f.stage = Stage.Forming; f.reveal = 0.5 * Math.pow(u / b1, 1 / (0.6 + def.growth)); }
      else if (u < b2) { f.stage = Stage.Growing; f.reveal = 0.5 + 0.5 * smooth(0, 1, (u - b1) / (b2 - b1)); }
      else if (u < b3) { f.stage = Stage.Mature; f.reveal = 1; }
      else { f.stage = Stage.Dissipating; f.reveal = 1 - Math.pow((u - b3) / (1 - b3), 0.8 + def.dissipation * 0.6); }
      // rain falls through the later mature stage and the early dissolving one, easing in and out
      const r0 = b2 + 0.2 * pm, r1 = b3 + 0.4 * (1 - b3);
      f.precip = p.rains && u > r0 && u < r1 ? smooth(r0, r0 + 0.08, u) * (1 - smooth(r1 - 0.08, r1, u)) : 0;
      if (f.precip > 0.02 && f.stage !== Stage.Dissipating) f.stage = Stage.Precipitating;
      if (f.precip > 0.02 && this.precipN < 64) {
        const c = this.precip[this.precipN] ?? (this.precip[this.precipN] = { x: 0, y: 0, r: 0, intensity: 0, snow: false, lightning: 0, family: p.family });
        c.family = p.family; c.r = Math.max(1500, p.radius * (p.family === 'cumulonimbus' ? 0.45 : 0.8)); c.intensity = f.precip * (0.35 + 0.65 * def.density); c.snow = p.snows; c.lightning = p.lightning * f.precip;
        c.x = f.wx; c.y = f.wy; this.precipN++;   // (re-filled with the true position in `move`)
      }
    }
  }

  // ---- 15 Hz: where everything is; builds the sprite records and the draw list ---------------------------------------------------------------
  private move(t: number) {
    const R = this.records; let n = 0, culled = 0, pi = 0;
    this.prevMoveAt = this.moveAt;
    for (const f of this.list) {
      const p = f.plan, def = FAMILIES[p.family];
      frameShift(this.env, t, p.k, this.shift);
      f.px = Number.isNaN(f.px) ? p.fx + this.shift[0] : f.wx; f.py = Number.isNaN(f.py) ? p.fy + this.shift[1] : f.wy;
      f.wx = p.fx + this.shift[0]; f.wy = p.fy + this.shift[1];
      if (f.precip > 0.02 && pi < this.precipN) {   // find this formation's precipitation cell: they were written in the same order
        const c = this.precip[pi++]; const fall = (p.alt / 9) * 0.5, wv = windFactor(p.alt) * 0.5;
        c.x = f.wx + Math.cos(p.axis) * wv * fall * 0.4; c.y = f.wy + Math.sin(p.axis) * wv * fall * 0.4;
      }
      if (f.reveal <= 0.001 || f.stage === Stage.Dormant) continue;
      const v = this.viewOf(p.layer);
      if (f.wx + p.radius < v.x0 || f.wx - p.radius > v.x1 || f.wy + p.radius < v.y0 || f.wy - p.radius > v.y1) { culled += p.children.length; continue; }
      const nc = p.children.length;
      for (let i = 0; i < nc && i < MAX_CHILDREN; i++) {
        const c = p.children[i], fr = this.manifest.frames[c.frame], cd = FAMILIES[c.family];
        const rev = clamp((f.reveal - c.order * 0.8) / 0.2);
        if (rev <= 0) continue;
        const half = fr.w * cd.pixelMetres * 0.6, cxw = f.wx + c.dx, cyw = f.wy + c.dy;
        if (cxw + half < v.x0 || cxw - half > v.x1 || cyw + half < v.y0 || cyw - half > v.y1) { culled++; continue; }
        if (n >= R.cap) { culled++; continue; }
        const alt = p.alt + c.dalt;
        R.x[n] = cxw; R.y[n] = cyw; R.px[n] = (Number.isNaN(f.px) ? f.wx : f.px) + c.dx; R.py[n] = (Number.isNaN(f.py) ? f.wy : f.py) + c.dy; R.alt[n] = alt;
        R.frame[n] = c.frame; R.flip[n] = c.flip ? 1 : 0; R.reveal[n] = rev; R.density[n] = cd.density * (f.stage === Stage.Precipitating ? 1 : 0.95);
        R.layer[n] = p.layer; R.form[n] = p.id; R.fam[n] = this.famIndex[c.family]; R.order[n] = c.order;
        R.seed[n] = (p.id ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
        n++;
      }
      void def;
    }
    R.n = n;
    this.buildDrawList(n);
    this.stats.formations = this.active.size; this.stats.records = n; this.stats.culled = culled;
  }

  /** The sprites to draw: all of them, or (over budget) the ones whose turn to appear came first, so a lower quality drops the latest-appearing sprites and never changes where any sprite is. Far to near. */
  private buildDrawList(n: number) {
    const R = this.records, budget = this.opts.budget;
    let cut = 1.01;
    if (n > budget) {
      const bins = new Int32Array(20);
      for (let i = 0; i < n; i++) bins[Math.min(19, Math.floor(R.order[i] * 20))]++;
      let acc = 0; cut = 0;
      for (let b = 0; b < 20; b++) { if (acc + bins[b] > budget) break; acc += bins[b]; cut = (b + 1) / 20; }
    }
    let m = 0;
    for (let i = 0; i < n; i++) if (R.order[i] < cut || n <= budget) { this.draw[m] = i; this.sortKey[i] = R.layer[i] * -1e7 + R.alt[i] * -1 + R.y[i] * 0.001; m++; }
    // far to near: higher layers first (they are behind), then by altitude; insertion sort is fine for <= 160 nearly sorted items
    const d = this.draw, key = this.sortKey;
    for (let i = 1; i < m; i++) { const a = d[i], ka = key[a]; let j = i - 1; while (j >= 0 && key[d[j]] > ka) { d[j + 1] = d[j]; j--; } d[j + 1] = a; }
    this.drawN = m; this.stats.drawn = m;
  }

  /** How far from the previous movement step to the current one the picture should be, 0..1 (the picture runs one step behind, so it never extrapolates). */
  interpolation(now: number): number { const span = this.moveAt - this.prevMoveAt; return span > 0 ? clamp((now - this.prevMoveAt) / span) : 1; }

  /** The formation behind a record (for the debug views). */
  formationOf(id: number): Formation | undefined { return this.active.get(id); }
  get formations(): readonly Formation[] { return this.list; }
  get activeCount() { return this.active.size; }
}
