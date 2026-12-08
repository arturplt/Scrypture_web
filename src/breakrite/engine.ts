/** The game itself: mutable state, stepped at a fixed 120 Hz. No DOM, no clock; chance comes from the seeded rng. */
import { rngFrom } from '../quiz/rng';
import { sweep, type Hit } from './collision';
import { BRICKS, LEVELS, POINTS } from './levels';
import { applyEffect, noEffects, rollPower, tickEffects, POWERS } from './powerups';
import {
  BALL_R, BRICK_H, BRICK_TOP, BRICK_W, COLS, COMBO, DROP_SPEED, DT, H, MAX_ANGLE, MAX_BALLS, MAX_DROPS, MIN_VY, MOVER_SPEED, NET_Y, REGEN_SECONDS, TIME_LIMIT, TINY_R, PADDLE_H, PADDLE_SPEED, PADDLE_W, PADDLE_Y, START_LIVES, W,
  type Ball, type Brick, type Game, type Input, type Level, type Mode, type PowerId,
} from './types';

export const brickBox = (b: { col: number; row: number; x?: number }) => ({ x: b.x ?? b.col * BRICK_W, y: BRICK_TOP + b.row * BRICK_H, w: BRICK_W, h: BRICK_H });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const stuckBall = (g: { paddle: { x: number } }): Ball => ({ x: g.paddle.x, y: PADDLE_Y - BALL_R, dx: 0, dy: -1, stuck: 0 });
export const ballRadius = (g: Game): number => (g.effects.ball?.kind === 'tiny' ? TINY_R : BALL_R);
const alive = (g: Game, br: Brick): boolean => (br.x === undefined ? g.bricks[br.row * COLS + br.col] === br : g.movers.includes(br));
export const allBricks = (g: Game): Brick[] => [...g.bricks.filter((b): b is Brick => !!b), ...g.movers];

export interface NewGame { score?: number; lives?: number; lost?: boolean; hp?: string; seed?: string | number; mode?: Mode; level?: number; time?: number; broken?: number }

/** A board ready to play: a campaign level by number, or any layout. `hp` restores a saved board: one digit per brick, in reading order, 0 = gone. */
export function newGame(from: number | Level, opts: NewGame = {}): Game {
  const lv = typeof from === 'number' ? (LEVELS[from - 1] ?? LEVELS[0]) : from;
  const level = opts.level ?? (typeof from === 'number' ? from : 1), mode = opts.mode ?? 'classic';
  const bricks: (Brick | null)[] = [], movers: Brick[] = [];
  let i = 0, left = 0, blows = 0;
  lv.rows.forEach((line, row) => {
    for (let col = 0; col < COLS; col++) {
      const def = BRICKS[line[col]];
      if (!def) { bricks.push(null); continue; }
      const saved = opts.hp?.[i++];
      const hp = def.kind === 'solid' || saved === undefined ? def.hp : Math.min(def.hp, Number(saved) || 0);
      if (hp <= 0) { bricks.push(null); continue; }
      // a locked brick saved below full strength had already been opened by its switch
      const br: Brick = def.kind === 'locked' && hp < def.hp ? { col, row, kind: 'standard', hp: 1 } : { col, row, kind: def.kind, hp };
      if (br.kind !== 'solid') { left++; blows += br.kind === 'locked' ? 1 : br.hp; }
      if (br.kind === 'moving') { movers.push({ ...br, x: col * BRICK_W, dir: row % 2 ? -1 : 1 }); bricks.push(null); } else bricks.push(br);
    }
  });
  const g: Game = {
    mode, layout: lv, level, speed: lv.speed, dropChance: lv.dropChance, bricks, movers, rows: lv.rows.length, left,
    time: mode === 'time' ? opts.time ?? TIME_LIMIT : null, returns: mode === 'precision' ? Math.max(15, Math.ceil(blows * 0.6)) : null,
    broken: opts.broken ?? 0, clock: 0,
    paddle: { x: W / 2, w: PADDLE_W }, balls: [], drops: [], shots: [], effects: noEffects(),
    score: opts.score ?? 0, lives: opts.lives ?? START_LIVES,
    combo: 0, paddleHits: 0, idle: 0, cooldown: 0, status: left > 0 ? 'playing' : 'cleared', lost: !!opts.lost,
    maxChain: 0, maxBalls: 1, rng: rngFrom(`breakrite:${level}:${opts.seed ?? 0}`), events: [],
  };
  g.balls = [stuckBall(g)];
  return g;
}

/** The standing bricks as newGame's `hp` reads them. */
export function boardCode(g: Game): string {
  let out = '';
  const moving = [...g.movers];
  g.layout.rows.forEach((line, row) => {
    for (let col = 0; col < COLS; col++) {
      const def = BRICKS[line[col]];
      if (!def) continue;
      if (def.kind === 'moving') { out += moving.find(m => m.row === row && m.col === col)?.hp ?? 0; continue; }
      const br = g.bricks[row * COLS + col];
      out += !br ? 0 : def.kind === 'locked' && br.kind !== 'locked' ? 1 : br.hp;
    }
  });
  return out;
}

export const ballSpeed = (g: Game): number => {
  const e = g.effects.speed;
  return g.speed * Math.min(1.35, 1 + g.paddleHits * 0.01) * (e?.kind === 'slow' ? 0.7 : e?.kind === 'fast' ? 1.35 : 1);
};

/** Move the paddle (its centre) and carry the balls sitting on it. */
export function movePaddle(g: Game, x: number): void {
  const side = g.side ?? 0;
  g.paddle.x = clamp(x, g.paddle.w / 2 - side, W + side - g.paddle.w / 2);
  for (const b of g.balls) if (b.stuck !== null) { b.x = g.paddle.x + clamp(b.stuck, -g.paddle.w / 2, g.paddle.w / 2); b.y = PADDLE_Y - ballRadius(g); }
}

/** The outgoing direction by where the ball met the paddle: straight up in the middle, 65° at the ends. */
export function paddleBounce(ballX: number, paddleX: number, width: number): { dx: number; dy: number } {
  const angle = clamp((ballX - paddleX) / (width / 2), -1, 1) * MAX_ANGLE;
  return { dx: Math.sin(angle), dy: -Math.cos(angle) };
}

function unflatten(b: Ball): void {
  if (Math.abs(b.dy) >= MIN_VY) return;
  b.dy = (b.dy < 0 ? -1 : 1) * MIN_VY;
  b.dx = (b.dx < 0 ? -1 : 1) * Math.sqrt(1 - MIN_VY * MIN_VY);
}

function award(g: Game, base: number): number {
  const points = Math.round(base * (g.effects.double > 0 ? 2 : 1));
  g.score += points;
  return points;
}

function drop(g: Game, x: number, y: number, guaranteed: boolean): void {
  if (g.drops.length >= MAX_DROPS || (!guaranteed && g.rng() >= g.dropChance)) return;
  g.drops.push({ x, y, id: rollPower(g.rng, guaranteed, g.mode === 'zen') });
}

const centre = (br: Brick) => { const b = brickBox(br); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };

/** A switch went: every locked brick becomes an ordinary one. */
function unlock(g: Game): void {
  for (const b of g.bricks) if (b?.kind === 'locked') { b.kind = 'standard'; b.hp = 1; }
  g.events.push({ type: 'unlock' });
}

/** Take a brick out, and everything its explosion reaches. Returns how many went. */
function destroy(g: Game, first: Brick, explode: boolean): number {
  const queue: [Brick, boolean][] = [[first, explode || first.kind === 'explosive']];
  let gone = 0;
  while (queue.length) {
    const [br, boom] = queue.shift()!;
    if (!alive(g, br)) continue;
    if (br.x === undefined) g.bricks[br.row * COLS + br.col] = null; else g.movers.splice(g.movers.indexOf(br), 1);
    g.left--; gone++; g.combo++; g.broken++; g.idle = 0;
    const mult = COMBO[Math.min(g.combo, COMBO.length) - 1];
    const { x, y } = centre(br);
    g.events.push({ type: 'break', x, y, kind: br.kind, points: award(g, POINTS[br.kind] * mult), combo: g.combo });
    drop(g, x, y, br.kind === 'power');
    if (br.kind === 'switch') unlock(g);
    if (!boom) continue;
    g.events.push({ type: 'boom', x, y });
    for (const n of allBricks(g)) {
      const c = centre(n);
      if (n.kind !== 'solid' && n.kind !== 'locked' && Math.abs(c.x - x) <= BRICK_W * 1.01 && Math.abs(c.y - y) <= BRICK_H) queue.push([n, n.kind === 'explosive']);
    }
  }
  if (gone > 1) g.maxChain = Math.max(g.maxChain, gone);
  return gone;
}

/** One blow on a brick from a ball or a shot. */
function strike(g: Game, br: Brick, kill: boolean, explode: boolean): void {
  if (br.kind === 'solid' || br.kind === 'locked') { g.events.push({ type: 'wall' }); return; }
  g.idle = 0;
  if (kill || explode || br.hp <= 1) { destroy(g, br, explode); return; }
  br.hp--;
  if (br.kind === 'regen') br.heal = REGEN_SECONDS;
  g.events.push({ type: 'hit', ...centre(br), kind: br.kind, points: 0, combo: g.combo });
}

/** Regenerating bricks mend; moving bricks slide along their row, turning at walls, bricks, each other and balls. */
function tickBricks(g: Game): void {
  for (const b of g.bricks) if (b?.heal !== undefined && (b.heal -= DT) <= 0) { b.hp = 2; delete b.heal; }
  const r = ballRadius(g);
  for (const m of g.movers) {
    const x = m.x! + m.dir! * MOVER_SPEED * DT;
    const edge = m.dir! > 0 ? x + BRICK_W - 1e-6 : x;
    const col = Math.floor(edge / BRICK_W);
    const y = BRICK_TOP + m.row * BRICK_H;
    const blocked = x < 0 || x + BRICK_W > W
      || !!g.bricks[m.row * COLS + col]
      || g.movers.some(o => o !== m && o.row === m.row && (o.x! - m.x!) * m.dir! > 0 && Math.abs(o.x! - x) < BRICK_W)
      || g.balls.some(b => b.x + r > x && b.x - r < x + BRICK_W && b.y + r > y && b.y - r < y + BRICK_H);
    if (blocked) m.dir = -m.dir!; else m.x = x;
  }
}

/** Bricks in the grid cells the move can reach, and the moving ones. */
function nearBricks(g: Game, x: number, y: number, mx: number, my: number, rad: number): Brick[] {
  const c0 = Math.max(0, Math.floor((Math.min(x, x + mx) - rad) / BRICK_W)), c1 = Math.min(COLS - 1, Math.floor((Math.max(x, x + mx) + rad) / BRICK_W));
  const r0 = Math.max(0, Math.floor((Math.min(y, y + my) - rad - BRICK_TOP) / BRICK_H)), r1 = Math.min(g.rows - 1, Math.floor((Math.max(y, y + my) + rad - BRICK_TOP) / BRICK_H));
  const out: Brick[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const b = g.bricks[r * COLS + c]; if (b) out.push(b); }
  for (const m of g.movers) if (m.row >= r0 && m.row <= r1) out.push(m);
  return out;
}

/** The ball met the paddle: stick (magnet) or fly off by the contact point. */
function catchBall(g: Game, b: Ball): void {
  g.combo = 0; g.paddleHits++; g.idle = 0;
  if (g.returns !== null && --g.returns < 0) { g.returns = 0; g.status = 'over'; g.events.push({ type: 'over' }); }
  b.y = PADDLE_Y - ballRadius(g);
  const d = paddleBounce(b.x, g.paddle.x, g.paddle.w);
  b.dx = d.dx; b.dy = d.dy;
  if (g.effects.tool?.kind === 'magnet') b.stuck = b.x - g.paddle.x;
  g.events.push({ type: 'paddle' });
}

/** Move one ball through the step, resolving every hit in the order it happens. */
function moveBall(g: Game, b: Ball): void {
  let remain = ballSpeed(g) * DT;
  const R = ballRadius(g);
  for (let bounce = 0; bounce < 8 && remain > 1e-6; bounce++) {
    const mx = b.dx * remain, my = b.dy * remain;
    let t = 2, nx = 0, ny = 0, paddle = false;
    let hits: Brick[] = [];
    const wall = (tt: number, wx: number, wy: number) => { if (tt >= 0 && tt <= 1 && tt < t) { t = tt; nx = wx; ny = wy; } };
    if (mx < 0) wall(Math.max(0, (R - (g.side ?? 0) - b.x) / mx), 1, 0);
    if (mx > 0) wall(Math.max(0, (W + (g.side ?? 0) - R - b.x) / mx), -1, 0);
    if (my < 0) wall(Math.max(0, (R - b.y) / my), 0, 1);
    if (my > 0 && g.effects.net) wall(Math.max(0, (NET_Y - R - b.y) / my), 0, -1);
    for (const br of nearBricks(g, b.x, b.y, mx, my, R)) {
      const h: Hit | null = sweep(b.x, b.y, mx, my, R, brickBox(br));
      if (!h || h.t > t + 1e-6) continue;
      if (h.t < t - 1e-6) { t = h.t; nx = h.nx; ny = h.ny; hits = [br]; }
      else { hits.push(br); if (h.nx) nx = h.nx; if (h.ny) ny = h.ny; }   // two bricks at the same instant: bounce off both
    }
    if (my > 0) {
      const p = sweep(b.x, b.y, mx, my, R, { x: g.paddle.x - g.paddle.w / 2, y: PADDLE_Y, w: g.paddle.w, h: PADDLE_H });
      if (p && p.t < t) { t = p.t; paddle = true; hits = []; }
    }
    if (t > 1) { b.x += mx; b.y += my; return; }
    b.x += mx * t; b.y += my * t; remain *= 1 - t;
    if (paddle) { catchBall(g, b); if (b.stuck !== null) return; continue; }

    const through = hits.length > 0 && hits.every(h => h.kind === 'glass' || (g.effects.ball?.kind === 'pierce' && h.kind !== 'solid' && h.kind !== 'locked'));
    if (!through) {
      const dot = b.dx * nx + b.dy * ny;
      if (dot < 0) { b.dx -= 2 * dot * nx; b.dy -= 2 * dot * ny; const len = Math.hypot(b.dx, b.dy); b.dx /= len; b.dy /= len; }
      unflatten(b);
    }
    if (hits.length) for (const br of hits) { if (alive(g, br)) strike(g, br, g.effects.ball?.kind === 'pierce', g.effects.ball?.kind === 'fire'); }
    else if (g.effects.net && ny === -1 && b.y > PADDLE_Y) { g.effects.net = false; g.events.push({ type: 'net' }); }
    else g.events.push({ type: 'wall' });
    // a ball going round and round between walls and stone gets a small push
    if (++g.idle > 12) {
      g.idle = 0;
      const a = (g.rng() < 0.5 ? -1 : 1) * 0.15, c = Math.cos(a), s = Math.sin(a), dx = b.dx;
      b.dx = dx * c - b.dy * s; b.dy = dx * s + b.dy * c;
      unflatten(b);
    }
  }
}

function launch(g: Game): boolean {
  let any = false;
  for (const b of g.balls) {
    if (b.stuck === null) continue;
    // never dead straight up: a middle launch leans a little
    const off = Math.abs(b.stuck) < 4 ? (g.rng() < 0.5 ? -6 : 6) : b.stuck;
    const d = paddleBounce(g.paddle.x + off, g.paddle.x, g.paddle.w);
    b.dx = d.dx; b.dy = d.dy; b.stuck = null; any = true;
  }
  if (any) g.events.push({ type: 'launch' });
  return any;
}

function multiply(g: Game): void {
  const extra: Ball[] = [];
  for (const b of g.balls) for (const a of [-0.4, 0.4]) {
    if (g.balls.length + extra.length >= MAX_BALLS) break;
    const c = Math.cos(a), s = Math.sin(a);
    const from = b.stuck !== null ? { dx: 0, dy: -1 } : b;
    const n: Ball = { x: b.x, y: b.y, dx: from.dx * c - from.dy * s, dy: from.dx * s + from.dy * c, stuck: null };
    unflatten(n); extra.push(n);
  }
  g.balls.push(...extra);
  g.maxBalls = Math.max(g.maxBalls, g.balls.length);
}

/** Time Trial and Zen never run out of balls. */
const endless = (g: Game) => g.mode === 'zen' || g.mode === 'time';

function loseLife(g: Game): void {
  if (!endless(g)) g.lives--; g.lost = true; g.combo = 0; g.paddleHits = 0;
  g.effects = noEffects(); g.paddle.w = PADDLE_W; g.drops = []; g.shots = [];
  g.events.push({ type: 'lost' });
  if (g.lives <= 0) { g.balls = []; g.status = 'over'; g.events.push({ type: 'over' }); return; }
  g.balls = [stuckBall(g)];
}

/** Six eligible bricks at random go at once. */
function lightning(g: Game): void {
  for (let i = 0; i < 6; i++) {
    const pool = allBricks(g).filter(b => b.kind !== 'solid' && b.kind !== 'locked');
    if (!pool.length) return;
    const br = pool[Math.floor(g.rng() * pool.length)];
    g.events.push({ type: 'boom', ...centre(br) });
    destroy(g, br, false);
  }
}

function clear(g: Game): void {
  if (g.status !== 'playing') return;
  g.status = 'cleared';
  g.score += 1000 + (endless(g) ? 0 : 500 * g.lives);
  g.events.push({ type: 'cleared' });
}

function pickup(g: Game, id: PowerId, x: number): void {
  award(g, POWERS[id].good ? 50 : 200);
  g.events.push({ type: 'pickup', id, x, y: PADDLE_Y });
  if (id === 'death') loseLife(g);
  else if (id === 'multi') multiply(g);
  else if (id === 'lightning') lightning(g);
  else if (id === 'skip') clear(g);
  else if (id === 'mystery') { let other = rollPower(g.rng, false, g.mode === 'zen'); if (other === 'mystery' || other === 'skip') other = 'multi'; pickup(g, other, x); }
  else applyEffect(g, id);
}

/** One 120 Hz tick. */
export function step(g: Game, input: Input): void {
  if (g.status !== 'playing') return;
  g.clock += DT;
  if (g.time !== null && (g.time -= DT) <= 0) { g.time = 0; g.status = 'over'; g.events.push({ type: 'over' }); return; }
  tickEffects(g, DT);
  tickBricks(g);
  movePaddle(g, g.paddle.x + input.move * (g.effects.curse?.kind === 'reverse' ? -1 : 1) * PADDLE_SPEED * DT);
  g.cooldown = Math.max(0, g.cooldown - DT);
  if (input.fire && g.cooldown === 0) {
    if (launch(g)) g.cooldown = 0.25;
    else if (g.effects.tool?.kind === 'blaster') {
      const x = g.paddle.x, o = g.paddle.w / 2 - 6;
      g.shots.push({ x: x - o, y: PADDLE_Y }, { x: x + o, y: PADDLE_Y });
      g.cooldown = 0.35; g.events.push({ type: 'shot' });
    }
  }

  for (const b of g.balls) {
    if (b.stuck !== null || g.status !== 'playing') continue;
    // the paddle slid into a ball that was beside it
    if (b.dy > 0 && b.y > PADDLE_Y - ballRadius(g) && b.y < PADDLE_Y + PADDLE_H / 2 && Math.abs(b.x - g.paddle.x) <= g.paddle.w / 2 + ballRadius(g)) catchBall(g, b);
    else moveBall(g, b);
  }

  g.shots = g.shots.filter(s => {
    const from = s.y;
    s.y -= 620 * DT;
    if (s.x < 0 || s.x >= W) return s.y > 0;   // beside the brick columns
    const col = clamp(Math.floor(s.x / BRICK_W), 0, COLS - 1);
    for (let row = Math.min(g.rows - 1, Math.floor((from - BRICK_TOP) / BRICK_H)); row >= Math.max(0, Math.floor((s.y - BRICK_TOP) / BRICK_H)); row--) {
      const br = g.bricks[row * COLS + col] ?? g.movers.find(m => m.row === row && s.x >= m.x! && s.x <= m.x! + BRICK_W);
      if (br) { strike(g, br, false, false); return false; }
    }
    return s.y > 0;
  });

  const half = g.paddle.w / 2;
  const caught: { id: PowerId; x: number }[] = [];
  g.drops = g.drops.filter(d => {
    d.y += DROP_SPEED * DT;
    if (d.y >= PADDLE_Y - 8 && d.y <= PADDLE_Y + PADDLE_H + 8 && Math.abs(d.x - g.paddle.x) <= half + 14) { caught.push(d); return false; }
    return d.y < H + 12;
  });

  g.balls = g.balls.filter(b => b.y < H + BALL_R);
  if (g.status !== 'playing') return;
  if (g.left <= 0) { clear(g); return; }
  for (const c of caught) { pickup(g, c.id, c.x); if (g.status !== 'playing') return; }
  if (!g.balls.length) loseLife(g);
}
