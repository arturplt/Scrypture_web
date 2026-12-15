import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../data/hooks';
import { DEFAULT_PEN, penSkyTime } from '../domain/penSettings';
import { moonBody, moonPhase, nightness, sunAt } from '../domain/skybodies';
import { rainAt } from '../domain/penWeather';
import { prefersReducedMotion } from './reducedMotion';

/** The pond's size in its own pixels (drawn 5 field pixels each, like the meadow's sprites). */
const W = 72, H = 18, RX = W / 2 - 0.5, RY = H / 2 - 0.5;
const inPond = (x: number, y: number) => ((x - RX) / RX) ** 2 + ((y - RY) / RY) ** 2 <= 1;
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const DAY_FAR = [148, 182, 226], DAY_NEAR = [70, 116, 178], NIGHT_FAR = [36, 46, 88], NIGHT_NEAR = [12, 18, 42], MUD = [78, 62, 40], MUD_DARK = [52, 40, 26];
/** Testing: `?rain` makes it pour all day (like `?eclipse`). */
const forceRain = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rain');
const rainNow = (t: number) => (forceRain ? 1 : rainAt(t));
const hash = (a: number, b: number) => { let v = Math.imul(a * 374761393 + b * 668265263, 1274126177); v ^= v >>> 13; return ((v >>> 0) % 10000) / 10000; };

/** What the pond shows now, for what Bóbr says about it (domain/bobrSays.ts): rain, the moon in the water at night, or his reflection. */
export function pondView(now: Date): 'day' | 'rain' | 'night' {
  if (rainNow(now.getTime()) > 0.2) return 'rain';
  return nightness(sunAt(now)) > 0.5 && moonBody(now).up > 0 ? 'night' : 'day';
}

/**
 * A small pond in the front of the meadow, in the scenery's middle layer (where the sign stands). It shows the sky (darker at night),
 * the moon when it is up, Bóbr when he stands behind it (upside down and dim), and rings when it rains. Drawn a few times a second in
 * its own pixels, still when motion is reduced. With it, the rain over the whole pen (PenRain).
 */
export function PenPond() {
  const pen = useAppState(s => s.settings.pen) ?? DEFAULT_PEN;
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const [top, setTop] = useState<Element | null>(null);
  useEffect(() => {
    const card = anchor.current?.closest('.pen-card');
    setHost(card?.querySelector('.scene-mid') ?? null);
    setTop(card?.querySelector('.scene-top') ?? null);
  }, []);
  const cv = useRef<HTMLCanvasElement>(null), rainCv = useRef<HTMLCanvasElement>(null);
  const penRef = useRef(pen); penRef.current = pen;
  useEffect(() => {
    const c = cv.current, g = c?.getContext('2d');
    if (!c || !g || !host) return;
    const card = c.closest<HTMLElement>('.pen-card'), t0 = Date.now(), img = g.createImageData(W, H), d = img.data;
    const still = prefersReducedMotion();
    let raf = 0, last = 0;
    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw);
      if (ms - last < (still ? 2000 : 120) || document.hidden) return;
      last = ms;
      const now = penSkyTime(penRef.current, Date.now(), t0), night = Number(card?.style.getPropertyValue('--night') || 0);
      const rain = rainNow(now.getTime()), tick = Math.floor(ms / 120);
      // the water: the sky upside down (lighter far off, deeper near), with a few glints drifting across
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (!inPond(x, y)) { d[i + 3] = 0; continue; }
        const rim = !inPond(x - 1, y) || !inPond(x + 1, y) || !inPond(x, y - 1) || !inPond(x, y + 1);
        const k = y / H, col = rim ? (y < H / 2 ? MUD_DARK : MUD) : mix(mix(DAY_FAR, DAY_NEAR, k), mix(NIGHT_FAR, NIGHT_NEAR, k), night);
        const glint = !rim && !still && hash(x + Math.floor(tick / 6) * 3, y) > 0.985 && rain < 0.2;
        const c2 = glint ? mix(col, [255, 255, 255], 0.5) : col;
        d[i] = c2[0]; d[i + 1] = c2[1]; d[i + 2] = c2[2]; d[i + 3] = 255;
      }
      // the moon in the water
      const mb = moonBody(now);
      if (night > 0.3 && mb.up > 0) {
        const lit = Math.abs(0.5 - moonPhase(now)) * 2, mx = Math.round(RX + (mb.x - 0.5) * W * 0.7), my = Math.round(RY - 1);
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) {
          const x = mx + dx + (rain > 0.2 ? Math.round(hash(tick, dy) * 2 - 1) : 0), y = my + dy, i = (y * W + x) * 4;
          if (inPond(x, y) && inPond(x - 1, y) && inPond(x + 1, y)) { const v = Math.round(150 + 90 * (1 - lit)); d[i] = v; d[i + 1] = v; d[i + 2] = Math.min(255, v + 20); }
        }
      }
      // rings where the drops land
      if (rain > 0) for (let n = 0; n < Math.round(6 * rain); n++) {
        const seed = Math.floor(tick / 3) * 7 + n, x = Math.round(hash(seed, 1) * W), y = Math.round(hash(seed, 2) * H), r = tick % 3;
        for (const [dx, dy] of [[-r - 1, 0], [r + 1, 0], [0, -1], [0, 1]]) { const px = x + dx, py = y + dy, i = (py * W + px) * 4; if (px >= 0 && px < W && py >= 0 && py < H && inPond(px, py) && inPond(px - 1, py) && inPond(px + 1, py)) { d[i] = Math.min(255, d[i] + 70); d[i + 1] = Math.min(255, d[i + 1] + 70); d[i + 2] = Math.min(255, d[i + 2] + 70); } }
      }
      g.putImageData(img, 0, 0);
      // Bóbr, when he stands behind the pond: upside down, dim, broken into strips by the rain
      const bobr = card?.querySelector<HTMLCanvasElement | HTMLImageElement>('.pen .bobr-img');
      if (bobr && night < 0.85) {
        const p = c.getBoundingClientRect(), b = bobr.getBoundingClientRect();
        if (b.right > p.left && b.left < p.right && b.width > 0 && p.width > 0) {
          const s = W / p.width, x = (b.left - p.left) * s, w = b.width * s, h = b.height * s;
          g.save();
          g.beginPath(); g.ellipse(RX, RY, RX - 1, RY - 1, 0, 0, Math.PI * 2); g.clip();
          g.globalAlpha = 0.42 * (1 - night * 0.6); g.imageSmoothingEnabled = false;
          const strips = rain > 0.2 ? 6 : 1;
          for (let k = 0; k < strips; k++) {
            const sy = (k / strips) * (bobr instanceof HTMLCanvasElement ? bobr.height : bobr.naturalHeight), sh = (bobr instanceof HTMLCanvasElement ? bobr.height : bobr.naturalHeight) / strips, shift = strips > 1 ? (hash(tick, k) - 0.5) * 3 : 0;
            g.setTransform(1, 0, 0, -1, 0, 0);
            g.drawImage(bobr, 0, sy, bobr instanceof HTMLCanvasElement ? bobr.width : bobr.naturalWidth, sh, x + shift, -(1 + (k / strips) * h) - (h / strips), w, h / strips);
          }
          g.restore();
        }
      }
      // the rain over the whole pen
      const r = rainCv.current, rg = r?.getContext('2d');
      if (r && rg) {
        rg.clearRect(0, 0, r.width, r.height);
        if (rain > 0) {
          rg.fillStyle = `rgba(30, 40, 70, ${0.16 * rain})`; rg.fillRect(0, 0, r.width, r.height);
          rg.fillStyle = 'rgba(200, 214, 240, 0.55)';
          const drops = Math.round(90 * rain);
          for (let n = 0; n < drops; n++) {
            const x = Math.floor(hash(n, 5) * r.width), speed = 6 + hash(n, 6) * 4, y = Math.floor((hash(n, 7) * r.height + (still ? 0 : tick * speed)) % (r.height + 6)) - 3;
            rg.fillRect(x - Math.floor(y / 8), y, 1, 3);
          }
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [host]);
  return (
    <>
      <span ref={anchor} hidden />
      {host && createPortal(<canvas ref={cv} className="pixel pen-pond" width={W} height={H} aria-hidden />, host)}
      {top && createPortal(<canvas ref={rainCv} className="pixel pen-rain" width={216} height={240} aria-hidden />, top)}
    </>
  );
}
