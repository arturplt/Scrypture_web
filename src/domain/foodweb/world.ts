/** The closed ecosystem: patches of plants and insects, the animals that live off them, and the detritus that feeds the plants again. Energy is conserved exactly (see `totalEnergy`): eating moves it, waste and death turn it into detritus, detritus becomes plants. Deterministic for a seed; the caller owns the clock (`step` runs a fixed quantum). */
import { enterState, think, type Agent, type Sense } from './machine';
import { KINDS, SPECIES, type Food, type Kind } from './species';

export const QUANTUM = 0.25;
export interface Patch { x0: number; x1: number; plants: number; insects: number; detritus: number; /** wet (by the pond): insects thrive */ wet: boolean }
export interface Env { night: number; /** the pond's x range, if the pond is in this room */ pond?: [number, number] }
export interface Config { width: number; patches: number; seed: number; art?: Partial<Record<Kind, string[]>>; start?: Partial<Record<Kind, number>> }

export const PLANT_CAP = 420, INSECT_CAP = 90;
/** a share of detritus that rots into plants a second; plants that feed insects; insects that die back to detritus */
const ROT = 0.03, HATCH = 0.0006, INSECT_DIE = 0.004;

export interface Stats { counts: Record<Kind, number>; plants: number; insects: number; detritus: number; energy: number; births: number; deaths: number; kills: number; rescues: number }

export class World implements Sense {
  agents: Agent[] = [];
  patches: Patch[] = [];
  width: number; night = 0; time = 0;
  births = 0; deaths = 0; kills = 0; rescues = 0;
  /** deaths by cause, for the readout and for tuning */
  causes: Record<string, number> = { starved: 0, old: 0, eaten: 0 };
  private env: Env = { night: 0 };
  private seed: number; private nextId = 1; private acc = 0; private lastRescue = -1e9;
  private art: Partial<Record<Kind, string[]>>;
  private byIdMap = new Map<number, Agent>();

  constructor(cfg: Config) {
    this.width = cfg.width; this.seed = cfg.seed >>> 0; this.art = cfg.art ?? {};
    const n = cfg.patches, w = cfg.width / n;
    for (let i = 0; i < n; i++) this.patches.push({ x0: i * w, x1: (i + 1) * w, plants: PLANT_CAP * 0.5, insects: INSECT_CAP * 0.4, detritus: 0, wet: false });
    const start = { hare: 4, fox: 1, frog: 3, bird: 6, ...cfg.start };
    for (const k of KINDS) for (let i = 0; i < start[k]!; i++) {
      const sp = SPECIES[k], a = this.spawn(k, this.rnd() * cfg.width, sp.maxE * (0.7 + this.rnd() * 0.3), sp.adultAge * (1 + this.rnd()));
      this.patchAt(a.x).plants -= Math.min(this.patchAt(a.x).plants, a.energy);   // their bodies are paid from the plants
    }
  }

  // --- Sense ---
  rnd = (): number => { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; };
  byId = (id: number) => this.byIdMap.get(id);
  nearest(self: Agent, kinds: readonly Kind[], range: number): Agent | undefined {
    let best: Agent | undefined, bd = range;
    for (const o of this.agents) {
      if (o === self || !o.alive || !kinds.includes(o.kind)) continue;
      const d = Math.abs(o.x - self.x), r = o.state === 'sleep' ? range * 0.5 : range;
      if (d <= Math.min(bd, r)) { bd = d; best = o; }
    }
    return best;
  }
  bounds(a: Agent): [number, number] {
    const lv = SPECIES[a.kind].leash, p = this.env.pond;
    if (lv && p) return [Math.max(0, p[0] - lv), Math.min(this.width, p[1] + lv)];
    return [0, this.width];
  }
  richest(a: Agent, food: Food, range: number): { x: number; amount: number } | undefined {
    const [lo, hi] = this.bounds(a);
    let best: { x: number; amount: number } | undefined;
    for (const p of this.patches) {
      const cx = (p.x0 + p.x1) / 2;
      if (cx < lo - 1 || cx > hi + 1 || Math.abs(cx - a.x) > range) continue;
      const amount = p[food];
      if (!best || amount > best.amount) best = { x: cx, amount };
    }
    return best;
  }
  /** eats up to `bite*dt` from the patch under `a`; the share it cannot use is waste; returns what it took */
  bite(a: Agent, food: Food, dt: number): number {
    const sp = SPECIES[a.kind], p = this.patchAt(a.x);
    const take = Math.min(sp.bite * dt, p[food], (sp.maxE - a.energy) / sp.eff);
    if (take <= 0) return 0;
    p[food] -= take; a.energy += take * sp.eff; p.detritus += take * (1 - sp.eff);
    return take;
  }
  kill(hunter: Agent, prey: Agent): void {
    const sp = SPECIES[hunter.kind], gain = Math.min(prey.energy * sp.eff, sp.maxE - hunter.energy);
    hunter.energy += gain; this.patchAt(prey.x).detritus += prey.energy - gain; prey.energy = 0;
    this.die(prey, false); this.kills++; this.causes.eaten++;
  }
  breed(mother: Agent): void {
    const sp = SPECIES[mother.kind], [lo, hi] = sp.litter, n = lo + Math.floor(this.rnd() * (hi - lo + 1));
    for (let i = 0; i < n && this.count(mother.kind) < sp.cap; i++) {
      if (mother.energy - sp.birthCost < sp.maxE * sp.hungry * 0.5) break;
      mother.energy -= sp.birthCost;
      const child = this.spawn(mother.kind, mother.x + (this.rnd() - 0.5) * 12, sp.birthCost * 0.8, 0);
      this.patchAt(child.x).detritus += sp.birthCost * 0.2;
    }
    mother.cool = sp.cooldown;
  }

  // --- world ---
  patchAt(x: number): Patch { return this.patches[Math.min(this.patches.length - 1, Math.max(0, Math.floor(x / this.width * this.patches.length)))]; }
  count(k: Kind): number { let n = 0; for (const a of this.agents) if (a.alive && a.kind === k) n++; return n; }

  /** makes an animal holding `energy` (the caller has taken it from somewhere) */
  spawn(kind: Kind, x: number, energy: number, age: number): Agent {
    const arts = this.art[kind], id = this.nextId++;
    const a: Agent = { id, kind, art: arts && arts.length ? arts[Math.floor(this.rnd() * arts.length)] : kind, x: Math.min(this.width - 14, Math.max(14, x)), h: 0, dir: this.rnd() < 0.5 ? 1 : -1,
      energy, age, alive: true, state: 'idle', pose: 'idle', t: 0, until: 0.5 + this.rnd() * 2, tx: x, fromX: x, target: -1, cool: age > 0 ? this.rnd() * 60 : SPECIES[kind].cooldown * 0.5, sex: 0 };
    // keep the sexes level: a newcomer is the sex there are fewer of, so a pair can always be found
    let m = 0, f = 0; for (const o of this.agents) if (o.alive && o.kind === kind) o.sex ? f++ : m++;
    a.sex = m > f ? 1 : f > m ? 0 : (id % 2) as 0 | 1;
    this.keepIn(a);
    this.agents.push(a); this.byIdMap.set(id, a); this.births++;
    return a;
  }
  /** an animal that has found itself outside its room (a frog before the pond is known, a newcomer made elsewhere) is put just inside */
  private keepIn(a: Agent): void { const [lo, hi] = this.bounds(a); a.x = Math.min(hi - 14, Math.max(lo + 14, a.x)); }
  private die(a: Agent, toDetritus = true): void {
    if (toDetritus) { this.patchAt(a.x).detritus += a.energy; a.energy = 0; }
    a.alive = false; enterState(a, 'dead', this); a.pose = 'idle'; this.deaths++;
  }

  /** advances `dt` seconds (in fixed quanta) */
  step(dt: number, env: Env): void {
    this.env = env; this.night = env.night;
    if (env.pond) for (const p of this.patches) p.wet = (p.x0 + p.x1) / 2 >= env.pond[0] - 80 && (p.x0 + p.x1) / 2 <= env.pond[1] + 80;
    if (env.pond) for (const a of this.agents) if (SPECIES[a.kind].leash) this.keepIn(a);
    this.acc += dt;
    for (let n = 0; this.acc >= QUANTUM && n < 40; n++) { this.acc -= QUANTUM; this.tick(QUANTUM); }
    if (this.acc >= QUANTUM) this.acc = 0;
  }

  private tick(dt: number): void {
    this.time += dt;
    const list = this.agents.slice();
    for (const a of list) {
      if (a.state === 'dead') { a.t += dt; continue; }
      a.age += dt; a.t += dt; a.cool = Math.max(0, a.cool - dt);
      think(a, this, dt);
      if (!a.alive) continue;
      const sp = SPECIES[a.kind], move = a.pose === 'run' || a.pose === 'fly' ? 2.2 : a.pose === 'walk' ? 1.4 : a.pose === 'sleep' ? 0.15 : 1;
      const cost = Math.min(a.energy, sp.meta * move * dt);
      a.energy -= cost; this.patchAt(a.x).detritus += cost;
      if (a.energy <= 0.01) { this.causes.starved++; this.die(a); } else if (a.age > sp.lifespan) { this.causes.old++; this.die(a); }
    }
    // the dead leave once they have faded
    if (this.agents.some(a => a.state === 'dead' && a.t > 3)) {
      this.agents = this.agents.filter(a => { const gone = a.state === 'dead' && a.t > 3; if (gone) this.byIdMap.delete(a.id); return !gone; });
    }
    for (const p of this.patches) {
      const rot = p.detritus * ROT * dt, room = Math.max(0, PLANT_CAP - p.plants), grown = Math.min(rot, room);
      p.detritus -= grown; p.plants += grown;
      const hatch = Math.min(p.plants * HATCH * (p.wet ? 3 : 1) * dt, p.plants, Math.max(0, INSECT_CAP * (p.wet ? 1.4 : 1) - p.insects));
      p.plants -= hatch; p.insects += hatch;
      const die = p.insects * INSECT_DIE * dt; p.insects -= die; p.detritus += die;
    }
    this.rescue();
  }

  /** a kind that has all but died out is made again from the detritus (never from nothing) */
  private rescue(): void {
    if (this.time - this.lastRescue < 60) return;
    for (const k of KINDS) {
      const sp = SPECIES[k];
      if (this.count(k) >= sp.min) continue;
      const cost = sp.maxE * 0.8, pool = this.patches.slice().sort((a, b) => b.detritus + b.plants - a.detritus - a.plants)[0];
      if (pool.detritus + pool.plants < cost) continue;
      const fromDet = Math.min(pool.detritus, cost); pool.detritus -= fromDet; pool.plants -= cost - fromDet;
      this.spawn(k, (pool.x0 + pool.x1) / 2, cost, sp.adultAge); this.lastRescue = this.time; this.rescues++;
      return;
    }
  }

  totalEnergy(): number {
    let e = 0;
    for (const a of this.agents) e += a.energy;
    for (const p of this.patches) e += p.plants + p.insects + p.detritus;
    return e;
  }
  stats(): Stats {
    const counts = { hare: 0, fox: 0, frog: 0, bird: 0 } as Record<Kind, number>;
    let plants = 0, insects = 0, detritus = 0;
    for (const a of this.agents) if (a.alive) counts[a.kind]++;
    for (const p of this.patches) { plants += p.plants; insects += p.insects; detritus += p.detritus; }
    return { counts, plants, insects, detritus, energy: this.totalEnergy(), births: this.births, deaths: this.deaths, kills: this.kills, rescues: this.rescues };
  }
}
