/** The places and things of the Mototeka track pack around the road: the sky and the distance, the road's own skin, signs and barriers and lamps, the start and finish. */
import materials from './materials.json';
import type { Point } from './levels';
import { flatTint, shadeFor, tint, type Sky } from './lighting';
import { frameOf, type Rally } from './rally';
import { visibleRange } from './trackCache';
import { DT, PX } from './tuning';
import type { Weather } from './performance';
import type { RoadKind } from './surfaces';

/** A repeatable number in [0, 1) for slot `k` and purpose `n`. */
export const hash = (k: number, n: number) => { let x = Math.imul(k * 7919 + n * 104729, 2654435761) >>> 0; x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; return ((x ^ (x >>> 13)) >>> 0) % 100000 / 100000; };

/** Height of the ground at `x` (the pieces run in order of x). */
export function heightAt(track: readonly Point[], x: number): number {
  let lo = 0, hi = track.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m][0] <= x) lo = m; else hi = m; }
  const [ax, ay] = track[lo], [bx, by] = track[hi];
  return bx === ax ? by : ay + (by - ay) * Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
}

export interface SceneLevel { ground: readonly Point[]; wood?: readonly { from: number; n: number }[]; decks?: readonly { points: readonly Point[] }[]; loops?: readonly { x1: number; x2: number }[]; start?: Point; flower?: Point; spikes: readonly Point[]; cans?: readonly Point[]; apples: readonly Point[] }
export interface View { ctx: CanvasRenderingContext2D; w: number; h: number; ox: number; oy: number; cam: { x: number; y: number }; level: SceneLevel; sky: Sky; ticks: number; rally: Rally; taken: readonly boolean[]; /** limit material lighting to the road and nearby objects */ lite?: boolean; detail?: number; spectators?: boolean; weather?: Weather }

export function roadKind(x: number): RoadKind {
  const r = hash(Math.floor(x / 32), 20);
  return r < 0.6 ? 'asphalt' : r < 0.85 ? 'gravel' : 'timber';
}

/** Lights to add over the night once it is laid: the picture, where, how strongly. */
export type Glow = readonly [id: string, x: number, y: number, flip: number, alpha: number];

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Pre-lit foreground sprites still need the colour of the hour, as they sit above the night overlay. */
function picture(v: View, id: string, own: boolean, flip = 1) {
  const s = shadeFor(v.sky, own, flip);
  const decorative = v.detail === 0 && /^(near_|hazel|wild_rose|fern|poppies|wheat|garden_fence)/.test(id);
  const shaded = !decorative && v.rally.shaded(id, s, v.lite);
  if (shaded) return shaded;
  const img = v.rally.cut(id);
  return img && own ? tint(img, flatTint(v.sky)) : img;
}

/** Reject invisible sprites before cutting or lighting them, including the flags at both ends of the course. */
function blit(v: View, c: CanvasRenderingContext2D, id: string, sx: number, sy: number, own: boolean, flip = 1): boolean {
  const f = frameOf(id);
  if (!f) return false;
  const x = Math.round(sx) - (flip < 0 ? f[2] - f[4] : f[4]), y = Math.round(sy) - f[5];
  if (x + f[2] <= 0 || x >= v.w || y + f[3] <= 0 || y >= v.h) return false;
  const img = f[6] === 'sky' ? v.rally.cut(id) : picture(v, id, own, flip);
  if (!img) return false;
  // Material crops retain their original gate pivot. Fallback art is full size.
  if ((id === 'banner_start' || id === 'banner_meta') && img.width !== f[2]) {
    const [, , , , dx, dy] = materials.near[id];
    c.drawImage(img, x + dx, y + dy); return true;
  }
  if (v.detail === 2 && (f[6] === 'trees' || /^(fern|poppies|wheat|wild_rose|hazel)$/.test(id))) {
    wind(v, img, x, y, 1);
  } else if (id === 'fans' && v.detail) {
    // Cheer in staggered groups. The lower legs stay on the ground.
    const rise = Math.round(2 * Math.max(0, Math.sin(v.ticks / 13 + (x - v.ox) / 20)));
    c.drawImage(img, 0, 0, f[2], 60, x, y - rise, f[2], 60);
    c.drawImage(img, 0, 60, f[2], f[3] - 60, x, y + 60 - rise, f[2], f[3] - 60 + rise);
  } else if (flip < 0) { c.save(); c.translate(x + f[2], y); c.scale(-1, 1); c.drawImage(img, 0, 0); c.restore(); } else c.drawImage(img, x, y);
  if (id === 'warning' && v.detail && Math.floor(v.ticks / 60) % 2) {
    c.fillStyle = '#ffc85b'; c.fillRect(x + f[4] - 3, y - 4, 6, 3);
  }
  return true;
}

function wind(v: View, img: HTMLCanvasElement, x: number, y: number, scale: number) {
  const { width: w, height: h } = img, split = Math.floor(h * 0.45);
  const gust = Math.sin(v.ticks / 58 + (x - v.ox) / 85) + 0.4 * Math.sin(v.ticks / 29);
  const shift = Math.round(gust * (v.weather === 'rain' ? 1.5 : 1)) * scale;
  if (!shift || v.detail !== 2) { v.ctx.drawImage(img, x, y, w * scale, h * scale); return; }
  v.ctx.drawImage(img, 0, 0, w, split, x + shift, y, w * scale, split * scale);
  v.ctx.drawImage(img, 0, split, w, h - split, x, y + split * scale, w * scale, (h - split) * scale);
}

const skyCache: { key?: string; canvas?: HTMLCanvasElement } = {};

/** The sky, the sun and moon, the stars, clouds, ridges, trees and village: everything behind the road, drawn first. */
export function paintFar(v: View, c: CanvasRenderingContext2D) {
  const { w, h, sky, cam, rally, ticks } = v;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  if (!rally.ready) { c.fillStyle = '#7fb4e8'; c.fillRect(0, 0, w, h); return; }
  // the sky itself (three strips and the stars) changes slowly: made once per sixtieth of the day's light and then copied
  const skyH = Math.round(h * 0.7), key = `${w}x${h}|${Math.round(sky.sun * 60)}`;
  if (skyCache.key !== key) {
    const k = (skyCache.canvas ??= document.createElement('canvas'));
    if (k.width !== w || k.height !== skyH + 4) { k.width = w; k.height = skyH + 4; }
    const x = k.getContext('2d')!;
    const strip = (id: string, a: number) => { const s = rally.cut(id); if (s && a > 0.01) { x.globalAlpha = Math.min(1, a); x.drawImage(s, 0, 0, s.width, s.height, 0, 0, w, skyH); x.globalAlpha = 1; } };
    x.fillStyle = '#0b1030'; x.fillRect(0, 0, w, skyH + 4);
    strip('sky_night', 1); strip('sky_dusk', Math.max(0, 1 - Math.abs(sky.sun - 0.45) * 2.6)); strip('sky_day', smooth(0.2, 0.85, sky.sun));
    const stars = rally.cut('stars');
    if (stars && sky.sun < 0.85) {
      x.globalAlpha = (1 - sky.sun) * 0.9;
      for (let y = 0; y < skyH * 0.8; y += stars.height) for (let xx = 0; xx < w; xx += stars.width) x.drawImage(stars, xx, y);
      x.globalAlpha = 1;
    }
    skyCache.key = key;
  }
  c.drawImage(skyCache.canvas!, 0, 0);
  const body = (id: string, psi: number) => { const s = Math.sin(psi); if (s < -0.08) return; blit(v, c, id, w * (0.5 - 0.44 * Math.cos(psi)), h * (0.46 - 0.38 * Math.max(s, 0)) + 4, true); };
  body('sun', sky.sunArc); body('moon', sky.sunArc - Math.PI);
  // clouds drift slowly past
  const drift = cam.x * PX * 0.07 + ticks * 0.04, CS = 420;
  for (let k = Math.floor(drift / CS) - 1; k <= Math.floor((drift + w) / CS) + 1; k++) {
    if (hash(k, 30) < 0.45) continue;
    blit(v, c, `cloud_0${1 + Math.floor(hash(k, 31) * 3)}`, k * CS + hash(k, 32) * 200 - drift + 100, 50 + hash(k, 33) * skyH * 0.35 + 30, true);
  }
  // the ridges, each at its own pace, coloured by the light of the hour
  const flat = flatTint(sky), dy = v.oy - Math.round(v.h * 0.58);   // dy: how far the camera has risen or sunk, so far things follow a little
  const horizon = (depth: number, b: number) => Math.round(h * 0.58) + (b - 273) + 30 + Math.round(dy * depth);
  const fieldY = horizon(0.41, 276);
  // The opaque farmland fill covers everything below fieldY. Only a high jump can expose a gap below the sky.
  if (fieldY > skyH + 4) { c.fillStyle = '#0b1030'; c.fillRect(0, skyH + 4, w, fieldY - skyH - 4); }
  for (const [id, depth, b] of [['tatras', 0.12, 218], ['foothills', 0.25, 248], ['farmland', 0.41, 276]] as const) {
    const img = rally.cut(id);
    if (!img) continue;
    const y = horizon(depth, b), shift = -Math.round(cam.x * PX * depth) % img.width, t = tint(img, flat);
    for (let x = shift > 0 ? shift - img.width : shift; x < w; x += img.width) c.drawImage(t, x, y - img.height);
    const fh = id === 'farmland' ? h - y : Math.min(h - y, fieldY - y, 320);
    if (fh > 0) {
      const gr = c.createLinearGradient(0, y, 0, y + Math.min(h - y, 260));
      gr.addColorStop(0, `rgb(${Math.round(104 * flat[0])},${Math.round(146 * flat[1])},${Math.round(66 * flat[2])})`); gr.addColorStop(1, `rgb(${Math.round(70 * flat[0])},${Math.round(116 * flat[1])},${Math.round(48 * flat[2])})`);
      c.fillStyle = gr; c.fillRect(0, y, w, fh);
    }
    if (id === 'farmland') {   // below the horizon, rows of field one after another, each moving faster than the last: the ground comes toward you
      // rows run down to the lowest road on screen; trees stand on the rows and move at their pace
      let low = y;
      for (let px = 0; px < w; px += 24) { const x = (px - v.ox) / PX, tr = v.level.ground; if (x >= tr[0][0] && x <= tr[tr.length - 1][0]) low = Math.max(low, v.oy + heightAt(tr, x) * PX); }
      // each row is the whole farmland picture, so its hills keep their own outline; row 0 is the ridge above, and only it keeps the big tree
      const ROW = 56, rows = Math.min(Math.ceil((Math.min(h, low) - y) / ROW), v.detail === 0 ? 2 : 8), T0 = 372, T1 = 548;
      for (let i = 1; i <= rows; i++) {
        const d = Math.min(1.1, depth + 0.07 * i), off = Math.round(cam.x * PX * d + i * 317), sh2 = -off % img.width, top = y - img.height + i * ROW;
        for (let x = sh2 > 0 ? sh2 - img.width : sh2; x < w; x += img.width) {
          c.save();
          if (i % 2) { c.translate(x + img.width, 0); c.scale(-1, 1); } else c.translate(x, 0);   // every other row mirrored, so the same picture is not seen twice
          c.drawImage(t, 0, top);
          c.drawImage(t, 700, 0, T1 - T0, img.height, T0, top, T1 - T0, img.height);   // a plain stretch where the big tree stood
          c.restore();
        }
      }
    }
  }
}

/** Decks, loops and wooden pieces are fixed for a level. An extending hill has none. */
const exclusions = new WeakMap<SceneLevel, [number, number][]>();
function keepOut(v: View): [number, number][] {
  const { level } = v, track = level.ground;
  const cached = exclusions.get(level);
  if (cached) return cached;
  const out = [...(level.decks ?? []).map(d => [Math.min(...d.points.map(p => p[0])), Math.max(...d.points.map(p => p[0]))] as [number, number]),
    ...(level.loops ?? []).map(l => [l.x1, l.x2] as [number, number]),
    ...(level.wood ?? []).map(o => [track[o.from][0], track[Math.min(track.length - 1, o.from + o.n - 1)][0]] as [number, number])];
  exclusions.set(level, out);
  return out;
}
const SINK = 6;   // how far props stand down into the asphalt band, so they are on the road and not on its edge
const FOOT = 44;   // natural foreground things are rooted where the road's tile ends and the rock begins
const GATE = 9.5;   // metres either side of a gate with no roadside things

/** The gates' positions: the start line and, in a level, the finish. */
const gates = (v: View) => ({ start: v.level.start?.[0] ?? 0, finish: v.level.flower?.[0] });

/** Everything standing at the roadside, behind the car; the lights to add later are put in `glows`. */
export function paintBack(v: View, glows: Glow[]) {
  const { ctx, level, ox, oy, w, rally, sky, ticks } = v, track = level.ground;
  if (!rally.ready) return;
  const out = keepOut(v), g = gates(v), left = -ox / PX - 8, right = (w - ox) / PX + 8, on = sky.lamps > 0.35;
  const sx = (x: number) => ox + x * PX, sy = (y: number) => oy + y * PX;
  const ok = (x: number, half: number, maxDy: number, gate = true) => {
    if (x - half < track[0][0] + 1 || x + half > track[track.length - 1][0] - 1) return null;
    const y = heightAt(track, x);
    if (Math.abs(heightAt(track, x + half) - heightAt(track, x - half)) > maxDy) return null;
    if (out.some(([a, b]) => x + half > a - 1 && x - half < b + 1)) return null;
    if (gate && (Math.abs(x - g.start) < GATE || (g.finish !== undefined && Math.abs(x - g.finish) < GATE))) return null;
    return y;
  };
  const stream = (period: number, offset: number, salt: number, chance: number, half: number, maxDy: number, each: (x: number, y: number, k: number) => void) => {
    for (let k = Math.ceil((left - offset) / period); k * period + offset < right; k++) {
      if (hash(k, salt) >= chance) continue;
      const x = k * period + offset + (hash(k, salt + 1) - 0.5) * period * 0.3, y = ok(x, half, maxDy);
      if (y !== null) each(x, y, k);
    }
  };
  // the village: houses and mills stand beside the road only where it runs level, each on a strip of lawn
  const homes: [number, number][] = [], HOMES = ['farmhouse', 'barn', 'chalet', 'church', 'windmill', 'workshop', 'filling_station', 'castle'], HS = 34, night = Math.max(0, Math.min(1, (0.6 - sky.sun) * 1.6));
  for (let k = Math.floor(left / HS) - 1; k * HS < right; k++) {
    if (hash(k, 201) < 0.3) continue;
    const id = HOMES[Math.floor(hash(k, 202) * HOMES.length)], f = frameOf(id)!, half = f[2] / PX / 2, x = k * HS + HS / 2 + (hash(k, 203) - 0.5) * Math.max(0, HS - half * 2 - 2);
    const lx = Math.round(sx(x - half)) - 12, lw = f[2] + 24;
    if (lx >= w || lx + lw + 1 <= 0) continue;
    if (x - half < track[0][0] + 1 || x + half > track[track.length - 1][0] - 1) continue;
    if (out.some(([a, b]) => x + half > a - 1 && x - half < b + 1) || Math.abs(x - g.start) < GATE + half || (g.finish !== undefined && Math.abs(x - g.finish) < GATE + half)) continue;
    let lo = Infinity, hi = -Infinity;
    for (let t = -half; t <= half + 1e-6; t += 0.5) { const y = heightAt(track, x + t); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo > 0.4) continue;
    // the house stands on the highest point of its plot; a bank of lawn fills the lower side down to the road
    const base = sy(lo) - 3;
    // A flat lawn is two rectangles. Only split the bank where the sampled ground actually changes.
    const start = lx < 0 ? lx + 2 * Math.floor(-lx / 2) : lx, end = lx + 2 * Math.ceil((Math.min(w, lx + lw) - lx) / 2);
    const depth = (px: number) => Math.max(4, sy(heightAt(track, (px - ox) / PX)) - base + 5);
    ctx.fillStyle = '#4f8a34';
    let from = start, dh = depth(start);
    for (let px = start + 2; px < end; px += 2) {
      const next = depth(px);
      if (next === dh) continue;
      ctx.fillRect(from, base - 4, px - from, dh);
      from = px; dh = next;
    }
    ctx.fillRect(from, base - 4, end - from, dh);
    ctx.fillStyle = '#7dbb4c'; ctx.fillRect(start, base - 4, end - start, 2);
    blit(v, ctx, id, sx(x), base, false); homes.push([x - half - 0.5, x + half + 0.5]);
    if (night > 0.02 && rally.glow(id)) glows.push([id, sx(x), base, 1, night * (0.55 + 0.45 * hash(k, 206))]);
  }
  // trees stand on level ground beside the road, like the other natural things
  const TREES = ['spruce', 'oak', 'birch', 'maple'];
  stream(11, 5, 300, 0.5, 2.2, 0.12, (x, y, k) => {
    const id = TREES[Math.floor(hash(k, 302) * TREES.length)], half = frameOf(id)![2] / PX / 2;
    if (homes.some(([a, b]) => x + half > a && x - half < b)) return;
    blit(v, ctx, id, sx(x), sy(y) + 18, false);   // natural things stand on the grass strip below the asphalt
  });
  const put = (id: string, x: number, y: number, flip = 1) => {
    const visible = blit(v, ctx, id, sx(x), sy(y) + SINK, false, flip);
    if (sky.lamps >= 0.02 && (visible || id === 'floodlight')) glows.push([id, sx(x), sy(y) + SINK, flip, sky.lamps]);
  };
  // delineators along the edge, barriers and signs at the bends, telegraph poles, a bus stop, a fuel depot now and then
  stream(6, 2, 100, 0.4, 1, 0.1, (x, y) => put('delineator', x, y));
  stream(16, 8, 110, 0.4, 1.5, 0.1, (x, y, k) => { const id = ['guardrail', 'concrete', 'fence_rail', 'cone', 'cone'][Math.floor(hash(k, 112) * 5)]; put(id, x - (id === 'cone' ? 0 : 1.45), y); });
  stream(32, 4, 120, 0.65, 1, 0.1, (x, y, k) => {
    const r = hash(k, 122);
    put(r < 0.25 ? 'warning' : r < 0.45 ? 'sign_50' : r < 0.6 ? 'sign_100' : r < 0.7 ? 'sign_200' : r < 0.88 ? 'sign_fuel' : 'sign_pit', x, y);
  });
  stream(48, 12, 130, 0.55, 2.5, 0.12, (x, y) => put('telegraph', x, y));
  stream(120, 60, 140, 0.4, 2.5, 0.1, (x, y) => { put('bus_shelter', x, y); put('bus_sign', x + 2.6, heightAt(track, x + 2.6)); });
  stream(96, 28, 150, 0.45, 3.5, 0.1, (x) => { for (const [id, dx] of [['fuel_ibc', -1.6], ['fuel_pump', 0], ['fuel_drum', 1.3], ['fuel_drum', 1.9], ['fuel_tank', 3.2]] as const) put(id, x + dx, heightAt(track, x + dx)); });
  // street lamps, on at night
  stream(16, 0, 160, 0.8, 0.8, 0.1, (x, y, k) => {
    const flip = k % 2 === 0 ? 1 : -1;
    blit(v, ctx, on ? 'street_lamp_on' : 'street_lamp_off', sx(x), sy(y) + SINK, false, flip);
    if (on) glows.push(['street_lamp_on', sx(x), sy(y) + SINK, flip, sky.lamps]);
  });
  if (v.spectators && v.detail) {
    stream(56, 15, 336, 0.65, 1.3, 0.11, (x, y) => {
      if (!homes.some(([a, b]) => x + 1.2 > a && x - 1.2 < b)) put('fans', x, y);
    });
  }
  // the start: its gate, flags, a hanging bunting and the lights
  const ground = (x: number) => sy(heightAt(track, x)) + SINK;
  const gate = (x: number, id: string, flags: string) => {
    if (x < track[0][0] + 1) return;
    blit(v, ctx, id, sx(x), ground(x), false);
    blit(v, ctx, `${flags}_0${Math.floor(ticks * DT * 1000 / 110) % 6}`, sx(x) - 160 + 14, ground(x), false);
    blit(v, ctx, `${flags}_0${(Math.floor(ticks * DT * 1000 / 110) + 3) % 6}`, sx(x) + 160 - 14, ground(x), false, -1);
    const f = frameOf('bunting')!;
    blit(v, ctx, 'bunting', sx(x) - 96 + f[4], ground(x) - 178 + 2, false);
  };
  gate(g.start, 'gate_start', 'poland');
  // the countdown above the start line: dark, one, two, red, go
  const ms = ticks * DT * 1000, step = ms < 500 ? 'off' : ms < 1250 ? 'one' : ms < 2000 ? 'two' : ms < 2750 ? 'red' : ms < 4250 ? 'go' : 'off';
  if (g.start >= track[0][0] + 1) { const id = `lights_${step}`, y = ground(g.start) - 178 + 56; if (blit(v, ctx, id, sx(g.start), y, false)) glows.push([id, sx(g.start), y, 1, 0.9]); }
  if (g.finish !== undefined) {
    const fx = g.finish, gy = heightAt(track, fx);
    if (v.spectators && v.detail) {
      blit(v, ctx, 'marshal', sx(fx - 4.5), ground(fx - 4.5), false);
      blit(v, ctx, 'photographer', sx(fx + 4.5), ground(fx + 4.5), false, -1);
    }
    blit(v, ctx, 'gate_finish', sx(fx), (sy(gy) + SINK), false);
    for (const [id, dx] of [['chequered_00', -3.4], ['chequered_00', 3.4]] as const) blit(v, ctx, id.replace('_00', `_0${Math.floor(ticks * DT * 1000 / 110 + (dx > 0 ? 3 : 0)) % 6}`), sx(fx + dx), (sy(gy) + SINK), false, dx > 0 ? -1 : 1);
    blit(v, ctx, 'bunting', sx(fx) - 96 + frameOf('bunting')![4], (sy(gy) + SINK) - 178 + 2, false);
    // a paddock behind: stands, timing tent, caravan, speakers, a podium, floodlights, and the pits' odds and ends
    const dress: [string, number][] = [['grandstand', -13], ['timing_tent', -8.2], ['caravan', -19.5], ['speakers', -6.4], ['podium', 6.6], ['floodlight', -5.6], ['floodlight', 5.6], ['tyres', -22.6], ['hay_bale', -24.2], ['crate', -26], ['tool_chest', -27.6], ['compressor', -29.4], ['wheel', -21.2]];
    for (const [id, dx] of dress) { const x = fx + dx, y = ok(x, 1.2, 0.12, false); if (y !== null && !out.some(([a, b]) => x > a - 1 && x < b + 1)) put(id, x, y); }
  }
  // and a few pits' odds and ends beside the start
  for (const [id, dx] of [['floodlight', 5.8], ['tyres', 8], ['hay_bale', 9.4], ['crate', 11], ['tool_chest', 12.6]] as const) { const x = g.start + dx, y = ok(x, 1.2, 0.12, false); if (y !== null) put(id, x, y); }
}

/** What stands in front of the car: the banners, the tape across the finish, bushes and scrub nearer than the road. */
export function paintFront(v: View) {
  const { ctx, level, ox, oy, w, rally } = v, track = level.ground;
  if (!rally.ready) return;
  const sx = (x: number) => ox + x * PX, sy = (y: number) => oy + y * PX, g = gates(v);
  if (g.start >= track[0][0] + 1) blit(v, ctx, 'banner_start', sx(g.start), sy(heightAt(track, g.start)), true);
  if (g.finish !== undefined) {
    const gy = sy(heightAt(track, g.finish)) + SINK;
    blit(v, ctx, 'banner_meta', sx(g.finish), gy, true);
    if (v.taken.some(t => !t)) blit(v, ctx, 'finish_tape', sx(g.finish), gy - 62, true);
  }
  // verge plants stand in the world, on level ground only, so they move with the road
  const out = keepOut(v), PLANTS = ['hazel', 'wild_rose', 'boulders', 'pine_log', 'poppies', 'wheat', 'fern', 'garden_fence'], VS = 3.6, xl = -ox / PX - 3, xr = (w - ox) / PX + 3;
  for (let k = Math.floor(xl / VS); k * VS < xr; k++) {
    if (hash(k, 40) < 0.5) continue;
    const id = PLANTS[Math.floor(hash(k, 42) * PLANTS.length)], f = frameOf(id)!, half = f[2] / PX / 2, x = k * VS + hash(k, 41) * (VS - 1);
    if (x - half < track[0][0] + 1 || x + half > track[track.length - 1][0] - 1 || out.some(([a, b]) => x + half > a - 1 && x - half < b + 1)) continue;
    if (Math.abs(x - g.start) < GATE || (g.finish !== undefined && Math.abs(x - g.finish) < GATE)) continue;
    let lo = Infinity, hi = -Infinity;
    for (let t = -half; t <= half + 1e-6; t += 0.4) { const yy = heightAt(track, x + t); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
    if (hi - lo > 0.1) continue;
    blit(v, ctx, id, sx(x), sy(heightAt(track, x)) + FOOT, true);
  }
  // the foreground: clumps of meadow and scrub from the pack's strips and single plants at double size, standing in front of the road at its edge. They belong to the world, so they move with the road and keep to level ground.
  const flatAt = (x: number, half: number) => {
    if (x - half < track[0][0] + 1 || x + half > track[track.length - 1][0] - 1 || out.some(([a, b]) => x + half > a - 1 && x - half < b + 1)) return false;
    if (Math.abs(x - g.start) < GATE || (g.finish !== undefined && Math.abs(x - g.finish) < GATE)) return false;
    let lo = Infinity, hi = -Infinity;
    for (let t = -half; t <= half + 1e-6; t += 0.4) { const yy = heightAt(track, x + t); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
    return hi - lo <= 0.1;
  };
  // small plantings: two to four plants of different kinds overlapping, each rooted on its own and on level ground, so the edges are the plants' own and not a cut
  const PLANTS_BIG = ['hazel', 'wild_rose', 'fern', 'poppies', 'wheat'], PLANTS_LOW = ['boulders', 'pine_log', 'hazel', 'fern', 'wild_rose'], SLOT = 5;
  for (let k = Math.floor(xl / SLOT) - 1; k * SLOT < xr; k++) {
    if (hash(k, 50) < 0.25) continue;
    const n = 2 + Math.floor(hash(k, 51) * 3), cx = k * SLOT + hash(k, 52) * SLOT;
    for (let j = 0; j < n; j++) {
      const big = hash(k, 60 + j) < 0.6, list = big ? PLANTS_BIG : PLANTS_LOW, id = list[Math.floor(hash(k, 70 + j) * list.length)], f = frameOf(id)!, sc = big ? 2 : 1;
      const x = cx + (hash(k, 80 + j) - 0.5) * 3, half = f[2] * sc / PX / 2;
      if (sx(x + half) < 0 || sx(x - half) >= w || !flatAt(x, half)) continue;
      const img = picture(v, id, true);
      if (!img) continue;
      const px = Math.round(sx(x)) - Math.round(f[2] * sc / 2);
      const py = Math.round(sy(heightAt(track, x))) + FOOT - Math.round(hash(k, 90 + j) * 12) - f[3] * sc;
      if (id === 'boulders' || id === 'pine_log') ctx.drawImage(img, px, py, f[2] * sc, f[3] * sc);
      else wind(v, img, px, py, sc);
    }
  }
}

/** Walk the ground's straight pieces that are on screen. For each, the transform is set so that a picture drawn at y = 0 follows the piece (sheared to its slope), and `each` gets the piece's screen columns and world x range. Few big draws instead of many thin columns. */
function eachPiece(v: View, each: (px0: number, px1: number, x0: number, x1: number) => void) {
  const { ctx, level, ox, oy, w } = v, track = level.ground, xl = -ox / PX - 1, xr = (w - ox) / PX + 1;
  const [a, b] = visibleRange(track, 0, track.length - 1, xl, xr);
  for (let i = a; i < b; i++) {
    const [ax, ay] = track[i], [bx, by] = track[i + 1];
    if (bx <= ax) continue;
    const x0 = Math.max(ax, xl), x1 = Math.min(bx, xr), px0 = Math.round(ox + x0 * PX), px1 = Math.round(ox + x1 * PX);
    if (px1 <= px0) continue;
    const slope = (by - ay) / (bx - ax);
    ctx.setTransform(1, slope, 0, 1, 0, Math.round(oy + ay * PX - slope * (ox + ax * PX)));
    each(px0, px1, x0, x1);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** A hedge of scrub right behind the road, following it, to hide where the distant fields stop. Drawn before the earth, which covers its foot. */
export function paintHedge(v: View) {
  const { ctx, level, ox } = v, track = level.ground;
  const src = picture(v, 'near_scrub', false);
  if (!src) return;
  const out = keepOut(v), CH = 96;
  eachPiece(v, (px0, px1, x0) => {
    for (let px = px0; px < px1;) {
      const wpx = px - ox, k = Math.floor(wpx / CH), into = wpx - k * CH, dw = Math.min(px1 - px, CH - into), x = x0 + (px - px0) / PX;
      const hidden = x < track[0][0] || x > track[track.length - 1][0] || out.some(([a, b]) => x >= a && x <= b);
      if (!hidden) ctx.drawImage(src, Math.floor(hash(k, 80) * (src.width - CH)) + into, 0, dw, src.height, px, 8 - src.height + Math.round(hash(k, 82) * 6), dw, src.height);
      px += dw;
    }
  });
}

/** The road's skin on each run of earth: asphalt, gravel or planks in stretches, the finish stripe at the line. */
export function paintRoad(v: View, spans: readonly (readonly [number, number])[]): boolean {
  const { ctx, level, ox, oy, w, rally } = v, track = level.ground;
  if (!rally.ready) return false;
  // Only shade the surfaces actually drawn, once per kind per frame.
  const tiles: Record<string, HTMLCanvasElement> = {};
  const fin = level.flower?.[0], xl = -ox / PX - 1, xr = (w - ox) / PX + 1, seen = spans.filter(([a, b]) => b >= xl && a <= xr);   // only the runs on screen: a long hill has thousands
  const finLeft = fin === undefined ? 0 : Math.round(ox + fin * PX) - 128;
  eachPiece(v, (px0, px1, x0, x1) => {
    // Soil runs start and end at track vertices, so a segment is either all road or all wood.
    if (!seen.some(([a, b]) => x0 < b && x1 > a)) return;
    for (let px = px0; px < px1;) {
      const x = x0 + (px - px0) / PX;
      let id: string, u: number, dw: number;
      if (fin !== undefined && px >= finLeft && px < finLeft + 256) { id = 'asphalt_finish'; u = px - finLeft; dw = Math.min(px1 - px, 256 - u); }
      else {
        const k = Math.floor(x / 32), edge = Math.ceil((ox + (k + 1) * 32 * PX));   // a stretch lasts 32 m
        id = roadKind(x) + '_straight';
        u = (((px - ox) % 128) + 128) % 128; dw = Math.min(px1 - px, 128 - u, Math.max(1, edge - px));
        if (fin !== undefined && px < finLeft) dw = Math.min(dw, finLeft - px);
      }
      const tile = tiles[id] ??= picture(v, id, false)!;
      ctx.drawImage(tile, u, 0, dw, tile.height, px, 0, dw, tile.height);
      if (v.weather === 'rain' && id === 'asphalt_straight') {
        ctx.fillStyle = '#38557170'; ctx.fillRect(px, 0, dw, 6);
        const start = 12 + Math.floor(hash(Math.floor((px - ox) / 128), 188) * 50);
        const a = Math.max(start, u), b = Math.min(start + 49, u + dw);
        if (b > a) {
          ctx.fillStyle = '#a2c9de99'; ctx.fillRect(px + a - u, 2, b - a, 2);
        }
      }
      px += dw;
    }
  });
  if (fin !== undefined && fin >= xl && fin <= xr) {
    const f = frameOf('finish_stripe')!, s = picture(v, 'finish_stripe', false);
    if (s) ctx.drawImage(s, Math.round(ox + fin * PX) - f[4], Math.round(oy + heightAt(track, fin) * PX) - 1);
  }
  return true;
}
