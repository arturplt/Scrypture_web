/** The picture, drawn at the sprites' own resolution; CSS scales the canvas up by a whole number. */
import grass1 from '../assets/meadow_01_distant_seamless.png';
import grass2 from '../assets/meadow_02_middle_seamless.png';
import grass3 from '../assets/meadow_03_near_seamless.png';
import grass4 from '../assets/meadow_04_foreground_seamless.png';
import { groundY, shapeOf } from './editor';
import { SPIKE_R, type Level, type Loop, type Point, type Wood } from './levels';
import { BEAMS, LOOP, TRACK_IDS, isGap, type TrackId } from './trackParts';
import { ON_BACK, onChassis, type Car } from './physics';
import { nearby, localLight, shadow, lightPool, headlight, trace } from './surfaces';
import { displaySettings, type DisplaySettings } from './performance';
import { createCarBatch } from './carGl';
import { DriveEffects } from './effects';
import materials from './materials.json';
import { carArt } from './cars';
import { frameOf, sharedRally, type Rally } from './rally';
import { hash, heightAt as heightAtScenery, paintBack, paintFar, paintFront, paintHedge, paintRoad, type Glow, type View } from './scenery';
import { visibleRange } from './trackCache';
import { beginLighting, MaterialSheet, flatTint, shadeFor, skyAt, tint, type Rgb, type Detail, type Shade } from './lighting';
import { AXLE_Y, PX, TURN_SHOW, WHEEL_R } from './tuning';

export interface Art {
  settings: DisplaySettings;
  gpu?: ReturnType<typeof createCarBatch>;
  effects: DriveEffects;
  detail: Detail;
  turnLights: typeof materials.lights[number];
  right: HTMLImageElement; left: HTMLImageElement; wheel: HTMLImageElement; front: HTMLImageElement; rear: HTMLImageElement; cone: HTMLImageElement; target: HTMLImageElement; /** in Bóbr's pen: its four meadow strips, far to near, the sky being left clear above them */ meadow?: Meadow[]; /** the strips stacked into one deep tile, once */ turf?: CanvasPattern; /** the pack's soil tile, for the ground in levels */ soil: HTMLImageElement; soilFill?: CanvasPattern; soilRock?: boolean; /** the wooden track's pieces and beams by name, and the mirrored copies made of them */ track: Record<string, HTMLImageElement>; flipped: Map<string, HTMLCanvasElement>; /** the Mototeka track pack's atlas, and the far picture (sky to village) drawn on its own and put behind the world */ atlas?: Rally; /** a pack car's lamps: a strip of headlamps, brake lamps and indicators, for each side */ lights?: { right: HTMLImageElement; left: HTMLImageElement }; maps: MaterialSheet; /** a pack car: where each of its sprites sits (offsets from the hub midpoint) and the tyre's size */ pack?: { right: readonly number[]; left: readonly number[]; front: readonly number[]; rear: readonly number[]; wheel: number } }
interface Meadow { strip: HTMLImageElement; pattern?: CanvasPattern | null }
export function loadArt(onLoad: (() => void) | null, wheel = 'silver_steel', pen = false, car = 'maluch', lite = false): Art {
  const load = (src: string) => { const i = new Image(); i.onload = onLoad; i.src = src; return i; };
  const img = (name: string, folder = 'maluch') => load(`${import.meta.env.BASE_URL}assets/${folder}/${name}.png`);
  const pack = carArt(car), dir = pack ? `maluch/cars/${pack.dir}` : 'maluch';
  return { right: pack ? img('body_right', dir) : img('side_right_body'), left: pack ? img('body_left', dir) : img('side_left_body'), wheel: pack ? img('wheel', dir) : img(`wheel_${wheel}`), front: pack ? img('front', dir) : img('front'), rear: pack ? img('rear', dir) : img('rear'),
    settings: displaySettings(), effects: new DriveEffects(), detail: 2, turnLights: materials.lights[Number(pack?.dir ?? 0)],
    atlas: pen ? undefined : sharedRally(onLoad, lite),
    maps: new MaterialSheet(img('materials', dir), materials.cars[Number(pack?.dir ?? 0)]),
    lights: pack ? { right: img('lights_right', dir), left: img('lights_left', dir) } : undefined,
    pack: pack && { right: pack.right, left: pack.left, front: pack.front, rear: pack.rear, wheel: pack.wheelSize }, cone: img('pinecone', 'items'), target: img('target', 'raw'), soil: img('soil', 'terrain'), track: Object.fromEntries([...TRACK_IDS, ...Object.keys(BEAMS), 'brace_left', 'half_loop_left'].map(n => [n, img(n, 'maluch/track')])), flipped: new Map(),
    meadow: pen ? [grass1, grass2, grass3, grass4].map(src => ({ strip: load(src) })) : undefined };
}
/** Where the chassis centre sits in a body sprite. */
const CENTRE_X = 67.4, CENTRE_Y = 34;

/** What there is to see: a level's run or a hill run. */
export interface Scene { car: Car; phase?: readonly number[]; ticks: number; taken: readonly boolean[]; /** hill mode: what is left in the tank */ fuel?: number; /** hill mode: the front of the snow slide */ slide?: number; /** the half pipe: draw heights, with a line at this record */ ruler?: number; level: { ground: readonly Point[]; segments?: Level['segments']; start?: Point; wood?: Level['wood']; decks?: Level['decks']; floors?: Level['floors']; loops?: Level['loops']; platforms?: readonly (readonly Point[])[]; spikes: readonly Point[]; apples: readonly Point[]; flower?: Point; cans?: readonly Point[] } }

/** Walk the screen in narrow columns, giving each the height of the ground there (screen pixels). Beyond an end it keeps the end's height. */
function columns(track: readonly Point[], ox: number, oy: number, to: number, step: number, each: (px: number, gy: number, x: number) => void) {
  const left = -ox / PX;
  const start = Math.min(track.length - 2, visibleRange(track, 0, track.length - 1, left, left)[0]);
  for (let px = 0, i = start; px < to; px += step) {
    const x = (px - ox) / PX;
    while (i < track.length - 2 && track[i + 1][0] <= x) i++;
    const [ax, ay] = track[i], [bx, by] = track[i + 1];
    each(px, Math.round(oy + (x < ax ? ay : bx === ax ? by : ay + (by - ay) * Math.min(1, (x - ax) / (bx - ax))) * PX), x);
  }
}

type Line = readonly Point[];   // screen pixels

export const heightAt = heightAtScenery;

/** The road itself, as far as the screen shows it. */
function roadLine(track: readonly Point[], w: number, ox: number, oy: number): Line {
  const left = -ox / PX - 2, right = (w - ox) / PX + 2;
  const [a, b] = visibleRange(track, 0, track.length - 1, left, right);
  return track.slice(a, b + 1).map(([x, y]) => [ox + x * PX, oy + y * PX] as const);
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

export function draw(ctx: CanvasRenderingContext2D, game: Scene, cam: { x: number; y: number }, art: Art, ghost?: Scene, mode: 'editor' | 'live' | 'lite' | 'lite-editor' = 'editor') {
  const detail = art.detail, live = mode === 'live' || mode === 'lite';
  const weather = art.meadow || !live ? 'clear' : art.settings.weather;
  const wet = weather === 'rain';
  beginLighting(live, detail);
  const { car, level } = game, track = level.ground, sky = skyAt(game.ticks);
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const ox = Math.round(w / 2 - cam.x * PX);
  let oy = Math.round(h * (art.meadow ? PEN_ROAD : 0.58) - cam.y * PX);
  // in the pen a very high jump still keeps the car on screen
  if (art.meadow) oy = Math.round(Math.max(h * 0.1 - car.chassis.y * PX, oy));
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const A = art.atlas, glows: Glow[] = [];
  const view: View = { ctx, w, h, ox, oy, cam, level, sky, ticks: game.ticks, rally: A!, taken: game.taken, weather, detail,
    spectators: live && art.settings.spectators, lite: detail < 2 || mode === 'lite' || mode === 'lite-editor' };
  if (live) art.effects.step(game, weather, detail);
  /** All stretches of ground in this frame share one pattern transform. */
  let soilThisFrame: CanvasPattern | undefined;
  const soil = (): string | CanvasPattern => {
    if (soilThisFrame) return soilThisFrame;
    if (!art.soil.complete || !art.soil.naturalWidth) return '#6b4a2f';
    art.soilFill ??= ctx.createPattern(art.soil, 'repeat') ?? undefined;
    if (!art.soilFill) return '#6b4a2f';
    soilThisFrame = art.soilFill;
    soilThisFrame.setTransform({ e: ox, f: oy });
    return soilThisFrame;
  };
  if (art.meadow) {   // the pen's sky shows through; the same ground behind, then the road itself
    ctx.clearRect(0, 0, w, h);
    penGround(ctx, art, roadLine(track, w, ox, oy), ox);
  } else {
    if (A) {
      paintFar(view, ctx);
      if (weather !== 'clear') {
        ctx.fillStyle = weather === 'fog' ? '#b7c3cd94' : wet ? '#394f6966' : '#d4e1ec40';
        ctx.fillRect(0, 0, w, h);
      }
      paintHedge(view);
    } else { ctx.fillStyle = '#7fb4e8'; ctx.fillRect(0, 0, w, h); }
    // the earth runs between the wooden pieces, which stand clear of it on beams
    const woods = level.wood ?? [];
    const runs: (readonly [number, number])[] = [];
    if (!woods.length) runs.push([0, track.length - 1]);
    else {
      const woodEdge = new Set<number>();
      for (const p of woods) for (let k = 0; k < p.n - 1; k++) woodEdge.add(p.from + k);
      let begin = -1;
      for (let i = 0; i < track.length - 1; i++) {
        if (woodEdge.has(i)) { if (begin >= 0) { runs.push([begin, i]); begin = -1; } } else if (begin < 0) begin = i;
      }
      if (begin >= 0) runs.push([begin, track.length - 1]);
    }
    // Paint complete world-space chunks, but trace only the visible section of the soil path.
    const roadSpans = runs.map(([a, b]) => [track[a][0], track[b][0]] as const);
    const xl = -ox / PX - 2, xr = (w - ox) / PX + 2;
    for (let r = 0; r < runs.length; r++) {
      const [a, b] = runs[r];
      if (b - a > 80) runs[r] = visibleRange(track, a, b, xl, xr);
    }
    const ground = ([a, b]: readonly [number, number]) => { ctx.beginPath(); for (let i = a; i <= b; i++) ctx[i > a ? 'lineTo' : 'moveTo'](ox + track[i][0] * PX, oy + track[i][1] * PX); };
    for (const run of runs) {
      ground(run); ctx.lineTo(ox + track[run[1]][0] * PX, oy + 40 * PX); ctx.lineTo(ox + track[run[0]][0] * PX, oy + 40 * PX); ctx.closePath();
      ctx.fillStyle = soil(); ctx.fill();
    }
    // solid earth behind the end walls
    const [lx, ly] = track[0], [rx, ry] = track[track.length - 1];
    const wall = (x: number, y: number, width: number) => {
      if (width <= 0 || y >= h) return;
      const top = Math.max(0, y);
      ctx.fillStyle = soil(); ctx.fillRect(x, top, width, h - top);
    };
    wall(0, oy + ly * PX, ox + lx * PX);
    wall(ox + rx * PX, oy + ry * PX, w - ox - rx * PX);
    ctx.lineJoin = 'round';
    if (!A || !paintRoad(view, roadSpans)) for (const run of runs) { ground(run); ctx.strokeStyle = '#2f5d22'; ctx.lineWidth = 8; ctx.stroke(); ground(run); ctx.strokeStyle = '#6fae3b'; ctx.lineWidth = 3; ctx.stroke(); }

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
          const cols = [pts[p.from], pts[p.from + p.n - 1], ...(p.n > 6 ? [pts[p.from + Math.floor(p.n / 2)]] : [])];
          for (const [x, y] of cols) {
            if (x * PX - lastBeam < 130) continue;
            lastBeam = x * PX;
            if (ox + lastBeam < -128 || ox + lastBeam > w + 128) continue;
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
          const dx = Math.round(ox + p.x * PX - sh.pts[0][0]), dy = Math.round(oy + p.y * PX - sh.pts[0][1]);
          if (dx >= w || dx + src.naturalWidth <= 0 || dy >= h || dy + src.naturalHeight <= 0) continue;
          let img: CanvasImageSource = src;
          if (p.flip) {
            let m = art.flipped.get(p.id);
            if (!m) { m = document.createElement('canvas'); m.width = src.naturalWidth; m.height = src.naturalHeight; const c = m.getContext('2d')!; c.translate(m.width, 0); c.scale(-1, 1); c.drawImage(src, 0, 0); art.flipped.set(p.id, m); }
            img = m;
          }
          ctx.drawImage(img, dx, dy);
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
    ctx.save();
    ctx.font = `${8 * dpr}px "Press Start 2P", monospace`;
    ctx.setLineDash([6 * dpr, 6 * dpr]); ctx.lineWidth = dpr;
    const line = (m: number, color: string, text: string) => {
      const y = Math.round(oy - m * PX);
      if (y < 0 || y > h) return;
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, y + dpr / 2); ctx.lineTo(w, y + dpr / 2); ctx.stroke();
      ctx.fillText(text, 8 * dpr, y - 3 * dpr);
    };
    for (let m = 2; m <= 60; m += 2) line(m, '#ffffff99', `${m} m`);
    if (game.ruler > 0) line(game.ruler, '#ffc531', `${game.ruler.toFixed(1)} m ★`);
    ctx.restore();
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
    if (ox + x * PX < -20 || ox + x * PX > w + 20 || oy + y * PX < -20 || oy + y * PX > h + 20) continue;
    at(x, y);
    const r = Math.round(SPIKE_R * PX);
    ctx.fillStyle = '#2b2b33';
    for (let i = 0; i < r; i += 2) { ctx.fillRect(-1, -r + i, 2, 2); ctx.fillRect(-r + i, -1, 2, 2); ctx.fillRect(r - i - 2, -1, 2, 2); ctx.fillRect(-1, r - i - 2, 2, 2); }
    dot(0, 0, 6, '#4a4a56');
  }
  // pine cones to gather (the level's `apples`) and the target to finish on (its `flower`)
  level.apples.forEach(([x, y], i) => {
    if (game.taken[i] || !art.cone.naturalWidth || Math.abs(oy + y * PX - h / 2) > h / 2 + art.cone.naturalHeight + 4 || Math.abs(ox + x * PX - w / 2) > (w + art.cone.naturalWidth * 2) / 2 + 2) return;
    at(x, y + Math.sin(game.ticks / 24 + i) * 0.04);
    ctx.drawImage(art.cone, -art.cone.naturalWidth, -art.cone.naturalHeight, art.cone.naturalWidth * 2, art.cone.naturalHeight * 2);   // double size, so they can be seen
  });
  for (const [x, y] of level.cans ?? []) {
    if (ox + x * PX < -40 || ox + x * PX > w + 40 || oy + y * PX < -50 || oy + y * PX > h + 50) continue;
    at(x, y);
    const id = hash(Math.round(x * 4), 7) < 0.3 ? 'fuel_olive' : 'fuel_red';
    const can = A?.shaded(id, shadeFor(sky, false), view.lite) ?? A?.cut(id);
    if (can) { ctx.drawImage(can, -can.width, -can.height + Math.round(Math.sin(game.ticks / 20 + x) * 2), can.width * 2, can.height * 2); continue; }
    ctx.fillStyle = '#3a0d08'; ctx.fillRect(-10, -11, 20, 24); ctx.fillRect(-8, -15, 7, 4);
    ctx.fillStyle = '#d9362b'; ctx.fillRect(-8, -9, 16, 20); ctx.fillRect(2, -14, 6, 3);
    ctx.fillStyle = '#ffc531'; ctx.fillRect(-4, -4, 8, 10);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (A) paintBack(view, glows);
  if (level.flower && art.target.naturalWidth && Math.abs(ox + level.flower[0] * PX - w / 2) <= w / 2 + 16) {   // faint until every cone is in
    const [x, y] = level.flower;
    at(x, y);
    ctx.fillStyle = '#4a3620'; ctx.fillRect(-1, 12, 3, Math.round(0.5 * PX) - 12);   // its post
    ctx.globalAlpha = game.taken.every(Boolean) ? 1 : 0.4;
    ctx.drawImage(art.target, -16, -16, 32, 32);
    ctx.globalAlpha = 1;
  }

  const sprite = (img: CanvasImageSource & { width: number; height: number }, x: number, y: number, a: number, cx: number, cy: number) => {
    if (img instanceof HTMLImageElement && (!img.complete || !img.naturalWidth)) return;
    at(x, y);
    ctx.rotate(a);
    ctx.drawImage(img, -cx, -cy);
  };
  // Use the same bulb positions as the visible halos. Keep them local to this
  // view so the pen, editor and other runs never share a stale street light.
  const bulbs: Point[] = [];
  const flat = flatTint(sky);
  // A distant replay still simulates. Its lights and shadow cannot reach the viewport.
  if (ghost && (Math.abs(ghost.car.chassis.x - cam.x) * PX > w / 2 + 280 ||
    Math.abs(oy + ghost.car.chassis.y * PX - h / 2) > h / 2 + 280)) ghost = undefined;
  const edges = nearby(level, car.chassis.x, 6, game.phase);
  const ghostEdges = ghost && nearby(ghost.level, ghost.car.chassis.x, 6, ghost.phase);
  const lightFor = (v: Car) => localLight(bulbs, ox + v.chassis.x * PX, oy + v.chassis.y * PX, sky.lamps);
  if (live && art.settings.gpu && art.gpu === undefined && art.maps.image.complete && art.maps.image.naturalWidth)
    art.gpu = createCarBatch(art.maps);
  const gpu = art.gpu;
  const prepareVehicle = (v: Car) => {
    const { x, y, a } = v.chassis, cos = Math.cos(a), sin = Math.sin(a);
    const part = v.turning / TURN_SHOW, turning = part > 0.25 && part <= 0.75;
    const dir = part > 0.75 ? -v.dir : v.dir;
    const side = dir === 1 ? 'right' : 'left';
    const frame = turning ? (v.dir === -1 ? 'front' : 'rear') : side;
    const src = art[frame], off = art.pack?.[frame];
    if (turning && !src.naturalWidth) return;
    const cx = off ? -off[0] : turning ? Math.round(src.naturalWidth / 2) : CENTRE_X;
    const cy = off ? -off[1] - Math.round(AXLE_Y * PX) : turning ? src.naturalHeight - Math.round((AXLE_Y + WHEEL_R) * PX) : CENTRE_Y;
    const g = v.spec.geo;
    const fx = off ? dir * g.bumpers[0][0] * PX : (dir === 1 ? 127 : 8) - cx;
    const fy = off ? (g.bumpers[2][1] + 0.05) * PX : 35 - cy;
    const tx = off ? dir * g.tail * PX : (dir === 1 ? 4 : 128) - cx;
    // Transform both sources into the current sprite's frame. Directional
    // light is Y-up, the point light uses the sprite's Y-down pixel grid.
    const [lx, ly, lz] = sky.light;
    const { k: best, dx, dy } = lightFor(v);
    const surface = v === car ? edges : ghostEdges!;
    const bulb = best > 0 ? { x: cx + dx * cos + dy * sin, y: cy - dx * sin + dy * cos, k: best } : undefined;
    const colour: Rgb = [flat[0] + best * 0.38, flat[1] + best * 0.28, flat[2] + best * 0.13];
    const lit = (img: HTMLImageElement) => img.complete && img.naturalWidth ? tint(img, colour) : img;
    const shade: Shade = {
      light: [lx * cos - ly * sin, lx * sin + ly * cos, lz],
      key: sky.key, ambient: sky.ambient, bulb, ghost: v !== car,
      lamp: !turning && sky.lamps > 0.05 ? { x: cx + fx, y: cy + fy, k: sky.lamps } : undefined,
    };
    const slot = gpu?.queue(frame, shade);
    return (atlas: HTMLCanvasElement | null) => {
      const wheels = () => {
        const half = (art.pack?.wheel ?? 24) / 2, wheel = lit(art.wheel);
        for (const wh of v.wheels) sprite(wheel, wh.x, wh.y, wh.a, half, half);
      };
      // The Fiat's wheel arches mask its tyres. The pack cars layer them on top.
      if (!turning && !off) wheels();
      if (atlas && gpu && slot !== undefined) {
        const [, , width, height] = art.maps.frames[frame];
        at(x, y); ctx.rotate(a);
        ctx.drawImage(atlas, slot * gpu.stride, 0, width, height, -cx, -cy, width, height);
      } else sprite(art.maps.shaded(frame, shade) ?? lit(src), x, y, a, cx, cy);
      if (frame === 'front' || frame === 'rear') {
        const [lamps, indicators] = art.turnLights[frame];
        const paintMask = (runs: number[], color: string) => {
          ctx.fillStyle = color;
          for (let i = 0; i < runs.length; i += 3) ctx.fillRect(runs[i] - cx, runs[i + 1] - cy, runs[i + 2], 1);
        };
        if (frame === 'front' && sky.lamps > 0.05) paintMask(lamps, '#fff5bd');
        if (frame === 'rear' && (v.braking || sky.lamps > 0.05)) paintMask(lamps, v.braking ? '#ff4b28' : '#b72223');
        if (v.signal > 0) paintMask(indicators, '#ffb619');
        return;
      }
      if (off) wheels();

      const strip = art.lights?.[side], blink = v.signal > 0 && Math.floor(v.signal * 4) % 2 === 1;
      at(x, y); ctx.rotate(a);
      if (strip?.complete && strip.naturalWidth) {
        const w = strip.naturalWidth / 3;
        [true, v.braking, blink].forEach((on, k) => {
          if (on) ctx.drawImage(strip, k * w, 0, w, strip.naturalHeight, -cx, -cy, w, strip.naturalHeight);
        });
      } else if (!off) {
        // Native-pixel lamps anchored on the Fiat's existing lens clusters.
        if (sky.lamps > 0.05) { ctx.fillStyle = '#fff5bd'; ctx.fillRect(fx - 1, fy - 2, 2, 4); }
        if (v.braking || sky.lamps > 0.05) { ctx.fillStyle = v.braking ? '#ff4b28' : '#d22026'; ctx.fillRect(tx, fy, 2, 3); }
        if (blink) { ctx.fillStyle = '#ffb619'; ctx.fillRect(fx - 1, fy + 4, 2, 2); ctx.fillRect(tx, fy - 4, 2, 3); }
      }
      if (sky.lamps <= 0.05 && !v.braking) return;
      ctx.globalCompositeOperation = 'lighter';
      if (sky.lamps > 0.05) {
        const hit = headlight(ctx, surface, v, fx, fy, dir, sky.lamps);
        lightPool(ctx, ox, oy, hit, wet ? 54 : 36, (wet ? 0.54 : 0.28) * sky.lamps);
      }
      if (v.braking) {
        const glow = ctx.createRadialGradient(tx, fy, 0, tx, fy, 16);
        glow.addColorStop(0, 'rgba(255,40,20,0.45)'); glow.addColorStop(1, 'rgba(255,40,20,0)');
        ctx.fillStyle = glow; ctx.fillRect(tx - 16, fy - 16, 32, 32);
        const tail = trace(surface, x + (tx * cos - fy * sin) / PX, y + (tx * sin + fy * cos) / PX, 0, 1.1);
        lightPool(ctx, ox, oy, tail, wet ? 34 : 21, wet ? 0.46 : 0.22, '255,38,20');
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);   // dusk and night over the world; the cars are lit on their own
  if (weather === 'fog') { ctx.fillStyle = '#a2b6c437'; ctx.fillRect(0, 0, w, h); }
  for (const [r, g, b, a] of [sky.warm, sky.dark]) if (a > 0.01) { ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
  for (const [id, gx, gy, flip, alpha] of glows) {   // lights over the night: warm windows and lamps, red and green signals
    if (alpha < 0.02) continue;
    const img = A!.glow(id), f = frameOf(id);
    if (!img || !f) continue;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, alpha);
    if (flip < 0) {
      ctx.save(); ctx.translate(Math.round(gx) + f[4], Math.round(gy) - f[5]); ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0); ctx.restore();
    } else ctx.drawImage(img, Math.round(gx) - f[4], Math.round(gy) - f[5]);
    ctx.globalAlpha = 1;
    if (id === 'street_lamp_on' || id === 'floodlight') {   // a halo round the bulb and a pool of light on the road
      const bx = gx + flip * (id === 'floodlight' ? 0 : 40), by = gy - (id === 'floodlight' ? 88 : 166), a = id === 'floodlight' ? 0.6 : 0.5;
      bulbs.push([bx, by]);
      const halo = ctx.createRadialGradient(bx, by, 0, bx, by, 40);
      halo.addColorStop(0, `rgba(255,214,120,${(a * alpha).toFixed(2)})`); halo.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = halo; ctx.fillRect(bx - 40, by - 40, 80, 80);
      const pool = ctx.createLinearGradient(0, by, 0, gy);
      pool.addColorStop(0, `rgba(255,214,120,${(0.22 * alpha).toFixed(2)})`); pool.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = pool; ctx.beginPath(); ctx.moveTo(bx - 2, by); ctx.lineTo(bx + 46, gy); ctx.lineTo(bx - 46, gy); ctx.closePath(); ctx.fill();
      const x = (bx - ox) / PX;
      const hit = trace(nearby(level, x, 1, game.phase), x, (by - oy) / PX, 0, 6);
      lightPool(ctx, ox, oy, hit, wet ? 86 : 74, (wet ? 0.54 : 0.36) * alpha);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  const shadowOf = (v: Car, alpha: number) => {
    const { k, dx, dy } = lightFor(v), r = Math.hypot(dx, dy) || 1;
    const lx = sky.light[0] * (1 - k) + dx / r * k;
    const ly = sky.light[1] * (1 - k) - dy / r * k;
    const strength = Math.min(0.38, 0.1 + (sky.key[0] + sky.key[1] + sky.key[2]) * 0.1 + 0.19 * k);
    shadow(ctx, v === car ? edges : ghostEdges!, ox, oy, v, lx, ly, strength, alpha);
  };
  if (live) art.effects.trails(view);
  if (ghost) shadowOf(ghost.car, 0.35);
  shadowOf(car, 1);
  const behind = ghost && prepareVehicle(ghost.car), player = prepareVehicle(car);
  const batch = gpu?.flush() ?? null;
  if (behind) { ctx.globalAlpha = 0.35; behind(batch); ctx.globalAlpha = 1; }
  player?.(batch);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (A) paintFront(view);   // banners, tape, verge plants and the near strips
  art.effects.weather(view, weather);
  const { roof, head } = car.spec.geo, top = Math.round(Math.min(head.y - head.r, ...roof.map(r => r[1])) * PX);   // the highest point of the body, for what is shown over the car
  if (car.spec.boost > 0) {
    if (car.boosting) {   // flame out of the back
      const flick = game.ticks % 8 < 4 ? 0 : 6;
      const [x, y] = onChassis(car, car.spec.geo.tail - 0.1, 0.22);
      at(x, y); ctx.rotate(car.chassis.a); ctx.scale(-car.dir, 1);
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(0, -5, 18 + flick, 10);
      ctx.fillStyle = '#ffd54a'; ctx.fillRect(0, -2, 10 + flick, 5);
    }
    at(car.chassis.x, car.chassis.y);   // what is left of it, over the car
    ctx.fillStyle = '#000'; ctx.fillRect(-21, top - 17, 42, 7);
    ctx.fillStyle = '#4ad2ff'; ctx.fillRect(-19, top - 15, Math.round(38 * car.charge / car.spec.boost), 3);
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
      ctx.fillStyle = '#000'; ctx.fillRect(x, top - 29, 9, 9);
      ctx.fillStyle = i < car.cages ? '#ffc531' : '#555'; ctx.fillRect(x + 2, top - 27, 5, 5);
    }
  }
  if (car.down > 0.3 && !car.crashed) {   // on its back: the seconds left
    ctx.setTransform(1, 0, 0, 1, Math.round(ox + car.chassis.x * PX), Math.round(oy + car.chassis.y * PX));
    ctx.font = '16px "Press Start 2P", monospace'; ctx.textAlign = 'center';
    const left = String(Math.ceil(ON_BACK - car.down));
    ctx.fillStyle = '#000'; ctx.fillText(left, 2, top - 35); ctx.fillStyle = '#ffc531'; ctx.fillText(left, 0, top - 37);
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
