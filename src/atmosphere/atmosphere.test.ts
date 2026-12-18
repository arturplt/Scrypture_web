import { describe, expect, it } from 'vitest';
import { framesClear, parseManifest } from './atlas';
import { FAMILIES, FAMILY_IDS, inRange, layerOf } from './defs';
import { CloudSim } from './simulation';
import { atmosAt, drift, steer, newAtmos } from './weather';
import { classify, WeatherController } from './weatherController';
import { manifest, testEnv } from './testkit';
import { hash32 } from './rng';

describe('atlas manifest', () => {
  const m = manifest();
  it('has 24 frames in 8 families, none overlapping', () => {
    expect(m.frames.length).toBe(24);
    expect([...m.byType.keys()].sort()).toEqual([...FAMILY_IDS].sort());
    expect(framesClear(m)).toBe(true);
  });
  it('rejects a broken manifest', () => {
    expect(() => parseManifest({ width: 10, height: 10, atlases: { color: 'c.png' }, frames: [{ id: 'a', type: 'x', w: 20, h: 5, pivot: [0, 0], rect: [0, 0, 20, 5] }] })).toThrow();
  });
  it('every family has sprites', () => { for (const f of FAMILY_IDS) expect(m.byType.get(f)!.length).toBe(3); });
});

describe('definitions', () => {
  it('soft ranges ramp smoothly', () => { expect(inRange(5, [0, 10])).toBe(1); expect(inRange(11, [0, 10])).toBeGreaterThan(0); expect(inRange(11, [0, 10])).toBeLessThan(1); expect(inRange(20, [0, 10])).toBe(0); });
  it('layers go from high to low and merge at low quality', () => { expect(layerOf(12000)).toBe(0); expect(layerOf(100)).toBe(5); expect(layerOf(12000, 3)).toBe(0); expect(layerOf(100, 3)).toBe(2); });
  it('families are sane', () => { for (const d of Object.values(FAMILIES)) { expect(d.altitude[0]).toBeLessThan(d.altitude[1]); expect(d.phases[0] + d.phases[1] + d.phases[2]).toBeLessThan(1); } });
});

describe('weather', () => {
  const env = testEnv();
  it('is a pure function of seed, time and place', () => {
    expect(atmosAt(env, 5000, 100, 200)).toEqual(atmosAt(env, 5000, 100, 200));
    expect(atmosAt(env, 5000, 100, 200)).not.toEqual(atmosAt(testEnv(8), 5000, 100, 200));
  });
  it('stays in range for a long run of times', () => {
    const a = newAtmos();
    for (let i = 0; i < 400; i++) { atmosAt(env, i * 9000, i * 3100, -i * 700, a); for (const k of ['humidity', 'humidityHigh', 'instability', 'front'] as const) { expect(a[k]).toBeGreaterThanOrEqual(0); expect(a[k]).toBeLessThanOrEqual(1); } }
  });
  it('the drift is the integral of the wind', () => {
    const h = 0.5, a = drift(1, 10000 - h), b = drift(1, 10000 + h), v = steer(1, 10000);
    expect((b[0] - a[0]) / (2 * h)).toBeCloseTo(v[0], 3); expect((b[1] - a[1]) / (2 * h)).toBeCloseTo(v[1], 3);
  });
  it('a preset eases the air towards it and back', () => {
    const c = new WeatherController(), e = testEnv(7, { bias: t => c.biasAt(t) });
    c.set('thunderstorm', 1000, 600);
    const before = atmosAt(e, 900, 0, 0).instability, mid = atmosAt(e, 1300, 0, 0).instability, after = atmosAt(e, 2500, 0, 0).instability;
    expect(after).toBeGreaterThan(0.85); expect(Math.abs(mid - before)).toBeGreaterThan(0); expect(mid).toBeLessThan(after + 1e-6);
    c.set(null, 3000, 600);
    expect(atmosAt(e, 5000, 0, 0).instability).toBeCloseTo(atmosAt(testEnv(7), 5000, 0, 0).instability, 5);
  });
  it('names the weather', () => {
    const a = newAtmos(); a.temperature = 15; a.instability = 0.2;
    expect(classify(a, 0, 0, false)).toBe('clear'); expect(classify(a, 0.95, 0, false)).toBe('overcast'); expect(classify(a, 0.9, 0.5, false)).toBe('rain');
    a.temperature = -3; expect(classify(a, 0.9, 0.5, false)).toBe('snow');
  });
});

function run(seed: number, until: number, step: number, budget = 96, view = { x0: -15000, y0: -15000, x1: 15000, y1: 15000 }) {
  const sim = new CloudSim(testEnv(seed), manifest(), { budget }); sim.setView(view);
  const snaps: number[][] = [];
  for (let t = 0; t <= until; t += step) { sim.seek(t); snaps.push([sim.records.n, sim.activeCount]); }
  return { sim, snaps };
}

describe('simulation', () => {
  it('is deterministic: the same seed gives the same sky, and a different seed another', () => {
    const a = run(3, 7200, 600), b = run(3, 7200, 600), c = run(4, 7200, 600);
    expect(a.snaps).toEqual(b.snaps); expect(a.snaps).not.toEqual(c.snaps);
  });
  it('does not depend on how it got there: stepping or jumping to the same time', () => {
    const s1 = new CloudSim(testEnv(5), manifest()); s1.setView({ x0: -9000, y0: -9000, x1: 9000, y1: 9000 });
    for (let i = 0; i < 400; i++) s1.advance(10);
    const s2 = new CloudSim(testEnv(5), manifest()); s2.setView(s1.view); s2.seek(4000);
    expect(s1.t).toBeCloseTo(4000); expect(s1.records.n).toBe(s2.records.n);
    for (let i = 0; i < s1.records.n; i++) { expect(s1.records.x[i]).toBeCloseTo(s2.records.x[i], 3); expect(s1.records.frame[i]).toBe(s2.records.frame[i]); }
  });
  it('a long pause is just a later time', () => {
    const sim = new CloudSim(testEnv(5), manifest()); sim.setView({ x0: -9000, y0: -9000, x1: 9000, y1: 9000 });
    sim.advance(1); sim.advance(3 * 86400); expect(Number.isFinite(sim.stats.records)).toBe(true); expect(sim.t).toBeGreaterThan(86400);
  });
  it('quality (the sprite budget) only trims late-appearing sprites; the records never change', () => {
    const hi = run(9, 20000, 1000, 160).sim, lo = run(9, 20000, 1000, 24).sim;
    expect(lo.records.n).toBe(hi.records.n); expect(lo.drawN).toBeLessThanOrEqual(24); expect(hi.drawN).toBeGreaterThanOrEqual(lo.drawN);
    for (let i = 0; i < hi.records.n; i++) expect(lo.records.x[i]).toBe(hi.records.x[i]);
  });
  it('clouds appear and fade gradually: no formation jumps from nothing to full in one step', () => {
    const sim = new CloudSim(testEnv(11), manifest()); sim.setView({ x0: -20000, y0: -20000, x1: 20000, y1: 20000 });
    const last = new Map<number, number>(); let worst = 0;
    for (let t = 0; t < 6000; t += 2) { sim.seek(t); for (const f of sim.formations) { const p = last.get(f.plan.id); if (p !== undefined) worst = Math.max(worst, Math.abs(f.reveal - p)); last.set(f.plan.id, f.reveal); } }
    expect(worst).toBeLessThan(0.08);
  });
  it('does not grow without bound: formations and plans stay capped over a long run', () => {
    const sim = new CloudSim(testEnv(2), manifest()); sim.setView({ x0: -10000, y0: -10000, x1: 10000, y1: 10000 });
    let maxF = 0; for (let t = 0; t < 86400; t += 120) { sim.seek(t); maxF = Math.max(maxF, sim.activeCount); }
    expect(maxF).toBeLessThanOrEqual(sim.opts.maxFormations);
  });
  it('produces clouds of several families over a day and rain from some', () => {
    const sim = new CloudSim(testEnv(21), manifest()); sim.setView({ x0: -16000, y0: -12000, x1: 16000, y1: 12000 });
    const fams = new Set<number>(); let rain = 0;
    for (let t = 0; t < 4 * 86400; t += 2700) { sim.seek(t); for (let i = 0; i < sim.records.n; i++) fams.add(sim.records.fam[i]); rain = Math.max(rain, sim.precipN); }
    expect(fams.size).toBeGreaterThanOrEqual(5); expect(rain).toBeGreaterThan(0);
  });
});

import { computeLight, flatTint, bodyDir, relightAmount, BAKED, quant } from './lighting';
import { ShadowMask, sunVisibility, coverageAt } from './shadows';
import { QualityGovernor, QUALITY } from './quality';
import { testAtmosphere } from './testkit';

describe('lighting', () => {
  const sunHigh = { x: 0.5, up: 0.9 }, sunLow = { x: 0.2, up: 0.05 }, moon = { x: 0.8, up: 0.5 };
  it('warms and backlights a low sun, whitens a high one', () => {
    const hi = computeLight({ sun: sunHigh, moon, moonLit: 0.5, night: 0, sunVisibility: 1, storm: 0 }), lo = computeLight({ sun: sunLow, moon, moonLit: 0.5, night: 0, sunVisibility: 1, storm: 0 });
    expect(lo.sunCol[2]).toBeLessThan(hi.sunCol[2]); expect(lo.rimK).toBeGreaterThan(hi.rimK); expect(lo.sunDir[2]).toBeLessThan(hi.sunDir[2]);
  });
  it('night is dark and moonlit; a storm darkens', () => {
    const n = computeLight({ sun: { x: 0.5, up: -0.5 }, moon, moonLit: 1, night: 1, sunVisibility: 1, storm: 0 }), d = computeLight({ sun: sunHigh, moon, moonLit: 1, night: 0, sunVisibility: 1, storm: 0 });
    expect(n.sunK).toBe(0); expect(n.moonK).toBeGreaterThan(0.3); expect(flatTint(n, 0.5)[0]).toBeLessThan(flatTint(d, 0.5)[0]);
    const st = computeLight({ sun: sunHigh, moon, moonLit: 1, night: 0, sunVisibility: 0.3, storm: 1 });
    expect(flatTint(st, 1)[0]).toBeLessThan(flatTint(d, 1)[0]);
  });
  it('relighting is zero when the light is the baked one, and tints are banded', () => {
    expect(relightAmount([0.2, 0.3, 0.9], BAKED)).toBeCloseTo(0, 6);
    const t = flatTint(computeLight({ sun: sunHigh, moon, moonLit: 0, night: 0, sunVisibility: 1, storm: 0, bands: 4 }), 0.5);
    for (const c of t) expect(Math.abs(c * 8 - Math.round(c * 8))).toBeLessThan(1e-9);
    expect(quant(0.51, 4)).toBe(0.5); expect(bodyDir(sunHigh).reduce((a, v) => a + v * v, 0)).toBeCloseTo(1, 6);
  });
});

describe('shadows, cover and the query API', () => {
  const sun = [0.3, 0.2, 0.93] as const;
  it('a cloud casts a shadow offset away from the sun, and the mask samples it', () => {
    const a = testAtmosphere({ seed: 4 }); a.setView({ x0: -12000, y0: -12000, x1: 12000, y1: 12000 });
    let found = false;
    for (let t = 0; t < 86400 && !found; t += 1200) { a.sim.seek(t); if (a.sim.records.n > 4) found = true; }
    expect(found).toBe(true);
    const m = new ShadowMask(128); m.update(a.sim, a.alphas, sun, 1, 0, 0, 12000);
    let max = 0; for (let i = 0; i < m.data.length; i++) max = Math.max(max, m.data[i]);
    expect(max).toBeGreaterThan(0); expect(m.sample(1e9, 1e9)).toBe(0);
    const v0 = m.version; m.update(a.sim, a.alphas, sun, 1, 0, 0); expect(m.version).toBe(v0 + 1);
  });
  it('no sun, no shadow; sun visibility and coverage stay in 0..1', () => {
    const a = testAtmosphere({ seed: 4 }); a.setView({ x0: -12000, y0: -12000, x1: 12000, y1: 12000 }); a.sim.seek(30000);
    const m = new ShadowMask(64); m.update(a.sim, a.alphas, [0, 0, -1], 1, 0, 0); expect(m.data.every(v => v === 0)).toBe(true);
    for (let x = -10000; x <= 10000; x += 2500) { const v = sunVisibility(a.sim, a.alphas, x, 0, sun), c = coverageAt(a.sim, x, 0); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
    expect(sunVisibility(a.sim, a.alphas, 0, 0, [0, 0, -1])).toBe(0);
  });
  it('answers every query with sane numbers', () => {
    const a = testAtmosphere({ seed: 12 }); a.setView({ x0: -15000, y0: -15000, x1: 15000, y1: 15000 });
    a.setSky({ sun: { x: 0.5, up: 0.8 }, moon: { x: 0.2, up: -0.4 }, moonLit: 0.5, night: 0, sunWorld: sun });
    for (let i = 0; i < 40; i++) a.update(60);
    const w = a.getWeatherAt(0, 0);
    expect(w.coverage).toBeGreaterThanOrEqual(0); expect(w.coverage).toBeLessThanOrEqual(1); expect(w.light).toBeGreaterThan(0); expect(typeof w.preset).toBe('string');
    expect(a.getWindAtAltitude(10000).speed).toBeGreaterThan(a.getWindAtAltitude(200).speed);
    expect(a.getPrecipitation(1e8, 1e8)).toBe(0); expect(a.getCloudCoverage(1e6, 1e6)).toBeLessThanOrEqual(1);
  });
  it('a forced thunderstorm builds storm cells with rain and lightning over time', () => {
    const a = testAtmosphere({ seed: 3, season: 1 }); a.setView({ x0: -20000, y0: -20000, x1: 20000, y1: 20000 });
    a.setSky({ sun: { x: 0.5, up: 0.8 }, moon: { x: 0.2, up: -0.4 }, moonLit: 0.5, night: 0, sunWorld: sun });
    a.controller.set('thunderstorm', 0, 120);
    let rain = 0, cb = 0, flash = 0;
    for (let i = 0; i < 700; i++) { a.update(10); if (i > 60) { rain = Math.max(rain, a.getPrecipitation(0, 0), ...a.sim.precip.slice(0, a.sim.precipN).map(c => c.intensity)); flash = Math.max(flash, a.flash); for (let j = 0; j < a.sim.records.n; j++) if (a.sim.records.fam[j] === 7) cb++; } }
    expect(cb).toBeGreaterThan(0); expect(rain).toBeGreaterThan(0); expect(flash).toBeGreaterThan(0);
  });
  it('saves and loads to the same sky', () => {
    const a = testAtmosphere({ seed: 5 }); a.setView({ x0: -9000, y0: -9000, x1: 9000, y1: 9000 }); a.controller.set('overcast', 100, 300);
    for (let i = 0; i < 30; i++) a.update(50);
    const s = JSON.parse(JSON.stringify(a.save())), n = a.sim.records.n, x0 = a.sim.records.x[0];
    const b = testAtmosphere({ seed: 5 }); b.setView(a.sim.view); b.load(s);
    expect(b.sim.t).toBeCloseTo(a.sim.t); expect(b.sim.records.n).toBe(n); expect(b.sim.records.x[0]).toBeCloseTo(x0, 3);
  });
});

describe('quality', () => {
  it('presets match the brief', () => { expect(QUALITY.low.spriteBudget).toBe(24); expect(QUALITY.ultra.spriteBudget).toBe(160); expect(QUALITY.high.height).toBe(true); expect(QUALITY.medium.height).toBe(false); expect(QUALITY.low.normals).toBe(false); expect([QUALITY.low.layers, QUALITY.medium.layers, QUALITY.high.layers, QUALITY.ultra.layers]).toEqual([3, 4, 5, 6]); });
  it('the governor drops after sustained slowness, recovers slowly, and does not flap', () => {
    const g = new QualityGovernor('high'); let changes = 0, name = g.name;
    for (let i = 0; i < 60 * 30; i++) { const ch = g.sample(40, 1 / 60); if (ch) { changes++; name = ch; } }
    expect(name).toBe('low'); expect(changes).toBe(2);
    for (let i = 0; i < 60 * 8; i++) g.sample(8, 1 / 60); expect(g.name).toBe('low');   // (not yet: the dwell and the wait)
    for (let i = 0; i < 60 * 60; i++) g.sample(8, 1 / 60); expect(g.level).toBeGreaterThan(0);
    const f = new QualityGovernor('high'); let flips = 0; for (let i = 0; i < 60 * 60; i++) if (f.sample(i % 120 < 60 ? 24 : 10, 1 / 60)) flips++; expect(flips).toBeLessThan(4);
  });
  it('a hidden tab (a huge gap) is not counted as slowness', () => { const g = new QualityGovernor('high'); for (let i = 0; i < 100; i++) g.sample(2000, 3); expect(g.name).toBe('high'); });
});

describe('ids', () => {
  it('formation ids do not collide across cells, epochs, slots and families', () => {
    const seen = new Set<number>(); let n = 0;
    for (let f = 0; f < 8; f++) for (let cx = -12; cx <= 12; cx++) for (let cy = -12; cy <= 12; cy++) for (let e = 0; e < 12; e++) for (let sl = 0; sl < 3; sl++) { seen.add((hash32(7 + f * 7919, cx, cy, e * 8 + sl) | 1) >>> 0); n++; }
    expect(seen.size).toBeGreaterThan(n * 0.9995);
  });
});
