/** Canvas drawing in field units (480×640). Bricks are pixel art drawn once into small canvases and then copied. */
import { allBricks, ballRadius, brickBox } from './engine';
import { POWERS } from './powerups';
import { BRICK_H, BRICK_W, H, NET_Y, PADDLE_H, PADDLE_Y, W, type BrickKind, type Game, type GameEvent } from './types';

const MAX_PARTICLES = 256;
const FONT = "'Press Start 2P', monospace";

interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Popup { x: number; y: number; text: string; color: string; age: number }
export interface Fx { particles: Particle[]; popups: Popup[]; shake: number; banner: { text: string; age: number } | null }
export const newFx = (): Fx => ({ particles: [], popups: [], shake: 0, banner: null });

/** [face, light edge, dark edge] */
const COLORS: Record<BrickKind, [string, string, string]> = {
  standard: ['#5da83c', '#9ad862', '#2f6020'],
  reinforced: ['#b0713a', '#e0a265', '#6b3f1c'],
  armoured: ['#7d8794', '#c2ccd8', '#454d58'],
  solid: ['#3d3a44', '#6a6672', '#1f1d24'],
  explosive: ['#c8402c', '#ff8a5c', '#6e1a10'],
  treasure: ['#d9a62a', '#ffe27a', '#80590e'],
  power: ['#3d83c4', '#8fd0ff', '#1c4670'],
  regen: ['#3a9a7a', '#7ae8c0', '#1c5a44'],
  glass: ['#8fc8e0', '#e8faff', '#4a8098'],
  moving: ['#9a5ac0', '#d8a0ff', '#562a74'],
  switch: ['#c0c040', '#f8f890', '#6a6a18'],
  locked: ['#5a4a38', '#8a745a', '#2c2218'],
  hidden: ['#4a6a8a', '#8ab0d0', '#243a50'],
};
export const BRICK_COLORS = COLORS;
export interface Skin { paddle: [string, string, string]; ball: string; beaver: boolean }

const cache = new Map<string, HTMLCanvasElement>();
/** A 20×10 pixel brick (shown at 2×). `cracks` is how many blows it has taken. */
export function brickSprite(kind: BrickKind, cracks: number): HTMLCanvasElement {
  const key = `${kind}${cracks}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = 20; c.height = 10;
  const g = c.getContext('2d')!, [face, light, dark] = COLORS[kind];
  const px = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  px(0, 0, 20, 10, '#140f0a');
  px(1, 1, 18, 8, face); px(1, 1, 18, 1, light); px(1, 1, 1, 8, light); px(1, 8, 18, 1, dark); px(18, 1, 1, 8, dark);
  if (kind === 'reinforced') { px(2, 4, 16, 1, dark); px(7, 2, 1, 2, dark); px(12, 5, 1, 3, dark); }
  if (kind === 'armoured') for (const [x, y] of [[3, 3], [16, 3], [3, 6], [16, 6]]) px(x, y, 1, 1, '#eef4ff');
  if (kind === 'solid') for (let x = 2; x < 18; x += 4) { px(x, 3, 2, 2, light); px(x + 2, 5, 2, 2, light); }
  if (kind === 'explosive') { px(9, 2, 2, 6, '#ffe27a'); px(7, 4, 6, 2, '#ffe27a'); px(9, 4, 2, 2, '#fff'); }
  if (kind === 'treasure') { px(8, 3, 4, 4, '#fff3b0'); px(9, 2, 2, 6, '#fff3b0'); px(9, 4, 2, 2, '#d9a62a'); }
  if (kind === 'power') { px(8, 3, 4, 1, '#fff'); px(11, 4, 1, 1, '#fff'); px(9, 5, 2, 1, '#fff'); px(9, 7, 2, 1, '#fff'); }
  if (kind === 'regen') { px(9, 2, 2, 6, '#d8fff0'); px(7, 4, 6, 2, '#d8fff0'); }
  if (kind === 'glass') { px(3, 6, 1, 1, '#fff'); px(4, 5, 1, 1, '#fff'); px(5, 4, 1, 1, '#fff'); px(6, 3, 1, 1, '#fff'); px(13, 6, 1, 1, '#fff'); px(14, 5, 1, 1, '#fff'); }
  if (kind === 'moving') for (const [x, y] of [[5, 4], [6, 3], [6, 5], [14, 4], [13, 3], [13, 5], [8, 4], [9, 4], [10, 4], [11, 4]]) px(x, y, 1, 1, '#fff');
  if (kind === 'switch') { px(7, 6, 6, 2, '#3a3a10'); px(11, 2, 2, 2, '#c8402c'); px(10, 4, 1, 1, '#3a3a10'); px(9, 5, 1, 1, '#3a3a10'); }
  if (kind === 'locked') { px(8, 4, 4, 4, '#d9a62a'); px(8, 2, 1, 2, '#d9a62a'); px(11, 2, 1, 2, '#d9a62a'); px(9, 2, 2, 1, '#d9a62a'); px(9, 5, 2, 2, '#2c2218'); }
  if (cracks > 0) for (const [x, y] of [[5, 2], [6, 3], [6, 4], [7, 5], [5, 6]]) px(x, y, 1, 1, '#140f0a');
  if (cracks > 1) for (const [x, y] of [[14, 2], [13, 3], [14, 4], [14, 5], [13, 6], [12, 7]]) px(x, y, 1, 1, '#140f0a');
  cache.set(key, c);
  return c;
}

const MAX_HP: Partial<Record<BrickKind, number>> = { reinforced: 2, armoured: 3, regen: 2 };

export function feed(fx: Fx, e: GameEvent, calm: boolean, shake = true): void {
  if (e.type === 'break' || e.type === 'hit') {
    const n = calm ? 2 : e.type === 'break' ? 8 : 3, color = COLORS[e.kind][1];
    for (let i = 0; i < n; i++) fx.particles.push({ x: e.x + (Math.random() - 0.5) * BRICK_W, y: e.y + (Math.random() - 0.5) * BRICK_H, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 120, life: 0.5 + Math.random() * 0.3, color });
    if (e.type === 'break' && (e.combo >= 4 || e.kind === 'treasure')) fx.popups.push({ x: e.x, y: e.y, text: String(e.points), color: '#ffe27a', age: 0 });
  } else if (e.type === 'boom') {
    if (!calm && shake) fx.shake = 0.18;
    for (let i = 0; i < (calm ? 4 : 18); i++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 180; fx.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.25, color: i % 2 ? '#ffb03a' : '#fff0a0' }); }
  } else if (e.type === 'pickup') fx.popups.push({ x: e.x, y: e.y - 20, text: POWERS[e.id].symbol, color: POWERS[e.id].color, age: 0 });
  if (fx.particles.length > MAX_PARTICLES) fx.particles.splice(0, fx.particles.length - MAX_PARTICLES);
  if (fx.popups.length > 12) fx.popups.splice(0, fx.popups.length - 12);
}

export function tickFx(fx: Fx, dt: number): void {
  for (const p of fx.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.life -= dt; }
  fx.particles = fx.particles.filter(p => p.life > 0);
  for (const p of fx.popups) { p.age += dt; p.y -= 26 * dt; }
  fx.popups = fx.popups.filter(p => p.age < 0.9);
  fx.shake = Math.max(0, fx.shake - dt);
  if (fx.banner && (fx.banner.age += dt) > 1.6) fx.banner = null;
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string) {
  g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#000'; g.fillText(s, x + 2, y + 2);
  g.fillStyle = color; g.fillText(s, x, y);
}

/** sky, lower sky, ground: one set per biome */
const SKIES = [['#141c33', '#1b2742', '#18301a'], ['#101f1c', '#17302a', '#2a2010'], ['#0f2036', '#173458', '#103a48'], ['#17141c', '#221e2a', '#2e2a30'], ['#261014', '#38161a', '#48200c'], ['#231c10', '#332a18', '#3a3420'], ['#0a0818', '#141030', '#201840']];

export function draw(g: CanvasRenderingContext2D, s: Game, fx: Fx, skin: Skin, see = false): void {
  const sky = SKIES[(s.mode === 'classic' || s.mode === 'precision' ? Math.floor((s.level - 1) / 10) : s.level - 1) % SKIES.length];
  g.imageSmoothingEnabled = false;
  // sky and a meadow line, flat so the ball stands out
  const side = s.side ?? 0;
  if (see) g.clearRect(0, 0, W + 2 * side, H);   // in Bóbr's pen there is no backdrop: the meadow is behind the play
  else {
    g.fillStyle = sky[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = sky[1]; g.fillRect(0, 420, W, H - 420);
    g.fillStyle = sky[2]; g.fillRect(0, H - 24, W, 24);
  }
  g.save();
  g.translate(side, 0);
  if (fx.shake > 0) g.translate(Math.round((Math.random() - 0.5) * 6), Math.round((Math.random() - 0.5) * 6));

  for (const b of allBricks(s)) {
    if (b.kind === 'hidden' && b.hp > 1) continue;   // not found yet
    const box = brickBox(b);
    g.drawImage(brickSprite(b.kind, (MAX_HP[b.kind] ?? b.hp) - b.hp), box.x, box.y, box.w, box.h);
  }

  if (s.effects.net) { g.fillStyle = '#9ad8f0'; for (let x = -side; x < W + side; x += 16) g.fillRect(x, NET_Y, 10, 4); }

  // paddle: a plank with end caps; its colour tells the tool it holds
  const pw = Math.round(s.paddle.w), px = Math.round(s.paddle.x - pw / 2), tool = s.effects.tool?.kind;
  g.fillStyle = '#140f0a'; g.fillRect(px, PADDLE_Y, pw, PADDLE_H);
  g.fillStyle = tool === 'magnet' ? '#5a70d0' : skin.paddle[0]; g.fillRect(px + 2, PADDLE_Y + 2, pw - 4, PADDLE_H - 4);
  g.fillStyle = tool === 'magnet' ? '#a8bcff' : skin.paddle[1]; g.fillRect(px + 2, PADDLE_Y + 2, pw - 4, 2);
  g.fillStyle = skin.paddle[2]; if (skin.beaver) for (let x = px + 16; x < px + pw - 14; x += 8) g.fillRect(x, PADDLE_Y + 4, 2, PADDLE_H - 8); g.fillRect(px + 2, PADDLE_Y + 2, 10, PADDLE_H - 4); g.fillRect(px + pw - 12, PADDLE_Y + 2, 10, PADDLE_H - 4);
  if (tool === 'blaster') { g.fillStyle = '#e8c33c'; g.fillRect(px + 3, PADDLE_Y - 6, 6, 8); g.fillRect(px + pw - 9, PADDLE_Y - 6, 6, 8); }

  g.fillStyle = '#ffe27a';
  for (const shot of s.shots) g.fillRect(Math.round(shot.x) - 2, Math.round(shot.y) - 10, 4, 10);

  const kind = s.effects.ball?.kind, ball = kind === 'fire' ? '#ff8a2c' : kind === 'pierce' ? '#d79bff' : skin.ball;
  // a ghost ball shows for one beat in three
  const hidden = s.effects.curse?.kind === 'ghost' && s.clock % 0.9 > 0.3;
  for (const b of s.balls) {
    if (hidden && b.stuck === null) continue;
    const x = Math.round(b.x), y = Math.round(b.y), r = ballRadius(s);
    g.fillStyle = '#140f0a'; g.fillRect(x - r + 2, y - r, 2 * r - 4, 2 * r); g.fillRect(x - r, y - r + 2, 2 * r, 2 * r - 4);
    g.fillStyle = ball; g.fillRect(x - r + 1, y - r + 1, Math.max(2, 2 * r - 2), Math.max(2, 2 * r - 2));
    if (r > 4) { g.fillStyle = '#fff'; g.fillRect(x - 3, y - 3, 2, 2); }
  }

  // good power-ups are capsules, bad ones diamonds: the shape says it without the colour
  for (const d of s.drops) {
    const p = POWERS[d.id], x = Math.round(d.x), y = Math.round(d.y);
    g.fillStyle = p.color; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath();
    if (p.good) g.rect(x - 16, y - 9, 32, 18);
    else { g.moveTo(x, y - 16); g.lineTo(x + 18, y); g.lineTo(x, y + 16); g.lineTo(x - 18, y); g.closePath(); }
    g.fill(); g.stroke();
    text(g, p.symbol, x, y + 1, 8, '#fff');
  }

  for (const p of fx.particles) { g.fillStyle = p.color; g.fillRect(Math.round(p.x), Math.round(p.y), 3, 3); }
  for (const p of fx.popups) text(g, p.text, p.x, p.y, 10, p.color);

  // what is running, and for how long
  const e = s.effects, chips = [e.size, e.ball, e.curse, e.tool, e.speed, e.double > 0 ? { kind: 'double' as const, left: e.double } : null];
  let cx = 24 - side;
  for (const c of chips) {
    if (!c) continue;
    const p = POWERS[c.kind];
    text(g, `${p.symbol} ${Math.ceil(c.left)}`, cx + 18, 24, 9, p.good ? '#fff' : '#ff8a7a');
    cx += 66;
  }
  if (fx.banner) text(g, fx.banner.text, W / 2, 360, 18, '#ffe27a');
  g.restore();
}
