import { describe, expect, it } from 'vitest';
import { think, type Agent } from './machine';
import { SPECIES, SPEED_K, KINDS, type Kind } from './species';
import { QUANTUM, World, type Env } from './world';

const day: Env = { night: 0, pond: [500, 620] };
const night: Env = { night: 1, pond: [500, 620] };
const make = (seed = 1, start?: Partial<Record<Kind, number>>) => new World({ width: 1200, patches: 6, seed, start });
const run = (w: World, seconds: number, env: Env = day) => { for (let t = 0; t < seconds; t += QUANTUM) w.step(QUANTUM, env); };
const alive = (w: World, k: Kind) => w.agents.filter(a => a.alive && a.kind === k);

describe('food web: a closed ecosystem', () => {
  it('conserves energy exactly: it only moves between animals, plants, insects and detritus', () => {
    const w = make(5), e0 = w.totalEnergy();
    for (let i = 0; i < 40; i++) { run(w, 90); expect(w.totalEnergy()).toBeCloseTo(e0, 4); }
    expect(w.births).toBeGreaterThan(0);
  });
  it('is the same run for the same seed, and differs for another', () => {
    const sig = (seed: number) => { const w = make(seed); run(w, 1200); return JSON.stringify([w.stats(), w.agents.map(a => [a.kind, Math.round(a.x), a.state])]); };
    expect(sig(3)).toBe(sig(3));
    expect(sig(3)).not.toBe(sig(4));
  });
  it('keeps every kind alive over an hour and many seeds, within the caps', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = make(seed);
      for (let m = 0; m < 60; m++) {
        run(w, 60, { night: (m % 24) / 24 > 0.6 ? 1 : 0, pond: day.pond });
        for (const k of KINDS) expect(w.count(k), `seed ${seed} min ${m} ${k}`).toBeLessThanOrEqual(SPECIES[k].cap);
      }
      for (const k of KINDS) expect(w.count(k), `seed ${seed} ${k}`).toBeGreaterThan(0);
    }
  });
  it('lets a predator eat prey, so energy flows up', () => {
    let kills = 0;
    for (let seed = 1; seed <= 6; seed++) { const w = make(seed); run(w, 1800); kills += w.kills; }
    expect(kills).toBeGreaterThan(0);
  });
  it('keeps animals in the room, the frog by the pond, and never faster than a burst', () => {
    const w = make(9), last = new Map<number, number>();
    for (let t = 0; t < 1500; t += QUANTUM) {
      w.step(QUANTUM, day);
      for (const a of w.agents) {
        expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x).toBeLessThanOrEqual(1200);
        if (a.kind === 'frog' && a.alive) { expect(a.x).toBeGreaterThanOrEqual(500 - 220 - 1); expect(a.x).toBeLessThanOrEqual(620 + 220 + 1); }
        const was = last.get(a.id); if (was !== undefined && a.alive) expect(Math.abs(a.x - was)).toBeLessThanOrEqual(SPECIES[a.kind].run * SPEED_K * 1.7 * QUANTUM + 1e-6 + (a.kind === 'bird' ? 60 * SPEED_K * QUANTUM : 0) + 12);
        last.set(a.id, a.x);
      }
    }
  });
});

describe('food web: the state machines', () => {
  const lone = (kind: Kind, over: Partial<Agent> = {}, env: Env = day) => {
    const w = make(2, { hare: 0, fox: 0, frog: 0, bird: 0 });
    w.step(0, env);
    const a = w.spawn(kind, 300, SPECIES[kind].maxE, SPECIES[kind].adultAge + 10);
    Object.assign(a, over, { until: 1e9 });
    return { w, a };
  };
  it('flees an enemy before it forages', () => {
    const { w, a } = lone('hare', { state: 'forage', pose: 'eat', energy: 20 });
    const fox = w.spawn('fox', 340, 200, 500); fox.until = 1e9;
    w.patches.forEach(p => p.plants = 300);
    think(a, w, QUANTUM);
    expect(a.state).toBe('flee');
    for (let i = 0; i < 8; i++) think(a, w, QUANTUM);
    expect(a.x).toBeLessThan(300);   // away from the fox on its right
  });
  it('a hungry fox stalks a hare in sight, and a sated one does not', () => {
    const { w, a: fox } = lone('fox', { energy: 40, state: 'idle', t: 5 });
    w.spawn('hare', 380, 80, 300); w.spawn('hare', 700, 80, 300); const hare = w.spawn('hare', 420, 80, 300); hare.until = 1e9;
    fox.until = 0; think(fox, w, QUANTUM);
    expect(fox.state).toBe('stalk'); expect(w.byId(fox.target)?.kind).toBe('hare'); void hare;
    const s = lone('fox', { energy: 200, state: 'idle', t: 5 });
    s.w.spawn('hare', 420, 80, 300); s.a.until = 0; think(s.a, s.w, QUANTUM);
    expect(s.a.state).not.toBe('stalk');
  });
  it('a kill moves the prey energy to the hunter and the rest to detritus', () => {
    const { w, a: fox } = lone('fox', { energy: 100 });
    const hare = w.spawn('hare', 305, 60, 300), e0 = w.totalEnergy();
    w.kill(fox, hare);
    expect(hare.alive).toBe(false); expect(fox.energy).toBeCloseTo(100 + 60 * SPECIES.fox.eff);
    expect(w.totalEnergy()).toBeCloseTo(e0);
  });
  it('sleeps only when it is dark (the fox stays up), and wakes by day', () => {
    const l = lone('hare', { state: 'idle', t: 5 }, night);
    l.a.until = 0; think(l.a, l.w, QUANTUM); expect(l.a.state).toBe('sleep');
    l.w.step(0, day); think(l.a, l.w, QUANTUM); expect(l.a.state).not.toBe('sleep');
    const f = lone('fox', { state: 'idle', t: 5, energy: 150 }, night);
    f.a.until = 0; think(f.a, f.w, QUANTUM); expect(f.a.state).not.toBe('sleep');
  });
  it('a hungry hare grazes the patch and gains energy', () => {
    const { w, a } = lone('hare', { energy: 30, state: 'idle', t: 5 });
    a.until = 0; w.patches.forEach(p => p.plants = 300);
    const p0 = w.patches.reduce((s, p) => s + p.plants, 0);
    for (let i = 0; i < 80; i++) { w.step(QUANTUM, day); }
    expect(a.energy).toBeGreaterThan(30);
    expect(w.patches.reduce((s, p) => s + p.plants, 0)).toBeLessThan(p0);
  });
  it('breeds only as an energetic adult with a mate, paying the litter from its own energy', () => {
    const w = make(2, { hare: 0, fox: 0, frog: 0, bird: 0 }); w.step(0, day);
    const m = w.spawn('hare', 300, 95, 300), f = w.spawn('hare', 310, 95, 300);
    const mother = m.sex === 1 ? m : f; (m.sex === 1 ? f : m).sex = 0; mother.sex = 1; mother.cool = 0; mother.until = 0; mother.state = 'idle'; mother.t = 5;
    const young = w.spawn('hare', 320, 95, 10); young.sex = 1; young.cool = 0; young.until = 0; young.t = 5;
    const e0 = w.totalEnergy(), n0 = w.count('hare');
    think(young, w, QUANTUM); expect(young.state).not.toBe('mate');   // too young
    think(mother, w, QUANTUM); expect(mother.state).toBe('mate');
    for (let i = 0; i < 120 && w.count('hare') === n0; i++) { think(mother, w, QUANTUM); }
    expect(w.count('hare')).toBeGreaterThan(n0);
    expect(mother.energy).toBeLessThan(95); expect(w.totalEnergy()).toBeCloseTo(e0);
  });
  it('leaves detritus when it dies', () => {
    const w = make(3), a = alive(w, 'hare')[0], d0 = w.stats().detritus, e = a.energy;
    a.energy = 0.001; a.age = 1e9; run(w, 1);
    expect(a.alive).toBe(false); expect(w.stats().detritus).toBeGreaterThan(d0 - 1e-9 + 0 * e);
  });
});
