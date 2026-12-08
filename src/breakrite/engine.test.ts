import { describe, expect, it } from 'vitest';
import { sweep } from './collision';
import { boardCode, newGame, paddleBounce, step } from './engine';
import { BRICKS, LEVELS, validateRows } from './levels';
import { generate } from './generator';
import { rollPower, POWERS } from './powerups';
import { rngFrom } from '../quiz/rng';
import { applyEffect } from './powerups';
import { BALL_R, BRICK_H, BRICK_TOP, BRICK_W, COLS, H, MAX_BALLS, PADDLE_W, W, type Brick, type Game, type Level } from './types';
import { BREAKRITE_LEVELS } from '../domain/breakritesave';

const idle = { move: 0, fire: false };
const run = (g: Game, n: number, input = idle) => { for (let i = 0; i < n; i++) step(g, input); };
/** A board with just these bricks. */
function board(bricks: Omit<Brick, 'hp'>[], hp = 1): Game {
  const g = newGame(1);
  g.bricks = Array.from({ length: 12 * COLS }, () => null); g.rows = 12; g.dropChance = 0;
  for (const b of bricks) g.bricks[b.row * COLS + b.col] = { ...b, hp };
  g.left = bricks.filter(b => b.kind !== 'solid').length;
  return g;
}
const free = (g: Game, x: number, y: number, dx: number, dy: number) => { const l = Math.hypot(dx, dy); g.balls = [{ x, y, dx: dx / l, dy: dy / l, stuck: null }]; };
const far = { col: 0, row: 0, kind: 'standard' as const };

describe('collision', () => {
  const box = { x: 100, y: 100, w: 40, h: 20 };
  it('hits a face on the way, however long the move', () => {
    const h = sweep(120, 400, 0, -1000, 6, box)!;
    expect(h.ny).toBe(1);
    expect(400 - 1000 * h.t).toBeCloseTo(126);
  });
  it('rounds the corners', () => {
    const h = sweep(80, 80, 40, 40, 6, box)!;
    expect(h.nx).toBeCloseTo(-Math.SQRT1_2); expect(h.ny).toBeCloseTo(-Math.SQRT1_2);
    expect(sweep(80, 94, 60, -2, 6, box)).toBeNull();
  });
  it('ignores a box it moves away from', () => expect(sweep(120, 126, 0, 10, 6, box)).toBeNull());
});

describe('engine', () => {
  it('never tunnels through a brick at absurd speed', () => {
    const g = board([{ col: 6, row: 5, kind: 'solid' }, far]);
    g.speed = 20000;
    free(g, 6 * BRICK_W + 20, 400, 0, -1);
    step(g, idle);
    expect(g.balls[0].y).toBeGreaterThanOrEqual(BRICK_TOP + 6 * BRICK_H + BALL_R - 0.01);
  });
  it('keeps the ball inside the walls', () => {
    const g = board([far]);
    g.effects.net = true; free(g, 200, 300, 0.9, -0.5); g.speed = 900;
    for (let i = 0; i < 2000 && g.balls.length; i++) { step(g, idle); for (const b of g.balls) { expect(b.x).toBeGreaterThanOrEqual(BALL_R - 0.01); expect(b.x).toBeLessThanOrEqual(W - BALL_R + 0.01); expect(b.y).toBeGreaterThanOrEqual(BALL_R - 0.01); } }
  });
  it('bounces by where the paddle is struck', () => {
    expect(paddleBounce(240, 240, 80).dx).toBeCloseTo(0);
    expect(Math.atan2(paddleBounce(280, 240, 80).dx, -paddleBounce(280, 240, 80).dy) * 180 / Math.PI).toBeCloseTo(65);
    expect(paddleBounce(200, 240, 80).dx).toBeLessThan(0);
  });
  it('damages two bricks met at the same instant', () => {
    const g = board([{ col: 4, row: 3, kind: 'reinforced' }, { col: 5, row: 3, kind: 'reinforced' }], 2);
    free(g, 5 * BRICK_W, 200, 0, -1);
    run(g, 120);
    expect(g.bricks[3 * COLS + 4]!.hp).toBe(1); expect(g.bricks[3 * COLS + 5]!.hp).toBe(1);
    expect(g.balls[0].dy).toBeGreaterThan(0);
  });
  it('chains explosions but spares stone', () => {
    const g = board([{ col: 2, row: 2, kind: 'explosive' }, { col: 3, row: 2, kind: 'explosive' }, { col: 4, row: 2, kind: 'armoured' }, { col: 1, row: 2, kind: 'solid' }, far]);
    free(g, 2 * BRICK_W + 20, 150, 0, -1);
    run(g, 60);
    expect(g.left).toBe(1); expect(g.maxChain).toBe(3); expect(g.bricks[2 * COLS + 1]?.kind).toBe('solid');
  });
  it('pierces through a column', () => {
    const g = board([{ col: 6, row: 2, kind: 'armoured' }, { col: 6, row: 4, kind: 'armoured' }, far], 3);
    applyEffect(g, 'pierce'); free(g, 6 * BRICK_W + 20, 300, 0, -1);
    run(g, 90);
    expect(g.left).toBe(1);
  });
  it('loses a life only with the last ball, and ends with the last life', () => {
    const g = board([far]);
    g.balls = [{ x: 100, y: H, dx: 0, dy: 1, stuck: null }, { x: 300, y: 300, dx: 0.6, dy: -0.8, stuck: null }];
    run(g, 10);
    expect(g.balls).toHaveLength(1); expect(g.lives).toBe(3);
    g.balls[0] = { x: 100, y: H, dx: 0, dy: 1, stuck: null };
    run(g, 10);
    expect(g.lives).toBe(2); expect(g.lost).toBe(true); expect(g.balls[0].stuck).toBe(0);
    g.lives = 1; free(g, 100, H, 0, 1); run(g, 10);
    expect(g.status).toBe('over');
  });
  it('keeps one effect per category and caps the paddle', () => {
    const g = newGame(1);
    applyEffect(g, 'expand'); applyEffect(g, 'expand'); applyEffect(g, 'expand');
    expect(g.paddle.w).toBe(PADDLE_W * 2);
    applyEffect(g, 'shrink'); expect(g.paddle.w).toBeLessThan(PADDLE_W);
    applyEffect(g, 'fire'); applyEffect(g, 'pierce'); expect(g.effects.ball?.kind).toBe('pierce');
    run(g, 21 * 120); expect(g.effects.ball).toBeNull(); expect(g.paddle.w).toBe(PADDLE_W);
  });
  it('caps multiball', () => {
    const g = newGame(1);
    for (let i = 0; i < 6; i++) { g.drops = [{ x: g.paddle.x, y: 590, id: 'multi' }]; step(g, idle); }
    expect(g.balls.length).toBeLessThanOrEqual(MAX_BALLS); expect(g.maxBalls).toBeGreaterThanOrEqual(9);
  });
  it('clears the level with a bonus', () => {
    const g = board([{ col: 6, row: 2, kind: 'standard' }]);
    free(g, 6 * BRICK_W + 20, 150, 0, -1);
    run(g, 60);
    expect(g.status).toBe('cleared'); expect(g.score).toBe(100 + 1000 + 1500);
  });
  it('plays the same from the same seed, and restores a board', () => {
    const play = () => { const g = newGame(3, { seed: 7 }); step(g, { move: 0, fire: true }); for (let i = 0; i < 3000; i++) step(g, { move: Math.sign((g.balls[0]?.x ?? 0) - g.paddle.x), fire: true }); return g; };
    const a = play(), b = play();
    expect([a.score, boardCode(a), a.balls]).toEqual([b.score, boardCode(b), b.balls]);
    expect(a.score).toBeGreaterThan(0);
    const c = newGame(3, { hp: boardCode(a), score: a.score });
    expect(boardCode(c)).toBe(boardCode(a)); expect(c.left).toBe(a.left);
  });
});

describe('levels', () => {
  it('matches the save and uses known bricks in full rows', () => {
    expect(LEVELS).toHaveLength(BREAKRITE_LEVELS);
    for (const l of LEVELS) for (const r of l.rows) { expect(r).toHaveLength(COLS); for (const c of r) expect(c === '0' || c in BRICKS, `${l.name} ${c}`).toBe(true); }
  });
  it('are all sound: 70 of them, nothing walled in, every locked brick has its switch', () => {
    expect(LEVELS.map((l, i) => `${i + 1} ${validateRows(l.rows)}`).filter(x => !x.endsWith('null'))).toEqual([]);
    expect(new Set(LEVELS.map(l => l.name)).size).toBe(70);
  });
  it('are generated the same from the same seed, and sound at any depth', () => {
    expect(generate('a', 5)).toEqual(generate('a', 5));
    expect(generate('a', 5).rows).not.toEqual(generate('b', 5).rows);
    for (let d = 1; d < 60; d++) expect(validateRows(generate('s', d).rows)).toBeNull();
  });
});

const lv = (...rows: string[]): Level => ({ name: 't', rows, speed: 300, dropChance: 0 });

describe('later bricks, power-ups and modes', () => {
  it('breaks glass without bouncing', () => {
    const g = newGame(lv('100000000000', '000000T00000'));
    free(g, 6 * BRICK_W + 20, 200, 0, -1); run(g, 50);
    expect(g.left).toBe(1); expect(g.balls[0].dy).toBeLessThan(0);
  });
  it('reveals a hidden brick before breaking it, and regrows a regenerating one', () => {
    const g = newGame(lv('H00000R00000'));
    free(g, 20, 150, 0, -1); run(g, 40); expect(g.bricks[0]!.hp).toBe(1);
    free(g, 6 * BRICK_W + 20, 150, 0, -1); run(g, 40); expect(g.bricks[6]!.hp).toBe(1);
    g.balls = [{ x: 100, y: 500, dx: 0, dy: -1, stuck: 0 }]; run(g, 5 * 120 + 5); expect(g.bricks[6]!.hp).toBe(2);
  });
  it('unlocks on the switch and remembers it', () => {
    const g = newGame(lv('LLL000000000', '000000S00000'));
    expect(g.left).toBe(4);
    expect(boardCode(newGame(lv('LLL000000000', '000000S00000'), { hp: boardCode(g) }))).toBe('9991');
    free(g, 6 * BRICK_W + 20, 200, 0, -1); run(g, 60);
    expect(g.bricks[0]!.kind).toBe('standard');
    expect(newGame(g.layout, { hp: boardCode(g) }).bricks[0]!.kind).toBe('standard');
  });
  it('slides moving bricks within the field and lets the ball break them', () => {
    const g = newGame(lv('M00000000000', '000000000000', '100000000000'));
    for (let i = 0; i < 3000; i++) { step(g, idle); expect(g.movers[0].x).toBeGreaterThanOrEqual(0); expect(g.movers[0].x! + BRICK_W).toBeLessThanOrEqual(W); }
    free(g, g.movers[0].x! + 20, 80, 0, -1); run(g, 20);
    expect(g.movers).toHaveLength(0); expect(g.left).toBe(1);
  });
  it('handles the special capsules', () => {
    const give = (g: Game, id: Parameters<typeof applyEffect>[1]) => { g.drops = [{ x: g.paddle.x, y: 590, id }]; step(g, idle); };
    const g = newGame(1);
    give(g, 'tiny'); give(g, 'reverse'); const x = g.paddle.x; step(g, { move: 1, fire: false }); expect(g.paddle.x).toBeLessThan(x);
    give(g, 'reset'); expect(g.effects.ball).toBeNull(); expect(g.effects.curse).toBeNull();
    const left = g.left; give(g, 'lightning'); expect(g.left).toBe(left - 6);
    give(g, 'skip'); expect(g.status).toBe('cleared');
  });
  it('keeps Zen free of bad capsules', () => {
    const r = rngFrom('z');
    for (let i = 0; i < 500; i++) { expect(POWERS[rollPower(r, false, true)].group).not.toBe('bad'); expect(POWERS[rollPower(r, true)].group).toBe('good'); }
  });
  it('ends Time Trial by the clock, never by lives, and Precision by returns', () => {
    const t = newGame(1, { mode: 'time', time: 0.5 });
    free(t, 100, H, 0, 1); run(t, 5); expect(t.lives).toBe(3);
    run(t, 120); expect(t.status).toBe('over');
    const p = newGame(1, { mode: 'precision' });
    p.returns = 1;
    for (let i = 0; i < 2; i++) { free(p, p.paddle.x, 580, 0, 1); run(p, 10); }
    expect(p.status).toBe('over');
  });
});

describe('stress', () => {
  it('runs sixteen fast balls on a full board without losing any through a wall, well inside real time', () => {
    const g = newGame(lv(...Array.from({ length: 18 }, (_, i) => (i % 5 === 4 ? '0X0X0X0X0X0X' : '333333333333'))));
    g.effects.net = true; g.speed = 900;
    g.balls = Array.from({ length: 16 }, (_, i) => ({ x: 20 + i * 29, y: 520, dx: Math.sin(i - 8) * 0.7, dy: -Math.sqrt(1 - (Math.sin(i - 8) * 0.7) ** 2), stuck: null }));
    const began = performance.now();
    for (let i = 0; i < 1200; i++) {
      g.effects.net = true; step(g, idle);
      for (const b of g.balls) expect(b.x >= BALL_R - 0.01 && b.x <= W - BALL_R + 0.01 && b.y >= BALL_R - 0.01).toBe(true);
    }
    expect(performance.now() - began).toBeLessThan(5000);   // ten seconds of play
  });
});
