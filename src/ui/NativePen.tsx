import { penAmbience } from '../audio/pen';
import { soilFeatures } from '../domain/penSoil';
import { fishRoom, openWater, swimX } from '../domain/penLake';
import { type Hooked, HOOK, NIGHT_FEEDERS, pickFish, sizeOf } from '../domain/fishing';
import { drawFish } from './penFishing';
import { changesRoutes, ENTRANCE, excavate, habitat, habitats } from '../domain/penExcavation';
import { loadTerrain, type TerrainArt } from './penTerrain';
import { soilSheet, type SoilSheet } from './penBiomeSoil';
import type { DigEdit } from '../domain/valley';
import { treeBird } from '../domain/penBirdBehaviour';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { actions, store } from '../data/hooks';
import {
  CHUNK,
  generateChunk,
  grid,
  randomStream,
  type Resident,
  roster,
  setBed,
  settleResidents,
  stepResidents,
  wrapChunk,
} from '../domain/penWorld';
import { DEFAULT_PEN, penSkyTime } from '../domain/penSettings';
import { moonBody, moonLit, moonPhase, nightness, sunAt } from '../domain/skybodies';
import { type Colonies, type ColonySave, DEPTH_ROWS, regionAt, roomChunk, roomKey, roomLevel, valleyDelta } from '../domain/valley';
import { penDay } from '../domain/penDay';
import { actOf, RARE_SPECIES } from '../domain/fieldNotes';
import { bodyScale } from './penScale';
import { BACK, FRONT, MEADOW_SPAN, meadowBack } from '../domain/penMeadow';
import { groundRegion } from '../domain/ground';
import { GROUND_EXTRA, GROUND_H, ROW_FEET } from './penSurface';
/** how far the distant land stands above the ground's top edge */
const LAND_LIFT = 5;
/** how far under the ground the caves begin: under every burrow (the dark sets in there too, penLamps.ts) */
const DEEP = 225;
/** no cave torch's glow reaches higher than this many rows under the ground (penLamps.ts: the highest torch less its reach) */
const GLOW_TOP = 175;
import { eaves, lodgers, mouseHole } from './penLodgers';
import { createValleyPainter } from './penValley';
import { penView, type Cover, type Doorway, type ScopeBird, type Waters } from './penView';
import { ease, lookMs, lookStop, NAME_MS, nameSpot, SKY_TOP } from './penLook';
import { createRelight, createTorchScene, type Standing, within } from './torchScene';
import { freshCuts, reliefOf } from './torchRelief';
import { createLighter } from './catalogLight';
import type { CatalogEntry } from '../domain/catalog';
import { penLight } from './penLight';
import { paintWeather } from './penRain';
import { scopeIsOn, setScope } from './PenScope';
import { wildOn } from './penPerf';
import { extendGallery, extendWarren, mouth, oval, restock, type Stamp } from './penCutaway';
import { letGo } from './anyCanvas';
import { type CavePictures, createSoilMaker, dropCave, paintCave, paintSoil, SOIL_H } from './penSoil';
import { pieces, room, roomScene } from './penRooms';
import { DOORS, drawDoor, maskOf, mirrored, OPENINGS, type DoorArt } from './penDoors';
import { createSolids, FLAT } from './penSolids';
import { deepest, deepStops, depthText, layerAt, LAYERS } from '../domain/penDeep';
import { AIR, airAt, CLOUD_BAND, THIN_AIR } from '../domain/penAir';
import { createDeep, HUES } from './penDeep';
/** the height gauge's colours, from the thin air down */
const AIR_HUES = ['#33306e', '#3f58a8', '#5a8fd0', '#9ad0ec'];
import { IN_BACK } from './arthurLayer';
import { DEFAULT_TREES } from '../domain/trees/design';
import { CAVE_TORCH, caveLamps, createRoomLight, type CaveLamp, type Piece, type Sprite } from './penLamps';
import { createSurface } from './penSurface';
import { actorFrame, blitActor, onItsFeet, sleepMark } from './penResidents';
import { useT } from '../i18n/useT';

import { figureAt, skyAt as starSky, skyView, type Sky } from '../domain/constellations';
import { departed, mindOf } from '../domain/penMind';
import { envAt, statusOf, type Env } from '../domain/penSeason';
import { colonySave, createColony, growColony, larderWork, nursery } from '../domain/penColony';
import { stageUrl } from '../domain/lifeStages';
import { createFlyby } from '../domain/birdFlocks';
import { birdDepth, birdScale } from '../domain/penBirdBehaviour';
import { createBehind } from './penBehind';
import { BIRDS, PEN_BIRD, penBirdUrl } from '../domain/birds';
import type { PenPerf } from './penGl';
import { createNativeSky } from './nativeSky';
import { lodUrl } from '../domain/catalog';
import { penFlag, penMark as mark } from './penPerf';


const unedited: DigEdit[] = [];
type Population = ReturnType<typeof createColony>;
/** what of a colony's digging is in its soil's picture */
const dugOf = (p: Population) => ({ etched: p.dig, dug: p.warren, stored: p.larder });
const jobOf = (p: Population) => ({ dig: p.dig, warren: p.warren, works: p.works, larder: p.larder });
/** A chunk, without its soil's picture yet. */
function makeChunk(index: number, saved: ColonySave | undefined, day: number, edits: DigEdit[]) {
  const data = generateChunk(index);
  excavate(data, edits);
  const population = createColony(data, saved, day);
  return { data, soil: null as HTMLCanvasElement | null, /** what the soil was painted with (`worker`: the terrain's art, in the worker) */ art: undefined as TerrainArt | 'worker' | undefined, asked: false, edits, ...dugOf(population), population, animals: population.animals, settled: false, dirty: population.takenOver };
}
type Hit = { x: number; y: number; w: number; h: number; kind: string; key: string; mark?: number; /** how Arthur goes through it */ way?: () => Doorway };
/** `intro`: the onboarding's picture of it. Nobody walks and nothing is opened or built there (only the animals can be tapped, for the binoculars), and whoever is passed as `children` stands on its ground. `onReady`: called once, when all of it is drawn. */
export function NativePen({ intro = false, onReady, children }: { intro?: boolean; onReady?: () => void; children?: ReactNode } = {}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [location, setLocation] = useState('');
  const [end, setEnd] = useState<-1 | 0 | 1>(0);   // (the view can go no further up, or down)
  const t = useT(), leave = useRef(() => {}), look = useRef((_dir: 1 | -1) => {}), words = useRef(t);
  words.current = t;
  const ready = useRef(onReady); ready.current = onReady;
  useLayoutEffect(() => {
    const stop = mountNativePen(canvas.current!, setLocation, leave, look, setEnd, (key) => words.current(key as Parameters<typeof t>[0]), intro ? () => ready.current?.() : undefined);
    if (!intro) return stop;
    let raf = 0;   // (at home BobrPen's loop draws the pen; here there is none)
    const frame = (now: number) => { raf = requestAnimationFrame(frame); penView.pos = store.getState().valley.pos - .35; /* (where home begins, a little aside: clear of the house) */ penView.apply?.(now); };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); stop(); };
  }, [intro]);
  const outdoors = !intro && (!location || location === 'above' || location === 'below' || location === 'deep');
  // How much of the pen's foot is behind the menu or past the end of the screen: the lower arrow stays above that, whatever the size of the interface.
  useLayoutEffect(() => {
    if (intro) return;
    const card = canvas.current!.closest<HTMLElement>('.pen-card')!, nav = document.querySelector('.app > .nav');
    const measure = () => {
      const c = card.getBoundingClientRect(), n = nav?.getBoundingClientRect(), mid = c.left + c.width / 2;
      const end = Math.min(innerHeight, n?.height && n.left < mid && n.right > mid ? n.top : Infinity);
      card.style.setProperty('--look-cover', Math.round(Math.max(0, Math.min(c.height * .6, c.bottom - end))) + 'px');
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const el of [...card.parentElement?.children ?? [card], nav]) if (el) ro.observe(el, { box: 'border-box' });   // (what stands over the pen moves it too)
    addEventListener('resize', measure); addEventListener('scroll', measure, true);
    return () => { ro.disconnect(); removeEventListener('resize', measure); removeEventListener('scroll', measure, true); };
  }, [intro]);
  return (
    <>
      <div className='scene native-world'>
        <canvas className='scene-gl' ref={canvas} />
      </div>
      <div className='scene scene-mid native-items'>{children}</div>
      {location && <button type='button' className={'world-return' + (location === 'deep' ? ' world-return-deep' : outdoors ? ' world-return-look' : '')} onClick={() => leave.current()}>{location === 'above' ? '↓' : '↑'} {t(location === 'deep' ? 'deepReturn' : 'back')}</button>}
      {outdoors && (
        <div className='pen-look'>   {/* (on a touch screen: one finger walks Arthur, so these move the view) */}
          {([[-1, 'up', location === 'deep' ? 'lookHigher' : location === 'below' ? 'lookGround' : 'lookSky'], [1, 'down', location === 'above' ? 'lookGround' : location ? 'lookDeeper' : 'lookUnder']] as const).map(([dir, way, label]) => (
            <button key={way} type='button' disabled={end === dir} aria-label={t(label)} title={t(label)} onClick={() => look.current(dir)}>
              <img className='pixel' src={`/assets/raw/pen_arrow_${way}.png`} alt='' draggable={false} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** times a second the pen is drawn behind a game; how long its ground takes to go to where the game wants it (ms); how far over the lip of the soil Bóbr stands in one */
const HELD_HZ = 5, SINK_MS = 700, HELD_FEET = 16;
export function mountNativePen(cv: HTMLCanvasElement, setLocation: (place: string) => void, leave: { current: () => void }, look: { current: (dir: 1 | -1) => void } = { current: () => {} }, setEnd: (end: -1 | 0 | 1) => void = () => {}, words: (key: string) => string = (key) => key, /** it is the onboarding's picture (see NativePen): told when all of it is drawn */ intro?: () => void) {
  const host = cv.parentElement!, card = host.closest<HTMLElement>('.pen-card, .ob-sprite')!, g = cv.getContext('2d')!;
  const painter = createValleyPainter(() => {}), surface = createSurface(painter);
  let terrain: TerrainArt | undefined;
  loadTerrain().then(art => { terrain = art; }, () => { /* Use the procedural cutaway if offline. */ });
  const chunks = new Map<number, ReturnType<typeof makeChunk>>(), images = new Map<string, HTMLImageElement>();
  const previous = new WeakMap<Resident, { img: HTMLImageElement; f: ReturnType<typeof actorFrame> }>();
  const pending: Colonies = {};
  const snapshot = (entry: ReturnType<typeof makeChunk>) => {
    if (!entry.dirty) return;
    pending[entry.data.id] = colonySave(entry.data, entry.population, Date.now());
    entry.dirty = false;
  };
  const save = () => {
    chunks.forEach(snapshot);
    if (Object.keys(pending).length) {
      actions.savePenColonies({ ...pending });
      for (const id of Object.keys(pending)) delete pending[+id];
    }
  };
  let lastSave = 0, month = 0, day = 0, nextFlight = 9, snow = 0;
  let env: Env = envAt(Date.now(), new Date().getMonth());
  let flock: ReturnType<typeof createFlyby>;
  const image = (url: string) => {
    let img = images.get(url);
    if (!img) {
      img = new Image();
      img.src = url;
      images.set(url, img);
    }
    if (images.size > 160) images.delete(images.keys().next().value!);
    return img.complete && img.naturalWidth ? img : null;
  };
  // What stands on the ground in this frame, noted as it is drawn, so that Arthur can pass behind it. (Flat things, a rug or a pool, never hide anyone.)
  const cover: Cover[] = [], behind = createBehind();
  let covering = false;
  const solids = createSolids(painter, image);
  const torchScene = createTorchScene(), relight = createRelight(), lighter = createLighter();
  let glowAt = { now: 0, place: '' };
  // Arthur's fishing (domain/fishing.ts). The fish on his line is one of those that live here, taken out of its place meanwhile, or a stranger from farther off, which swims away again.
  let line: { fish: Hooked; of: Resident | null } | null = null;
  const strays: { id: string; x: number; y: number; dir: number }[] = [], REACHES = 150;
  const waters: Waters = {
    image,
    open: (x) => { const c = generateChunk(Math.floor(x / CHUNK)), at = x - Math.floor(x / CHUNK) * CHUNK, [a, b] = openWater(c); return c.water && at >= (a && a + 14) && at <= (b < CHUNK ? b - 14 : b); },
    lure(x) {
      const index = Math.floor(x / CHUNK), book = store.getState().fish, dark = night > .52;
      const far = W / 2 + 60, room = fishRoom(x, far), near: { a: Resident; x: number }[] = [];
      for (let i = index - 1; i <= index + 1; i++) for (const a of chunks.get(wrapChunk(i))?.animals ?? []) {
        const at = i * CHUNK + a.x;
        if (a.species.id.startsWith('FISH-') && a.state !== 'sleep' && Math.abs(at - x) < REACHES && at >= room[0] && at <= room[1]) near.push({ a, x: at });
      }
      const local = near.length && Math.random() < .65 ? pickFish(book, near.map((n) => n.a.species.id), false, Math.random()) : null, one = near.find((n) => n.a.species.id === local);
      const region = generateChunk(index).region, id = one?.a.species.id ?? pickFish(book, roster.filter((s) => s.id.startsWith('FISH-') && s.regions.includes(region) && (dark || !NIGHT_FEEDERS.has(s.id) || Math.random() < .5)).map((s) => s.id), dark, Math.random());
      if (!id) return null;
      const species = one?.a.species ?? roster.find((s) => s.id === id)!, left = x - room[0], right = room[1] - x;
      // (from out of sight, on a side where there is water that far: the other may be a bank)
      const side = left < far && right < far ? (left > right ? -1 : 1) : left < far ? 1 : right < far ? -1 : Math.random() < .5 ? -1 : 1;
      const fish: Hooked = {
        id, name: species.name, cm: sizeOf(id, Math.random()), dir: -side, room, x: one?.x ?? (side < 0 ? room[0] : room[1]), y: one?.a.y ?? HOOK + 12 + Math.random() * 25,
        free() {
          if (line?.fish !== fish) return;
          line = null;
          if (one) {
            const { a } = one, home = Math.floor(fish.x / CHUNK), c = generateChunk(home);
            if (wrapChunk(home) === wrapChunk(Math.floor(one.x / CHUNK))) a.x = fish.x - home * CHUNK;
            a.y = Math.max(16, fish.y); a.state = 'flee'; a.remaining = 1.8;
            a.target = { x: swimX(c, a.x < 128 ? 225 : 30), y: 60 };
          } else {
            const [a, b] = fishRoom(fish.x, far), dir = fish.x < viewLeft + W / 2 ? -1 : 1;
            strays.push({ id, x: fish.x, y: Math.max(16, fish.y), dir: (dir < 0 ? fish.x - a : b - fish.x) < far ? -dir : dir });   // (away, but not into a bank)
          }
        },
      };
      line = { fish, of: one?.a ?? null };
      return fish;
    },
  };
  const stamp: Stamp = (id, x, y, corner) => {
    const e = painter.catalog?.byId.get(id), page = e && painter.page(e);
    if (!e || !page) return;
    const [u, v, w, h] = e.rect;
    const sx = corner ? x : x - e.pivot[0], sy = corner ? y : y - e.pivot[1];
    // (out on the ground the sun or the moon shades it, if it has a normal map)
    const open = covering && !corner && y <= viewFloor + 4, normal = open ? painter.normalPage(e) : null, lit = normal && lighter.lit(e, page, normal, penView.light, false);
    if (lit) g.drawImage(lit, sx, sy);
    else g.drawImage(page, u, v, w, h, sx, sy, w, h);
    if (covering && !corner && !FLAT.has(id)) cover.push({ foot: y, span: [sx, sx + w], rise: [sy, sy + h], draw: (c) => lit ? c.drawImage(lit, sx, sy) : c.drawImage(page, u, v, w, h, sx, sy, w, h), cuts: (near, add) => {
      const cut = near(y, sx, sx + w) ? reliefOf('s|' + id + (normal ? '|n' : ''), page, normal, e.rect) : null;
      if (cut) add({ foot: y, cut, x: sx, y: sy });
    } });
    return { w, h, px: e.pivot[0], py: e.pivot[1] };
  };
  // Lantern and torch light, indoors and underground (penLamps.ts).
  const sprite = (id: string, normal: boolean): Sprite | null => {
    const e = painter.catalog?.byId.get(id), img = e && (normal ? painter.normalPage(e) : painter.page(e));
    return e && img ? { img, rect: e.rect, pivot: e.pivot } : null;
  };
  const roomLight = createRoomLight({ albedo: (id) => sprite(id, false), normal: (id) => sprite(id, true), name: (id) => painter.catalog?.byId.get(id)?.name ?? '' });
  const noFurniture: readonly never[] = [];
  let furnished: readonly unknown[] = noFurniture, furnishedRev = 0;
  type Entry = ReturnType<typeof makeChunk>;
  const caves = new WeakMap<Entry, { key: string; lamps: CaveLamp[]; light: CavePictures | null }>(), soils = createSoilMaker();
  let cavesMade = 0;
  /** the caves and their light are left out while the view walks along the ground (they are most of the picture's lighting, and nobody looks at them then): how much of them is there, 0 to 1, and when the view last moved */
  let deepIn = 1, movedAt = -Infinity, wasLeft = NaN;
  const caveKey = ({ population: { dig, warren } }: Entry) => Math.floor(dig * 4) + '|' + Math.floor(warren * 4);
  /** the soil's picture, here and now */
  const localSheets = new Map<number, SoilSheet | undefined>();
  const paintHere = (entry: Entry, edits: DigEdit[]) => {
    const region = entry.data.region;
    if (!localSheets.has(region)) {
      localSheets.set(region, undefined);
      soilSheet(region).then(sheet => {
        if (!sheet || !localSheets.has(region)) return;
        localSheets.set(region, sheet);
        for (const part of chunks.values()) {
          if (part.data.region === region && part.soil && part.art !== 'worker') paintHere(part, part.edits);
        }
      });
    }
    const soil = paintSoil(entry.data, jobOf(entry.population), terrain, edits, localSheets.get(region));
    letGo(entry.soil);
    Object.assign(entry, { soil, art: terrain, edits, ...dugOf(entry.population) });
  };
  /** has the worker make a chunk's soil and cave light, or paints the soil here if there is none */
  const prepare = (entry: Entry) => {
    if (entry.soil || entry.asked) return;
    const { edits, population } = entry, had = dugOf(population), key = caveKey(entry);
    entry.asked = soils.ask({ id: entry.data.id, edits, dug: jobOf(population), soil: true, cave: true }, (made) => {
      if (made && chunks.get(entry.data.id) !== entry) { letGo(made.soil); dropCave(made.cave); return; }   // (walked away from meanwhile)
      if (!made?.soil) return void (entry.soil ?? paintHere(entry, entry.edits));
      if (entry.soil || entry.edits !== edits) return;   // (it has been dug in since, and painted here)
      Object.assign(entry, { soil: made.soil, art: made.art ? 'worker' : undefined, ...had });
      caves.set(entry, { key, lamps: caveLamps(entry.data), light: made.cave });
    });
    if (!entry.asked) paintHere(entry, edits);
  };
  /** a chunk's lamps and their light; null until its turn comes (one chunk a frame is worked out) */
  const caveOf = (entry: ReturnType<typeof makeChunk>) => {
    const key = caveKey(entry), had = caves.get(entry);
    if (had?.key === key || cavesMade > 0) return had;
    cavesMade++;
    const lamps = had?.lamps ?? caveLamps(entry.data), dug = jobOf(entry.population), made = { key, lamps, light: had?.light ?? null };
    caves.set(entry, made);   // (the old light stays until the new one is there)
    if (!soils.ask({ id: entry.data.id, edits: entry.edits, dug, soil: false, cave: true }, (done) => {
      if (caves.get(entry) !== made) return void dropCave(done?.cave);
      const old = made.light;
      made.light = done ? done.cave : paintCave(entry.data, dug);
      if (old !== made.light) dropCave(old);
    })) made.light = paintCave(entry.data, dug);
    return made;
  };
  // The ranges, the land and the stars are kept, each on a sheet of its own, until something about them changes.
  const layers = (['ranges', 'land'] as const).map((kind) => { const c = document.createElement('canvas'); return { kind, c, g: c.getContext('2d')!, key: '' }; });
  const starSheet = document.createElement('canvas'), sg = starSheet.getContext('2d')!;
  let starKey = '', placedKey = '', starDate = new Date(NaN);
  let rev = 0, zoomNow = 0, offsetX = 0, offsetY = 0, unit = 1, W = 0, H = 0, dpr = 0, dirty = true, avatar: HTMLCanvasElement | null = null;
  let sky: Sky = { stars: [], lines: [] };
  let viewLeft = 0, viewFloor = 0, insideRoom = -1, suppress = false;
  let shade = -1, last = 0, clock = 0, acc = 0, skyAt = -Infinity, night = 0, sunX = 0, sunUp = 0;
  let depth = 0, horizontal = 0, inside = '', trip = store.getState().valley.trip;
  // Evidence the animals leave: tracks where they walk, signs where they fed. Fades in a couple of minutes; a tap on one names its maker and goes in the field notes.
  type Mark = { x: number; back: number; kind: 'track' | 'feed'; species: string; name: string; born: number };
  const marks = new Map<number, Mark[]>(), lastPrint = new WeakMap<Resident, number>(), lastFeed = new WeakMap<Resident, number>();
  const markHits: { x: number; y: number; mark: Mark }[] = [];
  let hover: { x: number; y: number } | null = null, constellationName: { text: string; x: number; y: number; /** how far above that point its foot is */ clear: number } | null = null;
  /** the constellation last tapped (its name stays a while), and the one under a point of the sky as last drawn */
  let picked: { figure: string; x: number; y: number; depth: number; side: number; until: number } | null = null, figureUnder: (x: number, y: number, reach: number) => string | undefined = () => undefined;
  let flash: { text: string; x: number; y: number; until: number } | null = null;
  const say = (text: string, x: number, y: number) => { flash = { text, x, y, until: clock + 3.2 }; };
  const hits: Hit[] = [], targets: { a: Resident; key: string; x: number; y: number; w: number; h: number }[] = [];
  const start = Date.now();
  const nativeSky = penFlag('oldclouds') ? null : createNativeSky(host);   // (the clouds, from the shared atmosphere: src/atmosphere)
  const ambience = penAmbience();
  let visible = true;
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (!visible) ambience.stop();
    })
    : null;
  observer?.observe(host);
  const ro = new ResizeObserver(() => {
    dirty = true;
  });
  ro.observe(host);
  /** the view on its way up or down (`side`: how far along the valley it had gone, which it comes back from) */
  let glide: { from: number; to: number; side: number; /** the frame it set off in (-1: not yet) */ at: number } | null = null;
  /** where the arrows stop: among the stars, at the ground, where the soil fills the picture, and at each layer of the earth under it */
  const skyStop = () => -Math.round(H * SKY_TOP), soilStop = () => Math.min(610, Math.round(H * .42) + GROUND_EXTRA);
  /** where the lip of the soil is in the picture while the view is at the ground */
  const rest = () => Math.round(H * .63) + GROUND_EXTRA;
  const stops = () => [skyStop(), 0, ...deepStops(H, rest(), soilStop())];
  const deep = createDeep();   // (the rock under the soil, down to the planet's middle)
  const change = (kind: string, offset = 0) => {
    glide = null;
    if (kind !== inside) penView.transition = { entering: !!kind, at: performance.now() };
    inside = kind;
    depth = offset;
    if (!offset) horizontal = 0;
    penView.exploring = !!kind || offset !== 0;
    setLocation(kind || (offset > soilStop() + 60 ? 'deep' : offset > 0 ? 'below' : offset < 0 ? 'above' : ''));
    card.toggleAttribute('data-below', penView.exploring);
    card.toggleAttribute('data-inside', !!kind);
    card.toggleAttribute('data-aside', horizontal !== 0);
    setEnd(kind || !offset ? 0 : lookStop(offset, offset > 0 ? 1 : -1, stops()) !== null ? 0 : offset > 0 ? 1 : -1);
  };
  const glideTo = (to: number) => { glide = { from: depth, to, side: horizontal, at: -1 }; };
  look.current = (dir) => {
    if (inside || scopeIsOn() || !H || penView.actors?.angling) return;
    // (pressed again on the way: on to the stop after)
    const to = lookStop(glide && (glide.to - depth) * dir > 0 ? glide.to : depth, dir, stops());
    if (to !== null) glideTo(to);
  };
  let fade = 0, introFeet = '', introDone = false, introFrom = 0;
  // A game has the pen (penView.hold): its ground goes to where Bóbr stands in the game, and it is drawn only a few times a second, or not at all once it is whole (penView.holdStill).
  let playing = false, sunk = 0, sunkFrom = 0, sunkAt = -1e9, sunkTo = 0, complete = false;
  /** every piece of the picture is there */
  const drawnWhole = () => {
    if (!painter.ready || !surface.settled(viewLeft, W)) return false;
    for (let index = Math.floor((viewLeft - 60) / CHUNK); index <= Math.floor((viewLeft + W + 60) / CHUNK); index++) if (!chunks.get(wrapChunk(index))?.soil) return false;
    return true;
  };
  /** how much lower than usual the ground is, for the game that has the pen or on the way there and back */
  const sink = (now: number, still: boolean) => {
    if (playing && penView.bare) sunkTo = Math.round(H * .04) + GROUND_H - GROUND_EXTRA;   // (the hills stand just over the road)
    else if (!playing) sunkTo = 0;
    else if (penView.holdFeet >= 0) sunkTo = Math.round(penView.holdFeet / unit) + HELD_FEET - Math.round(H * .63) - GROUND_EXTRA;
    return sunk = Math.round(sunkFrom + (sunkTo - sunkFrom) * (still ? 1 : ease((now - sunkAt) / SINK_MS)));
  };
  // Up the ladder, down the trapdoor: the same house, another level, with a short fade between.
  const goLevel = (n: number) => {
    insideRoom = roomKey(roomChunk(insideRoom), n);
    penView.build.selected = null;
    if (!penView.actors?.live) fade = 1;   // (Arthur's comings and goings have a fade of their own)
  };
  /** whether everything moves (nobody asked for less) */
  let lively = true;
  /** Arthur, if he can be seen going through a door now */
  const walker = () => lively && !penView.build.open && (!penView.exploring || inside) && penView.actors?.live ? penView.actors : null;
  leave.current = () => {
    if (!inside) return glideTo(0);
    if (insideRoom >= 0 && roomLevel(insideRoom) > 0) {
      const out = hits.find((h) => h.key === 'go0');
      if (out) enter(out); else goLevel(0);
    } else if (!walker()?.go('front', () => change(''))) change('');
  };
  const scroll = (dy: number) => {
    if (!penView.build.onRow && !inside && !scopeIsOn() && !penView.actors?.angling) change('', Math.max(skyStop(), Math.min(deepest(H, rest()), Math.round(depth + dy / unit))));   // (below 0: looking up, the floor drops and more sky shows)
  };
  if (import.meta.env.DEV) {   // (a test hook: walk into an entrance without finding its door)
    (window as unknown as { __penEnter?: (kind: string, id: number) => void }).__penEnter = (kind, id) => {
      insideRoom = id;
      change(kind);
    };
    (window as unknown as { __penEnv?: () => unknown }).__penEnv = () => ({ env, snow });   // (and one to read the weather it is drawing)
  }
  penView.pan = scroll;
  penView.panX = (dx) => {
    if (depth) { horizontal += Math.round(dx / unit); card.toggleAttribute('data-aside', horizontal !== 0); }
    else if (inside) {
      horizontal = Math.max(
        -Math.min(130, W / 2 - 36),
        Math.min(Math.min(130, W / 2 - 36), horizontal - Math.round(dx / unit)),
      );
    }
  };
  const key = (e: KeyboardEvent) => {
    if (penView.hold || scopeIsOn() || (e.target as Element)?.closest?.('input,textarea,select,[contenteditable],[role=dialog]')) return;
    if (penView.build.open) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo.pop()?.();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && penView.build.selected) {
        e.preventDefault();
        takeBack(penView.build.selected, inside ? insideRoom : -1);
        return;
      }
    }
    if (e.key === 'Escape' && penView.exploring) {
      e.stopImmediatePropagation();
      leave.current();
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') penView.panX?.(e.key === 'ArrowRight' ? -10 : 10);
    if (e.key === 'Enter' && !penView.build.onRow && !inside && !(e.target as Element)?.closest?.('button,a,[role=button]')) {
      const nearest = hits.filter((h) =>
        h.x > 0 && h.x < W && h.y > 0 && h.y < H
      ).sort((a, b) => Math.abs(a.x - W / 2) - Math.abs(b.x - W / 2))[0];
      if (nearest) {
        enter(nearest);
      }
    }
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      scroll(e.key === 'PageDown' ? 90 : -90);
      e.preventDefault();
    }
  };
  const wheel = (e: WheelEvent) => {
    if (penView.hold) return;   // (the chat and the games scroll by themselves)
    if (e.shiftKey || document.documentElement.classList.contains('pen-full')) {
      e.preventDefault();
      scroll(e.deltaY);
    }
  };
  const scopes = (): ScopeBird[] => {
    const rect = cv.getBoundingClientRect();
    return targets.map(({ a, key, x, y, w, h }) => ({
      key,
      x: rect.left + x * unit,
      y: rect.top + y * unit,
      w: w * unit,
      h: h * unit,
      draw(ctx, cx, cy, zoom, ratio) {
        const f = actorFrame(a, clock), img = image(f.url);
        if (!img) return;
        ctx.save();
        ctx.translate(cx, cy);
        const k = Math.max(1, Math.round(unit * zoom * ratio));
        ctx.scale(k, k);
        blitActor(ctx, img, f, 0, f.foot - Math.floor(f.h / 2), a.dir);
        ctx.restore();
      },
      observe() {
        const { id, name, zone } = a.species, m = mindOf(a);
        if (clock >= a.seenUntil) {
          a.seenUntil = clock + 20;
          if (zone === 'bird') actions.caughtBird(id);
          const act = actOf(a.state), rare = RARE_SPECIES.test(name);
          actions.fieldNote(id, act, rare);
          const entry = chunks.get(+key.split('-')[0]);
          if (entry && entry.population.parent === a && nursery(entry.population, entry.data)) actions.fieldNote(id, 'young', rare);
        }
        // What it is doing and what is on its mind, in a few words.
        const word = a.state === 'feed' || a.state === 'forage' ? 'feeding' : a.state === 'sleep' ? 'asleep' : a.state === 'flee' ? 'fleeing' : a.state === 'groom' ? 'grooming' : a.state === 'stretch' ? 'stretching' : a.state === 'stalk' || a.state === 'chase' ? 'hunting' : a.state === 'alert' ? 'alert' : a.state === 'dig' ? 'digging' : '';
        const mood = m.fear > .5 ? 'afraid' : a.hunger > .7 ? 'hungry' : m.thirst > .7 ? 'thirsty' : m.energy < .2 ? 'tired' : m.bold > .75 ? 'bold' : m.bold < .35 ? 'timid' : m.curious > .75 ? 'curious' : '';
        return [name, word, mood].filter(Boolean).join(' · ');
      },
    }));
  };
  /** through a door or up a ladder: Arthur walks there and goes in, if he is about */
  const enter = (hit: Hit) => { if (!hit.way || !walker()?.go(hit.way(), () => arrive(hit))) arrive(hit); };
  const arrive = (hit: Hit) => {
    if (hit.kind === 'below') {
      // Looking into a burrow: its owner goes in the notebook as seen at home.
      const home = hit.key.startsWith('hole') ? chunks.get(+hit.key.slice(4))?.population.parent : undefined;
      if (home && !departed.has(home)) actions.fieldNote(home.species.id, 'burrow', RARE_SPECIES.test(home.species.name));
      change('', Math.max(0, Math.round(depth + hit.y - H * 0.32 + 60)));
      horizontal += Math.round(hit.x - W / 2);
    } else if (hit.kind === 'way') goLevel(+hit.key.slice(2));
    else {
      insideRoom = hit.key.startsWith('door') ? +hit.key.slice(4) : -1;
      change(hit.kind);
    }
  };
  /** a door or ladder under a point, its triangle included */
  const doorAt = (x: number, y: number) => hits.find((p) => p.mark !== undefined && ((Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2) || (Math.abs(x - p.x) < 12 && Math.abs(y - p.mark) < 12)));
  const animalAt = (x: number, y: number) => targets.find((p) =>
    Math.abs(x - p.x) < Math.max(10, p.w * 0.4) && Math.abs(y - p.y) < Math.max(10, p.h * 0.38)
  );
  const click = (e: MouseEvent) => {
    if (suppress) {
      suppress = false;
      return;
    }
    if (penView.hold) return;   // (a tap in the game)
    if (scopeIsOn() || (e.target as Element).closest('button,a,.emoticon,.disc-layer,.pen-needs,.pen-inv,.pen-build')) return;
    const rect = cv.getBoundingClientRect(), x = (e.clientX - rect.left) / unit, y = (e.clientY - rect.top) / unit;
    // Arthur's company stands in Bóbr's place. While building, taps build.
    const actors = !penView.build.open && (!penView.exploring || inside) && penView.actors?.live ? penView.actors : null;
    const overWay = !!doorAt(x, y);
    if (actors?.tap(x, y, overWay)) return;
    const b = penView.actors?.live ? null : avatar?.getBoundingClientRect();
    if (b && e.clientX >= b.left && e.clientX < b.right && e.clientY >= b.top && e.clientY < b.bottom) return;
    if (intro) {
      const animal = animalAt(x, y);
      if (animal) setScope(true, animal.key);
      return;
    }
    const { tool, row } = penView.build;
    if (tool?.startsWith('soil:')) {
      if (inside || tool === 'soil:inspect') return;
      const worldX = Math.floor(viewLeft + x), id = wrapChunk(Math.floor(worldX / CHUNK));
      const px = ((worldX % CHUNK) + CHUNK) % CHUNK, py = Math.floor(y - viewFloor);
      const c = chunks.get(id)?.data;
      const brush = +tool.slice(5);
      if (!c || py < (!brush || brush === ENTRANCE ? -12 : c.water ? 146 : 0) || py >= 768) return say('↓', x, y);
      const old = store.getState().valley.excavations?.[id]?.edits ?? unedited;
      let next: DigEdit[];
      if (!brush) {
        const near = old.map((p, i) => ({ i, d: Math.hypot(px - p.x, py - p.y) }))
          .filter(p => p.d <= 26).sort((a,b) => a.d - b.d || b.i - a.i)[0];
        if (!near) return say('×', x, y);
        next = old.filter((_, i) => i !== near.i);
      } else {
        const edit = {x: px, y: brush === ENTRANCE ? (c.water ? 134 : 0) : py, tool: brush};
        if (changesRoutes(edit) && !excavate(generateChunk(id), [edit])) return say('×', x, y);
        next = [...old, edit];
      }
      if (!actions.editSoil(id, next)) return say('×', x, y);
      const revert = () => {
        actions.editSoil(id, old);
        redo.push(() => { actions.editSoil(id, next); undo.push(revert); });
      };
      remember(revert);
      return;
    }
    if (tool && inside && insideRoom >= 0) {
      const way = hits.find((p) => p.kind === 'way' && Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2);
      if (way) return enter(way);
      // Furnishing a room: the foot goes where it was tapped, measured from the room's middle and floor line.
      const fx = Math.round(x - Math.floor(W / 2)), fy = Math.round(y - Math.round(H * .67));
      if (tool === 'erase') {
        const near = (store.getState().valley.rooms?.[insideRoom] ?? []).map((f) => ({ f, d: Math.hypot(f.x - fx, f.y - fy + 18) }))
          .filter((o) => o.d < 34).sort((a, b) => a.d - b.d)[0];
        if (near) takeBack(near.f.id, insideRoom);
      } else {
        const made = actions.roomPlace(insideRoom, tool, fx, fy), at = insideRoom;
        if (made) remember(() => void actions.roomRemove(at, made));
      }
      return;
    }
    if (tool && !inside && !depth) {
      // Free building: the menu's pick goes where the pen was tapped, in the chosen row.
      const at = (viewLeft + x) / CHUNK;
      if (tool === 'erase') {
        const hit = pickAt(x, y);
        if (hit) takeBack(hit.id, -1);
      } else {
        const made = actions.buildPlace(tool, {}, at, DEPTH_ROWS[row]);
        if (made) remember(() => void actions.buildRemove(made));
        else say(words('bdFull'), x, y);
      }
      return;
    }
    if (penView.build.onRow) return; // Move mode in the catalogue toolbar keeps taps in the editor.
    const hit = doorAt(x, y) ?? hits.find((p) => Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2);
    if (hit) {
      enter(hit);
      return;
    }
    const animal = animalAt(x, y);
    if (animal) { setScope(true, animal.key); return; }
    // Tracks and feeding signs: a tap reads them (who made them) and writes them in the field notes.
    const sign = markHits.find((p) => Math.abs(x - p.x) < 9 && Math.abs(y - p.y) < 7);
    if (sign) {
      const m = sign.mark;
      actions.fieldNote(m.species, m.kind === 'track' ? 'tracks' : 'feeding', RARE_SPECIES.test(m.name));
      say(m.name + (m.kind === 'track' ? ' tracks' : ' feeding sign'), sign.x, sign.y - 8);
      return;
    }
    // Looking up or down: the ground, or the soil under it, brings the view back, and Arthur sets off for where it was tapped.
    // (not the rock far under it: there is a button for that)
    if (depth && !inside && !tool && !penView.build.open && y >= viewFloor - BACK - 8 && y < viewFloor + SOIL_H) {
      picked = null;
      penView.actors?.walk(x, Math.min(y, viewFloor - FRONT));
      return glideTo(0);
    }
    // A constellation: its name stands clear of the finger for a while. A tap on empty sky puts it away.
    const figure = inside || tool ? undefined : figureUnder(x, y, Math.max(9, 24 / unit));
    picked = figure ? { figure, x, y, depth, side: horizontal, until: performance.now() + NAME_MS } : null;
    if (figure) return;
    if (!actors?.fish(x, y)) actors?.walk(x, y);
  };
  // Build mode with nothing in hand: pick something up and drag it. Sideways moves it along; up and down moves it between depths outdoors, or within the room indoors.
  // Undo (Ctrl+Z) for what was built, moved or taken back here; Delete takes back what is picked up.
  const undo: (() => void)[] = [];
  const remember = (back: () => void) => {
    redo.length = 0;
    undo.push(back);
    if (undo.length > 60) undo.shift();
  };
  const redo: (() => void)[] = [];
  penView.build.undo = () => undo.pop()?.();
  penView.build.redo = () => {
    const action = redo.pop();
    if (action) action();
  };
  penView.build.changeRow = (row) => {
    const b = penView.build;
    if (b.tool || !b.selected || inside) return;
    const placed = store.getState().valley.placed.find(p => p.id === b.selected);
    if (!placed || placed.depth === DEPTH_ROWS[row]) return;
    actions.buildMove(placed.id, placed.x, DEPTH_ROWS[row]);
    remember(() => {
      actions.buildMove(placed.id, placed.x, placed.depth);
      if (b.selected === placed.id) b.onRow?.(Math.min(3, Math.floor(placed.depth * 4)));
    });
  };
  penView.build.surface = () => change('');
  penView.build.underground = () => {
    if (inside) insideRoom = -1;
    if (inside || glide || depth < 100 || depth > 610) change('', soilStop());
  };
  const takeBack = (id: string, room: number) => {
    const st = store.getState().valley;
    if (room >= 0) {
      const f = st.rooms?.[room]?.find((x) => x.id === id);
      if (f && actions.roomRemove(room, id)) remember(() => void actions.roomRestore(room, f));
    } else {
      const b = st.placed.find((x) => x.id === id);
      if (b && actions.buildRemove(id)) remember(() => void actions.buildRestore(b));
    }
    if (penView.build.selected === id) penView.build.selected = null;
  };
  type Drag = { room: boolean; id: string; sx: number; sy: number; x: number; y: number; row: number; depth: number; moved: boolean };
  let drag: Drag | null = null;
  const pickAt = (px: number, py: number): { room: boolean; id: string; x: number; y: number; row: number; depth: number } | null => {
    const entry = (id: string) => painter.catalog?.byId.get(id);
    const inside_ = (e: NonNullable<ReturnType<typeof entry>>, fx: number, fy: number, flip = false) => {
      const [, , w, h] = e.rect;
      const x = fx - (flip ? w - 1 - e.pivot[0] : e.pivot[0]), y = fy - e.pivot[1];
      if (px < x || px >= x + w || py < y || py >= y + h) return false;
      const page = painter.page(e);
      if (!page) return false;
      const cut = reliefOf('pick|' + e.id, page, null, e.rect);
      const dx = Math.floor(px - x);
      return !cut || !!cut.left[Math.floor(py - y) * w + (flip ? w - 1 - dx : dx)];
    };
    if (inside && insideRoom >= 0) {
      const cx = Math.floor(W / 2), base = Math.round(H * .67);
      for (const f of [...(store.getState().valley.rooms?.[insideRoom] ?? [])].sort((a, b) => b.y - a.y)) {
        const e = entry(f.entry);
        if (e && inside_(e, cx + f.x, base + f.y)) return { room: true, id: f.id, x: f.x, y: f.y, row: 0, depth: 0 };
      }
      return null;
    }
    if (inside || depth) return null;
    const mid = Math.floor(W / 2), center = (viewLeft + mid) / CHUNK;
    // Reverse the row painter's depth, X and insertion order at the valley seam too.
    for (const b of [...store.getState().valley.placed].reverse().sort((a, c) => c.depth - a.depth || valleyDelta(c.x, center) - valleyDelta(a.x, center))) {
      const e = entry(b.entry), row = Math.min(3, Math.floor(b.depth * 4));
      const fx = valleyDelta(b.x, center) * CHUNK + mid, fy = viewFloor + ROW_FEET[row] - Math.round((1 - Math.min(1, b.depth * 4 - row)) * 6);
      if (e && inside_(e, Math.round(fx), fy, b.flip)) return { room: false, id: b.id, x: b.x, y: 0, row, depth: b.depth };
    }
    return null;
  };
  const down = (e: PointerEvent) => {
    const b = penView.build;
    if (!b.open || b.tool || scopeIsOn() || (e.target as Element).closest('button,a,.emoticon,.disc-layer,.pen-needs,.pen-inv,.pen-build')) return;
    const rect = cv.getBoundingClientRect(), x = (e.clientX - rect.left) / unit, y = (e.clientY - rect.top) / unit;
    const hit = pickAt(x, y);
    b.selected = hit?.id ?? null;
    if (!hit) return;
    if (!hit.room) b.onRow?.(hit.row);
    drag = { ...hit, sx: e.clientX, sy: e.clientY, moved: false };
    suppress = true;
    e.stopPropagation();
    e.preventDefault();
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    if (e.pointerType === 'mouse' && !e.buttons) {   // (the button came up where nothing saw it)
      up();
      return;
    }
    const dx = (e.clientX - drag.sx) / unit, dy = (e.clientY - drag.sy) / unit;
    if (Math.abs(dx) + Math.abs(dy) >= 1) drag.moved = true;
    if (!drag.moved) return;
    if (drag.room) actions.roomMove(insideRoom, drag.id, Math.round(drag.x + dx), Math.round(drag.y + dy));
    else {
      const row = Math.max(0, Math.min(3, drag.row + Math.round(dy / 10)));
      actions.buildMove(drag.id, drag.x + dx / CHUNK, DEPTH_ROWS[row]);
      penView.build.onRow?.(row);
    }
    e.stopPropagation();
  };
  const up = () => {
    if (drag?.moved) {
      const { room, id, x, y, depth } = drag, at = insideRoom;
      remember(() => {
        if (room) actions.roomMove(at, id, x, y);
        else {
          actions.buildMove(id, x, depth);
          if (penView.build.selected === id) penView.build.onRow?.(Math.min(3, Math.floor(depth * 4)));
        }
      });
    }
    drag = null;
    setTimeout(() => {
      suppress = false;   // (a drag that ends off the pen sends no click)
    }, 0);
  };
  /** the soil's lowest rock, for the first of the deep squares to go on from */
  const bedrock = () => {
    if (!terrain) return undefined;
    const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    k.canvas.width = k.canvas.height = 128;
    k.fillStyle = terrain.patterns[15];
    k.fillRect(0, 0, 128, 128);
    return k.getImageData(0, 0, 128, 128).data;
  };
  let deepSave = 0;
  /** Down the right-hand side, all sixteen layers and a mark at the one in view; beside it its name and how deep that is in the real Earth. */
  const gauge = (floor: number, left: number) => {
    const y = Math.max(0, Math.round(H / 2) - floor), n = layerAt(y), { top, bottom, key } = LAYERS[n], c = n ? null : generateChunk(wrapChunk(Math.floor((left + W / 2) / CHUNK)));
    bar(HUES, n, (y - top) / (bottom - top), words('deep_' + (c?.marine ? 'sea' : c?.water ? 'lake' : key)), depthText(y));
  };
  /** the same on the way up: the parts of the air, as far as space */
  const airGauge = (up: number, clouds: number, thin: number) => {
    const air = airAt(up, clouds, thin), n = air && AIR.length - 1 - air.layer;   // (the lowest at the foot)
    if (air) bar(AIR_HUES, n!, 1 - air.part, words('air_' + AIR[air.layer].key), (air.km < 10 ? air.km.toFixed(1) : Math.round(air.km)) + ' km');
  };
  const bar = (hues: readonly string[], n: number, part: number, name: string, far: string) => {
    const count = hues.length, size = Math.max(4, Math.min(9, Math.floor(H * .5 / 16))) * 16 / count, x = W - 9, y0 = Math.round((H - size * count) / 2);
    g.save();
    g.fillStyle = '#17111dd8';
    g.fillRect(x - 2, y0 - 2, 8, size * count + 3);
    for (let k = 0; k < count; k++) { g.globalAlpha = k === n ? 1 : hues === AIR_HUES ? .8 : .55; /* (the page darkens the sky at night) */ g.fillStyle = hues[k]; g.fillRect(x, y0 + k * size, 4, size - 1); }
    g.globalAlpha = 1;
    const at = y0 + Math.min(size * count - 2, Math.floor((n + part) * size));
    g.fillStyle = '#fff4c8';
    for (let k = 0; k < 4; k++) g.fillRect(x - 6 + k, at - 3 + k, 1, 7 - 2 * k);
    g.fillRect(x, at, 4, 1);
    g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
    const wn = Math.round(g.measureText(name).width), wf = Math.round(g.measureText(far).width), end = x - 9, by = at - 12;   // (beside the mark)
    g.fillStyle = '#17111dd8';
    g.fillRect(end - Math.max(wn, wf) - 7, by, Math.max(wn, wf) + 8, 25);
    g.fillStyle = '#fff4c8'; g.fillText(name, end - wn - 3, by + 4);
    g.fillStyle = '#d9a866'; g.fillText(far, end - wf - 3, by + 14);
    g.restore();
  };
  const profile = (window as { __penPerf?: PenPerf }).__penPerf;
  const draw = (now: number) => {
    mark();
    if (!visible || document.hidden) return;
    if (playing !== penView.hold) {
      playing = penView.hold;
      hover = picked = null;
      if (playing && (inside || depth)) change('');
      complete = false;
      sunkFrom = sunk; sunkAt = now;
    }
    if (playing && complete && !dirty && now - sunkAt > SINK_MS + 100 && devicePixelRatio === dpr && (penView.holdStill || now - last < 1000 / HELD_HZ)) return;
    const st = store.getState(), settings = st.settings.pen ?? DEFAULT_PEN;
    if (trip !== st.valley.trip) {
      trip = st.valley.trip;
      if (inside) leave.current(); else change('');
    }
    const still = !!st.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    lively = !still;
    if (dirty || devicePixelRatio !== dpr || penView.zoom !== zoomNow || !avatar?.isConnected) {
      dpr = devicePixelRatio || 1;
      dirty = false;
      rev++;
      zoomNow = penView.zoom;
      const size = grid(host.clientWidth, host.clientHeight, dpr, zoomNow);
      unit = size.unit;
      W = size.width;
      H = size.height;
      cv.width = starSheet.width = W;
      starKey = '';
      for (const l of layers) { l.c.width = W; l.c.height = 240; l.g.imageSmoothingEnabled = false; l.key = ''; }
      cv.height = H;
      cv.style.width = W * unit + 'px';
      cv.style.height = H * unit + 'px';
      g.imageSmoothingEnabled = false;
      const base = host.getBoundingClientRect();
      const sx = Math.round(base.left * dpr) / dpr - base.left, sy = Math.round(base.top * dpr) / dpr - base.top;
      cv.style.left = sx + 'px';
      cv.style.top = sy + 'px';
      avatar = card.querySelector<HTMLCanvasElement>('canvas.bobr-img');
      if (avatar) {
        const box = avatar.offsetParent?.getBoundingClientRect();
        offsetX = sx + base.left - (box?.left ?? 0);
        offsetY = sy + base.top - (box?.top ?? 0);
        avatar.style.width = avatar.width * (Math.max(1, Math.round(dpr) + zoomNow) / Math.max(1, Math.round(dpr))) + 'px';   // (one CSS pixel per texel, times the zoom step)
      }
      card.style.setProperty('--world-unit', String(unit));
      card.style.setProperty('--meadow-back', BACK * unit + 'px');
      card.style.setProperty('--meadow-span', MEADOW_SPAN * unit + 'px');
    }
    if (!W || !H) return;
    if (glide) {
      const on = glide;
      if (on.at < 0) on.at = now;
      const k = still ? 1 : (now - on.at) / lookMs(Math.abs(on.to - on.from) / H), e = ease(k);
      if (!on.to) horizontal = Math.round(on.side * (1 - e));
      change('', Math.round(on.from + (on.to - on.from) * e));
      if (k < 1) glide = on;
    }
    const dt = still ? 0 : Math.min(playing ? .25 : .1, (now - last) / 1000);
    last = now;
    clock += dt;
    acc += dt;
    snow = Math.max(0, Math.min(1, snow + dt * (env.snowing ? .06 : env.warmth < .2 ? -.0005 : -.02)));
    const ticks = Math.floor(acc * 20);
    acc -= ticks / 20;
    if (now - skyAt > 250) {
      skyAt = now;
      const date = penDay(penSkyTime(settings, Date.now(), start)), sun = sunAt(date), moon = moonBody(date, false);
      month = date.getMonth();
      env = envAt(Date.now(), new Date().getMonth(), [12, 13].includes(regionAt(penView.pos).region));
      day = Math.floor(date.getTime() / 86400000);
      night = nightness(sun);
      ambience.update({ night, rain: env.snowing ? 0 : env.precip, wind: settings.wind, windTime: still ? undefined : clock,
        birds: settings.birds, inside: !!inside, depth, height: H });
      nativeSky?.setTime(date, night);
      if ((night > .3 || depth < -H * .1) && !(Math.abs(date.getTime() - starDate.getTime()) < 30000)) starDate = date;   // (in half a minute they turn by half a pixel)
      sunX = sun.up > 0 ? sun.x : moon.x;
      sunUp = Math.max(sun.up, moon.up);
      const light = penLight(sun, moon, moonLit(moonPhase(date)), night);
      if (light.some((v, i) => v !== penView.light[i])) penView.light = light;   // (the same one while it has not moved: what it lights is kept by it)
      card.style.setProperty('--night', String(night));
      shade = -1;
      card.toggleAttribute('data-night', night > 0.005);
    }
    // The dark drawn over the scene at night is not for the soil, nor for the stars: it lifts as the view leaves the ground behind.
    const under = inside ? 1 : Math.max(0, Math.min(1, depth > 0 ? depth / 200 : (-depth / H - .5) / .7));
    if (under !== shade) card.style.setProperty('--scene-night', String(night * (1 - (shade = under))));
    if (!scopeIsOn()) penView.paintBobr?.(now, still);
    const pos = penView.pos + (depth ? horizontal / CHUNK : 0),
      mid = Math.floor(W / 2),
      left = Math.round(pos * CHUNK) - mid;
    viewLeft = left;
    const level = Math.round(H * (inside ? .67 : .63)) + (inside ? 0 : GROUND_EXTRA) - depth + sink(now, still), floor = intro ? Math.max(level, Math.min(H + 10, Math.round(212 / unit))) : level;   // (the onboarding on a phone held sideways: the ground is lower, so that he and his bubble fit over it)
    viewFloor = floor;
    penView.maxDepth = inside ? 1 : Math.max(0, Math.min(1, (H - Math.ceil(56 / unit) - (floor - 19)) / 16));   // (his feet stay above the bottom edge, whatever the zoom or the scroll)
    if (intro) penView.depth = .85;   // (toward the front of the meadow, where Bóbr starts at home)
    const feet = floor + (inside ? 12 : -meadowBack(penView.depth));
    penView.worldUnit = unit;
    card.style.setProperty('--world-floor', floor * unit + 'px');
    if (intro && introFeet !== (introFeet = feet * unit + 'px')) card.style.setProperty('--stand', introFeet);
    if (avatar) {
      // The ground follows the world grid. Bóbr stays at one CSS pixel per texel.
      const bw = avatar.width / unit, bh = avatar.height / unit;
      avatar.style.visibility = depth && (Math.abs(horizontal) + bw / 2 > W / 2 || feet < bh)
        ? 'hidden'
        : '';
      avatar.style.left = Math.round(offsetX + (mid + (inside ? horizontal : -horizontal)) * unit - avatar.width / 2) + 'px';
      avatar.style.top = Math.round(offsetY + feet * unit) - avatar.height + 'px';
    }
    cover.length = 0;
    covering = !!penView.actors?.live || (!inside && settings.birds);   // (the birds go behind things too)
    /** what Arthur cannot walk through, here */
    const blocks = () => {
      if (!penView.actors) return [];
      if (inside) return solids.room(inside + ':' + insideRoom, pieces(inside, { chunk: roomChunk(insideRoom), level: roomLevel(insideRoom) }, W), st.valley.rooms?.[insideRoom] ?? noFurniture, IN_BACK);
      return solids.outdoors({ left, w: W, built: st.valley.placed, trees: settings.trees ?? DEFAULT_TREES, buildings: settings.valeBuildings ?? true, sign: penView.signOn, chunk: (id) => chunks.get(id)?.data ?? generateChunk(id) });
    };
    const actors = () => { covering = false; penView.actors?.draw({ blocks: blocks(), canvas: cv, rev, unit, W, H, left, floor, night, water: inside || depth || penView.build.open ? null : waters, room: inside && inside + ':' + insideRoom, cover, light: inside ? roomLight.light : undefined, portals: inside ? hits.flatMap((p) => p.kind === 'way' ? [p.way!()] : []) : [],
      doors: penView.build.open ? [] : hits.flatMap((p) => p.mark === undefined ? [] : [{ x: Math.round(p.x), mark: p.mark, enter: () => enter(p) }]) }); };
    hits.length = targets.length = markHits.length = 0;
    if (inside) {
      const at = { chunk: roomChunk(insideRoom), level: roomLevel(insideRoom) };
      const { opening } = penView.actors ?? {}, lid = opening && (at.level === 1 ? opening.key === 'go0' : opening.key === 'go2') ? opening.open : undefined;
      for (const w of room(g, W, H, stamp, inside, night, at, lid)) hits.push({ kind: 'way', key: 'go' + w.go,
        way: () => ({ key: 'go' + w.go, kind: w.kind, x: w.x - Math.floor(W / 2), y: w.foot - floor - IN_BACK, top: w.top, shut: w.go === 2, pushed: at.level === 1 }),
        x: w.x, y: w.y, w: w.w, h: w.h, mark: Math.round(w.h > 80 ? w.y + w.h / 2 - 100 : w.y - w.h / 2 - 8) });   // (a tall ladder: low on it, clear of the buttons)
      {
        const cx = Math.floor(W / 2), base = Math.round(H * .67);
        if (at.level !== 1) {
          // the mouse-hole in the skirting
          const hx = cx + mouseHole(at.chunk);
          g.fillStyle = '#0d080a';
          for (let j = 0; j < 9; j++) g.fillRect(hx - Math.round(8 * Math.sqrt(1 - (j / 9) ** 2)) , base - j, Math.round(16 * Math.sqrt(1 - (j / 9) ** 2)) + 1, 1);
          g.fillStyle = '#3a2418';
          g.fillRect(hx - 9, base - 1, 19, 2);
        }
        for (const l of lodgers(at.chunk, at.level, inside, clock, night, env.month)) {
          const guest = { species: l.species, state: l.state, dir: l.dir, phase: l.phase, x: 0, y: 0, target: { x: 0, y: 0 } } as unknown as Resident;
          const f = actorFrame(guest, clock), img = image(f.url);
          if (l.nest) stamp(l.nest, cx + l.x, base + l.y + 14);
          if (img) {
            blitActor(g, img, f, cx + l.x, base + l.y, l.dir);
            if (covering) cover.push({ foot: base + l.y, draw: (c) => blitActor(c, img, f, cx + l.x, base + l.y, l.dir) });
          }
        }
      }
      const furniture = store.getState().valley.rooms?.[insideRoom] ?? noFurniture, placed: Piece[] = [];
      let picked: [number, number, number, number] | null = null;
      if (furniture !== furnished) { furnished = furniture; furnishedRev++; }
      {
        const cx = Math.floor(W / 2), base = Math.round(H * .67);
        for (const f of [...furniture].sort((a, b) => a.y - b.y)) {
          const size = stamp(f.entry, cx + f.x, base + f.y);
          placed.push([f.entry, f.x, f.y]);
          if (size && f.id === penView.build.selected) picked = [cx + f.x - size.px - .5, base + f.y - size.py - .5, size.w + 1, size.h + 1];
        }
      }
      roomLight.paint(g, roomScene(inside, at, W, H, night, placed, String(furnishedRev)), now, still);
      if (picked) {
        g.strokeStyle = '#ffe14a';
        g.strokeRect(...picked);
      }
      if (fade > 0) {
        fade = Math.max(0, fade - dt * 3.2);
        g.fillStyle = 'rgba(0,0,0,' + fade.toFixed(2) + ')';
        g.fillRect(0, 0, W, H);
      }
      mark('the room');
      actors();
      mark('Arthur and Bóbr');
      return;
    }
    if (depth > 0) deep.wake(bedrock);
    /** the rock under the soil; `gauge`: which layer the view is in, and how deep that is */
    const under768 = () => deep.draw(g, left, floor, W, H, clock, still, glide ? rest() - glide.to : floor);
    if (floor + SOIL_H <= 0) {   // Nothing of the soil or what is over it can be seen: none of it is drawn, and its animals wait.
      figureUnder = () => undefined;
      picked = constellationName = null;
      under768();
      gauge(floor, left);
      torchScene.out();
      if (now - deepSave > 20000) { deepSave = now; save(); }
      mark('deep rock');
      actors();
      mark('Arthur and Bóbr');
      return;
    }
    const horizon = inside ? floor : floor - GROUND_EXTRA, skyH = Math.max(0, horizon - 40);   // (the sky and ranges stay where they were: the wider ground is added below them)
    // The clouds live in a band of fixed height above the horizon (`cloudH`, so they are never re-laid when the view scrolls); at the ground only the foot of it is in the picture (`restH`), and only that is drawn. Above them there are none: the air thins to space, with the stars out whatever the hour.
    mark('getting ready');
    const restH = Math.max(8, Math.round(H * .63) - 40), cloudH = Math.max(restH, Math.round(H * CLOUD_BAND)), spaceFrom = skyH - cloudH, spaceLen = Math.round(H * THIN_AIR);
    const spaceAt = (y: number) => Math.max(0, Math.min(1, (spaceFrom - y) / spaceLen));
    const bands = Math.max(20, Math.ceil(skyH / 16));
    for (let i = 0; i < bands; i++) {
      const j = Math.floor(i * 20 / bands), y0 = Math.floor(i * skyH / bands), y1 = Math.floor((i + 1) * skyH / bands), space = spaceAt((y0 + y1) / 2);
      const mix = (v: number, to: number) => Math.round(v * (1 - space) + to * space);
      g.fillStyle = 'rgb(' + mix((83 + j * 7) * (1 - night * .88), 4) + ',' +
        mix((146 + j * 4) * (1 - night * .88), 6) + ',' + mix((203 + j) * (1 - night * .72), 22) + ')';
      g.fillRect(0, y0, W, y1 - y0 + 1);
    }
    mark('sky');
    const nightFade = settings.milkyway && night > .35 ? Math.min(1, (night - .35) / .4) : 0, starH = Math.min(skyH, H);
    const starFade = Math.max(nightFade, spaceAt(0));
    // One scale both ways and the same at every height of the view, so the figures keep their shapes. At rest their horizon is the land's; as the view climbs it sinks to the picture's foot, slower than the land does. A drag sideways up there turns the view round the horizon.
    const climb = Math.max(0, Math.min(1, depth / skyStop())), span = Math.round(H * .76);
    const starLine = depth < 0 ? Math.round(restH + (H * .92 - restH) * climb) : skyH;
    const placing = [starDate.getTime(), W, span, starLine, horizontal].join();
    if (starFade > 0 && placing !== placedKey && !Number.isNaN(starDate.getTime())) { placedKey = placing; sky = starSky(starDate, skyView(W, span, starLine, horizontal)); }
    // Pointer over the sky: the constellation under it lights up and is named (only where the stars show).
    const stars = sky;   // (the real sky for the real hour: the figures keep turning round the Pole Star)
    figureUnder = (x, y, reach) => starFade > 0 && y < starH ? figureAt(stars, x, y, reach, (at) => at < starH && Math.max(nightFade, spaceAt(at)) > .3) : undefined;   // (not those the land hides)
    if (picked && (now >= picked.until || picked.depth !== depth || picked.side !== horizontal)) picked = null;
    const pointed = hover && figureUnder(hover.x, hover.y, 9), named = pointed || picked?.figure;
    if (starFade > 0) {
      const key = [placedKey, starH, nightFade.toFixed(2), spaceFrom, spaceLen, named].join();
      if (key !== starKey) {
        starKey = key;
        starSheet.height = Math.max(1, starH);   // (which also wipes it)
        // Real figures, projected for the real hour, with south in the middle.
        for (const [p, q] of stars.lines) {
          const { x: x0, y: y0 } = p, { x: x1, y: y1 } = q, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3);
          const lit = p.figure === named, high = spaceAt((y0 + y1) / 2);
          sg.fillStyle = 'rgba(' + (lit ? '255,244,200' : '190,210,255') + ',' + Math.min(1, Math.max(.2 * nightFade, high * (lit ? .95 : .6))).toFixed(3) + ')';
          for (let k = 1; k < n; k++) sg.fillRect(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), 1, 1);
        }
        for (const st of stars.stars) {
          const x = Math.round(st.x), y = Math.round(st.y), high = spaceAt(y) > .5 ? 1 : 0;
          sg.globalAlpha = Math.max(nightFade, spaceAt(y));
          sg.fillStyle = st.figure && st.figure === named ? '#fffbe0' : st.mag < 1 ? '#fff4d8' : '#f4f1ff';
          sg.fillRect(x, y, 1, 1);
          if (st.mag < 2.6 + high * 1.2) sg.fillRect(x - 1, y, 3, 1), sg.fillRect(x, y - 1, 1, 3);
          if (st.mag < .9 + high * 1.1) sg.fillRect(x - 2, y, 5, 1), sg.fillRect(x, y - 2, 1, 5);
        }
        sg.globalAlpha = 1;
      }
    }
    if (starFade > 0) g.drawImage(starSheet, 0, 0);
    mark('stars');
    constellationName = pointed ? { text: pointed, x: hover!.x, y: hover!.y, clear: 6 } : picked ? { text: picked.figure, x: picked.x, y: picked.y, clear: 44 / unit } : null;   // (44: a fingertip and a bit)
    if (sunUp > 0) {
      oval(g, Math.round(W * sunX), Math.round(skyH - Math.min(skyH, H) * sunUp * .7), 11, 11, night > .5 ? '#e6e9df' : '#ffe696');
    }
    if (floor > 0) {
      g.save();
      const cloudsH = depth < 0 || sunk > 0 ? cloudH : restH;
      g.translate(0, skyH - cloudsH);
      const drawn = nativeSky?.draw(g, W, cloudsH, cloudH, left, still);
      g.restore();
      if (!drawn) {   // (until the sky is ready, or if it cannot run: the one old cloud)
        const cloud = image('/assets/Clouds/pixelite-134x40-Stratocumulus_s.png');
        const shift = Math.floor((settings.wind ? clock * 2 : 0) - left / 10);
        if (cloud) {
          for (let j = ((shift % 296) + 296) % 296 - 296; j < W; j += 296) g.drawImage(cloud, j, skyH - restH + Math.round(restH * .24));
        }
      }
    }
    mark('clouds');
    const buildings = settings.valeBuildings ?? true;
    let perches: ReturnType<typeof surface> | undefined;
    /** The door of a house whose picture has its corner at (x, y) and stands on `foot`; drawn standing open while somebody goes through it. */
    const houseDoor = (e: CatalogEntry, key: string, x: number, y: number, foot: number, flip: boolean): Doorway => {
      const [u, v, w, h] = e.rect, own: DoorArt | undefined = DOORS[e.id], a = own && (flip ? mirrored(own, w) : own), { opening } = penView.actors ?? {};
      if (a && opening?.key === key && opening.open > 0) {
        const page = painter.page(e), normal = page && painter.normalPage(e);
        let art: HTMLCanvasElement | null = page && normal ? lighter.lit(e, page, normal, penView.light, flip) : null;
        if (page && !art) {
          art = document.createElement('canvas'); art.width = w; art.height = h;
          const k = art.getContext('2d')!;
          if (flip) { k.translate(w, 0); k.scale(-1, 1); }
          k.drawImage(page, u, v, w, h, 0, 0, w, h);
        }
        if (art) drawDoor(g, art, a, x, y, opening.open);
      }
      const at = { key, kind: 'door' as const, y: foot - floor + BACK };
      if (!a) return { ...at, x: left + x + w / 2, blank: true };
      return { ...at, x: left + x + (a.x0 + a.x1 + 1) / 2, shut: !!a.hinge, look: { mask: maskOf(a), x: left + x + a.x0, y: y + a.y0 - floor + BACK, x0: 0, x1: a.x1 - a.x0, lintel: 0 } };
    };
    if (floor > 0) {
      g.fillStyle = groundRegion(pos).soil[0];
      g.fillRect(0, floor - GROUND_H - LAND_LIFT, W, LAND_LIFT + 6);   // (no higher than every landscape is solid: over the sea the sky must show down to the water)
      for (const l of layers) {
        const s0 = Math.round(pos * CHUNK / (l.kind === 'ranges' ? 4 : 2)) - mid, key = `${s0} ${buildings} ${painter.ready}`;
        if (key !== l.key) l.key = painter.backdrop(l.g, l.kind, s0, W, buildings) ? key : '';
        g.drawImage(l.c, 0, floor - GROUND_H - 122 - LAND_LIFT + 6);   // (the ranges and land stand LAND_LIFT above the ground's top edge; the gap is filled with the ground's own colour)
      }
      mark('far hills');
      if (playing && penView.bare) {   // (the game draws its own ground)
        complete = true;
        torchScene.out();
        g.fillStyle = groundRegion(pos).soil[0];
        g.fillRect(0, floor - GROUND_H, W, H);   // (the land goes on down behind it)
        if (night > 0) { g.fillStyle = 'rgba(10,16,45,' + (night * .52).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
        return;
      }
      perches = surface(g, left, floor, W, st.valley.placed, settings, penView.light, clock, covering ? cover : undefined);
      for (const b of st.valley.placed) {
        const e = painter.catalog?.byId.get(b.entry);
        // The meadow worker owns its own images. Warm visible pages here for pixel picking.
        if (e && penView.build.open && Math.abs(valleyDelta(b.x, pos)) * CHUNK < mid + e.rect[2]) painter.page(e);
        if (e?.category === 'buildings') {
          const row = Math.min(3, Math.floor(b.depth * 4)), foot = floor + ROW_FEET[row] - Math.round((1 - Math.min(1, b.depth * 4 - row)) * 6), [, , w] = e.rect, [px, py] = e.pivot;
          const doorway = houseDoor(e, b.id, mid + Math.round(valleyDelta(b.x, pos) * CHUNK) - (b.flip ? w - 1 - px : px), foot - py, foot, !!b.flip);
          hits.push({
            mark: floor + ROW_FEET[Math.min(3, Math.floor(b.depth * 4))] - 72,
            kind: b.entry,
            key: b.id,
            way: () => doorway,
            x: mid + Math.round(valleyDelta(b.x, pos) * CHUNK),
            y: floor + ROW_FEET[Math.min(3, Math.floor(b.depth * 4))] - 12,
            w: 44,
            h: 60,
          });
        }
      }
    }
    mark('trees, plants, ground');
    g.fillStyle = '#211f30';
    g.fillRect(0, floor, W, H);
    if (deep.started && (depth > 0 || deepIn > 0)) under768();
    mark('deep rock');
    const flicker = still ? 0 : [0, 1, 0, 0, 1, 0, 1, 1][Math.floor(clock * 5) % 8], lit: [CaveLamp, number][] = [];
    cavesMade = 0;
    if (left !== wasLeft) { if (!Number.isNaN(wasLeft)) movedAt = now; wasLeft = left; }
    const walking = depth <= 0 && now - movedAt < 400 && !penFlag('caves');   // (`?pen=caves`: they stay, to compare; not when the view has gone down to look at them)
    deepIn = still || depth > 0 ? +!walking : Math.max(0, Math.min(1, deepIn + (walking ? -dt / .2 : dt / .4)));
    const cavesOut = deepIn === 0, whole = penFlag('caves');
    /** the caves are under the picture's bottom edge unless the pen is tall or the view has gone down: their light, dark and torches are then not even made */
    const cavesSeen = whole || !cavesOut && floor + DEEP < H;
    /** draws the rows `from` to `to` of a chunk's picture, as far as they are in the view */
    const rows = (picture: HTMLCanvasElement, x: number, from: number, to: number) => {
      if (whole) return void g.drawImage(picture, x, floor);   // (`?pen=caves`: all of it, to compare)
      const y0 = Math.max(from, -floor), y1 = Math.min(to, H - floor);
      if (y1 > y0 && x < W && x + CHUNK > 0) g.drawImage(picture, 0, y0, CHUNK, y1 - y0, x, floor + y0, CHUNK, y1 - y0);
    };
    soils.next();
    const lo = Math.floor((left - 60) / CHUNK), hi = Math.floor((left + W + 60) / CHUNK);
    for (let index = lo; index <= hi; index++) {
      const id = wrapChunk(index), x = index * CHUNK - left;

      let entry = chunks.get(id);
      const edits = st.valley.excavations?.[id]?.edits ?? unedited;
      // Re-route only when the rooms change. A late atlas or brush stroke
      // must not reset the animals, their positions or excavation progress.
      if (entry && entry.edits !== edits) {
        const rooms = (list: DigEdit[]) => JSON.stringify(list.filter(changesRoutes));
        if (rooms(entry.edits) !== rooms(edits)) {
          snapshot(entry);
          entry = undefined;
        }
      }
      if (!entry) {
        entry = makeChunk(id, pending[id] ?? st.valley.colonies?.[id], day, edits);
        chunks.set(id, entry);
      } else if (entry.edits !== edits || (entry.soil && entry.art !== 'worker' && entry.art !== terrain)) paintHere(entry, edits);
      prepare(entry);
      const { data: c, soil } = entry;
      if (soil) rows(soil, x, 0, cavesOut ? DEEP : SOIL_H);
      const cave = floor < H && soil && cavesSeen ? caveOf(entry) : undefined;
      if (cave?.light && (cave.light.ready !== false || cavesMade++ === 0)) {   // (one chunk's pictures a frame)
        rows(cave.light.glow[flicker], x, GLOW_TOP, SOIL_H);
        for (const l of cave.lamps) if (floor + l.foot > 0 && floor + l.foot < H + 40) lit.push([l, x]);
      }
      mark('soil and cave light');
      if (penView.build.tool === 'soil:inspect') {
        for (const route of c.routes) {
          g.fillStyle = '#8af4cd';
          for (let i = 1; i < route.length; i++) {
            const a = route[i-1], b = route[i], n = Math.ceil(Math.hypot(b.x-a.x, b.y-a.y) / 5);
            for (let j = 0; j < n; j++) g.fillRect(x + a.x + Math.round((b.x-a.x)*j/n), floor + a.y + Math.round((b.y-a.y)*j/n), 2, 2);
          }
          const end = route[route.length-1];
          oval(g, x + end.x, floor + end.y, 3, 3, '#ffc36a');
        }
      }
      if (c.water) {
        const [from, to] = openWater(c);
        g.fillStyle = '#b1e4d8';
        g.fillRect(x + from, floor, to - from, 1);
        for (let i = 0; i < 8; i++) {
          const at = 12 + 30 * i + Math.round(5 * Math.sin(clock + i));
          if (at > from + 6 && at + 10 < to - 6 || to - from === 256) g.fillRect(x + at, floor + 3 + (i * 13) % 17, 10, 1);
        }
      }
      for (const p of c.chambers) if (p.prop && !(cavesOut && p.y > DEEP)) stamp(p.prop, x + p.x, floor + p.y + p.ry - 4);
      if (!c.marine && c.region >= 4 && c.region <= 11) {
        // The plants follow the year: fresh and flowering in spring, lush in summer, russet in autumn, bare and frosted in winter.
        const [leaf, bloomA, bloomB] = ({ spring: ['#6a9a3c', '#f2f2e6', '#f6c9d4'], summer: ['#536533', '#f3c054', '#f8e7ba'], autumn: ['#8a6a30', '#c2602e', '#e2a34a'], winter: ['#6d6a58', '#d9dfe3', '#eef3f6'] } as const)[env.season];
        for (const patch of c.food) {
          const n = Math.floor(patch.amount * (env.drought ? 3 : 5));
          for (let j = 0; j < n; j++) {
            g.fillStyle = env.drought ? '#a08a4a' : leaf;
            g.fillRect(x + patch.x + j * 3, floor + patch.y - 3 - j % 3, 1, 4 + j % 3);
            if (env.season === 'winter' && snow > .3) continue;
            g.fillStyle = j % 2 ? bloomA : bloomB;
            g.fillRect(x + patch.x + j * 3 - 1, floor + patch.y - 4 - j % 3, 3, 2);
          }
        }
      }
      if (snow > .05 && !c.marine) {
        // Snow lies along the ground and in drifts against the entrances.
        g.fillStyle = '#eef6fb';
        g.fillRect(x, floor - Math.ceil(snow * 3), 256, Math.ceil(snow * 3));
        g.fillStyle = '#c9dbe8';
        g.fillRect(x, floor - 1, 256, 1);
      }
      if (env.flood && !c.water) {
        g.fillStyle = '#4f86a8';
        for (let i = 0; i < 5; i++) g.fillRect(x + 20 + i * 48 + (i * 17) % 11, floor - 1, 14 + (i * 7) % 9, 2);
      }
      // The ways out the colony has dug reach the ground too, and every mouth looks like its owner's: spoil heaps at a sett, foliage over a den.
      const dugOut = entry.population.works.filter((w, i) => w.surface && entry.population.warren >= i + 1).map((w) => w.surface!);
      mark('soil plants and water');
      for (const entrance of [...c.entrances, ...dugOut]) {
        const ex = x + entrance.x, ey = floor + entrance.y;
        mouth(g, ex, ey, c.water ? 'water' : c.home === 'sett' ? 'sett' : c.home === 'den' ? 'den' : 'plain', entrance.x + id, entry.population.idle, stamp, terrain, habitats[habitat(c)][0]);
        hits.push({ kind: 'below', key: 'hole' + id, x: ex, y: ey, w: 42, h: 34 });
      }
      if (c.building && (buildings || !['cottage', 'barn', 'shed'].includes(c.building))) {
        const dx = x + c.door, farm = ['cottage', 'barn', 'shed'].includes(c.building);
        let doorway: Doorway | undefined;
        if (['oak', 'lodge'].includes(c.building)) {
          stamp('t-' + c.building, dx, floor - 21);
          const e = painter.catalog?.byId.get('t-' + c.building);
          if (e) doorway = houseDoor(e, 'door' + id, dx - e.pivot[0], floor - 21 - e.pivot[1], floor - 21, false);
        }
        else {for (const suffix of ['opening', 'albedo']) {
            const name = '/assets/entrances/' + (farm ? 'cottage' : c.building), img = image(name + '_' + suffix + '.png'), rect: [number, number, number, number] = [0, 0, 96, 96];
            if (img) {
              const normal = suffix === 'albedo' ? image(name + '_normal.png') : null;
              const shown = (normal && lighter.lit({ id: name, rect } as unknown as CatalogEntry, img, normal, penView.light, false)) ?? img;
              g.drawImage(shown, dx - 48, floor - 115);
              if (suffix === 'opening') { const [x0, x1, y0, y1] = OPENINGS[farm ? 'cottage' : c.building] ?? OPENINGS.cottage; doorway = { key: 'door' + id, kind: 'door', x: left + dx - 48 + (x0 + x1 + 1) / 2, y: Math.min(floor - 21, floor - 115 + y1 + 1) - floor + BACK, look: { mask: img, x: left + dx - 48, y: BACK - 115, x0, x1, lintel: y0 } }; }
              if (covering) cover.push({ foot: floor - 21, span: [dx - 48, dx + 48], rise: [floor - 115, floor - 19], draw: (k) => k.drawImage(shown, dx - 48, floor - 115), cuts: (near, add) => {
                const cut = near(floor - 21, dx - 48, dx + 48) ? reliefOf(name + suffix + (normal ? '|n' : ''), img, normal, rect) : null;
                if (cut) add({ foot: floor - 21, cut, x: dx - 48, y: floor - 115 });
              } });
            }
          }}
        // Barns and sheds wear the cottage's walls, with their trade stacked at the door; swallows nest under every roof in their season.
        if (c.building === 'barn') {
          stamp('w-HOM-194', dx - 52, floor + 2);
          stamp('w-HOM-176', dx + 54, floor + 2);
        } else if (c.building === 'shed') {
          stamp('w-HOM-114', dx - 52, floor + 2);
          stamp('w-HOM-097', dx + 54, floor + 2);
        }
        if (farm) {
          const e = eaves(id, env.month), nx = dx + e.side * 34;
          stamp('w-HAB-063', nx, floor - 96);
          if (e.home && e.species) {
            const guest = { species: e.species, state: 'rest', dir: -e.side, phase: 0, x: 0, y: 0, target: { x: 0, y: 0 } } as unknown as Resident;
            const f = actorFrame(guest, clock), img = image(f.url);
            if (img) blitActor(g, img, f, nx, floor - 100, -e.side);
          }
        }
        hits.push({ way: doorway && (() => doorway!), kind: c.building, key: 'door' + id, x: dx, y: floor - 55, w: 62, h: 76, mark: floor - 116 });
      }
      mark('burrow mouths, houses');
      const branches = perches?.get(id);
      // Give each bird its own roost, even while the tree art is loading.
      const variant = (c.seed >>> 0) % 3;
      const roosts: { x: number; y: number }[] = [];
      for (const a of entry.animals) {
        if (a.shelter !== 'nest') continue;
        const k = (a.slot + variant) % 3;
        const perch = !treeBird(a.species.id) ? undefined : branches?.find((p) =>
          roosts.every((other) => Math.abs(p.x - other.x) > 40 || Math.abs(p.y - other.y) > 38)
        );
        const nest = perch ?? { x: a.slot === 14 ? 85 : a.slot === 15 ? 172 : c.food[k].x, y: a.slot >= 14 ? -12 : -23 };
        roosts.push(nest);
        if (settings.birds && (entry.population.parent?.shelter === 'nest' ? entry.population.parent === a : a.slot === 0)) {
          const art = perch
            ? ['w-HAB-055', 'w-HAB-058', 'w-HAB-059'][variant]
            : c.water && !c.marine
            ? 'w-HAB-065'
            : variant === 1
            ? 'w-HAB-064'
            : 'w-HAB-063';
          stamp(art, x + nest.x, floor + nest.y + 14);
        }
        a.perch = perch;
        setBed(a, nest);
      }
      mark('nests');
      const dark = night > .52;
      if (!entry.settled || still) {
        settleResidents(entry.animals, dark);
        entry.settled = true;
      }
      const population = entry.population;
      for (let k = 0; k < ticks; k++) {
        stepResidents(c, entry.animals, dark, .05, env);
        growColony(c, population, .05, env);
        entry.dirty = true;
      }
      mark('animals: thinking');
      if (!soil) { /* (its picture is on its way, and catches up with the digging then) */ }
      else if (population.dig - entry.etched >= .01 || (population.dig === 1 && entry.etched < 1)) {
        extendGallery(soil, c, entry.etched, population.dig);
        entry.etched = population.dig;
      }
      if (soil && (population.warren - entry.dug >= .02 || (population.warren >= 3 && entry.dug < 3))) {
        extendWarren(soil, population.works, entry.dug, population.warren, terrain);
        entry.dug = population.warren;
        entry.stored = -1;
      }
      if (soil && population.larder !== entry.stored) {
        const store = larderWork(population.works, population.warren);
        if (store) restock(soil, store, population.larder, terrain);
        entry.stored = population.larder;
        entry.dirty = true;
      }
      mark('digging');
      // Nobody crowds the front edge: each animal keeps its own lane and drifts a little in depth as it walks,
      // the big ones further back, and the far ones are drawn first so the near ones pass in front.
      const onGround = (a: Resident) => a.y <= 4 && (a.species.zone === 'land' || a.species.zone === 'shore' || (a.species.zone === 'bird' && ['feed', 'roam', 'rest'].includes(a.state)));
      // Birds already fly to their exact landing depth. Only walkers need a lane offset.
      const back = (a: Resident) => {
        if (!onGround(a)) return 0;
        if (a.species.zone === 'bird') return -Math.round(a.y);
        return Math.round(a.back ?? 0);
      };
      const order = [...entry.animals].sort((p, q) => back(q) - back(p));
      // Evidence: a walker leaves prints every few steps, anything that fed leaves a sign. They fade out over a couple of minutes.
      {
        const list = marks.get(id) ?? [];
        for (const a of entry.animals) {
          if (!onGround(a) || departed.has(a) || (a.species.zone === 'bird' ? !settings.birds : !wildOn)) continue;
          const walker = a.species.zone === 'land' || a.species.zone === 'shore';
          if (walker && (a.state === 'roam' || a.state === 'forage' || a.state === 'flee') && Math.abs(a.x - (lastPrint.get(a) ?? -1e4)) > 22) {
            lastPrint.set(a, a.x);
            list.push({ x: a.x, back: back(a), kind: 'track', species: a.species.id, name: a.species.name, born: clock });
          }
          if ((a.state === 'feed' || a.state === 'forage') && clock - (lastFeed.get(a) ?? -1e4) > 40) {
            lastFeed.set(a, clock);
            list.push({ x: a.x + a.dir * 6, back: back(a), kind: 'feed', species: a.species.id, name: a.species.name, born: clock });
          }
        }
        while (list.length && (clock - list[0].born > 150 || list.length > 20)) list.shift();
        if (list.length) marks.set(id, list); else marks.delete(id);
        for (const m of list) {
          const mx = x + Math.round(m.x), my = floor + 1 - m.back, fade = Math.min(1, (150 - (clock - m.born)) / 40);
          if (mx < -8 || mx > W + 8) continue;
          g.globalAlpha = .75 * fade;
          if (m.kind === 'track') {
            g.fillStyle = '#4a3322';
            g.fillRect(mx, my, 1, 1); g.fillRect(mx + 2, my - 1, 1, 1); g.fillRect(mx + 3, my + 1, 1, 1); g.fillRect(mx + 5, my, 1, 1);
          } else {
            g.fillStyle = '#c9b06a';
            g.fillRect(mx, my, 2, 1); g.fillRect(mx + 3, my - 1, 1, 1); g.fillRect(mx - 2, my, 1, 1);
            g.fillStyle = '#6a8a3a';
            g.fillRect(mx + 1, my - 1, 1, 1);
          }
          g.globalAlpha = 1;
          markHits.push({ x: mx + 2, y: my, mark: m });
        }
      }
      mark('tracks');
      for (const a of order) {
        if (a.species.zone === 'bird' ? !settings.birds : !wildOn) continue;
        if (statusOf(a.species, env.month) === 'away' || departed.has(a) || line?.of === a) continue;
        const walker = a.species.zone === 'land' || a.species.zone === 'shore', sc = walker ? bodyScale(a.species.name) : a.species.zone === 'bird' ? birdScale(a) : 1;
        const ax = x + Math.round(a.x), ay = floor + Math.round(a.y) - (walker ? back(a) : 0);
        if (ax < -64 || ax > W + 64 || ay < -32 || ay > H + 80 || cavesOut && ay > floor + DEEP) continue;
        let f = actorFrame(a, clock), img = image(f.url);
        if (img) { if (walker) f = onItsFeet(img, f); previous.set(a, { img, f }); }
        else {
          const lastFrame = previous.get(a);
          if (!lastFrame) continue;
          ({ img, f } = lastFrame);
        }
        const art = img, frame = f, dir = a.dir, bird = a.species.zone === 'bird', foot = bird ? floor - birdDepth(a) : ay;
        const bw = f.w * sc, x0 = ax - bw / 2, y0 = ay - f.foot * sc, paint = (k: CanvasRenderingContext2D) => blitActor(k, art, frame, ax, ay, dir, sc);
        const hides = () => cover.push({ foot, span: [x0 - 1, x0 + bw + 1], rise: [y0, y0 + frame.h * sc], draw: paint, cuts: !onGround(a) ? undefined : (near, add) => {
          const w = frame.w * sc, cut = near(ay, ax - w / 2, ax + w / 2) ? reliefOf(`${frame.url}|${frame.sx}|${frame.sy}`, art, null, [frame.sx, frame.sy, frame.w, frame.h]) : null;
          if (cut) add({ foot: ay, cut, x: ax - Math.floor(w / 2), y: ay - Math.round(frame.foot * sc), flip: dir < 0, scale: sc });
        } });
        const snore = () => { if (a.state === 'sleep') sleepMark(g, ax + Math.round(frame.w * .23 * sc), ay - Math.round(frame.foot * .8 * sc) - 4, clock + a.slot); };
        if (bird) behind.add({ foot, x: x0 - 1, y: y0, w: bw + 2, h: frame.h * sc, draw: paint, after: () => { snore(); hides(); } });   // (drawn once everything on the ground is)
        else { paint(g); if (covering && onGround(a)) hides(); snore(); }
        targets.push({ a, key: id + '-' + a.slot + '-' + a.species.id, x: ax, y: ay - (f.foot - f.h / 2) * sc, w: f.w * sc, h: f.h * sc });
      }
      if (env.flood && !c.water) {
        // Only rooms intersecting the groundwater seam collect rain. Draw
        // over the floor and feet, leaving sleeping residents visible.
        const seam = soilFeatures(c).seam;
        if (seam) for (const room of c.chambers) {
          const bottom = room.y - 4 + room.ry;
          if (bottom < seam.y - 4 || bottom > seam.y + seam.h + 10) continue;
          const h = Math.min(8, bottom - seam.y + 5);
          for (let j = 1; j <= h; j++) {
            const half = Math.round(room.rx * Math.sqrt(1 - (1 - j / room.ry) ** 2));
            g.fillStyle = j === h ? '#75b4c9cc' : '#337997a6';
            g.fillRect(x + room.x - half, floor + bottom - j, half * 2 + 1, 1);
          }
        }
      }
      const young = nursery(population, c);
      if (young && (population.parent?.species.zone === 'bird' ? settings.birds : wildOn)) {
        const art = image(stageUrl(young.clip.id, 1));
        const w = young.clip.cell[1], h = young.clip.h[1];
        if (art) {
          const yx = x + Math.round(young.x) + 8 - Math.floor(w / 2), yy = floor + Math.round(young.y) - h + 5, sx = young.frame * w;
          const paint = (k: CanvasRenderingContext2D) => k.drawImage(art, sx, 0, w, h, yx, yy, w, h);
          paint(g);
          const { parent } = population;
          if (parent?.species.zone === 'bird') cover.push({ foot: floor - birdDepth(parent) + .5, span: [yx, yx + w], rise: [yy, yy + h], draw: paint });   // (the chicks sit in front of the old bird)
        }
      }
      mark('animals: drawing');
    }
    behind.flush(g, cover);
    mark('birds: drawing');
    const { actors: anglers } = penView, held = line && anglers?.wet;
    if (line && held) drawFish(g, { clock, image }, line.fish.id, line.fish.x - left, floor + line.fish.y, line.fish.dir, 8);
    for (let i = strays.length - 1; i >= 0; i--) {
      const s = strays[i];
      s.x += s.dir * 74 * dt; s.y += (50 - s.y) * Math.min(1, dt);
      if (Math.abs(s.x - left - W / 2) > W / 2 + 60 || !waters.open(s.x)) strays.splice(i, 1);
      else drawFish(g, { clock, image }, s.id, s.x - left, floor + s.y, s.dir, 11);
    }
    // The chunk just past each edge is got ready before it comes into sight.
    for (const index of [hi + 1, lo - 1]) {
      const id = wrapChunk(index);
      if (chunks.has(id)) continue;
      const entry = makeChunk(id, pending[id] ?? st.valley.colonies?.[id], day, st.valley.excavations?.[id]?.edits ?? unedited);
      chunks.set(id, entry);
      prepare(entry);
      break;
    }
    for (const [id, entry] of chunks) {
      if (Math.abs(valleyDelta(id, pos)) > W / CHUNK / 2 + 3) {   // (farther out than the ones got ready above, or they would be made again every frame)
        snapshot(entry);
        chunks.delete(id);
        letGo(entry.soil);
        dropCave(caves.get(entry)?.light);
        caves.delete(entry);
      }
    }
    if (clock - lastSave >= 20) {
      lastSave = clock;
      save();
    }
    // Travelling flocks are visitors. Resident birds keep their nests through the season.
    if (settings.birds && !still && floor > 100 && night < .52) {
      if (!flock && clock >= nextFlight) {
        nextFlight = clock + 45;
        const region = regionAt(pos).region;
        const spring = month >= 2 && month <= 4, autumn = month >= 7 && month <= 10;
        const ids = [7, 8, 14, 12].includes(region)
          ? ['b70', 'b72']
          : [1, 4, 5, 6, 9, 11].includes(region)
          ? ['b53', 'b54', 'b56']
          : [];
        if (spring || autumn) {
          flock = createFlyby(
            BIRDS.filter((b) => ids.includes(b.id)),
            randomStream(day + Math.floor(clock)),
            true,
            5,
            spring ? 1 : -1,
          );
        }
      }
      if (flock) {
        const b = flock.bird, img = image(penBirdUrl(b, 2)), w = PEN_BIRD[2].side;
        if (!flock.step(dt, W)) flock = undefined;
        else if (img) {
          for (const p of flock.positions(W)) {
            const y = p.y + Math.round(floor * .18), frame = { url: img.src, w, h: w, sx: p.frame * w, sy: 0, foot: w / 2 };
            behind.add({ foot: -1e9, x: p.x - w / 2 - 1, y: y - w / 2, w: w + 2, h: w, draw: (k) => blitActor(k, img, frame, p.x, y, p.direction) });   // (far off: behind the trees and everything else)
          }
          behind.flush(g, cover);
        }
      }
    } else flock = undefined;
    paintWeather(g, { W, H, floor, left, clock, top: floor - spaceFrom, strength: env.precip, snowing: env.snowing, wind: settings.wind }, still);   // (it stays in the lower air: none in space)
    mark('fish, flocks, rain');
    // The dark of the caves, where their torches do not reach.
    if (floor < H && cavesSeen) for (let index = lo; index <= hi; index++) {
      const entry = chunks.get(wrapChunk(index)), cave = entry && caves.get(entry);
      if (cave?.light && cave.light.ready !== false) rows(cave.light.dark, index * CHUNK - left, DEEP, SOIL_H);   // (the burrows above are not darkened)
    }
    if (deepIn < 1 && floor + DEEP - 32 < H) {   // plain dark earth over the caves, coming and going softly
      for (let k = 0; k < 5; k++) {
        g.fillStyle = 'rgba(33,31,48,' + ((1 - deepIn) * (k + 1) / 5).toFixed(3) + ')';
        g.fillRect(0, floor + DEEP - 32 + k * 8, W, k < 4 ? 8 : H);
      }
    }
    mark('cave dark');
    if (night > 0) {
      // (the space part of the sky takes no daylight or night shading: it is the same whatever the hour)
      const topSpace = spaceFrom + spaceLen;
      for (let y = 0; y < H; y += 8) {
        const k = y < topSpace ? 1 - spaceAt(y + 4) : 1;
        if (k <= 0 || y >= floor) continue;
        g.fillStyle = 'rgba(10,16,45,' + (night * .52 * k).toFixed(3) + ')';
        g.fillRect(0, y, W, Math.min(8, floor - y));
      }
      // Night does not reach far into the ground. The page darkens the whole picture (app.css, --scene-night): less and less as the view goes down, so what is left of the surface is darkened here instead.
      if (floor < H) {
        g.fillStyle = 'rgba(10,16,45,' + (night * .24).toFixed(3) + ')';
        g.fillRect(0, Math.max(0, floor), W, Math.min(H, floor + 480) - Math.max(0, floor));
        // (and it fades out before the rock, which has no hours)
        for (let k = 0; k < 9; k++) {
          g.fillStyle = 'rgba(10,16,45,' + (night * .24 * (1 - (k + 1) / 10)).toFixed(3) + ')';
          g.fillRect(0, floor + 480 + k * 32, W, 32);
        }
      }
      if (under > 0 && floor > 0) {
        g.fillStyle = 'rgba(0,0,0,' + (night * .5 * under).toFixed(3) + ')';
        g.fillRect(0, 0, W, floor);
      }
    }
    mark('night shade');
    // Arthur's torch gives the meadow round him its colours back: what stands behind it, not the backs of what stands before it.
    const torch = penView.actors?.live ? penView.torch : null;
    if (torch && night > .05 && floor > 0) {
      // (put together at most thirty times a second, ten if he stands still, in a worker; it is moved along with the ground in between)
      const place = `${Math.round(torch.x)},${Math.round(torch.y)},${torch.foot},${left},${floor}`, age = now - glowAt.now;
      if (!torchScene.busy && (!torchScene.glow || age < 0 || age > (place === glowAt.place ? 95 : 30))) {
        const fire = { x: Math.round(torch.x) - left, y: floor + Math.round(torch.y), foot: floor + torch.foot }, things: Standing[] = [];
        freshCuts();
        for (const c of cover) c.cuts?.((foot, x0, x1) => within(fire, foot, x0, x1), (o) => things.push(o));
        for (const o of torch.casts) things.push({ ...o, foot: o.foot + floor, x: o.x - left, y: o.y + floor, only: true });
        torchScene.light(fire, things, floor - GROUND_H, floor, left, floor);
        glowAt = { now, place };
      }
      const glow = torchScene.glow;
      if (glow) relight(g, glow.canvas, glow.x + glow.left - left, glow.y + floor - glow.floor, Math.min(1, torch.power * night));
    } else torchScene.out();
    mark('torch light');
    for (const [l, x] of lit) {
      const e = painter.catalog?.byId.get(CAVE_TORCH), small = e?.lod2;
      if (!e || !small) continue;
      const img = image(lodUrl(painter.catalog!, e, 'lod2', small)), [, u, v, w, h] = small;
      if (!img) continue;
      const lx = x + l.x - (w >> 1), ly = floor + l.foot - h;
      g.drawImage(img, u, v, w, h, lx, ly, w, h);
    }
    if ((night > .4 ? settings.fireflies : settings.particles) && floor > 0) {
      g.fillStyle = night > .4 ? '#ffda79' : '#fff6bb';
      for (let i = 0; i < W / 24; i++) {
        g.fillRect(
          Math.round((i * 97 + clock * 3) % W),
          floor - 45 - Math.round(14 * Math.sin(clock + i) + i * 23 % 68),
          2,
          1,
        );
      }
    }
    if (constellationName) {
      g.save();
      g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = Math.round(g.measureText(constellationName.text).width), { x: bx, y: by } = nameSpot(constellationName.x, constellationName.y, tw + 6, 12, constellationName.clear, W);
      g.fillStyle = 'rgba(6,8,26,.88)'; g.fillRect(bx, by, tw + 6, 12);
      g.fillStyle = '#fff4c8'; g.fillText(constellationName.text, Math.round(bx + 3 + tw / 2), by + 6);
      g.restore();
    }
    mark('lamps, fireflies');
    actors();
    mark('Arthur and Bóbr');
    if (playing && !complete) complete = drawnWhole();
    if (intro && !introDone) {
      introFrom ||= now;
      if (drawnWhole() || now - introFrom > 8000) { introDone = true; intro(); }   // (a picture that never comes must not hold up the start)
    }
    if (depth > 0) gauge(floor, left);
    else if (depth < 0) airGauge(skyH - Math.round(H / 2), cloudH, spaceLen);
    if (flash && flash.until > clock) {
      g.save();
      g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = Math.round(g.measureText(flash.text).width), bx = Math.min(Math.max(flash.x - tw / 2 - 3, 1), W - tw - 7), by = Math.max(1, flash.y - 6);
      g.globalAlpha = Math.min(1, (flash.until - clock) / .5);
      g.fillStyle = 'rgba(20,38,24,.88)'; g.fillRect(Math.round(bx), Math.round(by), tw + 6, 12);
      g.fillStyle = '#ffe982'; g.fillText(flash.text, Math.round(bx + 3 + tw / 2), Math.round(by + 6));
      g.restore();
    }
  };
  penView.scopeBirds = scopes;
  penView.apply = profile
    ? (now) => {
      if (!visible || document.hidden) return;
      const start = performance.now();
      draw(now);
      mark('labels and bars', true);
      profile.frames++;
      profile.applyMs.push(performance.now() - start);
      profile.animalDraws = (profile.animalDraws ?? 0) + targets.length;
    }
    : draw;
  window.addEventListener('pagehide', save);
  card.addEventListener('click', click);
  if (!intro) card.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  const hoverMove = (e: PointerEvent) => { if (e.pointerType === 'touch') return;   /* (a finger does not hover: it taps) */ const rc = cv.getBoundingClientRect(); hover = { x: (e.clientX - rc.left) / unit, y: (e.clientY - rc.top) / unit }; };
  const hoverOut = () => { hover = null; };
  card.addEventListener('pointermove', hoverMove);
  card.addEventListener('pointerleave', hoverOut);
  if (!intro) {
    card.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);
  }
  return () => {
    window.removeEventListener('pagehide', save);
    save();
    card.removeEventListener('click', click);
    card.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
    card.removeEventListener('pointermove', hoverMove);
    card.removeEventListener('pointerleave', hoverOut);
    card.removeEventListener('wheel', wheel);
    window.removeEventListener('keydown', key);
    if (avatar) {
      avatar.style.visibility = '';
      avatar.style.width = '';
      avatar.style.left = '';
      avatar.style.top = '';
    }
    observer?.disconnect();
    ro.disconnect();
    ambience.stop();
    nativeSky?.dispose();
    soils.stop();
    localSheets.clear();
    deep.stop();
    torchScene.stop();
    painter.destroy();
    surface.stop?.();
    delete penView.build.undo;
    delete penView.build.redo;
    delete penView.build.underground;
    delete penView.build.surface;
    delete penView.build.changeRow;
    penView.pan = null;
    penView.panX = null;
    penView.transition = null;
    penView.exploring = false;
    penView.worldUnit = 0;
    penView.apply = null;
    penView.scopeBirds = null;
    delete card.dataset.below;
    delete card.dataset.aside;
    delete card.dataset.night;
    card.style.setProperty('--scene-night', '');
  };
}
