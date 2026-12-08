/** The picture, drawn at the sprites' own resolution; CSS scales the canvas up by a whole number. */
import { SPIKE_R, type Point } from './levels';
import { onChassis, type Car } from './physics';
import { AXLE_Y, PX, TURN_SHOW, WHEEL_R } from './tuning';

export interface Art { right: HTMLImageElement; left: HTMLImageElement; wheel: HTMLImageElement; front: HTMLImageElement; rear: HTMLImageElement; cone: HTMLImageElement; target: HTMLImageElement }
export function loadArt(onLoad: () => void, wheel = 'silver_steel'): Art {
  const img = (name: string, folder = 'maluch') => { const i = new Image(); i.onload = onLoad; i.src = `${import.meta.env.BASE_URL}assets/${folder}/${name}.png`; return i; };
  return { right: img('side_right_body'), left: img('side_left_body'), wheel: img(`wheel_${wheel}`), front: img('front'), rear: img('rear'), cone: img('pinecone', 'items'), target: img('target', 'raw') };
}
/** Where the chassis centre sits in a body sprite. */
const CENTRE_X = 67.4, CENTRE_Y = 34;

/** What there is to see: a level's run or a hill run. */
export interface Scene { car: Car; ticks: number; taken: readonly boolean[]; /** hill mode: what is left in the tank */ fuel?: number; /** hill mode: the front of the snow slide */ slide?: number; /** the half pipe: draw heights, with a line at this record */ ruler?: number; level: { ground: readonly Point[]; platforms?: readonly (readonly Point[])[]; spikes: readonly Point[]; apples: readonly Point[]; flower?: Point; cans?: readonly Point[] } }

export function draw(ctx: CanvasRenderingContext2D, game: Scene, cam: { x: number; y: number }, art: Art, ghost?: Scene) {
  const { car, level } = game, track = level.ground;
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const ox = Math.round(w / 2 - cam.x * PX), oy = Math.round(h * 0.58 - cam.y * PX);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#7fb4e8'; ctx.fillRect(0, 0, w, h);
  // far hills, moving slower than the road
  for (const [depth, color, base] of [[0.15, '#8fa8c8', 0.42], [0.35, '#6d9a7a', 0.52]] as const) {
    ctx.fillStyle = color;
    for (let x = 0; x < w; x += 4) {
      const u = (x + cam.x * PX * depth) / (180 * (1 + depth));
      const y = Math.round((h * base - cam.y * PX * depth + Math.sin(u) * 26 + Math.sin(u * 2.7) * 11) / 4) * 4;
      ctx.fillRect(x, y, 4, h - y);
    }
  }

  const ground = () => { ctx.beginPath(); track.forEach(([x, y], i) => { ctx[i ? 'lineTo' : 'moveTo'](ox + x * PX, oy + y * PX); }); };
  ground(); ctx.lineTo(ox + track[track.length - 1][0] * PX, oy + 40 * PX); ctx.lineTo(ox + track[0][0] * PX, oy + 40 * PX); ctx.closePath();
  ctx.fillStyle = '#6b4a2f'; ctx.fill();
  // solid earth behind the end walls
  const [lx, ly] = track[0], [rx, ry] = track[track.length - 1];
  ctx.fillRect(0, oy + ly * PX, Math.max(0, ox + lx * PX), h * 4);
  ctx.fillRect(ox + rx * PX, oy + ry * PX, Math.max(0, w - ox - rx * PX), h * 4);
  ctx.lineJoin = 'round';
  ground(); ctx.strokeStyle = '#2f5d22'; ctx.lineWidth = 8; ctx.stroke();
  ground(); ctx.strokeStyle = '#6fae3b'; ctx.lineWidth = 3; ctx.stroke();

  if (game.ruler !== undefined) {   // a line every 2 m, and the record in gold
    const dpr = window.devicePixelRatio >= 2.5 ? 2 : 1;   // lines and lettering stay readable on very dense screens
    ctx.font = `${8 * dpr}px "Press Start 2P", monospace`;
    const line = (m: number, color: string, text: string) => {
      const y = Math.round(oy - m * PX);
      if (y < 0 || y > h) return;
      ctx.fillStyle = color;
      for (let x = 0; x < w; x += 12 * dpr) ctx.fillRect(x, y, 6 * dpr, dpr);
      ctx.fillText(text, 8 * dpr, y - 3 * dpr);
    };
    for (let m = 2; m <= 60; m += 2) line(m, '#ffffff99', `${m} m`);
    if (game.ruler > 0) line(game.ruler, '#ffc531', `${game.ruler.toFixed(1)} m ★`);
  }

  for (const poly of level.platforms ?? []) {
    ctx.beginPath(); poly.forEach(([x, y], i) => { ctx[i ? 'lineTo' : 'moveTo'](ox + x * PX, oy + y * PX); }); ctx.closePath();
    ctx.fillStyle = '#6b4a2f'; ctx.fill();
    ctx.strokeStyle = '#2f5d22'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#6fae3b'; ctx.lineWidth = 2; ctx.stroke();
  }

  const at = (x: number, y: number) => ctx.setTransform(1, 0, 0, 1, Math.round(ox + x * PX), Math.round(oy + y * PX));
  const dot = (x: number, y: number, r: number, color: string) => { ctx.fillStyle = color; for (let dy = -r; dy < r; dy += 2) { const half = Math.round(Math.sqrt(r * r - (dy + 1) ** 2) / 2) * 2; ctx.fillRect(x - half, y + dy, half * 2, 2); } };
  for (const [x, y] of level.spikes) {
    at(x, y);
    const r = Math.round(SPIKE_R * PX);
    ctx.fillStyle = '#2b2b33';
    for (let i = 0; i < r; i += 2) { ctx.fillRect(-1, -r + i, 2, 2); ctx.fillRect(-r + i, -1, 2, 2); ctx.fillRect(r - i - 2, -1, 2, 2); ctx.fillRect(-1, r - i - 2, 2, 2); }
    dot(0, 0, 6, '#4a4a56');
  }
  // pine cones to gather (the level's `apples`) and the target to finish on (its `flower`)
  level.apples.forEach(([x, y], i) => {
    if (game.taken[i] || !art.cone.naturalWidth) return;
    at(x, y + Math.sin(game.ticks / 24 + i) * 0.04);
    ctx.drawImage(art.cone, -art.cone.naturalWidth / 2, -art.cone.naturalHeight / 2);
  });
  for (const [x, y] of level.cans ?? []) {
    at(x, y);
    ctx.fillStyle = '#3a0d08'; ctx.fillRect(-10, -11, 20, 24); ctx.fillRect(-8, -15, 7, 4);
    ctx.fillStyle = '#d9362b'; ctx.fillRect(-8, -9, 16, 20); ctx.fillRect(2, -14, 6, 3);
    ctx.fillStyle = '#ffc531'; ctx.fillRect(-4, -4, 8, 10);
  }
  if (level.flower && art.target.naturalWidth) {   // faint until every cone is in
    const [x, y] = level.flower;
    at(x, y);
    ctx.fillStyle = '#4a3620'; ctx.fillRect(-1, 12, 3, Math.round(0.5 * PX) - 12);   // its post
    ctx.globalAlpha = game.taken.every(Boolean) ? 1 : 0.4;
    ctx.drawImage(art.target, -16, -16, 32, 32);
    ctx.globalAlpha = 1;
  }

  const sprite = (img: HTMLImageElement, x: number, y: number, a: number, cx: number, cy: number) => {
    if (!img.complete || !img.naturalWidth) return;
    at(x, y);
    ctx.rotate(a);
    ctx.drawImage(img, -cx, -cy);
  };
  const vehicle = (v: Car) => {
    // turning round: the old side, then the nose (swinging towards the left) or the tail (towards the right), then the new side
    const part = v.turning / TURN_SHOW;
    if (part > 0.25 && part <= 0.75) {
      const img = v.dir === -1 ? art.front : art.rear;
      sprite(img, v.chassis.x, v.chassis.y, v.chassis.a, Math.round(img.naturalWidth / 2), img.naturalHeight - Math.round((AXLE_Y + WHEEL_R) * PX));   // standing where the wheels stand
      return;
    }
    const dir = part > 0.75 ? -v.dir : v.dir;
    for (const wh of v.wheels) sprite(art.wheel, wh.x, wh.y, wh.a, 12, 12);
    sprite(art[dir === 1 ? 'right' : 'left'], v.chassis.x, v.chassis.y, v.chassis.a, CENTRE_X, CENTRE_Y);
  };
  if (ghost) { ctx.globalAlpha = 0.35; vehicle(ghost.car); ctx.globalAlpha = 1; }
  vehicle(car);
  if (car.spec.boost > 0) {
    if (car.boosting) {   // flame out of the back
      const flick = game.ticks % 8 < 4 ? 0 : 6;
      const [x, y] = onChassis(car, -1.55, 0.22);
      at(x, y); ctx.rotate(car.chassis.a); ctx.scale(-car.dir, 1);
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(0, -5, 18 + flick, 10);
      ctx.fillStyle = '#ffd54a'; ctx.fillRect(0, -2, 10 + flick, 5);
    }
    at(car.chassis.x, car.chassis.y);   // what is left of it, over the car
    ctx.fillStyle = '#000'; ctx.fillRect(-21, -48, 42, 7);
    ctx.fillStyle = '#4ad2ff'; ctx.fillRect(-19, -46, Math.round(38 * car.charge / car.spec.boost), 3);
  }
  if (game.slide !== undefined) {   // tumbling snow, riding the ground up to its front
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const front = Math.min(w, ox + game.slide * PX);
    for (let px = 0, i = 0; px < front; px += 8) {
      const x = (px - ox) / PX;
      while (i < track.length - 2 && track[i + 1][0] < x) i++;
      const [ax, ay] = track[i], [bx, by] = track[i + 1];
      const gy = oy + (bx === ax ? by : ay + (by - ay) * Math.max(0, Math.min(1, (x - ax) / (bx - ax)))) * PX;
      const nose = Math.min(1, (front - px) / (2 * PX));
      const high = Math.round((3 * PX * Math.sqrt(nose) + Math.sin(x * 3 - game.ticks / 9) * 14 + Math.sin(x * 7 + game.ticks / 5) * 8) / 4) * 4;
      ctx.fillStyle = '#e8f2ff'; ctx.fillRect(px, gy - high, 8, high + 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px, gy - high, 8, 8);
      ctx.fillStyle = '#a9c2e0'; ctx.fillRect(px, gy - high / 2 + ((px * 7 + game.ticks * 3) % 32), 8, 6);
    }
  }
  if (car.crashed) {
    const [x, y] = onChassis(car, 0.1, -0.9);
    ctx.setTransform(1, 0, 0, 1, Math.round(ox + x * PX), Math.round(oy + y * PX));
    ctx.fillStyle = '#ffd54a';
    for (const [sx, sy] of [[-18, 0], [0, -10], [18, 2]]) { ctx.fillRect(sx - 1, sy - 4, 3, 9); ctx.fillRect(sx - 4, sy - 1, 9, 3); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
