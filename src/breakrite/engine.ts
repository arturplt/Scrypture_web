/** The game itself: mutable state, stepped at a fixed 120 Hz. No DOM, no clock; chance comes from the seeded rng. */
import { rngFrom } from '../quiz/rng';
import { sweep, type Hit } from './collision';
import { BRICKS, LEVELS, POINTS } from './levels';
import { applyEffect, noEffects, rollPower, tickEffects, POWERS } from './powerups';
import {
  BALL_R, BRICK_H, BRICK_TOP, BRICK_W, COLS, COMBO, DROP_SPEED, DT, H, MAX_ANGLE, MAX_BALLS, MAX_DROPS, MIN_VY, NET_Y, PADDLE_H, PADDLE_SPEED, PADDLE_W, PADDLE_Y, START_LIVES, W,
  type Ball, type Brick, type Game, type Input, type PowerId,
} from './types';

export const brickBox = (b: { col: number; row: number }) => ({ x: b.col * BRICK_W, y: BRICK_TOP + b.row * BRICK_H, w: BRICK_W, h: BRICK_H });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const stuckBall = (g: { paddle: { x: number } }): Ball => ({ x: g.paddle.x, y: PADDLE_Y - BALL_R, dx: 0, dy: -1, stuck: 0 });

/** A level ready to play. `hp` restores a saved board: one digit per brick of the level, in reading order, 0 = gone. */
export function newGame(level: number, opts: { score?: number; lives?: number; lost?: boolean; hp?: string; seed?: string | number } = {}): Game {
  const lv = LEVELS[level - 1] ?? LEVELS[0];
  const bricks: (Brick | null)[] = [];
  let i = 0, left = 0;
  lv.rows.forEach((line, row) => {
    for (let col = 0; col < COLS; col++) {
      const def = BRICKS[line[col]];
      if (!def) { bricks.push(null); continue; }
      const saved = opts.hp?.[i++];
      const hp = def.kind === 'solid' || saved === undefined ? def.hp : Math.min(def.hp, Number(saved) || 0);
      bricks.push(hp > 0 ? { col, row, kind: def.kind, hp } : null);
      if (hp > 0 && def.kind !== 'solid') left++;
    }
  });
  const g: Game = {
    level, speed: lv.speed, dropChance: lv.dropChance, bricks, rows: lv.rows.length, left,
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
  const lv = LEVELS[g.level - 1];
  let out = '';
  lv.rows.forEach((line, row) => { for (let col = 0; col < COLS; col++) if (BRICKS[line[col]]) out += g.bricks[row * COLS + col]?.hp ?? 0; });
  return out;
}

export const ballSpeed = (g: Game): number => {
  const e = g.effects.speed;
  return g.speed * Math.min(1.35, 1 + g.paddleHits * 0.01) * (e?.kind === 'slow' ? 0.7 : e?.kind === 'fast' ? 1.35 : 1);
};

/** Move the paddle (its centre) and carry the balls sitting on it. */
export function movePaddle(g: Game, x: number): void {
  g.paddle.x = clamp(x, g.paddle.w / 2, W - g.paddle.w / 2);
  for (const b of g.balls) if (b.stuck !== null) { b.x = g.paddle.x + clamp(b.stuck, -g.paddle.w / 2, g.paddle.w / 2); b.y = PADDLE_Y - BALL_R; }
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
  g.drops.push({ x, y, id: rollPower(g.rng, guaranteed) });
}

/** Take a brick out, and everything its explosion reaches. Returns how many went. */
function destroy(g: Game, first: Brick, explode: boolean): number {
  const queue: [Brick, boolean][] = [[first, explode || first.kind === 'explosive']];
  let gone = 0;
  while (queue.length) {
    const [br, boom] = queue.shift()!;
    const at = br.row * COLS + br.col;
    if (g.bricks[at] !== br) continue;
    g.bricks[at] = null; g.left--; gone++; g.combo++; g.idle = 0;
    const mult = COMBO[Math.min(g.combo, COMBO.length) - 1];
    const x = br.col * BRICK_W + BRICK_W / 2, y = BRICK_TOP + br.row * BRICK_H + BRICK_H / 2;
    g.events.push({ type: 'break', x, y, kind: br.kind, points: award(g, POINTS[br.kind] * mult), combo: g.combo });
    drop(g, x, y, br.kind === 'power');
    if (!boom) continue;
    g.events.push({ type: 'boom', x, y });
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const c = br.col + dc, r = br.row + dr;
      if (c < 0 || c >= COLS || r < 0 || r >= g.rows) continue;
      const n = g.bricks[r * COLS + c];
      if (n && n !== br && n.kind !== 'solid') queue.push([n, n.kind === 'explosive']);
    }
  }
  if (gone > 1) g.maxChain = Math.max(g.maxChain, gone);
  return gone;
}

/** One blow on a brick from a ball or a shot. */
function strike(g: Game, br: Brick, kill: boolean, explode: boolean): void {
  if (br.kind === 'solid') { g.events.push({ type: 'wall' }); return; }
  g.idle = 0;
  if (kill || explode || br.hp <= 1) { destroy(g, br, explode); return; }
  br.hp--;
  g.events.push({ type: 'hit', x: br.col * BRICK_W + BRICK_W / 2, y: BRICK_TOP + br.row * BRICK_H + BRICK_H / 2, kind: br.kind, points: 0, combo: g.combo });
}

/** Bricks in the grid cells the move can reach. */
function nearBricks(g: Game, x: number, y: number, mx: number, my: number): Brick[] {
  const c0 = Math.max(0, Math.floor((Math.min(x, x + mx) - BALL_R) / BRICK_W)), c1 = Math.min(COLS - 1, Math.floor((Math.max(x, x + mx) + BALL_R) / BRICK_W));
  const r0 = Math.max(0, Math.floor((Math.min(y, y + my) - BALL_R - BRICK_TOP) / BRICK_H)), r1 = Math.min(g.rows - 1, Math.floor((Math.max(y, y + my) + BALL_R - BRICK_TOP) / BRICK_H));
  const out: Brick[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const b = g.bricks[r * COLS + c]; if (b) out.push(b); }
  return out;
}

/** The ball met the paddle: stick (magnet) or fly off by the contact point. */
function catchBall(g: Game, b: Ball): void {
  g.combo = 0; g.paddleHits++; g.idle = 0;
  b.y = PADDLE_Y - BALL_R;
  const d = paddleBounce(b.x, g.paddle.x, g.paddle.w);
  b.dx = d.dx; b.dy = d.dy;
  if (g.effects.tool?.kind === 'magnet') b.stuck = b.x - g.paddle.x;
  g.events.push({ type: 'paddle' });
}

/** Move one ball through the step, resolving every hit in the order it happens. */
function moveBall(g: Game, b: Ball): void {
  let remain = ballSpeed(g) * DT;
  for (let bounce = 0; bounce < 8 && remain > 1e-6; bounce++) {
    const mx = b.dx * remain, my = b.dy * remain;
    let t = 2, nx = 0, ny = 0, paddle = false;
    let hits: Brick[] = [];
    const wall = (tt: number, wx: number, wy: number) => { if (tt >= 0 && tt <= 1 && tt < t) { t = tt; nx = wx; ny = wy; } };
    if (mx < 0) wall(Math.max(0, (BALL_R - b.x) / mx), 1, 0);
    if (mx > 0) wall(Math.max(0, (W - BALL_R - b.x) / mx), -1, 0);
    if (my < 0) wall(Math.max(0, (BALL_R - b.y) / my), 0, 1);
    if (my > 0 && g.effects.net) wall(Math.max(0, (NET_Y - BALL_R - b.y) / my), 0, -1);
    for (const br of nearBricks(g, b.x, b.y, mx, my)) {
      const h: Hit | null = sweep(b.x, b.y, mx, my, BALL_R, brickBox(br));
      if (!h || h.t > t + 1e-6) continue;
      if (h.t < t - 1e-6) { t = h.t; nx = h.nx; ny = h.ny; hits = [br]; }
      else { hits.push(br); if (h.nx) nx = h.nx; if (h.ny) ny = h.ny; }   // two bricks at the same instant: bounce off both
    }
    if (my > 0) {
      const p = sweep(b.x, b.y, mx, my, BALL_R, { x: g.paddle.x - g.paddle.w / 2, y: PADDLE_Y, w: g.paddle.w, h: PADDLE_H });
      if (p && p.t < t) { t = p.t; paddle = true; hits = []; }
    }
    if (t > 1) { b.x += mx; b.y += my; return; }
    b.x += mx * t; b.y += my * t; remain *= 1 - t;
    if (paddle) { catchBall(g, b); if (b.stuck !== null) return; continue; }

    const through = g.effects.ball?.kind === 'pierce' && hits.length > 0 && hits.every(h => h.kind !== 'solid');
    if (!through) {
      const dot = b.dx * nx + b.dy * ny;
      if (dot < 0) { b.dx -= 2 * dot * nx; b.dy -= 2 * dot * ny; const len = Math.hypot(b.dx, b.dy); b.dx /= len; b.dy /= len; }
      unflatten(b);
    }
    if (hits.length) for (const br of hits) { if (g.bricks[br.row * COLS + br.col] === br) strike(g, br, g.effects.ball?.kind === 'pierce', g.effects.ball?.kind === 'fire'); }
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

function loseLife(g: Game): void {
  g.lives--; g.lost = true; g.combo = 0; g.paddleHits = 0;
  g.effects = noEffects(); g.paddle.w = PADDLE_W; g.drops = []; g.shots = [];
  g.events.push({ type: 'lost' });
  if (g.lives <= 0) { g.balls = []; g.status = 'over'; g.events.push({ type: 'over' }); return; }
  g.balls = [stuckBall(g)];
}

function pickup(g: Game, id: PowerId, x: number): void {
  award(g, POWERS[id].good ? 50 : 200);
  g.events.push({ type: 'pickup', id, x, y: PADDLE_Y });
  if (id === 'death') loseLife(g);
  else if (id === 'multi') multiply(g);
  else applyEffect(g, id);
}

/** One 120 Hz tick. */
export function step(g: Game, input: Input): void {
  if (g.status !== 'playing') return;
  tickEffects(g, DT);
  movePaddle(g, g.paddle.x + input.move * PADDLE_SPEED * DT);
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
    if (b.stuck !== null) continue;
    // the paddle slid into a ball that was beside it
    if (b.dy > 0 && b.y > PADDLE_Y - BALL_R && b.y < PADDLE_Y + PADDLE_H / 2 && Math.abs(b.x - g.paddle.x) <= g.paddle.w / 2 + BALL_R) catchBall(g, b);
    else moveBall(g, b);
  }

  g.shots = g.shots.filter(s => {
    const from = s.y;
    s.y -= 620 * DT;
    const col = clamp(Math.floor(s.x / BRICK_W), 0, COLS - 1);
    for (let row = Math.min(g.rows - 1, Math.floor((from - BRICK_TOP) / BRICK_H)); row >= Math.max(0, Math.floor((s.y - BRICK_TOP) / BRICK_H)); row--) {
      const br = g.bricks[row * COLS + col];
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
  if (g.left <= 0) {
    g.status = 'cleared';
    g.score += 1000 + 500 * g.lives;
    g.events.push({ type: 'cleared' });
    return;
  }
  for (const c of caught) { pickup(g, c.id, c.x); if (g.status !== 'playing') return; }
  if (!g.balls.length) loseLife(g);
}
