import { FIELD_H, FIELD_W, type BobrStage } from '../domain';
import type { RigStage } from '../domain/rig/rig';
import { liveRig, readyRig, rigStageOf } from './rigSprites';
import { stopShape } from '../rhythm/levels';
import type { RhythmGame } from '../rhythm/engine';
import type { Rating } from '../rhythm/scoring';
import { drawFx, text, type Fx } from './rockDraw';
import { rawUrl } from './themes';

export interface RhythmSprites { note: HTMLImageElement; stone: HTMLImageElement; stick: HTMLImageElement; target: HTMLImageElement; berry: HTMLImageElement; bobr: HTMLImageElement; rig: RigStage }

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(`Could not load ${src}`));
  img.src = src;
});
export const loadRhythmSprites = async (stage: BobrStage, level = 1): Promise<RhythmSprites> => {
  const rig = rigStageOf(stage, level);
  const [note, stone, stick, target, berry, bobr] = await Promise.all(['/assets/items/totem.png', rawUrl('stone'), rawUrl('stick'), rawUrl('target'), rawUrl('berry')].map(load).concat(readyRig(rig, ['idle', 'cheer'])));
  return { note, stone, stick, target, berry, bobr, rig };
};

export const LANE_X = 70, LANE_TOP = 380, LANE_BOT = 640;
const LANE_W = FIELD_W - 2 * LANE_X;
export const RATING_COLORS: Record<Rating, string> = { perfect: '#6aa7ff', great: '#f2d04a', good: '#b0b0b0', extra: '#e07a5f' };

/** A wooden plank, in blocky pixels. */
function plank(ctx: CanvasRenderingContext2D, y: number) {
  const x = LANE_X - 30, w = LANE_W + 60, h = 54;
  ctx.fillStyle = '#2a170b'; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#b07a3e'; ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = '#6b4220'; ctx.fillRect(x, y + h - 12, w, 12);
  for (let i = 1; i < 12; i++) ctx.fillRect(x + (i * w) / 12 + (i % 3) * 14, y + 18 + (i % 2) * 12, 36, 6);
}

/** Bóbr at his spot; `hop` runs 1 to 0 after a tap or a beat. */
function bobr(ctx: CanvasRenderingContext2D, sp: RhythmSprites, hop: number) {
  const img = liveRig(sp.rig, hop > 0 ? 'cheer' : 'idle', sp.bobr);
  const matrix = ctx.getTransform(), density = window.devicePixelRatio || 1;
  const w = img.width * density / matrix.a, h = img.height * density / matrix.d;
  ctx.drawImage(img, 170 - w / 2, 1170 - h - Math.round(Math.sin(Math.PI * (1 - hop)) * 12) * 6 * (hop > 0 ? 1 : 0), w, h);
}

export function drawLanes(ctx: CanvasRenderingContext2D, sp: RhythmSprites, fx: Fx, o: { g: RhythmGame | null; label: string; head: string; sub: string; preview: number[] | null; previewSteps: number; hop: number }) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);
  const { g, label } = o;
  const cur = g?.current() ?? g?.pairs[g.pairs.length - 1] ?? null;
  const steps = cur?.steps ?? o.previewSteps, cell = LANE_W / steps, x = (s: number) => LANE_X + (s + 0.5) * cell;
  const size = Math.max(120, Math.min(150, cell * 2));
  plank(ctx, LANE_TOP); plank(ctx, LANE_BOT);
  for (let s = 0; s < steps; s += 4) { ctx.fillStyle = '#ffffff40'; ctx.fillRect(LANE_X + s * cell, LANE_TOP - 40, 6, LANE_BOT - LANE_TOP + 130); }
  const shown = !!cur && (label === 'listen' || (label === 'play' && (cur.shown || g?.mode === 'practice')) || (label === 'idle' && g?.phase === 'scored'));
  const notes = o.preview ?? (shown ? cur!.notes : null);
  for (const s of notes ?? []) ctx.drawImage(sp.note, x(s) - size / 2, LANE_TOP - size * 0.7, size, size);
  if (!notes && cur) text(ctx, '?', FIELD_W / 2, LANE_TOP - 30, 72, 1);
  for (const m of cur?.marks ?? []) {
    const mx = LANE_X + Math.max(0, Math.min(1, m.x)) * LANE_W;
    ctx.fillStyle = RATING_COLORS[m.rating]; ctx.fillRect(mx - 30, LANE_BOT + 30, 60, 18);
    ctx.drawImage(sp.stone, mx - size / 2, LANE_BOT - size * 0.7, size, size);
  }
  const h = g?.playhead();
  if (h && (h.phase === 'listen' || h.phase === 'play')) {
    const px = LANE_X + h.pos * LANE_W, y = h.phase === 'listen' ? LANE_TOP : LANE_BOT;
    ctx.fillStyle = '#fff'; ctx.fillRect(px - 4, y - 90, 8, 150);
    ctx.drawImage(sp.stick, px - 48, y - 160, 96, 96);
  }
  text(ctx, o.head, FIELD_W / 2, 200, 48);
  if (o.sub) text(ctx, o.sub, FIELD_W / 2, 820, 36);
  bobr(ctx, sp, o.hop);
  drawFx(ctx, fx);
}

export function drawReflex(ctx: CanvasRenderingContext2D, sp: RhythmSprites, fx: Fx, o: { signal: { kind: 'go' | 'stop'; level: number } | null; head: string; sub: string; squares: (string | null)[]; hop: number }) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);
  const cx = FIELD_W / 2, cy = 520, S = 384;
  if (o.signal) {
    // the shapes differ, not only the colours: go is the target; hold is a berry, a stone, or a crossed-out target
    const shape = o.signal.kind === 'stop' ? stopShape(o.signal.level) : null;
    ctx.drawImage(shape === 'red' ? sp.berry : shape && shape !== 'cross' ? sp.stone : sp.target, cx - S / 2, cy - S / 2, S, S);
    if (shape === 'cross') text(ctx, 'X', cx, cy, 240, 1, '#ff6347');
  }
  const n = o.squares.length, w = 64;
  o.squares.forEach((c, i) => { ctx.fillStyle = '#1a1812'; ctx.fillRect(cx - (n * w) / 2 + i * w + 4, 830, w - 8, w - 8); ctx.fillStyle = c ?? '#ffffff30'; ctx.fillRect(cx - (n * w) / 2 + i * w + 10, 836, w - 20, w - 20); });
  text(ctx, o.head, cx, 200, 48);
  if (o.sub) text(ctx, o.sub, cx, cy, o.signal ? 36 : 56);
  bobr(ctx, sp, o.hop);
  drawFx(ctx, fx);
}
