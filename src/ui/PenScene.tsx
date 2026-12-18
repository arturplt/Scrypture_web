import { Fragment, memo, useEffect, useRef, useState } from 'react';
import type { BirdSpecies } from '../domain/birds';
import { penView, SIGN_FAR, type ScopeBird } from './penView';
import { scopeIsOn, setScope } from './PenScope';
/** a bird is at least this big to tap, in css pixels */
const MIN_TAP_CSS = 44;
import { PATH_ROWS, VALE_ROWS } from '../domain/vale';
import { groundAtlas, groundBlend, groundRegion, groundRegions, PATH_STRIPS, tileRows } from '../domain/ground';
import { greenAt, LAND_PX_PER_PW, RANGES_PX_PER_PW, REGION_PW, VALE_PX_PER_PW } from '../domain/valley';
import { VALE_REGION_COUNT } from '../domain/vale';
import { pondScale } from '../domain/ponds';
import { livingPond } from '../domain/pondPlants';
import { createValleyPainter, ROW_H, type ValleyPainter } from './penValley';
import { snap } from '../domain/snap';
import { wavePhase, windAt } from '../domain/environmentWind';
import { onReducedMotion, prefersReducedMotion } from './reducedMotion';
import { actions, useAppState } from '../data/hooks';
import { useT } from '../i18n/useT';
import { pickSpecies } from '../domain/birdCollection';
import { createPenFlybys } from './penFlybys';
import { startSkybox, type SkyState } from './penSkyGl';
import { DEFAULT_PEN, penSkyTime } from '../domain/penSettings';
import milkywayUrl from '../assets/milkyway.png';
import { DEFAULT_TREES } from '../domain/trees/design';
import { SPECIES } from '../domain/trees/species';
import { fireflyGlows, GLOWS } from './penGlow';
import { perchPoints, stemPoints, createPenTree, OAK_H, OAK_W, type PenTree } from './penTrees';
import { birdCanvasSize, createPenBird, PEN_BIRDS, type PenBird } from './penBirds';
import { artOf, WildDriver } from './penWildlife';
import { newWalker, stepWalker, type AnimalKind, type Walker } from '../domain/animals';
import { startWildPages, type WildPages } from './penWildStore';
import { createPenPlant, type PenPlant } from './penPlants';
import { DEFAULT_PLANTS, PLANT_BOX } from '../domain/flora/penPlants';
import { LIFE, LIFE_SECONDS } from '../domain/trees/life';
import { lifeHz, penCount, penFlag, wildOn, ecoOn, lodPin, wildBudgetMiB } from './penPerf';
import { birdPose, createPenEcology, ECO_POND, ECO_WIDTH } from './penEcology';
import { createGovernor } from './penQuality';
import type { LifeFrame, LifeSpec } from './penLife';
import { startPenWorker, workerSupported, type PenWorkerClient } from './penWorkerClient';
import { lodTier, lodStep, LOD, type LodTier } from './penLod';
import { PACK, type TreeCmd, type WLayer } from './penWorkerProto';
import { createPenGl, type DrawLayer, type PenGl, type PenPerf, type Sway } from './penGl';
import mountainsUrl from '../assets/mountainrange.png';
import treesUrl from '../assets/treeline.png';
import { startPenAtmosphere } from './penAtmosphere';
import { eclipseCover, moonBody, moonLit, moonPhase, nightness, sunAt, type Body } from '../domain/skybodies';
import fireflyUrl from '../assets/firefly.png';
import { penLight } from './penLight';
import tiles from '../assets/pen/tiles.json';
import meadowUrl from '../assets/pen/meadow.png';
import grass1 from '../assets/pen/grass1.png';
import grass2 from '../assets/pen/grass2.png';
import grass3 from '../assets/pen/grass3.png';
import grass4 from '../assets/pen/grass4.png';

const grassTiles = new Map([[grass1, tiles.meadow.grass1], [grass2, tiles.meadow.grass2],
  [grass3, tiles.meadow.grass3], [grass4, tiles.meadow.grass4]]);

/**
 * The scenery behind Bóbr in his pen, from the same pictures as the world view's skybox: clouds, mountains and the tree line, each a strip
 * that slides past at its own speed (far = slow), so Bóbr, standing in the middle, looks to be walking. A strip is the picture and its
 * mirror image, three times over, slid by exactly one pair: the loop has no seam, whatever the picture's edges look like.
 * The strips are moved by Bóbr's walking (`penView.pos`, set by BobrPen each frame): standing still, nothing moves. `far` is how much of the
 * ground's speed a strip keeps (the ground and the items on it are 1).
 */
// `wind`: how fast a strip drifts on its own, in pixels a second, whether he walks or not (the clouds)
type Layer = { /** how see-through it is by day (1 at night: the stars must not show through it); the page's own pictures do the same in CSS */ haze?: number; src: string; cls: string; far: number; wind: number; plain?: boolean; n?: number; d?: number; flip?: boolean; off?: number; k?: string; /** how the wind moves it (WebGL only, see penGl.ts) */ sway?: Sway; /** one generated oak, not a strip: which of the four it is, and where it stands (in pen widths along a stretch of ground OAK_SPAN long, which repeats) */ oak?: { spot: number; at: number; age: number }; /** one ambient animal (`?pen=wild`: hare, fox, frog) drawn from texture pages: which art, what kind (its speeds), and where it stands (like an oak) */ animal?: { art: string; kind: AnimalKind; at: number; /** lives at the nearest freshwater pond instead of at `at` */ pond?: boolean }; /** one bird wandering the ground: which species (an index into PEN_BIRDS), and where it stands (like an oak) */ bird?: { pick: number; at: number }; /** one still plant standing on the ground: which (an index into PEN_FLORA), and where (like an oak) */ plant?: { pick: number; at: number }; /** a canvas of Bóbr's valley (penValley.ts): its far ranges, its landscape, or one row of its things (which, 0 far .. 3 near) */ vale?: 'ranges' | 'land' | 'row' | 'pond' | 'path'; row?: number };
const SKY_LAYERS: Layer[] = [
  { src: '/assets/Clouds/pixelite-543x181-Cirrus3.png', cls: 'scene-cirrus', far: 0.01, wind: 3, sway: { kind: 2, amp: 1.7, speed: 0.22, delay: 0, cycles: 18, phase: 0.4 } },
  { src: '/assets/Clouds/pixelite-543x181-Stratocumulus2.png', cls: 'scene-strato', far: 0.025, wind: 6, sway: { kind: 2, amp: 2.1, speed: 0.26, delay: 0.3, cycles: 16, phase: 1.9 } },
  { src: '/assets/Clouds/pixelite-543x181-Cumulus1.png', cls: 'scene-clouds', far: 0.04, wind: 10, sway: { kind: 2, amp: 2.5, speed: 0.3, delay: 0.6, cycles: 14, phase: 3.1 } },
  { src: mountainsUrl, cls: 'scene-mountains', far: 0.2, wind: 0, haze: 0.9 },
];

  // the ground is a stack of grass strips in front of the tree line, far to near: `d` is how far down the ground a strip stands (0: the horizon, 1: the bottom edge), `far` how fast it slides (nearer = faster), `n` its height in source pixels, `off` how far along (in pictures) it starts, `flip` mirrored. The distant strip is used several times among the others. They tile on their own: no mirroring needed. The one at Bóbr's own speed (`sign`) carries the items and the Start Here sign.
  // fifteen strips, far to near (closest first they are 02, 03, 04, 01, 03, 01, 02, 03, 02, 01, 01, 02, 01, 01, 01); the Start Here sign stands between the last two and moves at the speed of the second from the nearest (SIGN_FAR)
/** The strips of the stack that are drawn (far to near): the path is the middle one of them. The sign's strip (13) and the last (14) stay. */
const GROUND_KEEP: number[] = [];   // (none: the grass strips are not drawn; the valley's own ground, path and rows stand on the scene)
const GRASS: Layer[] = [
    [grass1, 9, 0.000, 0.5, 0, 0.0],
    [grass1, 9, 0.042, 0.54, 1, 0.55],   // (one more distant strip, the last one behind the tree line)
    [grass1, 9, 0.083, 0.583, 1, 0.37],
    [grass1, 9, 0.167, 0.667, 0, 0.74],
    [grass2, 15, 0.208, 0.708, 0, 0.3],   // (a mid strip stuck in among the distant ones)
    [grass1, 9, 0.250, 0.75, 1, 0.11],
    [grass2, 15, 0.333, 0.833, 0, 0.48],
    [grass3, 21, 0.417, 0.917, 1, 0.85],
    [grass2, 15, 0.500, 1, 0, 0.22],
    [grass1, 9, 0.583, 1.067, 1, 0.59],
    [grass3, 21, 0.667, 1.133, 0, 0.96],
    [grass1, 9, 0.750, 1.2, 1, 0.33],
    [grass4, 26, 0.833, 1.267, 0, 0.7],
    [grass3, 21, 0.917, SIGN_FAR, 1, 0.07],   // (the second copy from the nearest: it stays behind the Start Here sign, in the 'over' scene; only the last strip is drawn over the sign)
    [grass2, 15, 1.000, 1.4, 0, 0.44],
  ].map(([src, n, d, far, flip, off], i) => ({ src: src as string, cls: `scene-grass${far === SIGN_FAR ? ' scene-signline' : ''}`, far: far as number, wind: 0, plain: true, n: n as number, d: d as number, flip: !!flip, off: off as number, k: `g${i}`, sway: { kind: 1 as const, amp: ({ 9: 1.8, 15: 2.4, 21: 3, 26: 3.6 } as Record<number, number>)[n as number] ?? 2, speed: 1.5 + (i % 3) * 0.12, delay: i * 0.05, cycles: 6, phase: i * 1.3 } }));

/** The tree line stands two strips in: in front of the two farthest grass strips (just the meadow the trees stand in), behind the rest, which cover the feet of the trees. */
const TREES: Layer = { src: treesUrl, cls: 'scene-trees', far: 0.5, wind: 0 };
/** How often the weather moves: the wind and the drifting clouds step together, 10 times a second (a pixel-art meadow moves in steps; sharing them means one redraw a step, and nothing between). */
const WEATHER_HZ = 10;
/** While a game has the pen (penView.hold) only the cheap, seen things move, half as often: the clouds and the nearest strips of grass and flowers. */
const PLAY_HZ = 5, PLAY_STRIPS = 3;
/** The weather is already under way when the page opens (the first minute of the wind is its calmest, and a meadow that starts dead still looks broken). */
const WIND_T0 = 60;
/** What the scene keeps for each layer, found once: the page's layer, its picture, where it is (stage 0 behind Bóbr, 1 in front of him, 2 the nearest strip), how far it has been scrolled and drawn, and what is passed on to the shader. */
interface Rt { /** the top of its drawing as measured (a layer that is moved after: the frog onto its pond's bank) */ baseTop?: number; /** an ambient animal: its walker, and the texture-page driver that draws it */ animal?: { w: Walker; kind: AnimalKind; art: string; driver?: WildDriver }; /** the texture-page driver of a bird (penWildlife.ts) and the art it was made for */ wild?: WildDriver; wildArt?: string; /** the page its actor last used */ wildPage?: number; /** css pixels to one art pixel when the strip is drawn at a whole scale (0: not) */ step?: number; /** a valley canvas: what it was last painted from (its left edge in its own pixels, their number a pen width, what had arrived, what was built, the light) */ vs?: { s0: number; ppw: number; ready: number; built: unknown; light?: unknown; /** the last paint had every picture it needed */ complete?: boolean }; /** an oak's or plant's share of the green regions where it stands (it shows only there) */ green?: number; /** a ground bird's last `away`, and that it is flying in from off the screen (it stays hidden until it has landed) */ plant?: PenPlant; /** the version of the plant's picture last sent to the worker */ sentPlant?: number; wasAway?: boolean; arriving?: boolean; /** when (page seconds) it next thinks of flying up to a branch */ nextPerch?: number; /** the oak's design last sent to the worker, and the version of the bird's picture last sent (and whether one is on its way) */ sentDesign?: unknown; sentBird?: number; sending?: boolean; tree?: PenTree; /** its level of detail (penLod.ts) and the one it was last painted at */ lod?: LodTier; paintedLod?: LodTier; /** the wind step (and state) the oak was last painted for: it is painted again only when one changes */ paintedStep?: number; paintedWind?: boolean; paintedStill?: boolean; bird?: PenBird; /** (a bird looked at through the binoculars does not count again until then, in seconds of the scene's clock) */ lookedUntil?: number; i: number; L: Layer; el: HTMLElement; track: HTMLElement; img: HTMLImageElement | HTMLCanvasElement; period: number; base: number; stage: 0 | 1 | 2; x: number; placed: number; tick: number; drawnScroll: number; drawnTick: number; draw: DrawLayer }
const BEHIND_TREES = 2;   // (the two farthest strips)
/** The oaks stand in the back of the meadow, each just behind the grass strips that follow it, at that strip's depth and speed; `size` is its pixel as a share of the grass's (nearer is bigger). */
const OAK_SPAN = 3;
/** where in its life each oak is when the pen opens (seconds): apart, so they do not grow in step; the first ones in sight are nearly grown */
const OAK_AGES = [34, 4, 49, 19];
const OAKS: [after: number, at: number, size: number][] = [[2, 0.15, 0.34], [2, 1.75, 0.34], [4, 1.05, 0.44], [6, 2.4, 0.52]];
/** Birds stand on the strips like the oaks do, nearer ones bigger: [after which strip, where along the ground (pen widths), size]. Which species is drawn by chance each time the pen opens. */
const BIRD_SLOTS: [stand: number, at: number, size: number][] = [[3, 0.4, 0.3], [5, 1.4, 0.35], [6, 2.2, 0.4], [8, 0.8, 0.45], [9, 1.9, 0.5], [10, 2.7, 0.55], [11, 0.2, 0.6]];
/** a bird stands on the ground of its strip, but is drawn this many strips nearer: the grass in front of its strip would hide a small bird (it is the bird's own height, not the oak's) */
const BIRD_OVER = 2;
const BIRD_PICKS = (() => { const left = PEN_BIRDS.map((_, i) => i); return BIRD_SLOTS.map(() => left.splice(Math.floor(Math.random() * left.length), 1)[0]); })();
/** `?pen=wild` also puts a hare, a fox and a frog on the ground, from compiled texture pages (they only wander: no catch, no book). [after which strip, where along the ground, size, art, kind]; drawn BIRD_OVER strips nearer, like the birds. */
const ANIMAL_CANVAS: [number, number] = [190, 36];
const ANIMAL_SLOTS: [stand: number, at: number, size: number, art: string, kind: AnimalKind][] = ecoOn
  // `?pen=eco`: more slots than the lone three, for the animals of the closed ecosystem to take (a slot with no animal is empty)
  ? [[4, 1.1, 0.7, 'ACT-M03-10', 'hare'], [6, 0.3, 0.74, 'ACT-M03-10', 'hare'], [9, 2.2, 0.78, 'ACT-M03-10', 'hare'], [7, 2.0, 0.8, 'ACT-M02-04', 'fox'], [12, 0.6, 0.9, 'ACT-A01-01', 'frog'], [12, 0.6, 0.9, 'ACT-A01-01', 'frog']]
  : wildOn ? [[4, 1.1, 0.7, 'ACT-M03-10', 'hare'], [7, 2.0, 0.8, 'ACT-M02-04', 'fox'], [12, 0.6, 0.9, 'ACT-A01-01', 'frog']] : [];
/** the closed ecosystem the ambient animals live in (`?pen=eco`; domain/foodweb); `window.__penEco` is its readout */
const eco = ecoOn ? createPenEcology() : undefined;
if (eco && typeof window !== 'undefined') (window as { __penEco?: unknown }).__penEco = eco;
/** the world position (pen widths) of the nearest freshwater pond: ponds stand in the middle of each region */
const regionOfPond = (pw: number) => (((Math.round(pw / REGION_PW - 0.5)) % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT;
function nearestLivingPond(pos: number): number {
  const t0 = Math.floor(pos / REGION_PW);
  let best = (t0 + 0.5) * REGION_PW, bd = Infinity;
  for (let t = t0 - 2; t <= t0 + 3; t++) { const pw = (t + 0.5) * REGION_PW; if (!livingPond(((t % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT)) continue; const d = Math.abs(pw - pos); if (d < bd) { bd = d; best = pw; } }
  return best;
}
/** the valley's pond layer: its strip depth, and what the frog is raised by to stand on the near bank: a strip moves by about its own height (the pond picture's) for 1 of `d`, and the bank is 60 of the pond's 80 rows down, so 20/80 up from its bottom (measured: the pond layer was 77 px high, the frog's 93 px up for 1.2) */
/** a pond's canvas is this many picture rows high (its picture is 80; the widest region's pond is drawn 1.25 times as large) */
const POND_CANVAS_ROWS = 100;
const POND_D = 0.57, POND_FAR = GRASS[7].far, BANK_UP = 20;   // (the frog stands on the same bottom as the pond, BANK_UP picture rows up: the near bank is 60 of the pond's 80 rows down)
const ANIMAL_LAYERS: Layer[] = ANIMAL_SLOTS.map(([after, at, size, art, kind], k): Layer => kind === 'frog'
  ? { src: '', cls: 'scene-grass scene-oak scene-bird', far: POND_FAR, wind: 0, plain: true, n: ANIMAL_CANVAS[1] * size, d: POND_D, k: `animal${k}`, animal: { art, kind, at, pond: true } }
  : { src: '', cls: 'scene-grass scene-oak scene-bird', far: GRASS[after].far, wind: 0, plain: true, n: ANIMAL_CANVAS[1] * size, d: GRASS[after].d, k: `animal${k}`, animal: { art, kind, at } });
const BIRD_LAYERS: Layer[] = BIRD_SLOTS.map(([after, at, size], k): Layer => ({ src: '', cls: 'scene-grass scene-oak scene-bird', far: GRASS[after].far, wind: 0, plain: true, n: birdCanvasSize(PEN_BIRDS[BIRD_PICKS[k]])[1] * size, d: GRASS[after].d, k: `bird${k}`, bird: { pick: BIRD_PICKS[k], at } }));
/** a steady scatter of numbers 0..1 by index (also the pollen and leaves below) */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
/** The wild plants are scattered over the ground, one of each kind, nearer ones bigger: a different strip and place for each, spread by a fixed pattern (they stay where they are). Like the birds they are drawn a few strips nearer than they stand, so the grass in front does not bury them. */
const PLANT_OVER = 2;
const PLANT_SLOTS = DEFAULT_PLANTS.map((_, k) => { const stand = 3 + ((k * 5 + 2) % 10); return { stand, at: (k * 0.1875 + rnd(k, 31) * 0.1) % OAK_SPAN, size: 0.26 + 0.026 * stand }; });
const PLANT_LAYERS: Layer[] = PLANT_SLOTS.map(({ stand, at, size }, k): Layer => ({ src: '', cls: 'scene-grass scene-oak scene-plant', far: GRASS[stand].far, wind: 0, plain: true, n: PLANT_BOX[1] * size, d: GRASS[stand].d, k: `plant${k}`, plant: { pick: k, at } }));
const MEADOW: Layer[] = GRASS.flatMap((g, i) => [g, ...PLANT_SLOTS.flatMap((p, k) => (p.stand + PLANT_OVER === i ? [PLANT_LAYERS[k]] : [])), ...BIRD_SLOTS.flatMap((b, k) => (b[0] + BIRD_OVER === i ? [BIRD_LAYERS[k]] : [])), ...ANIMAL_SLOTS.flatMap((b, k) => (b[0] + BIRD_OVER === i ? [ANIMAL_LAYERS[k]] : [])), ...OAKS.map((o, spot) => [...o, spot] as const).filter(o => o[0] === i).map(([, at, size, spot]): Layer => ({ src: '', cls: 'scene-grass scene-oak', far: g.far, wind: 0, plain: true, n: OAK_H * size, d: g.d, k: `oak${spot}`, oak: { spot, at, age: OAK_AGES[spot] } }))]);
const BEFORE = MEADOW.indexOf(GRASS[BEHIND_TREES]);
const CLASSIC_LAYERS: Layer[] = [...SKY_LAYERS, ...MEADOW.slice(0, BEFORE), TREES, ...MEADOW.slice(BEFORE)];
/** The valley's rows of things (its flora, and what has been built) stand on these strips, drawn ROW_OVER strips nearer (like the plants, so the grass in front does not bury them), each its pixel this big (nearer is bigger). */
const ROW_STANDS = [2, 5, 8, 11], ROW_OVER = 2, ROW_SIZES = [0.34, 0.42, 0.5, 0.58];
const ROW_LAYERS: Layer[] = ROW_STANDS.map((stand, k): Layer => ({ src: '', cls: 'scene-grass scene-oak scene-row', far: GRASS[stand].far, wind: 0, plain: true, n: ROW_H * ROW_SIZES[k], d: GRASS[stand].d, k: `row${k}`, vale: 'row', row: k }));
/** Bóbr's valley (domain/valley.ts): its ranges take the mountains' place, its landscape the tree line's, and its rows stand in the meadow; the rest is the pen's own. */
const POND_LAYER: Layer = { src: '', cls: 'scene-grass scene-oak scene-pond', far: POND_FAR, wind: 0, plain: true, n: 37, d: POND_D, k: 'pond', vale: 'pond' };
/** the ground and its path (the Valley Viewer's): in front of the landscape, behind everything that stands on it */
const VALLEY_LAYERS: Layer[] = (() => {
  const mountains = SKY_LAYERS[SKY_LAYERS.length - 1];
  return CLASSIC_LAYERS.flatMap(l => {
    if (l === mountains) return [{ ...l, src: '', cls: 'scene-vale-ranges', vale: 'ranges' as const }];
    if (l === TREES) return [{ ...l, src: '', cls: 'scene-vale-land', vale: 'land' as const }];
    const at = GRASS.indexOf(l);
    return at >= 0 ? [l, ...(at === 10 ? [POND_LAYER] : []), ...ROW_LAYERS.filter((_, k) => ROW_STANDS[k] + ROW_OVER === at)] : [l];
  });
})();
/** how much wider than the scene a valley canvas is: it is painted again only when the scene has slid past this margin */
const VALE_SPAN = 2;

/** Things that float about: pollen rises and wanders, leaves tumble down. Laid out once; each moves by its own CSS animation. */
const mkPollen = (n: number) => Array.from({ length: n }, (_, i) => ({ left: rnd(i, 1) * 100, bottom: rnd(i, 2) * 40, dur: 9 + rnd(i, 3) * 8, delay: -rnd(i, 4) * 17, sway: 10 + rnd(i, 5) * 22, size: 6 + rnd(i, 11) * 5 }));
const POLLEN = mkPollen(14);   // (the page's own pictures, for a browser without WebGL: few; the shader draws more, see LIFE_COUNTS)
const mkLeaves = (n: number) => Array.from({ length: n }, (_, i) => ({ left: rnd(i, 6) * 100, dur: 11 + rnd(i, 7) * 9, delay: -rnd(i, 8) * 20, sway: 20 + rnd(i, 9) * 40, src: i % 3 === 2 ? 'leaf_maple' : 'leaf', size: 10 + rnd(i, 10) * 6 }));
const LEAVES = mkLeaves(7);
/** How many the shader draws (it makes a thousand as cheap as ten; `?life=N` scales them to test). */
const LIFE_SCALE = Math.max(0.1, Math.min(20, Number(new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('life')) || 1));
const LIFE_COUNTS = { pollen: Math.round(36 * LIFE_SCALE), leaves: Math.round(12 * LIFE_SCALE), insects: Math.round(18 * LIFE_SCALE) };

/** the moon's disc, 16 pixels across, lit as the phase says (right side while it grows, left while it shrinks; the rest a faint earthshine) */
function drawMoon(c: HTMLCanvasElement, phase: number, dark = false) {
  const g = c.getContext('2d'); if (!g) return;
  const N = 16, cos = Math.cos(2 * Math.PI * phase), waxing = phase < 0.5;
  g.clearRect(0, 0, N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (x + 0.5 - N / 2) / (N / 2), ny = (y + 0.5 - N / 2) / (N / 2), r2 = nx * nx + ny * ny;
    if (r2 > 1) continue;
    const w = Math.sqrt(1 - ny * ny), lit = waxing ? nx > cos * w : nx < -cos * w;
    // a few craters, so the lit face is not flat
    const crater = (nx + 0.3) ** 2 + (ny - 0.25) ** 2 < 0.06 || (nx - 0.35) ** 2 + (ny + 0.3) ** 2 < 0.03 || (nx - 0.1) ** 2 + (ny - 0.45) ** 2 < 0.02;
    g.fillStyle = dark ? '#06060c' : lit ? (crater ? '#c9c7b4' : '#f1efdc') : 'rgba(60,70,110,0.55)';   // (dark: in an eclipse he is a solid black disc)
    g.fillRect(x, y, 1, 1);
  }
}
function drawSun(c: HTMLCanvasElement) {
  const g = c.getContext('2d'); if (!g) return;
  const N = 16;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2);
    if (r > 1) continue;
    g.fillStyle = r < 0.55 ? '#fff6b8' : r < 0.8 ? '#ffd84a' : '#ffa62b';
    g.fillRect(x, y, 1, 1);
  }
}

/** Fireflies: at night they drift over the lower half of the pen, each lighting up what is near it (a soft additive glow that pulses). Laid out once; each moves by its own CSS animation. */
/** the fireflies live in the pen's endless world, like the sticks and the sign: `wx` is where one hangs (in pen widths, wrapping every FLY_SPAN), and it slides past as Bóbr walks, nearer ones faster */
const FLY_SPAN = 1.6;
const FLIES: { z: number; wx: number; top: number; dx: number; dy: number; dur: number; delay: number; pulse: number; pdelay: number }[] = Array.from({ length: 14 }, (_, i) => { const z = rnd(i, 29); return { z, wx: rnd(i, 21) * FLY_SPAN, top: 38 + z * 34 + rnd(i, 30) * 4, dx: (rnd(i, 23) - 0.5) * 24 * (0.5 + z), dy: (rnd(i, 24) - 0.5) * 12 * (0.5 + z), dur: 9 + rnd(i, 25) * 9 + (1 - z) * 6, delay: -rnd(i, 26) * 18, pulse: 1.6 + rnd(i, 27) * 2.2, pdelay: -rnd(i, 28) * 4 }; }).sort((a, b) => a.z - b.z);   // z: how near (0 far and small and dim, low in the picture; 1 near, big, bright and quick)

/** Fireflies that gather round the things lying in the pen (the items he can pick up): a few round each, by night, gone with the item. Laid out once; `rig`: which of the pool, `dx`: where they hang beside the item (pen widths), `up`: how far above its foot (percent of the pen's height). */
const ITEM_FLY_COUNT = 9, FLIES_PER_ITEM = 3;
const ITEM_FLIES = Array.from({ length: ITEM_FLY_COUNT }, (_, i) => ({ dx: (rnd(i, 41) - 0.5) * 0.16, up: 3 + rnd(i, 42) * 9, z: 0.55 + rnd(i, 43) * 0.4, ddx: (rnd(i, 44) - 0.5) * 10, ddy: (rnd(i, 45) - 0.5) * 7, dur: 7 + rnd(i, 46) * 6, delay: -rnd(i, 47) * 14, pulse: 1.6 + rnd(i, 48) * 2.2, pdelay: -rnd(i, 49) * 4 }));

/** Fireflies that keep the Start Here sign company: a few hang about it by night and go with it as the ground slides (`off`: where, in pen widths from the sign; `top`: how high, percent of the pen's height). They are there only while the sign is. */
const SIGN_FLIES = Array.from({ length: 5 }, (_, i) => { const z = 0.65 + rnd(i, 31) * 0.3; return { z, off: (rnd(i, 32) - 0.5) * 0.24, top: 70 + rnd(i, 33) * 22, dx: (rnd(i, 34) - 0.5) * 14, dy: (rnd(i, 35) - 0.5) * 8, dur: 8 + rnd(i, 36) * 6, delay: -rnd(i, 37) * 14, pulse: 1.6 + rnd(i, 38) * 2.2, pdelay: -rnd(i, 39) * 4 }; });

/** The pollen, the leaves the roaming fireflies, and the ones that keep the sign and the items company (slots: the sign's first, then the items') are drawn by one shader pass (penLife.ts), from the same numbers the page's animated pictures use (which stay for a browser without WebGL). */
/** Butterflies (moths at night) and bees wandering the meadow: more of them nearer the front; each its own colour, pace and wing beat. */
const INSECTS: LifeSpec['insects'] = Array.from({ length: LIFE_COUNTS.insects }, (_, i) => { const z = rnd(i, 61); return { kind: (i % 3 === 2 ? 7 : 6) as 6 | 7, wx: rnd(i, 62) * FLY_SPAN * 1.7, top: 0.5 + z * 0.28 + rnd(i, 63) * 0.06, z, hue: rnd(i, 64), speed: 0.7 + rnd(i, 65) * 0.8, phase: rnd(i, 66) * 40, flap: 3.5 + rnd(i, 67) * 2.5 }; });
const LIFE_SPEC: LifeSpec = {
  insects: INSECTS,
  anchored: [
    ...SIGN_FLIES.map((f, k) => ({ slot: k, dur: f.dur, delay: f.delay, pulse: f.pulse, z: f.z, dx: f.dx, dy: f.dy })),
    ...ITEM_FLIES.map((f, k) => ({ slot: SIGN_FLIES.length + k, dur: f.dur, delay: f.delay, pulse: f.pulse, z: f.z, dx: f.ddx, dy: f.ddy })),
  ],
  pollen: [], leaves: [],   // (the pollen and the leaves now come off the trees: see `trees`)
  trees: OAKS.length, treePollen: Math.max(1, Math.round(9 * LIFE_SCALE)), treeLeaves: Math.max(1, Math.round(8 * LIFE_SCALE)),
  flies: FLIES.map(f => ({ wx: f.wx, top: f.top / 100, dur: f.dur, delay: f.delay, pulse: f.pulse, z: f.z, dx: f.dx, dy: f.dy })),
  pollenUrl: '/assets/items/pollen.png', leafUrl: '/assets/items/leaf.png', mapleUrl: '/assets/items/leaf_maple.png', lepidopteraUrl: '/assets/lepidoptera/lepidoptera.png', fireflyUrl, flySpan: FLY_SPAN,
};


/** The sun's glow: a small fragment shader (a hot core, a corona and slowly turning rays, orange when the sun is low). Returns a stop function; with no WebGL the CSS glow around the sun is all there is. It draws only while the sun is up and the pen is on screen; with reduced motion it is one still picture, drawn again only when the sun has moved. */
function startSunGlow(canvas: HTMLCanvasElement, state: { on: boolean; up: number; visible: boolean; still: boolean; corona: number }): () => void {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return () => {};
  const made: { vs: WebGLShader | null; fs: WebGLShader | null; prog: WebGLProgram | null; buf: WebGLBuffer | null } = { vs: null, fs: null, prog: null, buf: null };
  const cleanup = () => { if (made.buf) gl.deleteBuffer(made.buf); if (made.prog) gl.deleteProgram(made.prog); if (made.vs) gl.deleteShader(made.vs); if (made.fs) gl.deleteShader(made.fs); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  const sh = (type: number, src: string) => { const o = gl.createShader(type); if (!o) return null; gl.shaderSource(o, src); gl.compileShader(o); if (gl.getShaderParameter(o, gl.COMPILE_STATUS)) return o; console.warn(`[pen] sun glow shader did not compile: ${gl.getShaderInfoLog(o)}`); gl.deleteShader(o); return null; };
  made.vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }');
  made.fs = sh(gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 v; uniform float uT; uniform float uWarm; uniform float uCor;
    void main(){
      float r = length(v), a = atan(v.y, v.x);
      float core = exp(-r * 2.8) * 0.8 + exp(-r * 9.) * 0.6;
      float rays = pow(clamp(sin(a * 9. + uT * 0.25) * 0.5 + 0.5 + sin(a * 15. - uT * 0.17) * 0.3, 0., 1.), 2.) * exp(-r * 3.2) * 0.4;
      float flick = 0.92 + 0.08 * sin(uT * 1.9) + 0.04 * sin(uT * 3.7 + a * 3.);
      float i = (core * 0.9 + rays) * flick * (1.0 - smoothstep(0.55, 1.0, r));
      vec3 col = mix(vec3(1., 0.88, 0.45), vec3(1., 0.42, 0.12), uWarm);
      i *= 1. - 0.75 * uCor;
      // an eclipse: the corona, a white ring with streamers round the sun's disc (radius 0.2 of the canvas)
      float rr = max(r - 0.19, 0.);
      float stream = pow(clamp(sin(a * 11. + uT * 0.2) * 0.5 + 0.5 + sin(a * 23. - uT * 0.13) * 0.25, 0., 1.), 3.);
      float cor = uCor * (exp(-rr * 14.) * 2.8 + exp(-rr * 6.) * 1.1 + stream * exp(-rr * 5.5) * 1.5) * (1.0 - smoothstep(0.6, 1.0, r));
      gl_FragColor = vec4(col * i + vec3(0.92, 0.95, 1.) * cor, 0.);   // (alpha 0 with colour: added to what is behind, as screen nearly does, with no blend mode for the browser to do)
    }`);
  made.prog = gl.createProgram();
  if (!made.vs || !made.fs || !made.prog) { cleanup(); return () => {}; }
  gl.attachShader(made.prog, made.vs); gl.attachShader(made.prog, made.fs); gl.linkProgram(made.prog);
  if (!gl.getProgramParameter(made.prog, gl.LINK_STATUS)) { console.warn(`[pen] sun glow program did not link: ${gl.getProgramInfoLog(made.prog)}`); cleanup(); return () => {}; }
  gl.deleteShader(made.vs); gl.deleteShader(made.fs); made.vs = made.fs = null;
  gl.useProgram(made.prog);
  made.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, made.buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(made.prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(made.prog, 'uT'), uWarm = gl.getUniformLocation(made.prog, 'uWarm'), uCor = gl.getUniformLocation(made.prog, 'uCor');
  gl.viewport(0, 0, canvas.width, canvas.height);
  let raf = 0, last = 0, still = '';
  const t0 = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!state.on || !state.visible || now - last < 80) return;   // (only while the sun is up and the pen is seen, about 12 frames a second: the rays turn slowly)
    if (penView.hold && last) return;   // (a game has the pen: the glow stays as it was)
    const k = Math.max(0, Math.min(1, (state.up - 0.05) / 0.45));
    if (state.still) { const key = `${state.up.toFixed(3)} ${state.corona.toFixed(2)}`; if (key === still) return; still = key; } else still = '';   // (reduced motion: one still picture)
    last = now;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uT, state.still ? 0 : (now - t0) / 1000); gl.uniform1f(uWarm, 1 - k * k * (3 - 2 * k)); gl.uniform1f(uCor, state.corona);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); cleanup(); };
}

/** `intro`: the onboarding's sky: a whole day in 60 s from 00:00, a new moon, so it is always an eclipse day: the eclipse is at noon, every time */
/** The pen's scenery: Bóbr's valley, or (`intro`) the pen's own hills. A change of the buildings setting builds it again from scratch: the scene sets everything up once. */
export const PenScene = memo(function PenScene({ intro = false, onReady }: { intro?: boolean; /** (the onboarding) everything is loaded and drawn: the sky, the pictures, the plants and birds, the worker; called once */ onReady?: () => void } = {}) {
  const buildings = useAppState(st => st.settings.pen?.valeBuildings ?? true);
  return <PenSceneOf key={`${intro}-${buildings}`} intro={intro} valley={!intro} buildings={buildings} onReady={onReady} />;
});

function PenSceneOf({ intro, valley, buildings, onReady }: { intro: boolean; valley: boolean; buildings: boolean; onReady?: () => void }) {
  const readyRef = useRef(onReady); readyRef.current = onReady;
  const skyReady = useRef(!intro);   // (the skybox has drawn its first picture, or cannot)
  const LAYERS = valley ? VALLEY_LAYERS : CLASSIC_LAYERS;
  const built = useAppState(st => st.valley.placed), builtRef = useRef(built); builtRef.current = built;   // (what has been built in the valley: the rows are painted again when it changes)
  // what the player chose for the pen (Settings > Bóbr's pen), and whether motion is reduced (the phone's setting, or the app's own)
  penCount.renders++;   // (measuring: ?perf shows how often the scene renders)
  const pen = useAppState(st => st.settings.pen) ?? DEFAULT_PEN, appReduce = useAppState(st => !!st.settings.reduceMotion);
  const penRef = useRef(pen); penRef.current = pen;
  const reduceApp = useRef(appReduce); reduceApp.current = appReduce;
  const reduceOs = useRef(prefersReducedMotion());
  const isStill = () => reduceOs.current || reduceApp.current;
  const bump = useRef<() => void>(() => {});   // (the scene redraws everything: a setting changed)
  const caught = useAppState(st => st.birds);
  const birdsRef = useRef(caught ?? {}); birdsRef.current = caught ?? birdsRef.current;   // (the birds caught so far: the ones not caught yet come more often)
  const t = useT(), tRef = useRef(t); tRef.current = t;
  const flyCv = useRef<HTMLCanvasElement>(null), flyFront = useRef<HTMLCanvasElement>(null);
  const nightRef = useRef(0);
  const atmoCv = useRef<HTMLCanvasElement>(null), precipCv = useRef<HTMLCanvasElement>(null), [atmoOn, setAtmoOn] = useState(() => !penFlag('oldclouds'));   // (the sky's clouds from the shared atmosphere, src/atmosphere; `?pen=oldclouds`, or any failure, brings the old cloud strips back)
  const skyCv = useRef<HTMLCanvasElement>(null), skyState = useRef<SkyState>({ x: 0.5, up: 0.5, night: 0 }), [boxFailed, setBoxFailed] = useState(false);   // (the onboarding's sky: Paperplane's skybox shader, penSkyGl.ts)
  useEffect(() => (intro && skyCv.current ? startSkybox(skyCv.current, milkywayUrl, () => skyState.current, () => { skyReady.current = true; setBoxFailed(true); }, () => { skyReady.current = true; }) : undefined), [intro]);
  const sunRef = useRef<{ x: number; up: number; day: number } | null>(null);   // (where the sun is: the one bird of the day crosses the pen with it)   // (how dark it is, 0..1: set with the sky)
  const glow = useRef<HTMLCanvasElement>(null), sunState = useRef({ on: false, up: 1, visible: true, still: isStill(), corona: 0 }), sun = useRef<HTMLCanvasElement>(null), moon = useRef<HTMLCanvasElement>(null);
  useEffect(() => {   // the real sun and moon: placed by the local clock, re-placed every 15 s (they move too slowly to see)
    if (sun.current) drawSun(sun.current);
    let lastPhase = -1, wasDark = false;
    const forceEclipse = new URLSearchParams(location.search).has('eclipse');   // (testing: `?eclipse` makes today an eclipse day; with `?sky=10` the day runs by in ten seconds)
    const place = (el: HTMLElement | null, b: Body) => {
      if (!el) return;
      el.style.display = b.up < -0.02 ? 'none' : '';
      el.style.left = `${b.x * 100}%`;
      el.style.bottom = `${8 + Math.max(0, b.up) * 72}%`;
    };
    const update = () => {
      const now = clock(), ph = intro ? 0 : moonPhase(now), sb = sunAt(now), mb = moonBody(now, forceEclipse || intro), ec = eclipseCover(sb, mb);
      place(sun.current, sb); place(glow.current, sb); place(moon.current, mb);
      sunState.current.on = sb.up > -0.02; sunState.current.up = sb.up; sunState.current.corona = Math.max(ec.total, Math.min(1, ec.cover * 1.2) * 0.6);
      const dark = ec.cover > 0.02;   // (an eclipse: the moon is a black disc over the sun, and with it the light dims; at totality it is dusk, with fireflies, and the sun's glow stands round the disc as the corona)
      if (moon.current && (Math.abs(ph - lastPhase) > 0.002 || dark !== wasDark)) { lastPhase = ph; wasDark = dark; drawMoon(moon.current, ph, dark); moon.current.classList.toggle('eclipsing', dark); }
      const host = sun.current?.closest('.scene')?.parentElement, n = Math.max(nightness(sb), 0.62 * ec.total);
      sunRef.current = { x: sb.x, up: sb.up, day: now.getFullYear() * 400 + now.getMonth() * 32 + now.getDate() };
      const light = penLight(sb, mb, moonLit(ph), n);
      if (light.some((v, i) => v !== penView.light[i])) penView.light = light;
      skyState.current = { x: sb.x, up: sb.up, night: n };
      nightRef.current = n;   // night darkens the scenery (all its layers, the nearest grass too) and Bóbr, not the icons and speech bubbles over the pen
      if (host) { host.style.setProperty('--night', n.toFixed(3)); if (n > 0.005) host.dataset.night = ''; else delete host.dataset.night; if (n > 0.3) host.dataset.dark = ''; else delete host.dataset.dark; }
    };
    // the sky's clock is a setting: the real time, a set time of day, or a fast day. Testing: `?sky=10` plays whole days, one every 10 seconds (the moon goes through its phases too), starting from now
    const test = Number(new URLSearchParams(location.search).get('sky')) || 0, t0 = Date.now();
    const midnight = new Date(t0).setHours(0, 0, 0, 0);
    const clock = () => (intro ? new Date(midnight + (((Date.now() - t0) / 60000) % 1) * 86400000) : test > 0 ? new Date(t0 + ((Date.now() - t0) / (test * 1000)) * 86400000) : penSkyTime(penRef.current, Date.now(), t0));
    update();
    const stopGlow = glow.current ? startSunGlow(glow.current, sunState.current) : () => {};
    const id = setInterval(update, test > 0 || intro || pen.clock === 'fast' ? 100 : pen.clock === 'fixed' ? 60000 : 15000);
    return () => { clearInterval(id); stopGlow(); };
  }, [pen.clock, pen.minutes, intro]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // the sky's clouds, rain and snow: the shared atmosphere (src/atmosphere), drawn on two canvases of the page
    const clouds = atmoCv.current, precip = precipCv.current;
    if (!atmoOn || !clouds || !precip) return;
    const t0 = Date.now(), test = Number(new URLSearchParams(location.search).get('sky')) || 0;
    const clock = () => (intro ? new Date() : test > 0 ? new Date(t0 + ((Date.now() - t0) / (test * 1000)) * 86400000) : penSkyTime(penRef.current, Date.now(), t0));
    return startPenAtmosphere({ clouds, precip, clock, pos: () => penView.pos, width: () => penView.width, still: isStill, hold: () => penView.hold, night: () => nightRef.current, ground: () => (penView.ground > 0 ? penView.ground : 0.69) }, () => setAtmoOn(false));
  }, [atmoOn, intro]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // reduced motion: the phone's setting (watched while the page is open) or the app's own
    sunState.current.still = isStill(); bump.current();
    return onReducedMotion(r => { reduceOs.current = r; sunState.current.still = isStill(); bump.current(); });
  }, [appReduce]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { bump.current(); }, [pen.wind, pen.particles, pen.fireflies]);
  const root = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // `apply` places every strip, the fireflies and the layer order from penView, once a frame. BobrPen calls it right after it has moved Bóbr (see penView.apply), so the ground and the sign are always from the same position; with no BobrPen (the onboarding) this scene runs its own loop.
    // Everything is found and measured once (and again only when something changes size): no queries, no layout reads and no new objects in an ordinary frame.
    // The pictures are drawn by a shader per container (penGl.ts) when WebGL works, so the grass and clouds can sway; the layers in the page then only give the geometry, and nothing in the page moves.
    const rootEl = root.current, hosts: (HTMLElement | null)[] = [root.current, over.current, top.current];
    if (!rootEl || !hosts[1] || !hosts[2]) return;
    const fx = rootEl.querySelector(':scope > .scene-fx');
    const flyRigs = Array.from(rootEl.parentElement?.querySelectorAll<HTMLElement>(':scope > .ff-rig:not([data-item]):not([data-signfly])') ?? []);
    const signRigs = Array.from(rootEl.parentElement?.querySelectorAll<HTMLElement>(':scope > .ff-rig[data-signfly]') ?? []);
    const itemRigs = Array.from(rootEl.parentElement?.querySelectorAll<HTMLElement>(':scope > .ff-rig[data-item]') ?? []);
    let flyPos = NaN, flySignX = NaN;
    const t0 = performance.now();
    const ratio = () => (typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1);
    /** device pixels to a pond picture pixel: one screen (CSS) pixel to a picture pixel, whatever the screen's size */
    const pondUnit = () => Math.max(1, Math.round(ratio()));

    // ---- the layers, once
    const meadow = new Image();
    const rt: Rt[] = [];
    const painter: ValleyPainter | null = valley ? createValleyPainter(() => {}) : null;   // (the valley's pictures: a canvas is painted again once more of them are in)
    hosts.forEach((h, k) => h?.querySelectorAll<HTMLElement>(':scope > .scene-layer').forEach(el => {   // (all three scenes: a strip may already have been moved, if this runs again)
      const i = +el.dataset.i!, L = LAYERS[i], track = el.firstElementChild as HTMLElement | null, img = el.querySelector<HTMLImageElement | HTMLCanvasElement>('img, canvas');
      if (!L || !track || !img) return;
      rt[i] = { i, L, el, track, img, period: 0, base: 0, stage: k as 0 | 1 | 2, x: 0, placed: NaN, tick: -1, drawnScroll: NaN, drawnTick: NaN, draw: { img, top: 0, height: 0, scroll: 0, mirror: !L.plain, flip: !!L.flip, opacity: 1, sway: L.sway, push: 0, turb: 0, wave: 0, wave2: 0 } };
      const tile = L.plant ? undefined : grassTiles.get(L.src);
      if (tile) rt[i].draw.atlas = { img: meadow, tile };
      if (L.bird) { const base = PEN_BIRDS[L.bird.pick], b = pickSpecies(birdsRef.current, Math.random, rt.flatMap(o => (o?.bird ? [o.bird.species().id] : [])), PEN_BIRDS.filter(x => x.frame === base.frame)), [bw, bh] = birdCanvasSize(b); (img as HTMLCanvasElement).width = bw; (img as HTMLCanvasElement).height = bh; rt[i].bird = createPenBird(img as HTMLCanvasElement, b, Math.random); rt[i].draw.sprite = { x: 0, w: 0, version: 0 }; }
      if (L.animal) { (img as HTMLCanvasElement).width = ANIMAL_CANVAS[0]; (img as HTMLCanvasElement).height = ANIMAL_CANVAS[1]; rt[i].animal = { w: newWalker(ANIMAL_CANVAS[0] * (0.3 + Math.random() * 0.4), Math.random), kind: L.animal.kind, art: L.animal.art }; rt[i].draw.sprite = { x: 0, w: 0, version: 0 }; }
      if (L.plant) { rt[i].plant = createPenPlant(img as HTMLCanvasElement, (penRef.current.plants ?? DEFAULT_PLANTS)[L.plant.pick], PLANT_BOX); rt[i].draw.sprite = { x: 0, w: 0, version: 0 }; }
      if (L.oak) { rt[i].tree = createPenTree(img as HTMLCanvasElement, (penRef.current.trees ?? DEFAULT_TREES)[L.oak.spot]); rt[i].draw.sprite = { x: 0, w: 0, version: 0 }; }
      if (L.vale) { const cv = img as HTMLCanvasElement; cv.height = L.vale === 'row' ? ROW_H : L.vale === 'path' ? PATH_ROWS : VALE_ROWS; cv.width = 1; rt[i].draw.sprite = { x: 0, w: 0, version: 0 }; rt[i].draw.mirror = false; }
    }));
    const all = rt.filter(Boolean);   // (ascending)
    const lastI = LAYERS.length - 1;
    const stageLists: DrawLayer[][] = [[], [], []];
    const stageDirty = [true, true, true];
    // postMessage clones the arrays synchronously. Keep the backing buffers between frames.
    const packed: Float64Array[] = [];
    const stages: (Float64Array | null)[] = [null, null, null];
    let drawnLight = penView.light;
    // The page's fallback pictures use the colour half. WebGL shares one texture for all 29 layers.
    meadow.onload = () => stageDirty.fill(true);
    meadow.src = valley ? groundAtlas : meadowUrl;
    let sceneW = 0, sceneH = 0, dirty = true, measured = false, membership = true, glOn = false, windWas = true, seen = true, inView = true;

    // ---- WebGL: one canvas per container, or the page's own pictures
    const gls: (PenGl | null)[] = [null, null, null];
    let wildGen = 0, wildPages: WildPages | null = null;   // (texture pages: the generation sent to this worker, and what is resident in it)
    let wk: PenWorkerClient | null = null, cancelled = false, settled = false;   // (settled: the worker has answered, or the page draws)   // (the worker that draws instead, when `?worker` and it works: see penWorkerClient.ts)
    const moveNode = (q: Rt) => {   // (the page's pictures only: a strip in front of Bóbr lives in the second scene, the nearest one in the third)
      const into = hosts[q.stage]!;
      if (q.el.parentElement === into) return;
      const next = Array.from(into.querySelectorAll<HTMLElement>(':scope > .scene-layer')).find(o => +o.dataset.i! > q.i);
      into.insertBefore(q.el, next ?? (into === rootEl ? fx : null));
    };
    rootEl.parentElement?.setAttribute('data-pen-wait', '');   // (the page's own pollen, leaves and fireflies stay hidden until it is known that nothing else will draw them)
    const stopGl = (restore = true) => {   // (also when a context is lost: the page's pictures take over, in the right place and the right stage)
      const was = glOn && restore;
      glOn = false; dirty = true;   // (measured again: the page's own pictures are not drawn at a whole scale)
      wk?.destroy(); wk = null;
      gls.forEach((g, k) => { g?.destroy(); gls[k] = null; });
      hosts.forEach(h => h?.removeAttribute('data-gl')); rootEl.parentElement?.removeAttribute('data-pen-life'); rootEl.parentElement?.removeAttribute('data-pen-wait');   // (the page's own pollen, leaves and fireflies show only when nothing else can draw them)
      if (!was) return;
      all.forEach(q => { moveNode(q); q.placed = q.x; q.track.style.transform = `translate3d(${q.x}px, 0, 0)`; });
    };
    const startMainGl = () => {
      if (typeof WebGLRenderingContext === 'undefined') { rootEl.parentElement?.removeAttribute('data-pen-wait'); return; }
      hosts.forEach((h, k) => { if (h) gls[k] = createPenGl(h, k === 0 ? fx : null, () => stopGl(true), k === 2 ? LIFE_SPEC : undefined); });
      if (gls.some(g => !g)) { gls.forEach((g, k) => { g?.destroy(); gls[k] = null; }); rootEl.parentElement?.removeAttribute('data-pen-wait'); } else { glOn = true; dirty = true; hosts.forEach(h => h?.setAttribute('data-gl', '')); rootEl.parentElement?.setAttribute('data-pen-life', ''); }
    };
    if (!penFlag('noworker') && workerSupported() && typeof WebGLRenderingContext !== 'undefined') {
      // the worker draws (and paints the oaks); until it says it is ready the page's own pictures show. If it cannot, the page draws as before.
      const layerInfo: WLayer[] = all.map(q => ({ i: q.i, kind: q.L.oak ? 'oak' : q.L.bird || q.L.plant || q.L.vale || q.L.animal ? 'bird' : 'img', src: q.draw.atlas ? meadow.src : q.L.src, tile: q.draw.atlas?.tile, rows: q.draw.atlas ? tileRows([grass1, grass2, grass3, grass4].indexOf(q.L.src)) : undefined, mirror: !q.L.plain, flip: !!q.L.flip, sway: q.L.sway, spot: q.L.oak?.spot }));
      const designs = [0, 1, 2, 3].map(k => (penRef.current.trees ?? DEFAULT_TREES)[k]);
      all.forEach(q => { if (q.L.oak) q.sentDesign = designs[q.L.oak.spot]; });
      startPenWorker({ hosts, before: fx, layers: layerInfo, life: LIFE_SPEC, designs, noupload: penFlag('noupload'), onLost: () => stopGl(true) }).then(c => {
        if (cancelled) { c?.destroy(); return; }
        settled = true;
        if (!c) { startMainGl(); dirty = true; return; }
        wk = c; glOn = true; dirty = true; hosts.forEach(h => h?.setAttribute('data-gl', '')); rootEl.parentElement?.setAttribute('data-pen-life', '');
        dirty = true; membership = true; stageDirty.fill(true);
        all.forEach(q => { if (q.bird) q.sentBird = -1; if (q.plant || q.L.vale) q.sentPlant = -1; q.wild = undefined; q.wildArt = undefined; q.wildPage = undefined; });
        wildPages = null;
        if (wildOn) {   // the compiled pages go over once; until they have, the birds draw as before (and if they never arrive, they stay so)
          const gen = ++wildGen, c0 = c;
          startWildPages(c0, gen, wildBudgetMiB * 2 ** 20, () => wk === c0 && !cancelled).then(wp => { if (wk === c0) wildPages = wp; }).catch(e => console.warn('[pen] wildlife pages not used:', e));
        }
      });
    } else { startMainGl(); settled = true; }
    // (the onboarding) say when everything is in: the worker (or the page's own drawing) is up, every picture has loaded, the plants and birds are painted and sent, the sky has drawn. Nothing should pop in after the splash.
    let readyTimer = 0;
    if (intro) {
      let calm = 0;
      readyTimer = window.setInterval(() => {
        const sent = (v: number, s: number | undefined) => v > 0 && (!wk || s === v || s === -1);
        const ok = skyReady.current && measured && settled && all.every(q => {
          if (q.bird) return sent(q.bird.version, q.sentBird);
          if (q.plant) return sent(q.draw.sprite?.version ?? 0, q.sentPlant) ;
          if (q.L.src && !q.L.oak && !q.L.vale) { const im = q.img as HTMLImageElement; return im.complete && im.naturalWidth > 0; }
          return true;
        });
        calm = ok ? calm + 1 : 0;
        if (calm >= 3 && readyRef.current) { const f = readyRef.current; readyRef.current = undefined; clearInterval(readyTimer); f(); }   // (three quiet looks in a row: a frame or two has drawn it all)
      }, 120);
    }

    // ---- geometry, on demand
    const markDirty = () => { dirty = true; };
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(markDirty) : null;
    hosts.forEach(h => h && ro?.observe(h));
    all.forEach(q => { ro?.observe(q.el); q.img.addEventListener('load', markDirty); });   // (a picture that has just loaded changes its strip's length)
    /** a valley canvas is as tall as its layer and as wide as VALE_SPAN scenes, in the screen's own pixels (a new size clears it: it is painted
     * again), so that sliding it by whole screen pixels never resamples it: a canvas pixel spread over 1.3 screen pixels made the sprites in it
     * twitch as they slid, a column wider one frame and narrower the next */
    const valeWidth = (q: Rt, height: number) => {
      const cv = q.img as HTMLCanvasElement, tall = q.L.vale === 'path' ? PATH_ROWS * Math.max(1, Math.round(height * ratio() / PATH_ROWS)) : q.L.vale === 'pond' ? POND_CANVAS_ROWS * pondUnit() : Math.max(1, Math.round(height * ratio()));   // (a pond: its own pixels, whole device pixels to a picture pixel, on every screen)   // (the path: a whole number of screen pixels to a picture pixel)
      if (cv.height !== tall) { cv.height = tall; q.vs = undefined; }
      const k = q.L.vale === 'pond' ? 1 / ratio() : height / cv.height;   // (a pond is drawn at its own pixels: a canvas pixel is a device pixel)
      if (!(k > 0)) return 0;
      const need = Math.max(2, Math.ceil((sceneW * VALE_SPAN) / k));
      if (cv.width !== need) { cv.width = need; q.vs = undefined; }
      return cv.width * k;
    };
    /** places a valley canvas, painting it again when the scene has slid past its margin (or something it shows has changed) */
    const placeVale = (q: Rt, r: number) => {
      const cv = q.img as HTMLCanvasElement, k = q.draw.height / cv.height, kind = q.L.vale!;
      if (!(k > 0) || !painter || cv.width < 2) return;
      const fit = cv.height / (kind === 'row' ? ROW_H : kind === 'path' ? PATH_ROWS : VALE_ROWS), sc = kind === 'row' && fit > 1 ? 1 : fit;   // (canvas pixels a picture's pixel; the sprites of a row are never drawn larger than their own pixels: on a big screen they stay 1x, one picture pixel to a screen pixel, and so stay crisp)
      const ppw = kind === 'path' ? VALE_PX_PER_PW * sc : kind === 'land' ? LAND_PX_PER_PW * sc : kind === 'ranges' ? RANGES_PX_PER_PW * sc : (q.L.far * penView.width) / k;   // (its pixels in a pen width: the landscape and ranges at the Vale's plane speeds, a row at its strip's)
      const view = sceneW / k, left = penView.pos * ppw - view / 2;
      let vs = q.vs;
      // a picture arriving matters only to a canvas still waiting for pictures; a change of light only to a row that drew a lit sprite
      const why = !vs ? 'first' : vs.ppw !== ppw || left < vs.s0 || left + view > vs.s0 + cv.width ? 'scroll' : vs.ready !== painter.ready && !vs.complete ? 'ready' : kind === 'row' && vs.built !== builtRef.current ? 'built' : kind === 'row' && vs.light !== penView.light && (painter.litRows[q.L.row!] ?? true) ? 'light' : null;
      if (why) {
        const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) { const rp = ((pf.valley ??= { queries: 0, candidates: 0, returned: 0, sortMs: 0 }).repaints ??= {}); rp[why] = (rp[why] ?? 0) + 1; }
        const s0 = Math.floor(left - (cv.width - view) / 2), g = cv.getContext('2d');
        let complete = false;
        if (!g) return;
        if (kind === 'pond') {
          g.clearRect(0, 0, cv.width, cv.height);
          complete = painter.ponds(g, s0, cv.width, ppw, 0, cv.height, pondUnit());
        } else if (kind === 'path') complete = painter.path(g, s0, cv.width, sc);
        else if (kind === 'row') complete = painter.row(g, q.L.row!, penView.pos, ppw, s0, cv.width, cv.height, builtRef.current, { light: penView.light, scale: sc });
        else complete = painter.backdrop(g, kind, s0, cv.width, buildings, sc);
        vs = q.vs = { s0, ppw, ready: painter.ready, built: builtRef.current, light: penView.light, complete };
        q.tick = ++q.draw.sprite!.version; stageDirty[q.stage] = true;
      }
      q.x = snap((vs!.s0 - left) * k, r);
      q.draw.scroll = -q.x; q.draw.sprite!.x = q.x; q.draw.sprite!.w = q.period;
      if (!glOn && q.placed !== q.x) { q.placed = q.x; q.track.style.transform = `translate3d(${q.x}px, 0, 0)`; }
    };
    const groundLayers = all.filter(q => q.draw.atlas).map(q => ({
      q, index: [grass1, grass2, grass3, grass4].indexOf(q.L.src), region: '',
    }));
    const soil = rootEl.querySelector<HTMLElement>('.scene-ground');
    let soilId = '';
    const measure = () => {
      dirty = false;
      const pr = rootEl.getBoundingClientRect();
      sceneW = pr.width; sceneH = pr.height; uiUnit = Number.parseFloat(getComputedStyle(rootEl).getPropertyValue('--ui')) || 1;
      all.forEach(q => {
        const r = q.el.getBoundingClientRect();
        const op = Number.parseFloat(getComputedStyle(q.el).opacity);
        // a strip's length is exactly its picture's width as drawn (the picture scaled to the strip's height, which is not a whole number of pixels): the page's rounded widths would be a few pixels off, and the ground would jump sideways each time it wrapped round
        const img = q.img as HTMLImageElement;
        // a ground strip is drawn at a whole number of device pixels to each art pixel (every art pixel the same size, and the strip moves a whole art pixel at a time), its feet where they were
        let rh = r.height; q.step = 0;
        if ((glOn || !!wk) && q.L.plain && q.L.n && q.L.src && !q.L.oak && !q.L.bird && !q.L.plant && !q.L.vale && img.naturalHeight > 0) {
          const k = Math.max(1, Math.round(r.height * ratio() / img.naturalHeight));   // (never above one art pixel to a CSS pixel: on a big screen the grass is not blown up)
          rh = img.naturalHeight * k / ratio(); q.step = k / ratio();
        }
        // an oak, a bird or a plant is drawn at one picture pixel to a CSS pixel too (a whole number of device pixels), its feet where they were
        if ((glOn || !!wk) && (q.L.oak || q.L.bird || q.L.plant || q.L.animal)) {
          const native = q.L.oak ? OAK_H : (q.img as HTMLCanvasElement).height;
          if (native > 1) rh = native * Math.max(1, Math.round(ratio())) / ratio();
        }
        q.period = q.L.vale ? valeWidth(q, r.height) : q.L.oak ? rh * OAK_W / OAK_H : q.L.bird || q.L.plant || q.L.animal ? rh * (q.img as HTMLCanvasElement).width / (q.img as HTMLCanvasElement).height : img.naturalWidth > 0 ? img.naturalWidth * rh / img.naturalHeight * (q.L.plain ? 1 : 2) : 0;   // (one picture-and-mirror pair; a plain strip: one picture; an oak: its width)
        q.base = (pr.bottom - r.bottom) / (pr.height || 1);
        const d = q.draw, ext = 0;   // (as released: the strip is its picture, bottom on its slot's)
        d.top = r.top - pr.top + (r.height - rh - ext); d.height = rh + ext; d.extra = ext;
        if (q.L.vale && (q.img as HTMLCanvasElement).height > 1) { const h = (q.img as HTMLCanvasElement).height / ratio(); d.top += d.height - h; d.height = h; }   // (a valley canvas is drawn at exactly its own pixels, bottom where its layer's is: one canvas pixel to one screen pixel, so sliding it never resamples it)
        q.baseTop = d.top;
        d.opacity = q.L.haze ?? (Number.isFinite(op) ? op : 1);
        q.green = undefined;   // (an oak's share of green is worked out again: it sets the opacity just measured)
      });
      // the ground is two strips of the stack (a grass edge behind the path and one in front): the others are not drawn
      GRASS.forEach((g, n) => {
        const q = all.find(o => o.L === g);
        if (!q || !(q.draw.height > 0) || !q.draw.atlas) return;
        if (!GROUND_KEEP.includes(n)) { q.draw.height = 0; return; }
      });
      measured = true; membership = true; stageDirty.fill(true);
      gls.forEach((g, k) => g?.resize(hosts[k]!.clientWidth, hosts[k]!.clientHeight, ratio() * (penFlag('halfres') ? 0.5 : 1)));
      if (wk) hosts.forEach((h, k) => wk!.resize(k, h!.clientWidth, h!.clientHeight, ratio() * (penFlag('halfres') ? 0.5 : 1)));
    };

    // ---- motion preference, and whether the pen is seen at all
    bump.current = () => { all.forEach(q => { q.tick = -1; }); stageDirty.fill(true); };
    const setSeen = () => { const v = inView && document.visibilityState !== 'hidden'; if (v && !seen) stageDirty.fill(true); seen = v; sunState.current.visible = v; };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; setSeen(); }) : null;
    io?.observe(rootEl);
    document.addEventListener('visibilitychange', setSeen);

    // a firefly's style is written only when it changes (every write dirties style; most frames while walking move them less than a hundredth of a percent)
    const lastLeft = new WeakMap<HTMLElement, string>(), lastEdge = new WeakMap<HTMLElement, string>();
    const setLeft = (rig: HTMLElement, u: number) => { const v = `${((0.5 + u) * 100).toFixed(3)}%`; if (lastLeft.get(rig) !== v) { lastLeft.set(rig, v); rig.style.left = v; } };
    const setEdge = (rig: HTMLElement, e: number) => { const v = e.toFixed(2); if (lastEdge.get(rig) !== v) { lastEdge.set(rig, v); rig.style.setProperty('--edge', v); } };

    // (measuring, with `?perf`: what each part of a frame's update takes, in ms, summed in `__penPerf.parts`; nothing is timed otherwise)
    let lapAt = 0;
    const lap = (part: string) => { const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (!pf) return; const t = performance.now(); const parts = pf.parts ?? (pf.parts = {}); parts[part] = (parts[part] ?? 0) + (t - lapAt); lapAt = t; };
    const apply = (now: number) => {
      const pf = (window as { __penPerf?: PenPerf }).__penPerf, pt = pf ? performance.now() : 0;   // (a probe counts what a frame costs; nothing is measured otherwise)
      quality.frame(now, seen && !penView.hold && !isStill());
      if (seen && !penView.hold && !scopeIsOn() && !intro) penView.paintBobr?.(now, isStill());
      lapAt = pt; applyBody(now); lap('tail+gl');
      flyTick(now);   // (the birds flying over: on the same frame as everything else, not on a loop of their own)
      if (pf) { pf.applyMs.push(performance.now() - pt); pf.frames++; if (signQ) pf.signStripX = signQ.x; const nq = all[all.length - 1]; pf.nearWind = [nq.draw.push, nq.draw.turb, nq.draw.wave]; }
    };
    const quality = (() => { const q = new URLSearchParams(location.search).get('quality'); return createGovernor(q === null || q === '' || !Number.isFinite(Number(q)) ? undefined : Number(q)); })();
    let bareWas = false, birdT = -1, lifeT = 0, lifeKey = NaN, nightQ = 0;
    const lifeFrame: LifeFrame = { density: 1, anchors: new Float32Array(LIFE_SPEC.anchored.length * 3), trees: new Float32Array(LIFE_SPEC.trees * 8), glow: new Float32Array(GLOWS * 4), t: 0, pos: 0, night: 0, unit: 1, particles: true, fireflies: true };
    let uiUnit = 1;   // (CSS pixels in one --u: read when the scene is measured, never in a frame)
    const ground = (q: Rt) => !!q.L.plain;   // (the tree line stays: the drive stands it under the mountains)
    const applyBody = (now: number) => {
      if (dirty) measure();
      if (signQ) { penView.signPeriod = signQ.period; penView.signOff = signQ.L.off ?? 0; }
      const still = isStill(), windOn = !still && penRef.current.wind, secs = (now - t0) / 1000, hz = penView.hold ? PLAY_HZ : WEATHER_HZ, r = ratio(), drift = still ? 0 : Math.floor(secs * hz) / hz;
      if (windOn !== windWas) { windWas = windOn; bump.current(); }
      if (penView.bare !== bareWas) {   // a game with its own ground: ours is put away, and costs nothing
        bareWas = penView.bare; membership = true; dirty = true;   // (the game stands the mountains lower: measure them again)
        for (const q of all) if (ground(q)) q.el.style.visibility = bareWas ? 'hidden' : '';
      }
      for (const q of all) {
        if (!(q.period > 0) || (bareWas && ground(q))) continue;
        if (q.L.vale) { placeVale(q, r); continue; }
        const o = q.L.oak ?? q.L.bird ?? q.L.plant ?? q.L.animal;
        if (o) {
          const span = OAK_SPAN * penView.width;
          let u = (((o.at * penView.width - penView.pos * penView.width * q.L.far) % span) + span * 1.5) % span - span / 2;   // (from the middle of the scene)
          if (q.L.animal?.pond) {   // the frog: at the nearest freshwater pond, which stands where the valley put it (the middle of its region), on the pond's own plane
            const pw = nearestLivingPond(penView.pos), cvF = q.img as HTMLCanvasElement, k = q.draw.height / cvF.height;
            u = (pw - penView.pos) * penView.width * q.L.far;
            const an = q.animal, sc = pondScale(regionOfPond(pw)), lift = Math.round(BANK_UP * sc);
            if (q.baseTop !== undefined && q.draw.top !== q.baseTop - lift) { q.draw.top = q.baseTop - lift; stageDirty[q.stage] = true; }   // (up onto the bank of this pond: it is drawn at its own pixels, 1 to a screen pixel)
            if (an && k > 0) {   // it stays on its pond's water: the pond's half width in this canvas's pixels, a little in from each end
              const half = (sc * 320 / 2) / k * 0.8, mid = cvF.width / 2, lo = Math.max(14, mid - half), hi = Math.min(cvF.width - 14, mid + half);
              an.w.x = Math.min(hi, Math.max(lo, an.w.x)); an.w.tx = Math.min(hi, Math.max(lo, an.w.tx));
            }
          }
          q.x = snap(sceneW / 2 + u - q.period / 2, r);
          q.draw.scroll = -q.x; q.draw.sprite!.x = q.x; q.draw.sprite!.w = q.period;
          if (!glOn && q.placed !== q.x) { q.placed = q.x; q.track.style.transform = `translate3d(${q.x}px, 0, 0)`; }
          if (valley && (q.L.oak || q.L.plant)) {   // the pen's oaks and plants grow only in the valley's green regions: where it stands decides
            const g = Math.round(greenAt(penView.pos + u / ((penView.width || 1) * q.L.far)) * 20) / 20;
            if (g !== q.green) { q.green = g; q.draw.opacity = g; stageDirty[q.stage] = true; if (!glOn) q.el.style.opacity = g === 1 ? '' : String(g); }
          }
          continue;
        }
        const raw = penView.pos * penView.width * q.L.far + drift * q.L.wind + (q.L.off ?? 0) * q.period;
        q.x = snap(-(((raw % q.period) + q.period) % q.period), r);   // (whole device pixels: a strip moved by a fraction of a pixel makes the pixel art shimmer)
        q.draw.scroll = -q.x;
        if (!glOn && q.placed !== q.x) { q.placed = q.x; q.track.style.transform = `translate3d(${q.x}px, 0, 0)`; }
      }
      if (valley) {
        const base = groundRegion(penView.pos);
        if (soil && soilId !== base.id) {
          soil.style.background = 'linear-gradient(' + base.soil.join(',') + ')';
          soilId = base.id;
        }
        for (const layer of groundLayers) {
          const q = layer.q, b = groundBlend(penView.pos, q.L.d), region = groundRegions[b.region];
          const at0 = q.draw.atlas!;
          if (region.id !== layer.region) {
            layer.region = region.id;
            const tile = region.tiles[layer.index];
            q.draw.atlas!.tile = tile.rect;
            q.draw.sway = region.sway ? q.L.sway : undefined;
            // The DOM view is also used during startup and after GL context loss.
            q.track.querySelectorAll('img').forEach(img => { img.src = '/assets/ground/' + tile.file; });
            stageDirty[q.stage] = true;
          }
          if (!at0.rows) { at0.rows = tileRows(layer.index); if (PATH_STRIPS.includes(Number(q.L.k?.slice(1)) as (typeof PATH_STRIPS)[number])) q.draw.tint = [1, 1, 1, 0.92]; }
          // the biomes meet across the strip: the shader picks each pixel's region by where it is in the valley (what it needs: where the middle of the strip is, and its speed)
          const at = at0, shift = (0.5 - q.L.d!) * 0.5, ppw = penView.width * q.L.far * ratio();
          if (at.world !== penView.pos + shift || at.ppw !== ppw) { at.world = penView.pos + shift; at.ppw = ppw; stageDirty[q.stage] = true; }
        }
      }
      lap('place');
      if (!glOn && flyRigs.length && (penView.pos !== flyPos || penView.signX !== flySignX)) {   // (a firefly's place in the world)
        flyPos = penView.pos; flySignX = penView.signX;
        for (const rig of flyRigs) { const u = ((((+rig.dataset.wx! - penView.pos * (0.6 + 0.6 * +rig.dataset.z!)) % FLY_SPAN) + FLY_SPAN * 1.5) % FLY_SPAN) - FLY_SPAN / 2; setLeft(rig, u);
          // they must not show outside the pen (its edge does not clip them: their light blends with what is under it): they fade out as they come within reach of the edge, by the size of their light and how far they drift
          const z = +rig.dataset.z!, m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z), edge = Math.max(0, Math.min(1, (0.5 - Math.abs(u) - 0.5 * m) / (0.5 * m)));
          setEdge(rig, edge); }
      }
      // the fireflies about the Start Here sign: with the sign (and the setting that shows it), on its place as the ground slides; away when it is not there
      if (!glOn && signRigs.length) {
        const on = penRef.current.sign && penView.signOn, W = penView.width || 300;
        for (const rig of signRigs) {
          if (!on) { if (rig.dataset.on !== '0') { rig.dataset.on = '0'; setEdge(rig, 0); } continue; }
          rig.dataset.on = '1';
          const u = +rig.dataset.off! + penView.signX / W, z = +rig.dataset.z!, m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z);
          setLeft(rig, u); setEdge(rig, Math.max(0, Math.min(1, (0.5 - Math.abs(u) - 0.5 * m) / (0.5 * m))));
        }
      }
      // the fireflies round the items: a few for each item lying in the pen, hanging just above where it lies and going with it as the ground slides; the rest are put away
      if (!glOn && itemRigs.length) {
        const items = penView.items, n = items.length, active = Math.min(itemRigs.length, n * FLIES_PER_ITEM), ground = penView.ground > 0 ? penView.ground : 0.69;
        for (let k = 0; k < itemRigs.length; k++) {
          const rig = itemRigs[k];
          if (k >= active) { if (rig.dataset.on !== '0') { rig.dataset.on = '0'; setEdge(rig, 0); } continue; }
          rig.dataset.on = '1';
          const it = items[k % n], u = it.x - penView.pos + +rig.dataset.dx!, z = +rig.dataset.z!, m = 0.078 * (0.45 + 1.1 * z) + 0.12 * (0.5 + z);
          setLeft(rig, u);
          rig.style.setProperty('--ft', ((ground + penView.drop * it.depth) * 100 - +rig.dataset.up!).toFixed(1));
          setEdge(rig, Math.max(0, Math.min(1, (0.5 - Math.abs(u) - 0.5 * m) / (0.5 * m))));   // (they fade out at the pen's edge, like the others)
        }
      }
      lap('flies');
      // behind the bushes: a grass strip whose base is lower than Bóbr's feet is nearer than he is, so it is drawn over him (in the second scene, above the pen); the nearest strip is always above the sign and Bóbr. This is only a number per strip: the page's pictures are moved to match only when they are the ones showing.
      if (measured) {
        for (const q of all) {
          const stage = q.i === lastI ? 2 : q.L.plain && penView.feet > 0 && q.base < penView.feet - 0.02 ? 1 : 0;
          if (stage !== q.stage) { q.stage = stage; membership = true; if (!glOn) moveNode(q); }
        }
        if (membership) {
          membership = false;
          stageLists.forEach(l => { l.length = 0; });
          for (const q of all) if (q.period > 0 && !(bareWas && ground(q))) stageLists[q.stage].push(q.draw);
          stageDirty.fill(true);
        }
      }
      lap('stages');
      // by day a hazy mountain range lets the sky show through a little; by night it is solid, or the stars would shine through it
      for (const q of all) if (q.L.haze !== undefined) {
        const eff = 1 - (1 - q.L.haze) * (1 - Math.round(nightRef.current * 20) / 20);
        if (eff !== q.draw.opacity) { q.draw.opacity = eff; stageDirty[q.stage] = true; }
      }
      lap('haze');
      // the plants: each is painted once, when the pictures of its parts are in (the worker gets that picture as a bitmap, like a bird's); one planted anew in Floralite (or synced from another device) is painted again
      for (const q of all) {
        let pl = q.plant;
        if (!pl) continue;
        const design = (penRef.current.plants ?? DEFAULT_PLANTS)[q.L.plant!.pick];
        if (design !== pl.design) { pl = q.plant = createPenPlant(q.img as HTMLCanvasElement, design, PLANT_BOX); }
        if (!pl.version) { pl.update(); if (pl.version) { q.tick = ++q.draw.sprite!.version; stageDirty[q.stage] = true; } }
        if (wk && pl.version && q.sentPlant !== q.draw.sprite!.version && !q.sending) {
          if (q.x + q.period < -sceneW * 0.15 || q.x > sceneW * 1.15) { q.sentPlant = -1; continue; }
          const ver = q.draw.sprite!.version, w0 = wk; q.sending = true;
          createImageBitmap(q.img as HTMLCanvasElement, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).then(b => { q.sending = false; if (wk === w0) { q.sentPlant = ver; w0.bitmap(q.i, ver, b); } else b.close(); }).catch(() => { q.sending = false; });
        }
      }
      // the valley's canvases: the worker gets each new painting as a bitmap
      if (wk) for (const q of all) {
        if (!q.L.vale || !q.draw.sprite!.version || q.sentPlant === q.draw.sprite!.version || q.sending) continue;
        const ver = q.draw.sprite!.version, w0 = wk; q.sending = true;
        createImageBitmap(q.img as HTMLCanvasElement, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).then(b => { q.sending = false; if (wk === w0) { q.sentPlant = ver; w0.bitmap(q.i, ver, b); } else b.close(); }).catch(() => { q.sending = false; });
      }
      // the birds: each paints itself on its own canvas, ten times a second; at night (or with the setting off) they are gone, and with reduced motion they stand; a game holds them
      if (seen) for (const q of all) {
        if (!q.bird || bareWas || (penView.hold && q.bird.version)) continue;
        const awayNow = !penRef.current.birds || nightRef.current > 0.55;
        if (q.wasAway !== awayNow) {   // a bird does not just vanish or pop up: it flies off the screen, or in from off it (when it is in view; out of view it is simply there or not)
          const first = q.wasAway === undefined; q.wasAway = awayNow;
          const kk = q.draw.height > 0 ? q.draw.height / (q.img as HTMLCanvasElement).height : 0;
          if (!first && !still && flybys && kk > 0 && !(q.x + q.period < 0 || q.x > sceneW)) {
            const sp = q.bird.species(), key = `g${q.i}:${sp.id}`;
            const place = () => { const bx = q.bird!.box(); return bx ? { x: q.x + (bx.x + bx.w / 2) * kk, y: q.draw.top + (bx.y + sp.frame * 0.25) * kk } : null; };
            if (awayNow) { const at = place(); if (at) flybys.leave(key, sp, at.x, at.y, kk); }
            else {
              q.bird.update(0, still, false);   // (shown for a moment, to see where it stands)
              const at = place();
              if (at) { q.arriving = true; flybys.arrive(key, sp, at.x, at.y, kk, () => { q.arriving = false; }); }
            }
          }
        }
        if (!awayNow && !q.arriving && !still && flybys && secs >= (q.nextPerch ??= secs + 6 + Math.random() * 20) && q.draw.height > 0 && q.x + q.period > 0 && q.x < sceneW) {
          q.nextPerch = secs + 30 + Math.random() * 60;   // (now and then a bird flies up to a branch of an oak in view and sits there a while)
          const trees = penRef.current.trees ?? DEFAULT_TREES, kk = q.draw.height / (q.img as HTMLCanvasElement).height, sp = q.bird.species(), bq = q, woodpecker = sp.id === 'b22' || sp.id === 'b23';
          const sitMax = (woodpecker ? 12 : 8) + 16;
          const options = all.flatMap(o => {
            if (o.L.oak) { const a = (((o.L.oak.age + secs) % LIFE_SECONDS) + LIFE_SECONDS) % LIFE_SECONDS; if (a < LIFE.grown + 1 || a + sitMax + 6 > LIFE.fall) return []; }   // (only a tree grown and in leaf for the whole visit: a young one is smaller, a bare one has lost the boughs the spot was found on)
            if (!o.L.oak || !(o.draw.height > 0) || o.x + o.period < sceneW * 0.05 || o.x > sceneW * 0.95) return [];
            const pts = woodpecker ? stemPoints(trees[o.L.oak.spot]) : perchPoints(trees[o.L.oak.spot]);   // (a woodpecker clings to the trunk; the others sit on the crown)
            return pts ? pts.map(pt => ({ o, pt: pt as { x: number; y: number; side?: -1 | 1 } })) : [];
          }).filter(({ o, pt }) => { const px = o.x + pt.x * (o.period / OAK_W); return px > sceneW * 0.08 && px < sceneW * 0.92; });
          if (options.length) {
            const { o, pt } = options[Math.floor(Math.random() * options.length)];
            const ground = () => { if (bq.x + bq.period < 0 || bq.x > sceneW || !(bq.draw.height > 0)) return null; const c = bq.bird!.centre(), k2 = bq.draw.height / (bq.img as HTMLCanvasElement).height; return { x: bq.x + c.x * k2, y: bq.draw.top + c.y * k2 }; };
            const side = woodpecker ? pt.side : undefined, off = side ? side * (sp.ground - sp.frame / 2 + 1) * kk : 0;   // (clinging, its feet to the trunk: its middle is that far out from the edge)
            const perch = () => (o.x + o.period < 0 || o.x > sceneW || !(o.draw.height > 0) ? null : { x: o.x + pt.x * (o.period / OAK_W) + off, y: o.draw.top + pt.y * (o.draw.height / OAK_H) });
            const g0 = ground();
            if (g0) { q.arriving = true; flybys.perch(`g${q.i}:${sp.id}`, sp, g0.x, g0.y, kk, perch, ground, (woodpecker ? 12 : 8) + Math.random() * 16, () => { bq.arriving = false; }, side); }
          }
        }
        let away = awayNow || !!q.arriving;
        if (eco) {   // a bird of the closed ecosystem: it is where the sim has it (no animal for this slot: gone)
          const ag = eco.bind(q.i, 'bird');
          if (ag && ag.state !== 'dead') q.bird.drive(birdPose(ag, secs, (q.img as HTMLCanvasElement).width)); else { q.bird.drive(null); away = true; }
        }
        const bdt = Math.floor(secs * hz) / hz === birdT ? 0 : 1 / hz;
        q.bird.update(bdt, still, away);
        q.tick = q.draw.sprite!.version = q.bird.version;
        // a bird with compiled art draws from texture pages: only its pose goes to the worker (the canvas above stays, painted, for the tap box and the binoculars)
        const art = wk && wildPages ? artOf(wildPages.man, q.bird.species().id) : undefined;
        if (art && wk) {
          const cv = q.img as HTMLCanvasElement;
          if (q.wildArt !== art) { q.wild = new WildDriver(wildPages!.man.art[art], wildPages!.gen); q.wildArt = art; }
          const a = q.wild!.step(q.bird.state(), bdt, cv.width, cv.height, (q.draw.height / cv.height) * ratio(), away, still);
          if (a) { wk.actor(q.i, a); q.wildPage = a[1]; }
          // the page it needs is resident (or the bird is hidden): nothing more to send. If not, it loads, and the bird is drawn the old way (its canvas as a bitmap) until it has.
          if (q.wildPage === undefined || q.wildPage < 0 || wildPages!.use(q.wildPage, performance.now())) continue;
          if (q.sentBird === q.bird.version) q.sentBird = -1;   // (its picture is sent again, fresh, below)
        }
        if (!art && q.wildArt) { q.wildArt = undefined; q.wild = undefined; wk?.actor(q.i, null); q.sentBird = -1; }
        if (wk && q.bird.version && q.sentBird !== q.bird.version && !q.sending && !penFlag('nobirdupload')) {
          if (q.x + q.period < -sceneW * 0.15 || q.x > sceneW * 1.15) { q.sentBird = -1; continue; }   // (well out of sight: its picture goes over when it comes near)   // (the worker draws it: its picture goes over as a bitmap each time it changes)
          const ver = q.bird.version, cv = q.img as HTMLCanvasElement, w0 = wk; q.sending = true;
          createImageBitmap(cv, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).then(b => { q.sending = false; if (wk === w0) { q.sentBird = ver; const pf = (window as { __penPerf?: PenPerf }).__penPerf; if (pf) pf.bitmapTransfers = (pf.bitmapTransfers ?? 0) + 1; w0.bitmap(q.i, ver, b); } else b.close(); }).catch(() => { q.sending = false; });
        }
      }
      // the ambient animals (?pen=wild): a walker on the page, drawn from texture pages by the worker; they rest (are gone) at night like the birds, and a game holds them
      if (eco && seen) eco.update(secs, nightRef.current, still || penView.hold);
      if (seen && wk && wildPages) for (const q of all) {
        const an = q.animal; if (!an || bareWas || penView.hold) continue;
        const art = artOf(wildPages.man, an.art); if (!art) continue;
        const cv = q.img as HTMLCanvasElement, adt = Math.floor(secs * hz) / hz === birdT ? 0 : 1 / hz, away = nightRef.current > 0.55;
        let gone = away;
        if (eco) {   // the animal this slot shows (none: empty); it is drawn where the sim has it
          const ag = eco.bind(q.i, an.kind);
          gone = !ag || ag.state === 'dead';   // (a sleeper stays in sight, lying still: the sim's night is the pen's night)
          if (ag && !gone) {
            an.w.x = an.kind === 'frog' ? cv.width / 2 + ((ag.x - (ECO_POND[0] + ECO_POND[1]) / 2) / 280) * cv.width * 0.3 : 14 + (ag.x / ECO_WIDTH) * (cv.width - 28);
            an.w.dir = ag.dir;
          }
        } else if (!still && !away) stepWalker(an.w, an.kind, adt, cv.width, Math.random);
        if (!an.driver || an.driver.gen !== wildPages.gen) an.driver = new WildDriver(wildPages.man.art[art], wildPages.gen);
        const a = an.driver.step({ x: an.w.x, h: 0, dir: an.w.dir, pose: 'idle', frame: 0 }, adt, cv.width, cv.height, (q.draw.height / cv.height) * ratio(), gone, still);
        if (a) { wk.actor(q.i, a); q.wildPage = a[1]; }
        if (q.wildPage !== undefined && q.wildPage >= 0) wildPages.use(q.wildPage, performance.now());
      }
      birdT = Math.floor(secs * hz) / hz;
      lap('birds');
      // the oaks: painted on their own canvases (shown by the page without WebGL), moved by the same wind; a game holds them as they are
      // An oak looks the same all through a wind step (a tenth of a second), so it is worked out once a step, not every frame (working out its pose was most of a frame's cost), and at most one oak a frame, so the four do not all land on the same frame.
      let oakPaints = 0;
      const treeCmds: TreeCmd[] = [];
      const windStep = Math.floor(secs * hz);
      if (seen) for (const q of all) {
        if (!q.tree || bareWas) continue;
        const design = (penRef.current.trees ?? DEFAULT_TREES)[q.L.oak!.spot];
        if (design !== q.tree.design) { const was = q.tree.version; q.tree = createPenTree(q.tree.canvas, design); q.tree.version = was; q.paintedStep = -1; }   // (planted anew, or synced from another device)
        const painted = q.tree.version > 0 || (!!wk && q.paintedStep !== undefined);   // (with the worker painting, the page's own copy never is)
        if (design === q.tree.design && penView.hold && painted) continue;
        if (painted && (q.x + q.period < -sceneW * 0.15 || q.x > sceneW * 1.15)) { q.paintedStep = -1; continue; }   // (an oak well out of sight is not painted; it is, at once, when it comes near)
        const kk = q.draw.height > 0 ? q.draw.height * r / OAK_H : 1e9, tier: LodTier = lodPin ?? lodTier(kk, quality.quality.lodBias, q.lod), spec = LOD[tier], step = lodStep(tier, windStep, hz), windHere = windOn && spec.wind;   // (how big it is on screen decides how much it is worth: penLod.ts)
        q.lod = tier;
        if (painted && q.paintedStep === step && q.paintedWind === windHere && q.paintedStill === still && q.paintedLod === tier) continue;
        if (painted && oakPaints >= 1) continue;
        oakPaints++; q.paintedStep = step; q.paintedWind = windHere; q.paintedStill = still; q.paintedLod = tier;
        const t = Math.floor(secs * hz) / hz + WIND_T0, w = windAt(t);
        const age = still ? null : q.L.oak!.age + Math.floor(secs * hz) / hz;   // (reduced motion: they stay grown)
        if (wk) {   // (the worker paints it: all it is told is the age and the wind; the page's own canvas is not painted while it draws)
          const cmd: TreeCmd = { i: q.i, age, push: windHere ? w.lean * w.gust : 0, turb: windHere && spec.turb ? w.turbulence : 0, wave: windHere ? wavePhase(t, 1.3) : 0, scale: spec.scale };
          if (q.sentDesign !== design) { cmd.design = design; q.sentDesign = design; }
          treeCmds.push(cmd);
          continue;
        }
        if (windHere) q.tree.update(age, w.lean * w.gust, spec.turb ? w.turbulence : 0, wavePhase(t, 1.3));   // (the page's own canvas stays full size: it is what the page shows without WebGL)
        else q.tree.update(age, 0, 0, 0);
        q.tick = q.draw.sprite!.version = q.tree.version;
      }
      lap('trees');
      if (!glOn || !seen) return;
      if (drawnLight !== penView.light) { drawnLight = penView.light; stageDirty.fill(true); }
      // night: the two front scenes are darkened in their shader (a CSS filter over a canvas is a pass the browser repeats every frame); the back one holds the sky, and keeps the page's filter
      const nq = Math.round(nightRef.current * 20) / 20;
      if (nq !== nightQ) { nightQ = nq; stageDirty[1] = stageDirty[2] = true; }
      // the living things (penLife.ts): they move in the shader, so all that is passed is the time. Pollen and leaves step ten times a second; the fireflies at night move smoothly, so then every frame. A game holds them still; reduced motion has none.
      const pen = penRef.current, lifeShown = !still && !penFlag('nofx') && (pen.particles || (pen.fireflies && nightRef.current > 0.3));
      if (!penView.hold) lifeT = secs;
      const fly = pen.fireflies && nightRef.current > 0.3, lhz = fly ? Math.max(2, lifeHz * quality.quality.rate) : 10;   // (a full-size canvas redrawn every frame costs the browser a composite each time: the drift steps like the rest of the pen)
      const key = !lifeShown ? -1 : Math.floor(lifeT * lhz);
      const lifeMoved = key !== lifeKey;
      if (lifeMoved) { lifeKey = key; stageDirty[2] = true; }
      if (lifeShown && fly) {   // (the fireflies that keep company: the sign's, and a few round each item lying in the pen)
        const an = lifeFrame.anchors, W = penView.width || 300, items = penView.items, n = items.length, ground = penView.ground > 0 ? penView.ground : 0.69, signOn = pen.sign && penView.signOn;
        for (let k = 0; k < SIGN_FLIES.length; k++) { const f = SIGN_FLIES[k]; an[k * 3] = f.off + penView.signX / W; an[k * 3 + 1] = f.top / 100; an[k * 3 + 2] = signOn ? 1 : 0; }
        const active = Math.min(ITEM_FLIES.length, n * FLIES_PER_ITEM);
        for (let k = 0; k < ITEM_FLIES.length; k++) {
          const o = (SIGN_FLIES.length + k) * 3, f = ITEM_FLIES[k];
          if (k >= active) { an[o + 2] = 0; continue; }
          const it = items[k % n];
          an[o] = it.x - penView.pos + f.dx; an[o + 1] = ((ground + penView.drop * it.depth) * 100 - f.up) / 100; an[o + 2] = 1;
        }
      }
      if (lifeShown && lifeMoved) {   // what the trees shed: a tree in its prime (grown, not yet turning) lets go of pollen; one that is dying lets its leaves go; the conifers do neither
        const tr = lifeFrame.trees, sceneW0 = sceneW || 1, sceneH0 = sceneH || 1, designs = penRef.current.trees ?? DEFAULT_TREES;
        tr.fill(0);
        for (const q of all) {
          const o = q.L.oak; if (!o || !(q.period > 0) || still) continue;
          const sp = SPECIES[designs[o.spot]?.species ?? 'oak'] ?? SPECIES.oak;
          if (sp.id === 'pine' || sp.id === 'spruce' || sp.id === 'dead') continue;
          const a = (((o.age + lifeT) % LIFE_SECONDS) + LIFE_SECONDS) % LIFE_SECONDS, green = q.draw.opacity;
          const pollen = Math.min(1, Math.max(0, (a - LIFE.grown) / 3)) * Math.min(1, Math.max(0, (LIFE.fall - a) / 2)), leaves = Math.min(1, Math.max(0, (a - LIFE.fall) / 1.5)) * (1 - Math.min(1, Math.max(0, (a - LIFE.bare) / (LIFE.gone - LIFE.bare))));
          const i = o.spot * 8, gy = q.draw.top + q.draw.height * sp.ground[1] / sp.canvas[1];
          tr[i] = (q.x + q.period / 2 - sceneW0 / 2) / sceneW0; tr[i + 1] = (gy - q.draw.height * 0.62 * sp.ground[1] / sp.canvas[1]) / sceneH0; tr[i + 2] = gy / sceneH0; tr[i + 3] = 0.2 * q.period / sceneW0;
          tr[i + 4] = pollen * green; tr[i + 5] = leaves * green;
        }
      }
      if (lifeShown && lifeMoved) {   // the fireflies light the ground and what has a map: where they are is worked out here the way the shader does
        const was = lifeFrame.glow[3] + lifeFrame.glow[7] + lifeFrame.glow[11] > 0;
        if (fly) fireflyGlows(lifeFrame.glow, LIFE_SPEC.flies, LIFE_SPEC.flySpan, Math.floor(lifeT * lhz) / lhz, penView.pos, nightRef.current, sceneW, sceneH); else lifeFrame.glow.fill(0);
        if (fly || was) stageDirty.fill(true);   // (the strips are drawn again, lit)
      }
      if (lifeShown) { lifeFrame.t = Math.floor(lifeT * lhz) / lhz; lifeFrame.pos = penView.pos; lifeFrame.night = nightRef.current; lifeFrame.unit = uiUnit; lifeFrame.fixed = intro; lifeFrame.density = quality.quality.density; penCount.quality = quality.quality.level; penCount.density = quality.quality.density; lifeFrame.particles = pen.particles; lifeFrame.fireflies = pen.fireflies; }
      // the wind: one weather for the pen, answered by each layer in its own way, in steps: between steps nothing changes, so nothing is drawn
      for (const q of all) {
        const s = q.draw.sway;
        if (!s || (penView.hold && s.kind === 1 && q.i <= lastI - PLAY_STRIPS)) continue;
        const tick = !windOn ? 0 : Math.floor(secs * hz) * (WEATHER_HZ / hz);
        if (tick === q.tick) continue;
        q.tick = tick;
        const t = tick / WEATHER_HZ - s.delay + WIND_T0, w = windAt(t);
        q.draw.push = w.lean * w.gust; q.draw.turb = w.turbulence; q.draw.wave = wavePhase(t, s.speed); q.draw.wave2 = wavePhase(t, s.speed * 0.63);
      }
      lap('wind+life');
      if (wk) {   // the worker draws: what changed since last time goes over as numbers, all three scenes in one message
        let mask = 0;
        stages.fill(null);
        for (let k = 0; k < 3; k++) {
          const list = stageLists[k];
          let need = stageDirty[k];
          if (!need) for (const d of list) { const q = byDraw.get(d)!; if (q.draw.scroll !== q.drawnScroll || q.tick !== q.drawnTick) { need = true; break; } }
          if (!need) continue;
          mask |= 1 << k;
          const length = list.length * PACK;
          if (packed[k]?.length !== length) packed[k] = new Float64Array(length);
          const a = packed[k];
          list.forEach((d, n) => { const o = n * PACK, q = byDraw.get(d)!; a[o] = q.i; a[o + 1] = d.top; a[o + 2] = d.height; a[o + 3] = d.scroll; a[o + 4] = d.opacity; a[o + 5] = d.push; a[o + 6] = d.turb; a[o + 7] = d.wave; a[o + 8] = d.wave2; a[o + 9] = d.sprite?.x ?? 0; a[o + 10] = d.sprite?.w ?? 0; const tn = d.tint; a[o + 11] = tn?.[0] ?? 1; a[o + 12] = tn?.[1] ?? 1; a[o + 13] = tn?.[2] ?? 1; a[o + 14] = tn?.[3] ?? 0; a[o + 15] = d.atlas?.tile[1] ?? 0; a[o + 16] = d.sway?.kind ?? 0; a[o + 17] = d.atlas?.world ?? 0; a[o + 18] = d.atlas?.ppw ?? 0; a[o + 19] = d.extra ?? 0; q.drawnScroll = d.scroll; q.drawnTick = q.tick; });
          stages[k] = a; stageDirty[k] = false;
        }
        if (mask || treeCmds.length) wk.frame(mask, stages, nightQ, windOn, lifeShown ? lifeFrame : null, treeCmds, penView.light);
        lap('wind+life');
        return;
      }
      for (let k = 0; k < 3; k++) {
        const g = gls[k], list = stageLists[k];
        if (!g) continue;
        let need = stageDirty[k];
        if (!need) for (const d of list) { const q = byDraw.get(d)!; if (q.draw.scroll !== q.drawnScroll || q.tick !== q.drawnTick) { need = true; break; } }
        if (!need) continue;
        g.draw(list, windOn, k > 0 ? nightQ : 0, k === 2 && lifeShown ? lifeFrame : undefined, penView.light, lifeShown ? lifeFrame.glow : undefined);
        stageDirty[k] = false;
        for (const d of list) { const q = byDraw.get(d)!; q.drawnScroll = q.draw.scroll; q.drawnTick = q.tick; }
      }
    };
    const signQ = all.find(q => q.L.cls.includes('scene-signline'));
    const byDraw = new Map<DrawLayer, Rt>(all.map(q => [q.draw, q]));
    penView.apply = apply;
    // ---- birds to catch: the ones flying over (a canvas over the scene) and the ones on the ground; a tap on one catches it
    const flybys = flyCv.current ? createPenFlybys(flyCv.current, () => birdsRef.current, intro, Math.random, flyFront.current) : null;
    let flyW = 0, flyH = 0, flyR = 0, flyLast = 0, flyAcc = 0, swallowed = -1e9;
    const copyOf = (c: HTMLCanvasElement) => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d')?.drawImage(c, 0, 0); return o; };
    const nowSecs = () => (performance.now() - t0) / 1000;
    const flyTick = (now: number) => {
      if (!flybys) return;
      const dt = Math.min(0.25, Math.max(0, (now - flyLast) / 1000)); flyLast = now; flyAcc += dt;
      if (flyAcc < 1 / 30) return;
      const w = Math.round(sceneW), h = Math.round(sceneH), r = ratio();   // (measured when the scene changes size: a layout read here, 30 times a second, was a large part of the night's cost)
      if (!(w > 0 && h > 0)) return;
      if (w !== flyW || h !== flyH || r !== flyR) { flyW = w; flyH = h; flyR = r; flybys.resize(w, h, r); }
      flybys.update(flyAcc, seen && penRef.current.birds && nightRef.current <= 0.55 && !penView.hold && !penView.bare, isStill(), sunRef.current ?? undefined);
      flyAcc = 0;
    };
    const hitGround = (x: number, y: number) => {
      if (bareWas || penView.hold) return null;
      let best: { q: Rt; d: number; cx: number; cy: number } | null = null;
      for (const q of all) {
        if (!q.bird) continue;
        const b = q.bird.box(), cv = q.img as HTMLCanvasElement;
        if (!b || !(q.draw.height > 0)) continue;
        const k = q.draw.height / cv.height, w = Math.max(b.w * k, 44), h = Math.max(b.h * k, 44), cx = q.x + (b.x + b.w / 2) * k, cy = q.draw.top + (b.y + b.h / 2) * k;
        if (Math.abs(x - cx) > w / 2 || Math.abs(y - cy) > h / 2) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (!best || d < best.d) best = { q, d, cx, cy };
      }
      if (!best) return null;
      const { q, cx, cy } = best;
      const bx = q.bird!.box()!, cv = q.img as HTMLCanvasElement, fresh = (q.lookedUntil ?? 0) <= nowSecs();
      return { bird: q.bird!.species(), fresh, look(label: string, quiet?: boolean) { q.lookedUntil = nowSecs() + 20; if (!quiet) flybys?.lens(cx, cy, copyOf(cv), bx.x, bx.y, bx.w, bx.h, label); } };
    };
    /** a bird looked at: counts as a sighting once (the bird stays) and gives the label for it */
    const sighting = (hit: { bird: BirdSpecies; fresh: boolean }) => {
      const book = birdsRef.current, first = !(book[hit.bird.id] > 0), tt = tRef.current, n = (book[hit.bird.id] ?? 0) + (hit.fresh ? 1 : 0);
      if (hit.fresh) actions.caughtBird(hit.bird.id);
      return first && hit.fresh ? tt('penDiscovered', { name: hit.bird.name }) : tt('penObserved', { name: hit.bird.name, n: Math.max(1, n) });
    };
    // the binoculars (PenScope.tsx) ask for the birds in view, as pictures they can draw bigger, and look at one through `observe`
    penView.scopeBirds = () => {
      if (!flybys || bareWas || penView.hold) return [];
      const r = rootEl.getBoundingClientRect(), out: ScopeBird[] = [];
      for (const v of flybys.visible()) {
        const cx = v.x, cy = v.y;
        out.push({
          key: v.key, x: r.left + cx, y: r.top + cy, w: v.size, h: v.size,
          draw(g, dx, dy, zoom, dpr) { const z = v.size * zoom * dpr; g.save(); g.translate(dx, dy); if (v.flip) g.scale(-1, 1); try { g.drawImage(v.img, v.sx, 0, v.sw, v.sw, -z / 2, -z / 2, z, z); } catch { /* (not drawable yet) */ } g.restore(); },
          observe() { const hit = flybys.hit(cx, cy); if (!hit) return null; const label = sighting(hit); hit.look(label, true); return label; },
        });
      }
      for (const q of all) {
        if (!q.bird) continue;
        const b = q.bird.box(), cv = q.img as HTMLCanvasElement;
        if (!b || !(q.draw.height > 0)) continue;
        const kk = q.draw.height / cv.height, cx = q.x + (b.x + b.w / 2) * kk, cy = q.draw.top + (b.y + b.h / 2) * kk;
        if (cx < 0 || cx > r.width || cy < 0 || cy > r.height) continue;
        out.push({
          key: `g${q.i}:${q.bird.species().id}`, x: r.left + cx, y: r.top + cy, w: b.w * kk, h: b.h * kk,
          draw(g, dx, dy, zoom, dpr) { const w = b.w * kk * zoom * dpr, h = b.h * kk * zoom * dpr; try { g.drawImage(cv, b.x, b.y, b.w, b.h, dx - w / 2, dy - h / 2, w, h); } catch { /* (not drawable yet) */ } },
          observe() { const hit = hitGround(cx, cy); if (!hit) return null; const label = sighting(hit); hit.look(label, true); return label; },
        });
      }
      return out;
    };
    const onDown = (e: PointerEvent) => {
      if (e.button > 0 || !seen || !flybys || scopeIsOn()) return;
      const r = rootEl.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return;
      const top = document.elementFromPoint(e.clientX, e.clientY);
      if (!top || !rootEl.parentElement?.contains(top)) return;   // (something else is over the pen: a window, a menu)
      // a bird tapped: the binoculars open on it and follow it (they look at it, and count the sighting, there)
      let best: ScopeBird | null = null, bd = 1e9;
      for (const b of penView.scopeBirds?.() ?? []) {
        const d = Math.hypot(e.clientX - b.x, e.clientY - b.y);
        if (d <= Math.max(MIN_TAP_CSS / 2, b.w / 2, b.h / 2) && d < bd) { bd = d; best = b; }
      }
      if (!best) return;
      e.stopPropagation(); e.preventDefault(); swallowed = performance.now();
      setScope(true, best.key);
    };
    const onClick = (e: MouseEvent) => { if (performance.now() - swallowed < 450) { e.stopPropagation(); e.preventDefault(); } };   // (the click that follows a catch is not a tap on whatever is under the bird)
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('click', onClick, true);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - penView.drivenAt > 100) apply(now);   // (nobody else is driving: the onboarding)
    };
    let raf = requestAnimationFrame(frame);
    return () => {
      meadow.onload = meadow.onerror = null;
      cancelAnimationFrame(raf); document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('click', onClick, true); bump.current = () => {}; io?.disconnect(); document.removeEventListener('visibilitychange', setSeen);
      ro?.disconnect(); all.forEach(q => q.img.removeEventListener('load', markDirty));
      cancelled = true; clearInterval(readyTimer);
      painter?.destroy();
      stopGl(false);
      if (penView.apply === apply) { penView.apply = null; penView.scopeBirds = null; }
    };
  }, []);
  return (<>
    <div className="scene" ref={root} aria-hidden data-atmo={atmoOn ? '' : undefined}>
      <div className="scene-ground" />   {/* (drawn first, behind everything: the sky must not show under the grass; in the pen it is the soil colour between the strips) */}
      {LAYERS.map((l, i) => (<Fragment key={l.k ?? l.cls}>
        {i === 0 && (   // (the sun and the moon are behind the clouds and the mountains)
          <div className="scene-sky">
            {intro && <canvas ref={skyCv} className="scene-skybox" />}
            {pen.milkyway && (!intro || boxFailed) && <img className="scene-stars pixel" src={milkywayUrl} alt="" draggable={false} />}   {/* (the night sky: shows as it gets dark) */}
            <canvas ref={moon} className="scene-body scene-moon" width={16} height={16} />
            <canvas ref={glow} className="scene-body scene-sunglow" width={128} height={128} />
            <canvas ref={sun} className="scene-body scene-sun" width={16} height={16} />
          </div>
        )}
        {i === 0 && atmoOn && <canvas ref={atmoCv} className="scene-atmo" />}   {/* (the clouds: over the sun and moon, under the mountains) */}
        {i === 0 && <canvas ref={flyCv} className="scene-flyby pixel" />}   {/* (the far birds that fly over: in the sky, behind the trees and the grass) */}
        <div data-i={i} className={`scene-layer ${l.cls}`} style={l.plain ? ({ '--n': l.oak ? l.n! * (pen.trees ?? DEFAULT_TREES)[l.oak.spot].size : l.n, '--d': l.d, '--sz': l.oak ? l.n! / OAK_H : l.plant ? l.n! / PLANT_BOX[1] : l.vale ? l.n! / ROW_H : l.bird ? l.n! / birdCanvasSize(PEN_BIRDS[l.bird.pick])[1] : l.animal ? l.n! / ANIMAL_CANVAS[1] : 1 } as React.CSSProperties) : undefined}>
          <div className="scene-track">
            {l.bird || l.vale || l.animal ? <canvas className="pixel" />
              : l.plant ? <canvas className="pixel" width={PLANT_BOX[0]} height={PLANT_BOX[1]} />
              : l.oak ? <canvas className="pixel" width={OAK_W} height={OAK_H} />
              : [0, 1, 2, 3, 4, 5].map(i => <img key={i} className="pixel" src={l.src} alt="" draggable={false} data-flip={l.plain ? (l.flip ? '' : undefined) : i % 2 ? '' : undefined} />)}
          </div>
        </div>
      </Fragment>))}
      <div className="scene-fx">
        {atmoOn && <canvas ref={precipCv} className="scene-precip" />}
        {pen.particles && POLLEN.map((p, i) => <img key={`p${i}`} className="pollen pixel" src="/assets/items/pollen.png" alt="" style={{ left: `${p.left}%`, bottom: `${p.bottom}%`, width: `calc(${p.size} * var(--u))`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, ['--sway' as string]: `${p.sway}` }} />)}
        {pen.particles && LEAVES.map((l, i) => <img key={`l${i}`} className="leaf pixel" src={`/assets/items/${l.src}.png`} alt="" style={{ left: `${l.left}%`, width: `calc(${l.size} * var(--u))`, animationDuration: `${l.dur}s`, animationDelay: `${l.delay}s`, ['--sway' as string]: `${l.sway}` }} />)}
      </div>
    </div>
    <div className="scene scene-over" ref={over} aria-hidden />   {/* (above the pen: the grass strips that are in front of Bóbr) */}
    <div className="scene scene-mid" aria-hidden />   {/* (the Start Here sign stands here: over those strips, under the nearest one) */}
    <div className="scene scene-top" ref={top} aria-hidden>
      <canvas ref={flyFront} className="scene-flyby scene-flyfront pixel" />   {/* (the near birds: over all the grass, at their own depths) */}
    </div>
    {/* night: fireflies, direct children of the pen, not inside a scene: their light blends with everything under it, the meadow and Bóbr too */}
    {FLIES.map((f, i) => {
      const st = { ['--z' as string]: f.z.toFixed(2), ['--dx' as string]: `${f.dx}cqw`, ['--dy' as string]: `${f.dy}cqw`, top: `${f.top}%`, animationDuration: `${f.dur}s, ${f.pulse}s`, animationDelay: `${f.delay}s, ${f.pdelay}s` } as React.CSSProperties;
      return <div key={`f${i}`} className={`ff-rig${pen.fireflies ? '' : ' ff-off'}`} data-wx={f.wx} data-z={f.z.toFixed(2)} style={{ left: `${(f.wx / FLY_SPAN) * 100}%`, ['--edge' as string]: 0 }}><i className="ff ff-lit" style={st} /><i className="ff ff-glow" style={st} /><img className="ff ff-body pixel" src={fireflyUrl} alt="" draggable={false} style={st} /></div>;
    })}
    {SIGN_FLIES.map((f, i) => {
      const st = { ['--z' as string]: f.z.toFixed(2), ['--dx' as string]: `${f.dx}cqw`, ['--dy' as string]: `${f.dy}cqw`, top: `${f.top}%`, animationDuration: `${f.dur}s, ${f.pulse}s`, animationDelay: `${f.delay}s, ${f.pdelay}s` } as React.CSSProperties;
      return <div key={`s${i}`} className={`ff-rig${pen.fireflies ? '' : ' ff-off'}`} data-signfly data-off={f.off.toFixed(3)} data-z={f.z.toFixed(2)} style={{ ['--edge' as string]: 0 }}><i className="ff ff-lit" style={st} /><i className="ff ff-glow" style={st} /><img className="ff ff-body pixel" src={fireflyUrl} alt="" draggable={false} style={st} /></div>;
    })}
    {ITEM_FLIES.map((f, i) => {
      const st = { ['--z' as string]: f.z.toFixed(2), ['--dx' as string]: `${f.ddx}cqw`, ['--dy' as string]: `${f.ddy}cqw`, animationDuration: `${f.dur}s, ${f.pulse}s`, animationDelay: `${f.delay}s, ${f.pdelay}s` } as React.CSSProperties;
      return <div key={`i${i}`} className={`ff-rig${pen.fireflies ? '' : ' ff-off'}`} data-item data-dx={f.dx} data-up={f.up.toFixed(1)} data-z={f.z.toFixed(2)} style={{ ['--edge' as string]: 0 }}><i className="ff ff-lit" style={st} /><i className="ff ff-glow" style={st} /><img className="ff ff-body pixel" src={fireflyUrl} alt="" draggable={false} style={st} /></div>;
    })}
  </>);
}
