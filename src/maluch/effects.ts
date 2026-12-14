import type { Scene } from './draw';
import type { Weather } from './performance';
import type { View } from './scenery';
import { hash, roadKind } from './scenery';
import type { RoadKind } from './surfaces';
import { onChassis, type Car } from './physics';
import { DT, PX } from './tuning';
import type { Point } from './levels';
import { visibleRange } from './trackCache';

function onWood(line: readonly Point[], x: number, y: number, from: number, to: number) {
  for (let j = from; j < to; j++) {
    const [a, b] = line[j], [c, d] = line[j + 1];
    if (a === c || x < Math.min(a, c) || x > Math.max(a, c)) continue;
    if (Math.abs(b + (x - a) * (d - b) / (c - a) - y) < 0.35) return true;
  }
  return false;
}
export function tyreSurface({ car, level }: Scene): RoadKind {
  const wheel = car.wheels[car.touching[0] ? 0 : 1], x = wheel.x, y = wheel.y + car.spec.geo.wheelR;
  for (const d of level.decks ?? []) {
    const [a, b] = visibleRange(d.points, 0, d.points.length - 1, x, x);
    if (onWood(d.points, x, y, a, b)) return 'timber';
  }
  for (const piece of level.wood ?? []) {
    if (onWood(level.ground, x, y, piece.from, piece.from + piece.n - 1)) return 'timber';
  }
  return roadKind(x);
}

type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number; smoke: boolean };
type Mark = { x: number; y: number; end: Point; expires: number };

/** Purely visual history, owned by one driver. Never consume the track RNG
 * or alter physics. A fresh car or rewind discards all prior trails. */
export class DriveEffects {
  private car?: Car;
  private last = 0;
  private grounded = true;
  private particles: Particle[] = [];
  private marks: Mark[] = [];
  private previous: (Point | undefined)[] = [];
  private precipitation?: CanvasPattern | null;
  surface: RoadKind = 'asphalt';
  slip = 0;
  gas = false;

  step(game: Scene, weather: Weather, detail: number) {
    const { car, ticks } = game;
    if (car !== this.car || ticks < this.last) {
      this.car = car; this.last = ticks; this.grounded = true;
      this.slip = 0; this.surface = tyreSurface(game);
      this.marks.length = this.particles.length = this.previous.length = 0;
    }
    if (ticks === this.last) return;
    const dt = Math.min(0.12, (ticks - this.last) * DT);
    const emit = (period: number) => Math.floor(ticks / period) !== Math.floor(this.last / period);
    const { chassis: ch, dir, touching } = car, speed = Math.abs(ch.vx);
    this.surface = tyreSurface(game);
    const grounded = touching[0] || touching[1], landing = grounded && !this.grounded;
    this.grounded = grounded;
    this.slip = 0;
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.smoke ? -0.3 : 9.81) * dt;
    }
    while (this.marks.length && this.marks[0].expires < ticks) this.marks.shift();
    const add = (p: Particle) => {
      if (this.particles.length < (detail === 2 ? 28 : 10)) this.particles.push(p);
    };
    for (let i = 0; i < 2; i++) {
      if (!touching[i]) { this.previous[i] = undefined; continue; }
      const wh = car.wheels[i], radius = car.spec.geo.wheelR, x = wh.x, y = wh.y + radius;
      const rolling = Math.sign(wh.vx) * Math.hypot(wh.vx, wh.vy);
      const slip = Math.abs(rolling - wh.w * radius);
      this.slip = Math.max(this.slip, slip);
      const skid = speed > 2 && (car.braking || slip > 3);
      const prev = this.previous[i];
      if (detail && skid && prev && Math.abs(x - prev[0]) < 1 && Math.abs(y - prev[1]) < 0.6) {
        this.marks.push({ x, y, end: prev, expires: ticks + 360 });
        if (this.marks.length > 80) this.marks.shift();
      }
      this.previous[i] = skid ? [x, y] : undefined;
      if (!detail || (!landing && !(speed > 3 && emit(detail === 2 ? 9 : 18) &&
        (skid || this.surface === 'gravel' || weather === 'rain' || weather === 'snow')))) continue;
      for (let j = 0; j < (landing ? 5 : 2); j++) {
        const r = hash(ticks + i, j + 422), h = hash(ticks - i, j + 113);
        const color = weather === 'rain' ? '#91bad0' : weather === 'snow' ? '#ecf6ff' :
          this.surface === 'gravel' ? (r > 0.5 ? '#a5825d' : '#5d4e45') : '#c6b8a5';
        add({ x, y, vx: -Math.sign(ch.vx) * (1 + r * 3), vy: -1 - h * (landing ? 3 : 1.6),
          life: 0.2 + h * 0.25, color, size: r > 0.7 ? 3 : 2, smoke: false });
      }
    }
    if (detail && !car.crashed && emit(this.gas || car.boosting ? 10 : 24)) {
      const [x, y] = onChassis(car, car.spec.geo.tail, 0.22);
      const v = dir * (this.gas ? 2.1 : 0.8);
      add({ x, y, vx: -v * Math.cos(ch.a), vy: -v * Math.sin(ch.a) - 0.4,
        life: 0.46, color: '#a1a8af', size: 2, smoke: true });
    }
    this.last = ticks;
  }

  trails({ ctx, ox, oy, detail, sky }: View) {
    if (detail === 0) return;
    if (this.marks.length) {
      ctx.beginPath(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(26,19,26,0.52)';
      for (const m of this.marks) {
        ctx.moveTo(Math.round(ox + m.x * PX), Math.round(oy + m.y * PX));
        ctx.lineTo(Math.round(ox + m.end[0] * PX), Math.round(oy + m.end[1] * PX));
      }
      ctx.stroke();
    }
    let count = 0;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      this.particles[count++] = p;
      ctx.globalAlpha = Math.min(p.smoke ? 0.32 : 0.85, p.life * 2) * (0.4 + 0.6 * sky.sun);
      const n = p.size + (p.smoke ? Math.floor((0.46 - p.life) * 10) : 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(ox + p.x * PX), Math.round(oy + p.y * PX), n, n);
    }
    this.particles.length = count;
    ctx.globalAlpha = 1;
  }

  // A single repeating pixel tile per run. Whole-pixel scrolling keeps the
  // flakes crisp without an individual canvas call for every drop.
  weather(v: View, weather: Weather) {
    if (weather !== 'rain' && weather !== 'snow') return;
    const { ctx, w, h, ticks, ox, detail } = v, snow = weather === 'snow';
    if (this.precipitation === undefined) {
      const tile = document.createElement('canvas');
      tile.width = 384; tile.height = 256;
      const c = tile.getContext('2d')!;
      for (let i = 0; i < (snow ? 68 : 97); i++) {
        const x = Math.floor(hash(i, 16) * 381), y = Math.floor(hash(i, 17) * 246);
        c.fillStyle = snow ? '#e4f3fa' : '#b1d2e8';
        c.globalAlpha = 0.4 + hash(i, 18) * 0.55;
        if (snow) {
          const n = i % 3 ? 2 : 3;
          c.fillRect(x, y, n, n);
        } else {
          c.fillRect(x + 1, y, 1, 4);
          c.fillRect(x, y + 4, 1, 4);
        }
      }
      this.precipitation = ctx.createPattern(tile, 'repeat');
    }
    if (!this.precipitation) return;
    this.precipitation.setTransform({
      e: Math.round(ox * 0.35 - ticks * (snow ? 0.2 : 0.9) + (snow ? 12 * Math.sin(ticks / 110) : 0)) % 384,
      f: Math.round(ticks * (snow ? 0.46 : 3.6)) % 256,
    });
    ctx.globalAlpha = (snow ? 0.8 : 0.43) * (detail === 0 ? 0.45 : 1);
    ctx.fillStyle = this.precipitation; ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}
