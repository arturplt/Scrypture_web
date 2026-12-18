import { digTip, type WarrenWork } from '../domain/penColony';
import { CHUNK, type Chunk, type Point, randomStream } from '../domain/penWorld';

type Brush = CanvasRenderingContext2D;
export type Stamp = (id: string, x: number, y: number) => void;

// Each scanline is a solid run. Canvas arcs and diagonal strokes would add
// partially covered pixels to the walls when the camera moves.
export function oval(g: Brush, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  for (let j = -h; j <= h; j++) {
    const half = Math.round(w * Math.sqrt(1 - j * j / (h * h)));
    g.fillRect(x - half, y + j, half * 2 + 1, 1);
  }
}
function passage(g: Brush, points: Point[], radius: number, color: string) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let j = 0; j <= n; j++) {
      const x = Math.round(a.x + (b.x - a.x) * j / n), y = Math.round(a.y + (b.y - a.y) * j / n);
      // Leave shared seams cylindrical, taper the rock along the passage.
      const rough = x < 20 || x > 236
        ? 0
        : Math.round(1.7 * Math.sin(x * .12 + y * .067) + 1.25 * Math.sin(y * .19 - x * .058));
      oval(g, x, y, radius + rough, radius + rough, color);
    }
  }
}
export function cutaway(c: Chunk, bankLeft = false, bankRight = false) {
  const cv = document.createElement('canvas');
  cv.width = CHUNK;
  cv.height = 768;
  const g = cv.getContext('2d')!, r = randomStream(c.seed), roll = (n: number) => Math.floor(r() * n);
  const dry = [1, 2, 3, 4].includes(c.region), ice = [12, 13].includes(c.region);
  const colors = ice
    ? ['#97bac6', '#678599', '#4d617b', '#37475c']
    : dry
    ? ['#ce8b52', '#ad613d', '#814337', '#5e3840']
    : ['#955f3e', '#784632', '#603932', '#462f32'];
  g.fillStyle = '#211f30';
  g.fillRect(0, 0, 256, 768);
  for (let x = 0; x < 256; x += 4) {
    for (const [k, end] of [228, 136, 70, 28].entries()) {
      g.fillStyle = colors[3 - k];
      g.fillRect(x, 0, 4, end + roll(5) + Math.round(6 * Math.sin(x * Math.PI / 64)));
    }
  }
  for (let i = 0; i < 1900; i++) {
    const x = roll(256), y = roll(768), w = 2 + roll(y < 150 ? 7 : 17), h = 1 + roll(5);
    g.fillStyle = y > 215 ? '#302b3e' : '#271e2a42';
    g.fillRect(x, y, w, h);
    g.fillStyle = y > 215 ? '#443649' : '#ffc67538';
    g.fillRect(x + 1, y - 1, Math.max(1, w - 3), 1);
  }
  for (let i = 0; i < 10; i++) {
    let x = roll(256);
    for (let y = 0; y < 15 + roll(31); y += 2) {
      g.fillStyle = '#503132';
      g.fillRect(x, y, y < 12 ? 3 : 1, 3);
      x += roll(3) - 1;
      if (roll(5) === 0) g.fillRect(x - 3, y, 5, 1);
    }
  }
  if (c.water) {
    for (let y = 0; y < 142; y++) {
      g.fillStyle = ['#70c4bd', '#398d98', '#297085', '#215268', '#19374e'][Math.min(4, Math.floor(y / 29))];
      g.fillRect(0, y, 256, 1);
      g.fillStyle = '#a6e8cd38';
      g.fillRect(roll(256), y, roll(17), 1);
    }
    for (let x = 0; x < 256; x += 4) {
      const y = 129 + Math.round(5 * Math.sin(x / 13)) + roll(4);
      g.fillStyle = '#604138';
      g.fillRect(x, y, 4, 146 - y);
      g.fillStyle = '#b28359';
      g.fillRect(x, y, 4, 2);
    }
  }
  if (c.water) {
    // Where the lake meets land, the soil rises in a bank instead of a cut edge.
    for (const [on, left] of [[bankLeft, true], [bankRight, false]] as const) {
      if (!on) continue;
      for (let i = 0; i < 26; i++) {
        const h = Math.round(146 * (1 - i / 26) ** 2), x = left ? i : 255 - i;
        g.fillStyle = colors[1];
        g.fillRect(x, 0, 1, h);
        g.fillStyle = colors[0];
        g.fillRect(x, Math.max(0, h - 3), 1, Math.min(3, h));
      }
    }
  }
  const rim = ice ? '#657b99' : dry ? '#ab603e' : '#75432e';
  for (const [extra, color] of [[4, '#291e29'], [2, rim], [0, '#1c1825']] as const) {
    for (const tunnel of c.passages) passage(g, tunnel.points, tunnel.radius + extra, color);
    for (const p of c.chambers) oval(g, p.x, p.y - 4, p.rx + extra, p.ry + extra, color);
  }
  if (!c.marine) {
    for (const p of c.chambers) {
      if (!p.bed) continue;
      const w = p.rx - 7, y = p.y + p.ry - 9;
      oval(g, p.x, y, w, 4, '#674032');
      for (let i = 0; i < w; i++) {
        g.fillStyle = i % 2 ? '#ae6e3c' : '#e0a555';
        g.fillRect(p.x - w + roll(2 * w - 5), y - 3 + roll(5), 3 + roll(5), 1);
      }
    }
  }
  return cv;
}

export function room(g: Brush, w: number, h: number, stamp: Stamp, stone: boolean, night: number) {
  const x = Math.floor(w / 2), floor = Math.round(h * 0.67);
  g.fillStyle = '#171621';
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < 14; j++) {
    for (let i = -5; i < 5; i++) {
      g.fillStyle = stone ? (j % 2 ? '#454154' : '#494459') : (j % 2 ? '#694032' : '#714635');
      g.fillRect(x + 64 * i + (j % 2) * 32, floor - 182 + j * 13, 63, 12);
    }
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = i % 2 ? '#825338' : '#916142';
    g.fillRect(x - 256, floor + 10 * i, 512, 9);
  }
  for (const dx of [-172, 0, 172]) {
    g.fillStyle = '#38222a';
    g.fillRect(x + dx - 6, floor - 184, 12, 187);
    g.fillStyle = '#ae7041';
    g.fillRect(x + dx - 5, floor - 182, 2, 182);
  }
  for (const dx of [-84, 84]) {
    g.fillStyle = '#31202a';
    g.fillRect(x + dx - 26, floor - 143, 52, 61);
    g.fillStyle = night > 0.5 ? '#38577b' : '#8ac8cc';
    for (const a of [-21, 2]) for (const b of [-138, -111]) g.fillRect(x + dx + a, floor + b, 19, 24);
    g.fillStyle = '#b87442';
    g.fillRect(x + dx - 30, floor - 84, 60, 4);
  }
  stamp('t-lantern', x, floor - 110);
  stamp('t-rug', x, floor + 41);
  stamp(stone ? 'w-HOM-123' : 't-table', x - 88, floor + 6);
  stamp('t-chair', x + 78, floor + 8);
  stamp('w-HOM-154', x + 125, floor - 104);
  stamp('w-HOM-125', x - 117, floor + 12);
}

// Etch only the new section of the mole's run on the cached soil canvas.
export function extendGallery(cv: HTMLCanvasElement, c: Chunk, from: number, to: number) {
  const g = cv.getContext('2d')!;
  const points = [digTip(c, from)];
  for (let t = from + .01; t < to; t += .01) points.push(digTip(c, t));
  points.push(digTip(c, to));
  for (const [r, color] of [[11, '#63392e'], [8, '#1c1825']] as const) passage(g, points, r, color);
  if (to === 1) {
    const end = digTip(c, 1);
    oval(g, end.x, end.y, 19, 12, '#1c1825');
  }
}

// Etch the part of each warren stage dug between two progress values (0..stages).
export function extendWarren(cv: HTMLCanvasElement, works: WarrenWork[], from: number, to: number) {
  const g = cv.getContext('2d')!;
  works.forEach((w, i) => {
    const a = Math.max(0, from - i), b = Math.min(1, to - i);
    if (b <= a) return;
    const total = w.points.slice(1).reduce((n, q, k) => n + Math.hypot(q.x - w.points[k].x, q.y - w.points[k].y), 0);
    const at = (t: number) => {
      let left = t * total;
      for (let k = 1; k < w.points.length; k++) {
        const p = w.points[k - 1], q = w.points[k], len = Math.hypot(q.x - p.x, q.y - p.y);
        if (left <= len || k === w.points.length - 1) {
          const u = len ? Math.min(1, left / len) : 1;
          return { x: Math.round(p.x + (q.x - p.x) * u), y: Math.round(p.y + (q.y - p.y) * u) };
        }
        left -= len;
      }
      return w.points[w.points.length - 1];
    };
    const steps = Math.max(2, Math.ceil((b - a) * total / 3)), line: Point[] = [];
    for (let k = 0; k <= steps; k++) line.push(at(a + (b - a) * k / steps));
    for (const [r, color] of [[w.radius + 3, '#63392e'], [w.radius, '#1c1825']] as const) passage(g, line, r, color);
    if (b === 1 && w.chamber) {
      const end = w.points[w.points.length - 1];
      oval(g, end.x, end.y - 4, w.chamber.rx + 3, w.chamber.ry + 3, '#63392e');
      oval(g, end.x, end.y - 4, w.chamber.rx, w.chamber.ry, '#1c1825');
      oval(g, end.x, end.y + w.chamber.ry - 11, w.chamber.rx - 7, 4, '#674032');
    }
  });
}
