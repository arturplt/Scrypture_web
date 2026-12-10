/** The picture, drawn at the sprites' own resolution; CSS scales the canvas up by a whole number. */
import grass1 from '../assets/meadow_01_distant_seamless.png';
import grass2 from '../assets/meadow_02_middle_seamless.png';
import grass3 from '../assets/meadow_03_near_seamless.png';
import grass4 from '../assets/meadow_04_foreground_seamless.png';
import { groundY, shapeOf } from './editor';
import { SPIKE_R, type Level, type Loop, type Point, type Wood } from './levels';
import { BEAMS, LOOP, TRACK_IDS, isGap, type TrackId } from './trackParts';
import { ON_BACK, onChassis, type Car } from './physics';
import { AXLE_Y, PX, TURN_SHOW, WHEEL_R } from './tuning';

export interface Art { right: HTMLImageElement; left: HTMLImageElement; wheel: HTMLImageElement; front: HTMLImageElement; rear: HTMLImageElement; cone: HTMLImageElement; target: HTMLImageElement; /** in Bóbr's pen: its four meadow strips, far to near, the sky being left clear above them */ meadow?: Meadow[]; /** the strips stacked into one deep tile, once */ turf?: CanvasPattern; /** the pack's soil tile, for the ground in levels */ soil: HTMLImageElement; soilFill?: CanvasPattern; /** the wooden track's pieces and beams by name, and the mirrored copies made of them */ track: Record<string, HTMLImageElement>; flipped: Map<string, HTMLCanvasElement> }
interface Meadow { strip: HTMLImageElement; pattern?: CanvasPattern | null }
export function loadArt(onLoad: () => void, wheel = 'silver_steel', pen = false): Art {
  const load = (src: string) => { const i = new Image(); i.onload = onLoad; i.src = src; return i; };
  const img = (name: string, folder = 'maluch') => load(`${import.meta.env.BASE_URL}assets/${folder}/${name}.png`);
  return { right: img('side_right_body'), left: img('side_left_body'), wheel: img(`wheel_${wheel}`), front: img('front'), rear: img('rear'), cone: img('pinecone', 'items'), target: img('target', 'raw'), soil: img('soil', 'terrain'), track: Object.fromEntries([...TRACK_IDS, ...Object.keys(BEAMS), 'brace_left', 'half_loop_left'].map(n => [n, img(n, 'maluch/track')])), flipped: new Map(),
    meadow: pen ? [grass1, grass2, grass3, grass4].map(src => ({ strip: load(src) })) : undefined };
}
/** Where the chassis centre sits in a body sprite. */
const CENTRE_X = 67.4, CENTRE_Y = 34;

/** What there is to see: a level's run or a hill run. */
export interface Scene { car: Car; ticks: number; taken: readonly boolean[]; /** hill mode: what is left in the tank */ fuel?: number; /** hill mode: the front of the snow slide */ slide?: number; /** the half pipe: draw heights, with a line at this record */ ruler?: number; level: { ground: readonly Point[]; wood?: Level['wood']; decks?: Level['decks']; floors?: Level['floors']; loops?: Level['loops']; platforms?: readonly (readonly Point[])[]; spikes: readonly Point[]; apples: readonly Point[]; flower?: Point; cans?: readonly Point[] } }

/** Walk the screen in narrow columns, giving each the height of the ground there (screen pixels). Beyond an end it keeps the end's height. */
function columns(track: readonly Point[], ox: number, oy: number, to: number, step: number, each: (px: number, gy: number, x: number) => void) {
  for (let px = 0, i = 0; px < to; px += step) {
    const x = (px - ox) / PX;
    while (i < track.length - 2 && track[i + 1][0] <= x) i++;
    const [ax, ay] = track[i], [bx, by] = track[i + 1];
    each(px, Math.round(oy + (x < ax ? ay : bx === ax ? by : ay + (by - ay) * Math.min(1, (x - ax) / (bx - ax))) * PX), x);
  }
}

type Line = readonly Point[];   // screen pixels

/** Height of the ground at `x` (the pieces run in order of x). */
export function heightAt(track: readonly Point[], x: number): number {
  let lo = 0, hi = track.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m][0] <= x) lo = m; else hi = m; }
  const [ax, ay] = track[lo], [bx, by] = track[hi];
  return bx === ax ? by : ay + (by - ay) * Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
}

/** The road itself, as far as the screen shows it. */
function roadLine(track: readonly Point[], w: number, ox: number, oy: number): Line {
  const left = -ox / PX - 2, right = (w - ox) / PX + 2;
  return track.filter((p, i) => (track[i + 1]?.[0] ?? p[0]) >= left && (track[i - 1]?.[0] ?? p[0]) <= right).map(([x, y]) => [ox + x * PX, oy + y * PX] as const);
}

/** The pen's ground: where the road runs and where its mountains stand (maluchrite.css lowers them), as shares of the height. */
const PEN_ROAD = 0.725, FOOT = 0.78;
/** The tile of turf: as wide as the ground strip at twice its size, and deeper than any screen shows below the road. */
const TURF_W = 346, TURF_H = 900, TURF_TOP = 36;

/**
 * One deep tile of meadow: the ground strip at twice its size on top, then the four strips, all at twice their size, again and again below it,
 * close enough to leave no gap. Made once, so the whole ground is one fill for each piece of road however much grass it shows.
 */
function turfTile(meadow: readonly Meadow[]): HTMLCanvasElement | null {
  if (!meadow.every(m => m.strip.naturalHeight)) return null;   // (the pictures are still on the way)
  const tile = document.createElement('canvas'); tile.width = TURF_W; tile.height = TURF_H;
  const c = tile.getContext('2d');
  if (!c) return null;
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#1c2e0a'; c.fillRect(0, TURF_TOP + 6, TURF_W, TURF_H);
  const row = (picture: number, y: number, shift: number) => {
    const { strip } = meadow[picture];
    for (let x = (shift % TURF_W) - TURF_W; x < TURF_W; x += TURF_W) c.drawImage(strip, x, y, TURF_W, strip.naturalHeight * 2);
  };
  const ground = meadow[3].strip;
  for (let k = 0, y = 36; y < TURF_H; k++) {
    const picture = [2, 1, 3, 0][k % 4];
    row(picture, y, k * 71);
    y += Math.round(meadow[picture].strip.naturalHeight * 1.2);   // (just under its own height at twice the size, so they meet)
  }
  c.drawImage(ground, 0, 0, TURF_W, ground.naturalHeight * 2);
  return tile;
}

/** The turf laid along the road, sheared to each piece's slope. Above the road the pen's own sky and mountains show. */
function penGround(ctx: CanvasRenderingContext2D, art: Art, line: Line, ox: number) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.fillStyle = '#1c2e0a'; ctx.fillRect(0, Math.round(h * FOOT), w, h);   // under the mountains' foot, where the road dips below it
  if (!art.turf) { const tile = turfTile(art.meadow!); if (tile) art.turf = ctx.createPattern(tile, 'repeat') ?? undefined; }
  if (!art.turf) return;
  ctx.fillStyle = art.turf;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    if (bx - ax < 1) continue;
    const slope = (by - ay) / (bx - ax);
    ctx.setTransform(1, slope, 0, 1, ox, ay - slope * (ax - ox) - TURF_TOP);
    ctx.fillRect(ax - ox, 0, bx - ax + 1, Math.min(TURF_H, h));
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** A loop: the pack's half loop at 2x, and the same mirrored about the ring's middle, which together make the whole ring and a base under it. The sprite's ring is 138 px across with its middle at (69, 69). */
function drawLoop(ctx: CanvasRenderingContext2D, ox: number, oy: number, l: Loop | undefined, half: HTMLImageElement) {
  if (!l || !half.complete || !half.naturalWidth) return;
  const k = LOOP.scale, cx = Math.round(ox + l.cx * PX), cy = Math.round(oy + l.cy * PX) - 4;   // (the base's top is 4 px under the ring's inside; the car's floor line is the base's top)
  ctx.setTransform(k, 0, 0, k, cx - 69 * k, cy - 69 * k); ctx.drawImage(half, 0, 0);
  ctx.setTransform(-k, 0, 0, k, cx + 69 * k, cy - 69 * k); ctx.drawImage(half, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export function draw(ctx: CanvasRenderingContext2D, game: Scene, cam: { x: number; y: number }, art: Art, ghost?: Scene) {
  const { car, level } = game, track = level.ground;
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const ox = Math.round(w / 2 - cam.x * PX);
  let oy = Math.round(h * (art.meadow ? PEN_ROAD : 0.58) - cam.y * PX);
  // in the pen a very high jump still keeps the car on screen
  if (art.meadow) oy = Math.round(Math.max(h * 0.1 - car.chassis.y * PX, oy));
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  /** soil that moves with the world */
  const soil = (): string | CanvasPattern => {
    if (!art.soil.complete || !art.soil.naturalWidth) return '#6b4a2f';
    art.soilFill ??= ctx.createPattern(art.soil, 'repeat') ?? undefined;
    if (!art.soilFill) return '#6b4a2f';
    art.soilFill.setTransform(new DOMMatrix().translate(ox, oy));
    return art.soilFill;
  };
  if (art.meadow) {   // the pen's sky shows through; the same ground behind, then the road itself
    ctx.clearRect(0, 0, w, h);
    penGround(ctx, art, roadLine(track, w, ox, oy), ox);
  } else {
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

    // the earth runs between the wooden pieces, which stand clear of it on beams
    const woods = level.wood ?? [], woodEdge = new Set<number>();
    for (const p of woods) for (let k = 0; k < p.n - 1; k++) woodEdge.add(p.from + k);
    const runs: (readonly [number, number])[] = [];
    let begin = -1;
    for (let i = 0; i < track.length - 1; i++) {
      if (woodEdge.has(i)) { if (begin >= 0) { runs.push([begin, i]); begin = -1; } } else if (begin < 0) begin = i;
    }
    if (begin >= 0) runs.push([begin, track.length - 1]);
    const ground = ([a, b]: readonly [number, number]) => { ctx.beginPath(); for (let i = a; i <= b; i++) ctx[i > a ? 'lineTo' : 'moveTo'](ox + track[i][0] * PX, oy + track[i][1] * PX); };
    for (const run of runs) {
      ground(run); ctx.lineTo(ox + track[run[1]][0] * PX, oy + 40 * PX); ctx.lineTo(ox + track[run[0]][0] * PX, oy + 40 * PX); ctx.closePath();
      ctx.fillStyle = soil(); ctx.fill();
    }
    // solid earth behind the end walls
    const [lx, ly] = track[0], [rx, ry] = track[track.length - 1];
    ctx.fillStyle = soil();
    ctx.fillRect(0, oy + ly * PX, Math.max(0, ox + lx * PX), h * 4);
    ctx.fillRect(ox + rx * PX, oy + ry * PX, Math.max(0, w - ox - rx * PX), h * 4);
    ctx.lineJoin = 'round';
    for (const run of runs) { ground(run); ctx.strokeStyle = '#2f5d22'; ctx.lineWidth = 8; ctx.stroke(); ground(run); ctx.strokeStyle = '#6fae3b'; ctx.lineWidth = 3; ctx.stroke(); }

    const decks = level.decks ?? [], floors = level.floors ?? [];
    if (woods.length || decks.length) {
      // the floor under each stretch of track: earth with grass, and the beams stand on it
      for (const f of floors) {
        const fy = Math.round(oy + f.y * PX), fx = Math.round(ox + f.x1 * PX), fw = Math.round((f.x2 - f.x1) * PX);
        ctx.fillStyle = soil(); ctx.fillRect(fx, fy, fw, h * 4);
        ctx.fillStyle = '#2f5d22'; ctx.fillRect(fx, fy - 3, fw, 4);
        ctx.fillStyle = '#6fae3b'; ctx.fillRect(fx, fy - 2, fw, 2);
      }
      const floorAt = (x: number) => floors.find(f => x >= f.x1 - 0.01 && x <= f.x2 + 0.01)?.y ?? 0;
      // what a deck's beam can stand on: the floor or earth under it, or a lower deck
      const below = (self: number, x: number, y: number) => {
        const under = [floors.find(f => x >= f.x1 - 0.01 && x <= f.x2 + 0.01)?.y ?? groundY(track, x), ...decks.map((k, i) => (i === self ? null : groundY(k.points, x)))];
        const stands = under.filter((v): v is number => v !== null && v > y + 1.5);
        return stands.length ? Math.min(...stands) : y + 4;
      };
      // a beam is the long beam sprite cut in three: its top plate, a stretch of plain wood repeated, its bottom plate (so the plates line up whatever the height); a brace on each side of its foot
      const beam = art.track.beam_l, brace = art.track.brace_left, CAP = 14, FOOT = 15, BODY_Y = 20, BODY_H = 60;
      const beams = (pts: readonly Point[], rows: readonly Wood[], stand: (x: number, y: number) => number) => {
        let lastBeam = -1e9;   // (a beam every few metres, not under every joint)
        if (beam.complete && beam.naturalWidth) for (const p of rows) {
          if (p.id === 'loop' || isGap(p.id)) continue;
          const run = pts.slice(p.from, p.from + p.n), cols = [run[0], run[run.length - 1], ...(run.length > 6 ? [run[Math.floor(run.length / 2)]] : [])];
          for (const [x, y] of cols) {
            if (x * PX - lastBeam < 130) continue;
            lastBeam = x * PX;
            const bx = Math.round(ox + x * PX - 14), top = Math.round(oy + y * PX) + 4, floor = Math.round(oy + stand(x, y) * PX), foot = Math.max(top + CAP, floor - FOOT);
            if (brace.complete && brace.naturalWidth && floor - top > 130) {
              // the brace's upright is 18 px wide and starts 2 px in: it sits behind the beam, its diagonal reaching out to the floor
              ctx.drawImage(brace, bx + 14 - 11, floor - brace.naturalHeight);
              ctx.save(); ctx.translate(bx + 14 + 11, 0); ctx.scale(-1, 1); ctx.drawImage(brace, 0, floor - brace.naturalHeight); ctx.restore();
            }
            for (let by = top + CAP; by < foot; by += BODY_H) { const hh = Math.min(BODY_H, foot - by); ctx.drawImage(beam, 0, BODY_Y, 29, hh, bx, by, 29, hh); }
            ctx.drawImage(beam, 0, 0, 29, CAP, bx, top, 29, CAP);
            ctx.drawImage(beam, 0, beam.naturalHeight - FOOT, 29, FOOT, bx, foot, 29, FOOT);
          }
        }
      };
      const planks = (rows: readonly Wood[]) => {
        for (const p of rows) {
          if (isGap(p.id)) continue;
          if (p.id === 'loop') { drawLoop(ctx, ox, oy, level.loops?.find(l => l.x === p.x && l.y === p.y), art.track.half_loop_left); continue; }
          const sh = shapeOf(p.id as TrackId, p.flip), src = art.track[p.id];
          if (!src.complete || !src.naturalWidth) continue;
          let img: CanvasImageSource = src;
          if (p.flip) {
            let m = art.flipped.get(p.id);
            if (!m) { m = document.createElement('canvas'); m.width = src.naturalWidth; m.height = src.naturalHeight; const c = m.getContext('2d')!; c.translate(m.width, 0); c.scale(-1, 1); c.drawImage(src, 0, 0); art.flipped.set(p.id, m); }
            img = m;
          }
          ctx.drawImage(img, Math.round(ox + p.x * PX - sh.pts[0][0]), Math.round(oy + p.y * PX - sh.pts[0][1]));
        }
      };
      // the decks' beams go behind the main road, their planks in front of it
      decks.forEach((k, i) => beams(k.points, k.wood, (x, y) => below(i, x, y)));
      beams(track, woods, floorAt);
      planks(woods);
      for (const k of decks) planks(k.wood);
    }
  }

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
    ctx.fillStyle = soil(); ctx.fill();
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
    columns(track, ox, oy, front, 8, (px, gy, x) => {
      const nose = Math.min(1, (front - px) / (2 * PX));
      const high = Math.round((3 * PX * Math.sqrt(nose) + Math.sin(x * 3 - game.ticks / 9) * 14 + Math.sin(x * 7 + game.ticks / 5) * 8) / 4) * 4;
      ctx.fillStyle = '#e8f2ff'; ctx.fillRect(px, gy - high, 8, high + 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px, gy - high, 8, 8);
      ctx.fillStyle = '#a9c2e0'; ctx.fillRect(px, gy - high / 2 + ((px * 7 + game.ticks * 3) % 32), 8, 6);
    });
  }
  if (car.spec.cage > 0) {   // the cage's saves left, as little squares over the car
    ctx.setTransform(1, 0, 0, 1, Math.round(ox + car.chassis.x * PX), Math.round(oy + car.chassis.y * PX));
    for (let i = 0; i < car.spec.cage; i++) {
      const x = Math.round((i - (car.spec.cage - 1) / 2) * 12) - 4;
      ctx.fillStyle = '#000'; ctx.fillRect(x, -60, 9, 9);
      ctx.fillStyle = i < car.cages ? '#ffc531' : '#555'; ctx.fillRect(x + 2, -58, 5, 5);
    }
  }
  if (car.down > 0.3 && !car.crashed) {   // on its back: the seconds left
    ctx.setTransform(1, 0, 0, 1, Math.round(ox + car.chassis.x * PX), Math.round(oy + car.chassis.y * PX));
    ctx.font = '16px "Press Start 2P", monospace'; ctx.textAlign = 'center';
    const left = String(Math.ceil(ON_BACK - car.down));
    ctx.fillStyle = '#000'; ctx.fillText(left, 2, -66); ctx.fillStyle = '#ffc531'; ctx.fillText(left, 0, -68);
    ctx.textAlign = 'start';
  }
  if (car.crashed) {
    const [x, y] = onChassis(car, 0.1, -0.9);
    ctx.setTransform(1, 0, 0, 1, Math.round(ox + x * PX), Math.round(oy + y * PX));
    ctx.fillStyle = '#ffd54a';
    for (const [sx, sy] of [[-18, 0], [0, -10], [18, 2]]) { ctx.fillRect(sx - 1, sy - 4, 3, 9); ctx.fillRect(sx - 4, sy - 1, 9, 3); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
