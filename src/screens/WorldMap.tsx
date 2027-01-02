import type { ChunkBuffers } from '../domain/terrainBuffers';
import { moveFill, NO_LAYER, type BigMapFill } from './bigmapfill';
import { useEffect, useRef, useState, type ReactNode, type CSSProperties, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react';
import { worldTips } from '../ui/worldTips';
import { stageProgress, stageReady } from '../ui/worldStage';
import { endWorldIntro, setWorldIntroProgress, setWorldIntroStatus, startWorldIntro, worldIntroActive } from '../ui/worldIntro';
import { worldExitPath } from './worldEntry';
import { loadLakeDistrict, lakeOverview } from './lakeLoader';
import { createPortal } from 'react-dom';
import { hopOffset, ledgeStep, TERRACE_SUB, TERRACE_STEP, TERRACE_FAR_LODS, TERRACE_FAR_LODS_HILLS, FAR_LEVEL_FROM_HILLS, FAR_LEVEL_FROM, HILLS_NEAR, terraceFarMesh, farIndices, terraceChunkMesh, terracePlaneSpawn, bandTint, type TerraceFarMesh } from '../domain';
import { lakeReady, lakeFarLods, tilesToKm, lakeOnMap, lakeSpawnFor, lakeWatersFrom, lakeWaterAt, lakeRoadAt, M6, lakePlaceLabels, lakeData, LAKE_LAND, LAKE_WATER, compass } from '../domain';
import {
  soakPlane, SOFT_SINK, SOFT_BANK, hull, projectLandingSteps, type LandingProjection, type GlideEnv, tunnelInCell, TUNNEL_CELL, TUNNEL_HALF_WIDTH, TUNNEL_HALF_LENGTH, sticksIn, stonesIn, STICK_PICK_RADIUS, tunnelAt, stepTricks, newTrickState, resetTricks, TRICK_POINTS, newCombo, comboAward, comboStep, comboMult, type TreeRef, naturalWind, addRunScore, landingScore, runPoints, coinsFor, HEIGHT_POINTS, BOOST_PRICE, MAX_BOOSTS, type RunScore, buy as shopBuy, offer as shopOffer, sanitizeUpgrades, launchHeight, launchMinPower, paperDrag, paperRain, TIERS, type Upgrades, type ShopId, CHUNK, DEFAULT_CAMERA_DISTANCE, tiltAltitudeFactor, Ecosystem, GRASS, SAND, SHEET, TILE_PX, WATER, World, advanceHour, chunkOf, clockText, currentLayer, darkness, decodeChanges, encodeChanges,
  hash01, keyX, keyY, layerScale, newFlight, parallax, stepFlight, sunElevation, tileKey, valueNoise01, type Cell, type Flight, type FlightMode, type Terrain,
  BASE_TEMPERATURE, STALL_SPEED, boostPlane, BOOST_COOLDOWN, START_BOOSTS, GROUND_ALT, launchPlane, hoopBoost, insertOrbit, hoopsIn, passedHoop, TRIM_SPEED, groundEffect, airVertical, newGlider, stepGlider, reframeGlider, thermalsIn, throwPlane, soundParams, SILENT, type Glider, type ThermalEnv,
} from '../domain';
import { actions, store, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { BurnFire, BURN_SECONDS } from './BurnFire';
import { holdSync } from '../data/cloud';
import { PixelSlider } from '../ui/PixelSlider';
import { playEffect } from '../audio/effects';
import { createAudioEngine, type AudioEngine } from '../audio/engine';
import { Icon } from '../ui/misc';
import { FlightInstruments } from '../ui/FlightInstruments';
import { emptyInstruments, type Instruments } from '../ui/instrumentDraw';
import { FpvHud } from '../ui/FpvHud';
import { rawUrl } from '../ui/themes';
import { loadPlaneModel } from './planemodel';
import { flightLod, nextGroundMesh, visibleGroundFaces, type RingCentre } from './flightLod';
import { CourseTracker, aheadPoint, chunkCost, ringLead } from './flightStream';
import { Slot } from '../ui/Inventory';
import { exitFullscreen, isFullscreen } from '../ui/fullscreen';
import type { Key, TFn } from '../i18n';
import { ChunkClient, FarClient, type WorkerLike } from './chunkClient';
import { coverHeights } from '../domain/groundCover';
import { BLOCK_BYTES, BLOCK_TABLE_BYTES, SHEET_COLS, SHEET_ROWS, blockIndex, chunkPixels, sameBytes, sameDecos } from '../domain/chunkbuild';
import { DBG_FLAGS, dbgOn, setDbg, type DbgFlag } from '../domain/dbg';
import { WorldGL, type ChunkPx, type GroundChunk, GLOW, FX_UV, FX_MARK, FX_SCORCH, FX_FLAME, FX_TUNNEL, FX_WET } from './worldgl';
import { GlProfile, summarize } from './glprofile';
import { FlightTest } from './flightTest';
import { flyRoute, isFlightTest, routeRandom, routeWorld } from '../domain/flightRoute';
import { PerfPanel, toText, tone, v, type Section, type Row, type Part } from './perfpanel';
import { EcoStats } from './EcoStats';
import { FLAME_ASPECT, BOLT_ASPECT, BOLT_TIP, flameSprites, boltSprite, loadFireSprites } from './firesprites';
import { flammability, SCORCH_COOLDOWN, WET_TIME, RAIN_SCALE } from '../domain/ecosystem';
import { BeaversManager, MAX_TRUST, isHome, type Haul } from '../domain/beavers';
import { BerryPatch } from '../domain/berries';
import maleIdleUrl from '../assets/male_idle.png';
import femaleIdleUrl from '../assets/female_idle.png';
import { BEAVER_ASPECT, beaverLook, beaverSprites, loadBeaverSprites } from './beaversprites';
import { fpvAttitude, fpvBasis, fpvEase, type FpvAtt, MIN_EYE_H, cliffLift, duelLine, duelPose, ZOOM_DEFAULT, ZOOM_RANGE, clampZoom, FREE_TILT_RANGE, flybyStep, newFlyby, orbitEye, pinchBy, zoomBy, type CamMode } from '../domain/cameraman';
import SCENERY_URL from '../assets/flight-scenery.png';
import SHEET_URL from '../assets/world-tiles.png';
import { CLOUD_ASPECT, cirrusSprites, cloudPickOf, cloudSprites, loadCloudSprites } from './cloudsprites';
import { createPlaneSky, type PlaneSky } from './planeSky';
import { drawShower } from './flightRain';
import { newSas, nextSasMode, captureSas, stepSas, nodeWarpCap, NODE_LEAD, type SasMode } from '../domain/sas';
import { newAuto } from '../domain/autoorbit';
import { DAY_SECONDS } from '../domain/sky';
import { moonState, toMoonFrame, fromMoonFrame, dirToMoon, dirFromMoon } from '../domain/ephemeris';
import { MOON, MOON_SOI_R, MOON_ORBIT, PLANET } from '../domain/bodies';
import { len as len3, sub as sub3, elements as elements3, type V3 } from '../domain/kepler';
import { BODIES } from '../domain/bodies';
import { demoOrbit, defaultAscent, gliderToSpace, spaceToGlider, attitudeOf, gliderFrame, chartTo3, type Att3 } from '../domain/spacechart';
import { coast, nextEvent, type SpaceState } from '../domain/space';
import { burnSeconds, nodeDv, type Node as ManoeuvreNode } from '../domain/nodes';
import { NodePlanner } from '../ui/NodePlanner';
import { homeTrim, homeWindow } from '../domain/homeward';
import { groundSink, heightScale, LOW_SCALE, pullBack } from '../domain/viewheight';
import { circulariseNode3, deorbitNode3, apsisTime, node3Of, previewPath, transferWindow, type Node3 } from '../domain/nodes3';
import { AltitudeBar } from '../ui/AltitudeBar';
import { useHudLayout } from '../ui/useHudLayout';
import { LayoutEditor, PRESET_KEY } from '../ui/LayoutEditor';
import { PhotoCam, photoRect, photoSize, type PhotoState, type PhotoMarks, type PhotoMark } from '../ui/PhotoCam';
import { defaultLayoutPrefs, sanitizeLayoutPrefs, nextPreset, setActive, type Ctx } from '../domain/hudlayout';
import { phoneLayout } from '../ui/usePhone';
import { AscentGuide } from '../ui/AscentGuide';
import { SolarOverview } from '../ui/SolarOverview';
import { keyById, keyByHotkey, pressPatternKey, runProgress, sanitizeHotkeys, moveFocus, keyAtFocus, FOCUS_START, type KeyRun, type KeyFocus } from '../domain/patternKeys';
import { PatternKeyboard, HotkeyEditor } from '../ui/PatternKeyboard';
import { refuel, type GlideControls } from '../domain/glider';
import { beats, ghostAt, loadBest, makeRoute, routeAim, routeKey, routeLift, saveBest, startRun, stepRun, type Best, type RouteRun, type ThermalRoute } from '../domain/thermalRoute';
import { easeTo, planeAxes, PLANE_SIZES, restHeight } from '../domain/planeFit';
import { readPad, pickPad, padEdges, PAD, NO_PAD } from '../domain/gamepad';
import { thinness, rocketFuel, circularSpeed, spaceFactor, airDensity, warpAllowed, ascentWarpOk, ASCENT_WARP_MAX, nextWarp, ORBIT, setPlanetRadius, setBody, G0, MOON_GRAVITY } from '../domain/orbit';
import { relicsIn, relicEvents, RELIC_KINDS, RELIC_PICK_RADIUS } from '../domain/relics';
import { peekHandoff, takeHandoff, setHandoff } from '../domain/worldHandoff';
import { stageStart, stageSwap, stageClear, getStage } from '../ui/worldStage';
import { newLadder, startLadder, stepLadder } from '../domain/skyway';
import { insideFace, extMargin, cubeRadius, canonInto, newCanon, canonChunk, turnVector, applyCanon, FACES, eyeFrame, isCube, MOON_N } from '../domain/cube';
import type { SavedWorld } from '../domain/worldsave';
import { farBody, shareMap, stepFarBody, farAxes, type FarBody } from '../domain/bodymaps';
import { photoEvents } from '../domain/photoachieve';
import { terraceBareFrom } from '../domain/terrace';
import { skyReal, moonSkyReal, sunInPlanetFrame, nextEclipseDay, localHour, shiftToHour, SKY_WARP_MAX, DAYS_PER_SECOND } from '../domain/celestial';
import { GlobeMap, renderGlobe } from '../domain/globemap';
import { HEATSHIELD_K } from '../domain/shop';
import { ORBIT_BONUS, addOrbit, heightPoints, type SavedOrbit } from '../domain/worldsave';
import { STEP_KINDS, defaultStep, deleteSelected, loadPatterns, resetPatterns, stamped, savePatterns, startManeuver, stepManeuver, stepUnit, type Maneuver, type MCtl, type Pattern, type PatternStore } from '../domain/maneuver';
import { endDogfight, foeBearing, shotTolerance, sliderPos, startDogfight, stepDog, tapShot, type Dog, type DogEvent, type SliderSpec } from '../domain/dogfight';
import './world.css';

interface Deco { x: number; y: number; cell: Cell; scale: number; z: number }
/** A built chunk: its ground as raw pixels (the 3D view uploads them as they are; the flat view makes a canvas from them the first time it draws the chunk), and its trees, bushes and rocks. */
interface ChunkImg { src: ChunkPx; cv?: HTMLCanvasElement; decos: Deco[]; cover: Uint32Array; coverZ: Float32Array; /** when it came (performance.now), and when its trees did: they may have been standing there before it */ born?: number; decoBorn?: number; stale?: boolean; mesh?: ChunkBuffers; at?: number; sig?: number }   // (at: when the worker's picture was stored; sig: a fingerprint of its mesh, kept after the renderer has taken the arrays)   // (mesh: the hill mesh the chunk worker cut, until WorldGL has taken it)
interface Hud { landed: boolean; hour: number; temp: number; weather: 'heat' | 'cold' | null; x: number; y: number; layer: number; clouds: number; water: number; fps: number; ms: number; biome: string }

const TILT_RAD = 1.1;   // radians of tipping per unit of tilt (slider step / 10): the top step, 0.8, is about 50 degrees
/** The slider's 0..16 as a tilt unit (x TILT_RAD radians): steps 1-8 are tenths (up to about 50 degrees), 9-16 go on to about 62 degrees. */
const tiltUnit = (n: number) => (n <= 8 ? n / 10 : 0.8 + (n - 8) * 0.0225);
const TILT_CAP = 0.98;
/** How far the auto governor may shrink the ring of real (finest) chunks on slow frames, as a fraction of the draw distance: it went down to 0.3 (32 tiles), so the close ground was the coarse far mesh within seconds of the loading screen going. */
const AUTO_DRAW_MIN = 0.75;
/** On the seeded hills every chunk within this many tiles of the plane is built and drawn, seen from the camera or not (the view tips, turns and drops, and a chunk not there yet is a hole in the ground), whatever the draw distance or the auto governor say. */
const NEAR_ALL = 80;
const PHOTO_REAL = 560;   // chunks held for a photo (about 140 MB of pictures)
const MAX_REAL = 320;   // chunks asked for at once in the 3D view (about 80 MB of pictures); past that the far mesh covers the ground
const TREES_FAR = 200;   // tiles: how far trees, bushes and rocks stand on the seeded hills at the usual draw distance, past the ground that is built (that reaches 80)
const FADE_IN_MS = 500;   // what stands on ground that has just come fades in over this long
const DECO_VIEW = 100;   // tiles: how far trees, bushes and rocks are built on a hilly world
/** Hoops (and the sky ladder's rung) and lightning are drawn only this near the plane, in metres (a line of sight through the air: height counts too), however far the ground is drawn. */
const NEAR_FX_M = 150;
const RAIN_VIEW = 220;   // tiles: how far the weather's clouds and their rain are drawn (as far as the trees and a little past)
/** How high (tiles) a rain cloud of layer `ly` (10 the lowest) hangs over the ground under it: well clear of it, in the flat as on a hill. */
const cloudOver = (ly: number) => 24 + (10 - ly) * 3;
/** Weather is left below (metres over the ground): rain clouds, their shadows, rain, bolts and thunder are gone by the second height... */
const WEATHER_TOP = [600, 900] as const;
/** ...and the sky's own clouds once the plane is over the highest of them (cirrus reaches some 2450 m). Nothing of either is built or drawn above. */
const SKY_TOP = [2500, 3200] as const;
const LAKE_START_ALT = 50, LAKE_START_SPEED = 7;   // the Lake District starts in flight: metres above the ground, and ground speed in m/s
const LAKE_THROTTLE_MAX = 20;
const NO_NEED = { stick: false, stone: false, brk: false };
/** What the player on foot stands by and can act on: a dam that still takes pieces, a ripe berry bush, a beaver to feed. */
interface Act { dam: { stick: boolean; stone: boolean; brk: boolean }; bush: { x: number; y: number } | null; beaver: { id: number; sex: 'm' | 'f'; full: boolean; trust: number } | null }
const NO_ACT: Act = { dam: NO_NEED, bush: null, beaver: null };
/** The rare moon rocks (relics) are platinum gold; the common moon rocks glint a cool silver. */
const RARE_ROCK_TINT = [1.0, 0.88, 0.5] as const, MOON_ROCK_GLINT = [0.78, 0.88, 1.0] as const;
type PickItem = 'stick' | 'stone' | 'berry' | 'moonrock';
const WALK_SPEED = 2.6;   // tiles per second on foot (Shift: twice)
const sstep = (v: number, a: number, b: number) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
const ACRO_BASE = 128, ACRO_KNOB = 64, ACRO_R = 48;   // the acro sticks in CSS px: the 32 px sprites at 4x (base) and 2x (knob); the knob travels 48 px to reach the rim
const PITCH_TILT = 0.3;   // how far the plane's pitch moves the tilt (the slider's scale: 0.3 = 3 steps), nose up = more
const TERRAIN_COLOR: Record<Terrain, string> = { 0: '#0f6b8c', 1: '#e8c88a', 2: '#4a6b22' };

/** Four decorative cloud layers (Android's CloudManager): noise decides where, each layer drifts and sways at its own pace. */
const DECO_LAYERS = [
  { parallax: 1.1, drift: 1.5, opacity: 0.4, size: 0.8, offset: 0, sway: 8 },
  { parallax: 1.3, drift: 2.5, opacity: 0.7, size: 1.0, offset: 10000, sway: 10 },
  { parallax: 1.6, drift: 3.5, opacity: 0.9, size: 1.2, offset: 20000, sway: 12 },
  { parallax: 2.2, drift: 5.0, opacity: 1.0, size: 1.5, offset: 30000, sway: 14 },
];

/** The plane layer (1 high .. 10 low) each deco layer floats at: the plane is under it while its own layer number is smaller. */
/** Over this height above the ground (m) a hilly world draws only its far mesh. */
const LOD_ONLY_ALT = 200;

export function WorldMap({ id }: { id: string }) {
  const w0 = useAppState(s => { const w = isFlightTest(id) ? routeWorld() : s.worlds.list.find(x => x.id === id); return w ? (w.kind === 'terraced' && w.map ? 'terraced-real' : (w.kind ?? 'procedural')) : ''; });   // (a primitive: saves and cloud sync must not re-render the whole world screen)
  const { t } = useI18n();
  if (!w0) return <div className="screen"><PixelButton size="compact" scale={1} variant="red" onClick={() => navigate('/games/paperplane')}>{t('back')}</PixelButton><p>{t('worldMissing')}</p></div>;
  return w0 === 'lakedistrict' || w0 === 'terraced-real' ? <LakeGate id={id} terraced={w0 === 'terraced-real'} /> : <WorldView key={id} id={id} />;
}

/** The Lake District's map is an image: wait for it before the world is built. */
function LakeGate({ id, terraced }: { id: string; terraced: boolean }) {
  const { t } = useI18n();
  const map = useAppState(s => s.worlds.list.find(w => w.id === id)?.map) ?? 'lakes';
  const [state, setState] = useState<'wait' | 'ok' | 'fail'>(lakeReady(map, terraced) ? 'ok' : 'wait');
  useEffect(() => { if (state === 'wait') loadLakeDistrict(map, terraced).then(() => setState('ok'), () => setState('fail')); }, []);
  if (state === 'ok') return <WorldView key={id} id={id} />;
  return <div className="screen"><PixelButton size="compact" scale={1} variant="red" onClick={() => navigate('/games/paperplane')}>{t('back')}</PixelButton><p>{state === 'wait' ? t('worldLakeLoading') : t('worldMissing')}</p></div>;
}

/** Graphics settings: presets and the saved custom values (kept on this device). */
interface Gfx { res: number; auto: boolean; cap: number; density: number; shaders: boolean; clouds: boolean; birds: boolean; draw: number; crt: boolean }
const GFX_PRESETS: Record<'low' | 'med' | 'high', Gfx> = {
  low: { res: 60, auto: false, cap: 30, density: 40, shaders: false, clouds: false, birds: false, draw: 50, crt: false },
  med: { res: 80, auto: true, cap: 30, density: 70, shaders: false, clouds: true, birds: true, draw: 75, crt: false },
  high: { res: 100, auto: true, cap: 60, density: 100, shaders: true, clouds: true, birds: true, draw: 100, crt: false },
};
const GFX_KEY = 'scrypture:gfx';
/** What a new player starts with: the high preset drawn at half resolution (a full-size picture costs about two and a half times the GPU time for little to see in pixel art; see the CRT filter, which stretches the small picture). */
const GFX_DEFAULT: Gfx = { ...GFX_PRESETS.high, res: 50 };
const loadGfx = (): Gfx => { try { const r = JSON.parse(localStorage.getItem(GFX_KEY) ?? 'null'); if (r && typeof r.res === 'number') return { ...GFX_DEFAULT, birds: r.density !== GFX_PRESETS.low.density, ...r }; } catch { /* none saved */ } return GFX_DEFAULT; };

/** Every setting in the menu that is a choice of the pilot's (not the world's and not a debug aid), kept in this browser and brought back on the next visit. */
const PREFS_KEY = 'scrypture:worldPrefs';
const PREF_DEFAULTS = { invertPitch: false, aero: false, freeStall: false, showEco: false, showFps: false, showInst: true, miniHoops: true, miniHeat: true, showMini: true, showArrows: true, hints: true, fadeHigh: true, layout: defaultLayoutPrefs(), showRivers: false, milkyway: true, skyClouds: true, skyMount: true, skyTrees: true, windAuto: true, muted: false, tilt: 16, walkDist: 100, mapUiSize: 50, instSize: 50, miniScale: 2, miniSize: 2, camMode: 'chase' as CamMode, kbOpen: false, kbPos: null as { l: number; t: number } | null, keyHotkeys: {} as Record<string, string>, secs: { debug: true } as Record<string, boolean> };
type Prefs = typeof PREF_DEFAULTS;
const PREF_RANGE: Partial<Record<keyof Prefs, [number, number]>> = { tilt: [0, 16], walkDist: [25, 200], mapUiSize: [50, 160], instSize: [50, 160], miniScale: [0.5, 64], miniSize: [2, 3] };
function loadPrefs(): Prefs {
  const out: Prefs = { ...PREF_DEFAULTS, secs: { ...PREF_DEFAULTS.secs } };
  try {
    const r = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
    if (!r || typeof r !== 'object') return out;
    if (localStorage.getItem('scrypture:mw-on') !== '1') { r.milkyway = true; localStorage.setItem('scrypture:mw-on', '1'); }   // (once: the Milky Way is on by default again, whatever an old save says; the button is the pilot's from then on)
    for (const k of Object.keys(PREF_DEFAULTS) as (keyof Prefs)[]) {
      const v = r[k], d = PREF_DEFAULTS[k];
      if (k === 'camMode') { if (v === 'chase' || v === 'free' || v === 'flyby' || v === 'fpv') out.camMode = v; }   // (the duel view belongs to a match: it is not brought back)
      else if (k === 'secs') { if (v && typeof v === 'object') out.secs = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'boolean').slice(0, 20)) as Record<string, boolean>; }
      else if (k === 'kbPos') { if (v && typeof v === 'object' && Number.isFinite(v.l) && Number.isFinite(v.t)) out.kbPos = { l: Math.max(0, v.l), t: Math.max(0, v.t) }; }   // (kept on the screen when the panel opens)
      else if (k === 'keyHotkeys') out.keyHotkeys = sanitizeHotkeys(v);
      else if (k === 'layout') out.layout = sanitizeLayoutPrefs(v);
      else if (typeof d === 'boolean') { if (typeof v === 'boolean') (out as Record<string, unknown>)[k] = v; }
      else if (typeof d === 'number') { const [lo, hi] = PREF_RANGE[k] ?? [-1e9, 1e9]; if (typeof v === 'number' && Number.isFinite(v)) (out as Record<string, unknown>)[k] = Math.max(lo, Math.min(hi, v)); }
    }
  } catch { /* unreadable: the defaults */ }
  return out;
}
const savePrefs = (p: Prefs) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* private window: not kept */ } };
const gfxPresetOf = (g: Gfx): 'low' | 'med' | 'high' | 'custom' => (['low', 'med', 'high'] as const).find(k => (Object.keys(GFX_PRESETS[k]) as (keyof Gfx)[]).every(x => GFX_PRESETS[k][x] === g[x])) ?? 'custom';

const WIND_LETTERS = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
const perfStat = { hc: 0, why: '', r: 0, rMax: 0, lt: 0, ltMax: 0, gcN: 0, heap: 0 };   // (the ?perf readout: React renders, long tasks, heap drops)
function WorldView({ id }: { id: string }) {
  const rStart = performance.now();
  useEffect(() => { perfStat.r++; perfStat.rMax = Math.max(perfStat.rMax, performance.now() - rStart); });
  const { t } = useI18n();
  const testing = isFlightTest(id);   // (the flight test: a fixed world and route, see domain/flightRoute.ts and flightTest.ts; nothing of it is saved)
  const saved0 = useRef(testing ? routeWorld() : store.getState().worlds.list.find(w => w.id === id)!).current;   // read once: a subscription would re-render the screen on every save
  const initial = useRef(saved0.kind === 'lakedistrict' && !lakeOnMap(Math.floor(saved0.plane.x), Math.floor(saved0.plane.y), 4) ? { ...saved0, plane: { ...lakeSpawnFor(saved0.map ?? 'lakes') } } : saved0).current;   // (a Lake District world saved out past the map's edge starts at the spawn again)   // read once: the sim owns the state while open
  const scores = useAppState(s => s.worlds.list.find(w => w.id === id)?.scores) ?? NO_SCORES;   // this world's leaderboard
  const scoresRef = useRef<RunScore[]>(scores); scoresRef.current = scores;
  const coins = useAppState(s => s.inventory.bcoin ?? 0), coinsRef = useRef(coins); coinsRef.current = coins;   // the coins are the app's own BCOIN in the inventory: earned here, spent here, shared with everything else
  const stickRef = useRef(0); stickRef.current = useAppState(s => s.inventory.stick ?? 0);
  const stoneRef = useRef(0); stoneRef.current = useAppState(s => s.inventory.stone ?? 0);
  const moonRockRef = useRef(0); moonRockRef.current = useAppState(s => s.inventory.moonrock ?? 0);
  const berryRef = useRef(0); berryRef.current = useAppState(s => s.inventory.berry ?? 0);
  const [act, setAct] = useState<Act>(NO_ACT), actRef = useRef(act), actKey = useRef('||');   // what the player stands by: the interaction panel shows it
  const newFx = useRef<{ x: number; y: number; a: number; age: number; stone: boolean; berry?: boolean }[]>([]);   // pick-up effects started from a button: the frame loop takes them over
  const giveToDam = (kind: Haul) => { const s = sim.current!; if ((kind === 'stick' ? stickRef.current : stoneRef.current) > 0 && s.beavers.give(s.flight.x, s.flight.y, kind)) actions.addItem(kind, -1); };
  const [pickToast, setPickToast] = useState<{ item: PickItem; from: number; to: number; at: number } | null>(null);
  const pickBush = () => {
    const s = sim.current!, b = actRef.current.bush, n = b ? s.berries.pick(b.x, b.y) : 0, had = berryRef.current;
    if (!b || !n) return;
    for (let i = 0; i < n; i++) newFx.current.push({ x: b.x + 0.5 + (i - (n - 1) / 2) * 0.3, y: b.y + 0.5, a: 0, age: -i * 0.12, stone: false, berry: true });
    actions.addItem('berry', n); actions.saveWorld(id, { berries: s.berries.toSaved() }); s.berries.dirty = false;
    setPickToast(prev => { const fresh = !!prev && prev.item === 'berry' && Date.now() - prev.at < 2200, from = fresh ? prev!.to : had; return { item: 'berry', from, to: from + n, at: Date.now() }; });
    audio.current?.play('ready');
  };
  const feedBeaver = () => {
    const s = sim.current!, b = berryRef.current > 0 ? s.beavers.beaverNear(s.flight.x, s.flight.y) : null;
    if (b && s.beavers.feed(b, s.flight.x)) { actions.addItem('berry', -1); audio.current?.play('ready'); }
  };
  /** What the F key (and the marked button) does here: feed, else pick, else hand a piece to the dam. */
  const primaryAct = (a: Act): 'feed' | 'pick' | 'stick' | 'stone' | null =>
    a.beaver && !a.beaver.full && berryRef.current > 0 ? 'feed' : a.bush ? 'pick' : a.dam.stick && stickRef.current > 0 ? 'stick' : a.dam.stone && stoneRef.current > 0 ? 'stone' : null;
  const breakDam = () => {
    const s = sim.current!, got = s.beavers.breakDam(s.flight.x, s.flight.y);
    if (!got) return;
    if (got.sticks) actions.addItem('stick', got.sticks);
    if (got.stones) actions.addItem('stone', got.stones);
    audio.current?.play('ready');
  };
  const interact = () => { const k = primaryAct(actRef.current); if (k === 'feed') feedBeaver(); else if (k === 'pick') pickBush(); else if (k) giveToDam(k); };
  const interactRef = useRef(interact); interactRef.current = interact;
  const addCoins = (n: number) => { coinsRef.current = Math.max(0, coinsRef.current + n); actions.addItem('bcoin', n); };
  useEffect(() => { if ((initial.coins ?? 0) > 0) { actions.addItem('bcoin', initial.coins!); actions.saveWorld(id, { coins: 0 }); } }, []);   // coins an earlier version kept inside the world move to the inventory
  const buyBoost = () => { const g = sim.current!.glider; if (!g.landed || coinsRef.current < BOOST_PRICE || g.boostCharges >= MAX_BOOSTS) return; addCoins(-BOOST_PRICE); g.boostCharges++; };
  // the shop is kept per world, but the moon is part of the same flight: it has what the planet it circles was fitted with (the better of the two, field by field), so the way home is not left without fuel
  const shopInit = useRef((() => { const mine = sanitizeUpgrades(initial.shop); if (!initial.moon) return mine; const par = store.getState().worlds.list.find(w => w.id === initial.moon!.parent); if (!par) return mine; const o = sanitizeUpgrades(par.shop); return Object.fromEntries((Object.keys(mine) as (keyof Upgrades)[]).map(k => [k, Math.max(mine[k], o[k])])) as unknown as Upgrades; })()).current;
  const [up, setUpState] = useState<Upgrades>(() => shopInit), upRef = useRef(up);   // what was bought in the shop (kept per world)
  const setUpgrades = (u: Upgrades) => { upRef.current = u; setUpState(u); sim.current!.glider.dragK = paperDrag(u.paper); actions.saveWorld(id, { shop: u }); if (initial.moon) actions.saveWorld(initial.moon.parent, { shop: u }); };   // (bought on the moon: the planet has it too)
  const buyItem = (what: ShopId) => { if (!sim.current!.glider.landed) return; const r = shopBuy(what, upRef.current, coinsRef.current); if (r) { addCoins(-r.cost); setUpgrades(r.up); } };
  const orbitRef = useRef<SavedOrbit | undefined>(initial.orbit), rocketTouch = useRef(false), [skyOn, setSkyOn] = useState(false), [orbitPop, setOrbitPop] = useState<{ key: number; o: SavedOrbit; apo: number; peri: number } | null>(null);   // the world's orbit record, the on-screen rocket button held down, and the ORBIT REACHED banner
  const autoOn = useRef(() => sasRef.current.mode === 'auto').current;
  const holdRocket = useRef((on: boolean) => { rocketTouch.current = on; }).current, rocketFuelNow = useRef(() => { const fl = sim.current?.glider.fuel ?? 0; return { left: fl, max: Math.max(fl, rocketFuel(upRef.current.rocket)) }; }).current;
  const runStat = useRef({ startZ: 40, peakZ: 40 });   // where this run's flight began and the highest it got: the climb scores
  const [shopOpen, setShopOpen] = useState(false);   // the boost shop (from the result popup or the button beside Throw)
  const [burnPop, setBurnPop] = useState<{ n: number; key: number } | null>(null), burnedRef = useRef(initial.burned ?? 0), deadRef = useRef(false), respawnReq = useRef(false), spawnRef = useRef<{ x: number; y: number; heading: number } | null>(loadSpawn(id)), [spawnSet, setSpawnSet] = useState(() => !!spawnRef.current);   // fire or lightning got the plane: GAME OVER with how many times it has burned
  const [runResult, setRunResult] = useState<{ hoops: number; metres: number; height: number; bonus: number; soft: boolean; water: boolean; saved: 'insurance' | 'float' | null; dbl: number; coins: number; key: number; trick: number; tag?: { pts: number; you: number; ai: number }; tricks: { name: string; n: number; pts: number }[] } | null>(null);   // the popup after a run: how it ended and what it scored
  const sim = useRef<{ world: World; eco: Ecosystem; beavers: BeaversManager; berries: BerryPatch; flight: Flight; glider: Glider; hour: number; days: number; explored: Set<number> } | null>(null);
  if (!sim.current) {
    const world = new World(initial.seed, decodeChanges(initial.changes), initial.kind ?? 'procedural', initial.kind === 'terraced' ? initial.map : null, initial.size ?? 0, initial.gen);
    if (initial.moon && world.size) setBody(cubeRadius(world.size), { g: G0 * MOON_GRAVITY, airless: true });   // (a moon: a gentler pull and no air at all)
    else setPlanetRadius(world.size ? cubeRadius(world.size) : null);   // (a cube-sphere is a small round planet of its own: R = 2N / pi)
    setHudUnits(world);
    if (initial.relief) world.loadRelief(initial.relief);   // (before anything builds a chunk from the ground)
    const flight = newFlight(initial.plane.x, initial.plane.y);
    flight.heading = initial.plane.heading; flight.pitch = initial.plane.pitch;
    const eco = new Ecosystem(world, testing ? routeRandom() : Math.random, initial.moon ? { ...initial.wind, enabled: false, strength: 0 } : { ...initial.wind });
    const picked = { sticks: new Set<string>(initial.sticks ?? []), stones: new Set<string>(initial.stones ?? []) };   // what has been taken off the ground, by the player or a beaver
    sim.current = { world, eco, beavers: new BeaversManager(world, eco, Math.random, picked, initial.beavers), berries: new BerryPatch(world, initial.berries), flight, glider: newGlider(initial.plane.x, -initial.plane.y, initial.plane.heading), hour: initial.hour, days: initial.days ?? (world.size ? shiftToHour(0, eyeFrame(initial.plane.x, initial.plane.y)?.up ?? [1, 0, 0], initial.hour, true) : 0), explored: new Set(initial.explored) };
    sim.current.beavers.dayNight = true;   // the beavers keep to the sky's clock
    { const g0 = sim.current.glider; g0.z = 0; g0.vx = g0.vy = g0.vz = 0; g0.landed = true; g0.impact = null; }   // every visit starts on the ground (on foot, Throw ready), no touchdown popup
    const hand = peekHandoff(initial.id);   // a flight from the planet to its moon or back: the plane arrives in the air, with the speed and the clock it had
    if (hand) {   // a flight from the other body: the plane arrives exactly as the 3D flight had it at the edge of the sphere of influence (the same position, velocity, nose and clock)
      const gh = sim.current.glider, sf = sim.current.flight; sim.current.days = hand.days;
      spaceToGlider({ body: initial.moon ? 'moon' : 'planet', r: hand.r, v: hand.v, t: hand.days * DAY_SECONDS, nose: hand.fwd, thrust: 0 }, gh, { fwd: hand.fwd, top: hand.top, wing: hand.wing });
      gh.landed = false; gh.impact = null; gh.alpha = 0;
      sf.mode = 'glide'; sf.x = gh.x; sf.y = -gh.y; sf.glideAlt = gh.z; sf.glideLanded = false; sf.heading = gh.psi;
    }
    sim.current.glider.boostCharges = initial.boosts ?? START_BOOSTS;   // the boosts left from last time
    sim.current.glider.dragK = paperDrag(shopInit.paper); refuel(sim.current.glider, rocketFuel(shopInit.rocket)); { const hd = peekHandoff(initial.id); if (hd) sim.current.glider.fuel = hd.fuel; }   // (a hilly world opens with the plane already in the air: its stage is filled now, not when it first lands)   // and the paper bought in the shop
  }
  const root = useRef<HTMLDivElement>(null);
  const viaApi = useRef(false);
  useEffect(() => { takeHandoff(initial.id); }, []);   // (read when the world was made; taken now so a reopened world starts on the ground)
  const handRef = useRef(peekHandoff(initial.id));   // the handoff this world was opened with, if any (kept after the box is emptied)
  const relicsFound = useRef(new Set<string>(initial.moon?.relics ?? [])), earthrised = useRef(false);   // the moon's relics picked up (saved with the moon world), and the earthrise seen
  const moonT0 = useRef<number | null>(handRef.current?.t0 ?? null);   // (a moon visit: when it began; its frame's axes are the planet's direction then, see ephemeris.ts moonBasis)
  const tripRef = useRef(false), stageTick = useRef(0), stageQuiet = useRef(0), arrived = useRef(!!handRef.current);
  const moonHoops = (...a: Parameters<typeof hoopsIn>) => (moonWorld ? [] : hoopsIn(...a));   // (no hoops on the moon)   // a flight to the moon or home has begun: the plane waits, the other world is built
  const [full, setFull] = useState(false);
  const autoFull = useAppState(st => st.settings.fullscreen);   // the app's own setting: go full screen on the first tap (also in Settings)
  const [panelOpen, setPanelOpen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const bigMap = useRef<HTMLCanvasElement>(null);   // the full-screen map (minimap zoom 3 to 5): time stops while it is open
  const loadEl = useRef<HTMLDivElement>(null), loadBar = useRef<HTMLElement>(null), loadPct = useRef<HTMLDivElement>(null);   // the loading screen (written to directly by the frame loop: no re-renders)
  const liftMsg = useRef<HTMLDivElement>(null);   // "+1.8 m/s" above the last instrument while the plane climbs in rising air
  const liftHint = useRef<HTMLDivElement>(null), liftArrow = useRef<HTMLImageElement>(null), liftDist = useRef<HTMLSpanElement>(null);
  const hoopHint = useRef<HTMLDivElement>(null), hoopArrow = useRef<HTMLImageElement>(null), hoopDist = useRef<HTMLSpanElement>(null);   // and to the nearest hoop not yet flown   // the arrow to the nearest air lift
  const sheet = useRef<HTMLImageElement | null>(null);
  const chunks = useRef(new Map<number, ChunkImg>());
  const keys = useRef(new Set<string>());
  const stick = useRef({ dx: 0, dy: 0 }), lookStick = useRef({ dx: 0, dy: 0 }), yawStick = useRef({ dx: 0, dy: 0 });   // (the second joystick: on foot it looks round; in the free view the left one is the rudder)
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // The loading screen is the shader intro (ui/worldIntro.ts): started by Home as it zooms out of the pen, or here when the world is opened directly. The plain box below is only its fallback.
  useEffect(() => {
    let cancelled = false;
    if (getStage().id === id && !getStage().go) { if (loadEl.current) loadEl.current.style.display = 'none'; return; }   // (built behind the Home screen: Bobr tells the progress there, and the FLY! button starts it)
    void (async () => {
      const ok = worldIntroActive() || await startWorldIntro({ label: t('worldLoadingGround'), tips: worldTips(t) });
      if (ok && !cancelled && loadEl.current) loadEl.current.style.display = 'none';
    })();
    return () => { cancelled = true; endWorldIntro(true); };   // leaving the screen takes the cover down at once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (failed) endWorldIntro(true); }, [failed]);

  const prefs0 = useRef(testing ? { ...PREF_DEFAULTS, windAuto: false, muted: true } : loadPrefs()).current;   // the pilot's saved settings
  const [mode, setMode] = useState<FlightMode>('glide');
  const [invertPitch, setInvertPitch] = useState(prefs0.invertPitch);
  const [debugLiftV, setDebugLiftV] = useState(initial.kind === 'lakedistrict' ? 1.6 : 3), [throttle, setThrottle] = useState(0);   // debug: the updraft's strength in m/s, and a throttle (0..100 %) pushing along the nose
  const [dbgTick, setDbgTick] = useState(0);   // the bisect switches live in domain/dbg.ts; this only redraws their buttons
  const [debugLift, setDebugLift] = useState(initial.kind === 'lakedistrict');   // debug: a constant 3 m/s updraft everywhere
  const [aero, setAero] = useState(prefs0.aero);   // loops, rolls and inverted flight
  const [freeStall, setFreeStall] = useState(prefs0.freeStall);   // let a hard pull stall the plane
  const [showEco, setShowEco] = useState(prefs0.showEco);   // the ecosystem stats window (a toggle in the menu)
  const [showFps, setShowFps] = useState(prefs0.showFps);   // the frames-per-second box beside the menu button (a toggle in the menu)
  const [showInfo, setShowInfo] = useState(false);   // the "i" button in the menu: the how-to-control texts
  const [hideUi, setHideUi] = useState(false);   // the eye button: everything but the view (and the stick) goes away
  const setZoomTo = (v: number) => { const m = camEffRef.current; camZoom.current[m] = posToZoom(m, v); };   // (the slider keeps its own position: see PolledSlider)
  const zoomNow = () => { const m = camEffRef.current; return zoomToPos(m, camZoom.current[m]); };
  const [trimPitch, setTrimPitch] = useState(0), [trimRoll, setTrimRoll] = useState(0), [trimYaw, setTrimYaw] = useState(0);   // glide trim, -50..50 % of the stick: held hands-off, like a trim tab
  const [showInst, setShowInst] = useState(prefs0.showInst);
  const [showMini, setShowMini] = useState(prefs0.showMini), [showArrows, setShowArrows] = useState(prefs0.showArrows);   // the minimap on or off, and the direction arrows (to the next hoop, to lift, to the other plane)
  const [miniHoops, setMiniHoops] = useState(prefs0.miniHoops), [miniHeat, setMiniHeat] = useState(prefs0.miniHeat);   // what the little map shows: the hoops, and the hot air (thermals)
  const [secs, setSecs] = useState<Record<string, boolean>>(prefs0.secs);   // the settings sheet's sections: all folded except the debug one
  const toggleSec = (id: string) => setSecs(m => ({ ...m, [id]: !m[id] }));
  const [pats, setPats] = useState<PatternStore>(loadPatterns);   // flight patterns: chains of steps flown on one button (X)
  const patsRef = useRef(pats); patsRef.current = pats;
  const hookRef = useRef<unknown>(null);
  const spaceRef = useRef<SpaceState | null>(null);   // space mode (space.ts): above the air the plane's motion is a 3D orbit about the planet's centre, mirrored into the chart glider each frame
  const spinHold = useRef(0);   // days of the planet's spin the sky has not turned: it stands still in space (the spin is only a picture; the moon and the orbit are fixed to the ground's frame), so the clock the sky spins by is `days - spinHold`
  const warpRef = useRef(1);   // the time warp on an orbit (1, 5, 20, 50: the plane's physics stepped that many times a frame); it falls back to 1 the moment anything flies the plane
  const man = useRef<Maneuver | null>(null);   // the pattern being flown, null when the pilot has the stick
  const dog = useRef<Dog | null>(null);   // the dogfight tag match, null when there is none
  const [dogOn, setDogOn] = useState(false);
  const [dogShot, setDogShot] = useState<{ key: number; specs: SliderSpec[] } | null>(null);   // the skill shot, open while the sliders sweep
  const dogLast = useRef({ you: 0, ai: 0 });   // the tag tally of the current run (it goes into the run's score summary when the plane lands)
  const dogHint = useRef<HTMLDivElement>(null), dogArrow = useRef<HTMLImageElement>(null), dogDist = useRef<HTMLSpanElement>(null), dogHud = useRef<HTMLDivElement>(null), dogMsgEl = useRef<HTMLDivElement>(null), dogMsgTimer = useRef(0);
  const dogTxt = useRef({ chase: '', flee: '', lock: '', hit: '', hurt: '', miss: '', dodged: '', incoming: '', tag: '', win: '', lose: '' });
  dogTxt.current = { chase: t('worldDogChase'), flee: t('worldDogFlee'), lock: t('worldDogLock'), hit: t('worldDogHit'), hurt: t('worldDogHurt'), miss: t('worldDogMiss'), dodged: t('worldDogDodged'), incoming: t('worldDogIncoming'), tag: t('worldDogTag'), win: t('worldDogWin'), lose: t('worldDogLose') };
  useEffect(() => { savePatterns(pats); }, [pats]);
  const [watersOpen, setWatersOpen] = useState(false);   // the Lake District's list of waters (tap the place name)
  const [planeSizeI, setPlaneSizeI] = useState(() => { try { const v = Number(localStorage.getItem('scrypture.planeSize')); return Number.isInteger(v) && v >= 0 && v < PLANE_SIZES.length ? v : 0; } catch { return 0; } }), planeLenRef = useRef(PLANE_SIZES[planeSizeI]);   // how long the paper plane is drawn: you choose (starts at a real 0.3 m)
  planeLenRef.current = PLANE_SIZES[planeSizeI];
  const [walkDist, setWalkDist] = useState(prefs0.walkDist);   // on foot (hilly worlds): how far the real chunks reach, % of the usual 200 tiles
  const gfx0 = useRef(testing ? { ...GFX_DEFAULT, auto: false, cap: 0 } : loadGfx()).current;   // (the flight test keeps the picture the same size and the detail the same all the way: frame times are only comparable then)
  const [resScale, setResScale] = useState(gfx0.res), [resAuto, setResAuto] = useState(gfx0.auto), [crt, setCrt] = useState(gfx0.crt), [fpsCap, setFpsCap] = useState(gfx0.cap), [decoDensity, setDecoDensity] = useState(gfx0.density);   // graphics: render resolution (%), whether it also drops by itself when slow, frame cap, how many trees, bushes and rocks (%)
  const [drawDist, setDrawDist] = useState(gfx0.draw);   // draw distance, % of the usual cap (320 tiles) on how far the ground is drawn
  const [mapUiSize, setMapUiSize] = useState(prefs0.mapUiSize);   // the minimap and the boxes beside it (biome, clock, wind, temperature, zoom), %
  const [instSize, setInstSize] = useState(prefs0.instSize);   // the flight instrument's size, % (the menu's slider)
  const [onFoot, setOnFoot] = useState(false), [fullUi, setFullUi] = useState(false);   // on foot (landed) the screen is cleared like the eye button does, leaving the joystick, Throw and Shop along the bottom; the eye brings the rest back
  const footRef = useRef(false);
  const lookUi = onFoot && !fullUi && mode === 'glide';   // (then dragging the view looks round and up and down; the joystick walks)
  const lookCam = useRef({ on: false, pitch: 0 });
  // the cameraman (see cameraman.ts): chase, free view or flyby, changed with C or the camera button; the wheel (or a pinch in the free view) zooms the one that is on
  const [camMode, setCamMode] = useState<CamMode>(prefs0.camMode);
  const instStick = useRef<{ cx: number; cy: number; r: number; x: number; y: number; id: number } | null>(null);   // free view: a finger on the attitude indicator flies pitch and roll, only while it is down
  useEffect(() => { const up = (e: PointerEvent) => { if (instStick.current?.id === e.pointerId) instStick.current = null; }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; }, []);
  const lookFly = camMode === 'free' && mode === 'glide', lookYaw = useRef(0), freeTilt = useRef(1.1);   // free view: dragging the view turns the camera round the plane (and tips it) instead of steering; the keys still fly
  const [lockBody, setLockBodyState] = useState<'off' | 'sun' | 'moon'>('off'), lockRef = useRef<'off' | 'sun' | 'moon'>('off'), skyDirRef = useRef<{ sun: readonly number[]; moon: readonly number[] } | null>(null);   // camera lock: the eye sits on the far side of the plane from the sun or the moon, so the body is seen over the plane
  const cycleLock = () => { const n = lockRef.current === 'off' ? 'sun' : lockRef.current === 'sun' ? 'moon' : 'off'; lockRef.current = n; setLockBodyState(n); };
  const cycleLockRef = useRef(cycleLock); cycleLockRef.current = cycleLock;
  const [autoWarp, setAutoWarp] = useState(true), autoWarpRef = useRef(true); autoWarpRef.current = autoWarp;   // an armed node winds time up by itself and back down 10 s before its burn
  const [overview, setOverview] = useState(false), [planner, setPlanner] = useState(false), nodeRef = useRef<ManoeuvreNode | null>(null);   // the manoeuvre planner window and the node it edits (flown by the `node` SAS mode)
  const panelOn = useRef({ planner: false, overview: false }); panelOn.current = { planner, overview };
  const togglePanel = (which: 'planner' | 'overview') => { const on = !panelOn.current[which], phone = phoneLayout() !== 'float'; if (which === 'planner') { setPlanner(on); if (on && phone) setOverview(false); } else { setOverview(on); if (on && phone) setPlanner(false); } };   // (on a phone the two panels are sheets over each other: one at a time)
  const togglePanelRef = useRef(togglePanel); togglePanelRef.current = togglePanel;
  const ascend = (apo: number, psi: number) => {   // the chosen ascent: climb out along `psi` and circularise at `apo` (autoorbit.ts), from the ground too (a throw along the heading first)
    const s = sim.current; if (!s) return; const gl = s.glider, sr = sasRef.current; stopHome();
    if (gl.landed) { throwPlane(gl, gl.x, gl.y, psi, LAKE_START_ALT, LAKE_START_SPEED * 1.6, 0); refuel(gl, rocketFuel(upRef.current.rocket)); s.flight.glideAlt = LAKE_START_ALT; s.flight.glideLanded = false; s.flight.heading = psi; }
    sr.auto = newAuto({ apo, psi }); sr.mode = 'auto'; sr.engaged = false; setSasMode('auto'); setPaused(false);
  };
  // the thermal route (an optional challenge, domain/thermalRoute.ts): the flight in hand, the best one before it, and the card at its end
  const route = useRef<RouteRun | null>(null), routeBest = useRef<Best | null>(null), routeN = useRef(0), routeHud = useRef<HTMLDivElement>(null);
  const [routeOn, setRouteOn] = useState(false), [routeCard, setRouteCard] = useState<{ none?: boolean; home: boolean; ms: number; off: number; best: number | null; newBest: boolean; assisted: boolean } | null>(null);
  const endRoute = () => { route.current = null; setRouteOn(false); setRouteCard(null); };
  const flyRouteFrom = (again: ThermalRoute | null) => {   // throws the plane at the start of a route: the same one again, or route `routeN` from where it is
    const s = sim.current; if (!s || moonWorld || testing || live.current.mode !== 'glide') return; const gl = s.glider, w = s.world, c = newCanon();
    const open = (x: number, y: number) => { if (!w.size) return true; canonInto(x, y, c); return !c.moved && insideFace(x, y, 4); };
    let rt = again; for (let k = 0; !rt && k < 6; k++) { rt = makeRoute(w.seed, routeN.current, s.flight.x, s.flight.y, { layer: (x, y) => Math.round(w.heightAt(x, y) / 0.45), water: (x, y) => w.terrainAt(Math.floor(x), Math.floor(y)) === WATER, open }); if (!rt) routeN.current++; }
    if (!rt) { setRouteCard({ none: true, home: false, ms: 0, off: 0, best: null, newBest: false, assisted: false }); setPanelOpen(false); return; }
    route.current = startRun(rt); routeBest.current = loadBest(routeKey(id, rt)); setRouteOn(true); setRouteCard(null); setRunResult(null); setPanelOpen(false); setShopOpen(false); setPaused(false); aim.current.on = false;
    throwPlane(gl, rt.start.x, -rt.start.y, rt.psi, ROUTE_ALT); gl.fuel = 0; gl.wet = 0; gl.rocketOn = false; s.flight.x = rt.start.x; s.flight.y = rt.start.y; s.flight.heading = rt.psi; s.flight.course = rt.psi; s.flight.glideAlt = ROUTE_ALT; s.flight.glideLanded = false; wasLanded.current = false;
    runStat.current = { startZ: gl.z, peakZ: gl.z }; sasRef.current.mode = 'off'; setSasMode('off');
  };
  const uiRef = useRef({ planner: false, overview: false }); uiRef.current = { planner, overview };   // (the open windows, read where a world crossing hands the pilot's settings on)
  const warpSoi = useRef(false);   // the warp now running goes to the moon's sphere (it is held so the moon grows steadily)
  const soiLock = useRef<'off' | 'sun' | 'moon' | null>(null);   // the camera lock to give back after the watched trip to the moon (null: none was taken)
  const unlockSoi = () => { if (soiLock.current === null) return; lockRef.current = soiLock.current; setLockBodyState(soiLock.current); soiLock.current = null; };
  const warpToRef = useRef<number | null>(null);   // time warp to a moment (the orbit's clock, s): the planner's "warp to apoapsis / periapsis / the moon's sphere" winds time up and back down by itself, 10 s short
  const soiAfterNode = useRef(false);   // "warp to the moon" with a burn still to fly: warp to the burn, fly it, then warp on to the moon's sphere
  const warpTo = (kind: 'ap' | 'pe' | 'soi') => {
    const sm = sim.current, st = spaceRef.current ?? (sm && !sm.glider.landed ? gliderToSpace(sm.glider, sm.days * DAY_SECONDS, moonWorld ? 'moon' : 'planet') : null); if (!st) return;
    const el = elements3(st, BODIES[st.body].mu), dt = kind === 'ap' ? el.tApo : kind === 'pe' ? el.tPeri : (() => { const ev = nextEvent(st, 30000); return ev.kind === 'soi-in' || ev.kind === 'soi-out' ? ev.dt : Infinity; })();
    if (Number.isFinite(dt) && dt > NODE_LEAD) { warpToRef.current = st.t + dt - NODE_LEAD; warpSoi.current = kind === 'soi'; autoWarpRef.current = false; setAutoWarp(false); if (kind === 'soi' && !moonWorld && lockRef.current !== 'moon') { soiLock.current = lockRef.current; lockRef.current = 'moon'; setLockBodyState('moon'); } return; }   // (the way to the moon is watched with the camera locked on it: it grows as the plane comes in)
    if (kind === 'soi' && nodeRef.current && !moonWorld) {   // (the path as it is does not reach the moon, the one after the planned burn does: warp to the burn first)
      const pv = previewPath(st, node3Of(nodeRef.current), 30000);
      if (pv.event.kind === 'soi-in') { soiAfterNode.current = true; const sr = sasRef.current; if (sr.mode !== 'node' || !sr.node) flyNode(); autoWarpRef.current = true; setAutoWarp(true); }
    }
  };
  const toOrbit = () => { const g0 = sim.current?.glider; if (!g0) return; const d = defaultAscent(g0); ascend(moonWorld ? 2000 : d.apo, d.psi); };   // (on the moon: a 2 km orbit)   // (the To orbit button: the throw, due east along the equator, and the auto ascent to a 10 km orbit)
  const landRef = useRef<{ phase: 'plan' | 'burn' | 'fall' | 'final'; n: number } | null>(null);   // the landing autopilot (moon): plan a capture or a deorbit burn, fly it, warp down, then the landing assist (sas.ts `land`) does the last burn
  // the autopilot home from the moon: plan the burn (homeward.ts), fly it, warp to the edge of the moon's sphere (the crossing hands it to the planet's world), push again if the path needs it, warp down to the air and fall through it
  const homeRef = useRef<{ phase: 'plan' | 'burn' | 'coast' | 'trim' | 'push' | 'fall' | 'entry'; n: number; tries: number } | null>(null), homeNote = useRef<{ k: 'noFuel' | 'noWay' | 'lost' | 'done'; until: number } | null>(null);
  const homeSay = (k: 'noFuel' | 'noWay' | 'lost' | 'done') => { homeNote.current = { k, until: performance.now() + 6000 }; };
  const canGoHome = () => { const sm = sim.current; return moonWorld && !!initial.moon?.parent && !!sm && !sm.glider.landed && !!spaceRef.current; };
  const stopHome = () => { if (!homeRef.current) return; homeRef.current = null; warpToRef.current = null; warpRef.current = 1; nodeRef.current = null; const sr = sasRef.current; if (sr.mode === 'node' || sr.mode === 'entry') { sr.mode = 'off'; sr.node = null; sr.burning = false; sr.engaged = false; setSasMode('off'); } };
  const startHome = () => { if (!canGoHome()) return; if (landRef.current) stopLanding(); const sr = sasRef.current; sr.mode = 'off'; sr.node = null; sr.burning = false; sr.engaged = false; setSasMode('off'); nodeRef.current = null; warpToRef.current = null; warpRef.current = 1; homeNote.current = null; setPaused(false); homeRef.current = { phase: 'plan', n: 0, tries: 0 }; };
  const homeState = (): HomeState => { const nt = homeNote.current; if (nt && performance.now() > nt.until) homeNote.current = null; return { can: canGoHome(), phase: homeRef.current?.phase ?? null, note: homeNote.current?.k ?? null }; };
  const startLanding = () => { const sm = sim.current; if (!moonWorld || !sm || sm.glider.landed) return; homeRef.current = null; sasRef.current.node = null; nodeRef.current = null; landRef.current = { phase: 'plan', n: 0 }; };
  const stopLanding = () => { landRef.current = null; warpToRef.current = null; const sr = sasRef.current; if (sr.mode === 'land' || sr.mode === 'node') { sr.mode = 'off'; sr.node = null; sr.burning = false; sr.engaged = false; setSasMode('off'); } };
  const tripOn = useRef<'' | 'noOrbit' | 'noWindow' | 'go'>('');   // the one-tap trip to the moon: find the window, arm and fly the burn, warp to the moon's sphere (the swap does the rest)
  const startTrip = () => {
    const sm = sim.current, st = spaceRef.current; if (!sm || moonWorld) return; stopHome();
    if (!st || st.body !== 'planet') { tripOn.current = 'noOrbit'; setTimeout(() => { if (tripOn.current === 'noOrbit') tripOn.current = ''; }, 4000); return; }
    const el = elements3(st, BODIES.planet.mu), w = transferWindow(st, Math.max(600, Math.min(6000, (Number.isFinite(el.period) ? el.period : 600) * 1.5)), 5000);
    if (!w) { tripOn.current = 'noWindow'; setTimeout(() => { if (tripOn.current === 'noWindow') tripOn.current = ''; }, 4000); return; }
    nodeRef.current = { t: Math.max(5, w.node.t), pro: w.node.pro, rad: 0, nrm: w.node.normal }; tripOn.current = 'go'; flyNode(); autoWarpRef.current = true; setAutoWarp(true); soiAfterNode.current = true; if (phoneLayout() !== 'float') setPlanner(false);   // (on a phone the sheet is put away: the moon is watched on the way)
  };
  const tripPhase = (): string | null => {   // what the trip is doing now (null: nothing)
    if (tripOn.current === 'noOrbit' || tripOn.current === 'noWindow') return tripOn.current;
    if (tripOn.current !== 'go') return null;
    const sr = sasRef.current; if (sr.mode === 'node' && (sr.node || sr.burning)) return 'burn';
    if (warpToRef.current !== null || soiAfterNode.current) return 'coast';
    tripOn.current = ''; return null;
  };
  const flyNode = () => { const n = nodeRef.current, sr = sasRef.current; if (!n) return; sr.node = n; sr.burning = false; sr.mode = 'node'; sr.engaged = false; setSasMode('node'); };
  const camZoom = useRef({ ...ZOOM_DEFAULT }), camZoomNow = useRef({ ...ZOOM_DEFAULT }), camEffRef = useRef<CamMode>('chase'), poseOkRef = useRef(true);   // (what the wheel has asked for, and where the view has eased to)
  const fpvView = useRef<FpvAtt | null>(null);   // the FPV camera's eased attitude (see fpvEase)
  const duelAng = useRef<number | null>(null), duelTilt = useRef(0.85), flyby = useRef(newFlyby()), poseK = useRef(0), lastPose = useRef({ x: 0, y: 0, h: 10 }), pinch = useRef({ pts: new Map<number, { x: number; y: number }>(), d: 0 });
  // the tilt slider (next to the zoom slider): what it tips depends on the view. Chase: the ground's tilt (the menu's Tilt, 0..16); free and duel: the camera's angle from straight down. Up is nearer the horizon.
  const tiltPin = useRef<number | null>(null), tiltEff = useRef(0);   // chase tilt: the tilt in use now (steps), which fades with height; pinned = the slider holds it at every height
  const tiltPosNow = () => { const m = live.current.camMode, [lo, hi] = FREE_TILT_RANGE; return m === 'free' ? (freeTilt.current - lo) / (hi - lo) : m === 'duel' ? (duelTilt.current - lo) / (hi - lo) : m === 'flyby' || m === 'fpv' ? 0 : tiltEff.current / 16; };   // (the slider shows the tilt in use now, not the one asked for: that fades away with height)
  const setTiltTo = (v: number) => { const m = live.current.camMode, [lo, hi] = FREE_TILT_RANGE, k = Math.max(0, Math.min(1, v)); if (m === 'free') freeTilt.current = lo + k * (hi - lo); else if (m === 'duel') duelTilt.current = lo + k * (hi - lo); else if (m === 'chase') { const n = Math.round(k * 16); tiltPin.current = n; setTilt(n); } };   // (dragged: the tilt is held at every height, instead of fading to flat by 190 m)
  const cycleCam = () => setCamMode(m => { if (live.current.mode !== 'glide' || !poseOkRef.current) return 'chase'; if (dog.current) return m === 'chase' ? 'duel' : m === 'duel' ? 'free' : m === 'free' ? 'fpv' : 'chase'; return m === 'chase' ? 'free' : m === 'free' ? 'fpv' : 'chase'; });   // (chase, free and the nose view; in a dogfight chase, duel, free and the nose view)   // (the button and the C key go round them; the flyby is still chosen in the settings)
  const cycleCamRef = useRef(cycleCam); cycleCamRef.current = cycleCam;
  // the zoom slider (phones): 0..1, up = closer, on a log scale over the range of whichever camera is on; it follows the wheel and the pinch too
  const zoomToPos = (m: CamMode, z: number) => { const [a, b] = ZOOM_RANGE[m], k = Math.log(z / a) / Math.log(b / a); return m === 'chase' ? k : 1 - k; };
  const posToZoom = (m: CamMode, v: number) => { const [a, b] = ZOOM_RANGE[m], k = m === 'chase' ? v : 1 - v; return clampZoom(m, a * Math.pow(b / a, k)); };
  const lookLast = useRef<{ x: number; y: number; id: number } | null>(null);
  lookCam.current.on = lookUi;
  const [hints, setHints] = useState(prefs0.hints), [fadeHigh, setFadeHigh] = useState(prefs0.fadeHigh), [layout, setLayout] = useState(prefs0.layout);   // fadeHigh: above 100 m the hoops and the hot-air pockets fade out; layout: which HUD controls are shown and where, per preset (domain/hudlayout.ts)
  const [photo, setPhoto] = useState<PhotoState>(null), photoReq = useRef(false), photoBoost = useRef(false), photoPrep = useRef<{ t0: number; best: number; moved: number } | null>(null), photoProg = useRef(0), photoPaused = useRef(false), photoDone = useRef<(url: string, big?: string) => void>(() => undefined);   // the photo camera: viewfinder, developing, the picture; `photoReq` asks the frame loop to draw the view into a small picture (see PhotoCam.tsx)
  photoDone.current = (url, big) => { setPhoto({ phase: 'developing', url, big }); };
  const photoAim = useRef<{ h: number; p: number } | null>(null), photoOnRef = useRef(false), photoMarks = useRef<PhotoMarks>({ sun: null, moon: null, hour: 12, note: '' }), photoNote = useRef('');   // the photo camera's free aim (heading and pitch of the view, radians) and the markers for the sun and the moon in it
  photoOnRef.current = photo !== null;
  const startPhoto = () => { const sm = sim.current; if (!sm) return; photoPaused.current = paused; setPaused(true); const a = fpvAttitude(sm.glider.fwd, sm.glider.top, sm.glider.psi); photoAim.current = { h: a.h, p: 0.06 }; photoNote.current = ''; setPhoto({ phase: 'frame' }); };
  const photoCancel = () => { photoAim.current = null; setPhoto(null); setPaused(photoPaused.current); };
  const photoAimBy = (dx: number, dy: number) => { const a = photoAim.current; if (!a) return; photoAim.current = { h: Math.atan2(Math.sin(a.h + dx * 0.003), Math.cos(a.h + dx * 0.003)), p: Math.max(-1.55, Math.min(1.55, a.p + dy * 0.003)) }; };
  const photoTime = (kind: 'sunrise' | 'noon' | 'sunset' | 'night' | 'eclipse') => {   // the clock is moved so the sun, the moon and the light are as the picture wants them (the plane waits: the game is paused)
    const sm = sim.current; if (!sm || !sm.world.size || moonWorld) return;
    if (kind === 'eclipse') {
      const fr = eyeFrame(sm.flight.x, sm.flight.y); if (!fr) return; const R = cubeRadius(sm.world.size), rad = MOON.R / R;
      const d = nextEclipseDay(sm.days, fr.up, spinHold.current, dd => { const m = moonState(dd * DAY_SECONDS).r; return [m[0] / R, m[1] / R, m[2] / R]; }, rad);
      if (d === null) { photoNote.current = 'noEclipse'; return; }
      photoNote.current = ''; sm.days = d; return;
    }
    const hour = { sunrise: 6.2, noon: 12, sunset: 17.8, night: 0.5 }[kind], dh = ((hour - sm.hour + 36) % 24) - 12; photoNote.current = ''; sm.days += dh / 24;
  };
  const photoEnd = () => { photoAim.current = null; setPhoto(p => { if (p && 'big' in p && p.big) URL.revokeObjectURL(p.big); return null; }); setPaused(photoPaused.current); };
  const scoreEl = useRef<HTMLDivElement>(null), bestEl = useRef<HTMLDivElement>(null), heightEl = useRef<HTMLDivElement>(null);   // (stand-ins for the two lines of text the canvas draws at the top: they carry the layout offset and say whether the line is shown)
  const layOffOf = (el: HTMLElement | null): [number, number] | null => { if (!el || el.hasAttribute('data-lay-off')) return null; const m = /(-?[\d.]+)px\s+(-?[\d.]+)px/.exec(el.style.translate); return m ? [+m[1], +m[2]] : [0, 0]; };
  const eclRef = useRef(0);   // how much of the sun the moon hides now (set by the sky pass)
  const photoAchieve = () => {   // what the picture shows earns its achievements (photoachieve.ts)
    const sm = sim.current, rr = root.current?.getBoundingClientRect(); if (!sm || !rr) return;
    const pr = photoRect(rr.width, rr.height), m = photoMarks.current, gl = sm.glider;
    const body = (k: PhotoMark | null) => (k ? { inFrame: k.on && k.x >= pr.x && k.x <= pr.x + pr.w && k.y >= pr.y && k.y <= pr.y + pr.h, alt: k.alt } : null);
    const sunB = body(m.sun), otherB = body(m.moon);
    for (const e of photoEvents({ moonWorld, landed: gl.landed, inOrbit: spaceRef.current !== null, z: gl.z, hour: sm.hour, pitch: photoAim.current?.p ?? 0, sun: sunB, other: otherB, eclipse: eclRef.current, layer: sm.world.layerAt(sm.flight.x, sm.flight.y), bareFrom: terraceBareFrom() })) actions.flewOverLake(e);
  };
  const photoSnap = () => { photoAchieve(); photoProg.current = 0; photoPrep.current = { t0: 0, best: -1, moved: performance.now() }; setPhoto({ phase: 'prep' }); };   // (first the whole view is built: every ground chunk in sight and every far level; then one frame at the screen's full resolution, CRT look off, is the picture: see the photoPrep block in the frame loop)
  const photoAbort = () => { photoPrep.current = null; photoReq.current = false; photoBoost.current = false; photoEnd(); };
  const [editLay, setEditLay] = useState(false), pausedBeforeEdit = useRef(false);
  const startEdit = () => { setPanelOpen(false); pausedBeforeEdit.current = paused; setPaused(true); setEditLay(true); };
  const endEdit = () => { setEditLay(false); setPaused(pausedBeforeEdit.current); };
  const layCtx: Ctx = hideUi ? 'hide' : onFoot ? 'foot' : mode === 'glide' && camMode === 'fpv' ? 'fpv' : lookFly && mode === 'glide' ? 'free' : 'fly';   // (the layout is kept per view: walking, the free view, and flying; what is placed in one does not move the others)
  useHudLayout(root, layout, layCtx);   // (which HUD controls are shown and where: the preset and the player's edits)
  const volume = useAppState(s => s.settings.volume * s.settings.soundMix.games);   // 0 = sound off (Settings); the menu button mutes just this world
  const [muted, setMuted] = useState(prefs0.muted);
  const audio = useRef<AudioEngine | null>(null);
  const sfx = useRef({ boost: 0, cd: 0, landed: true, streak: 0, streakAt: -99 });   // last frame's values, to find the moments sounds start
  const inst = useRef<Instruments>(emptyInstruments());
  useEffect(() => { if (!import.meta.env.DEV) return; const w = window as unknown as Record<string, unknown>; const mine = { sim, inst, warp: warpRef, node: nodeRef, sas: sasRef, space: spaceRef, setUp: (u: Upgrades) => { upRef.current = u; setUpState(u); } }; hookRef.current = mine; if (!(getStage().id === id && w.__paperplane)) w.__paperplane = mine; return () => { if (w.__paperplane === mine) delete w.__paperplane; }; }, []);   // (a world built beside the flown one does not take the hook: it takes it when the plane arrives)   // (dev builds only: headless tests reach the running flight through this)
  const aim = useRef<{ on: boolean; t: number; x0: number | null; dx: number }>({ on: false, t: 0, x0: null, dx: 0 });   // the ground launch: hold to aim and charge, let go to throw
  const wasLanded = useRef(false), floated = useRef(false);   // a crash (the moment it lands) resets the trims and the mouse steering
  const [mouseFly, setMouseFly] = useState(false);   // click the attitude indicator: the mouse flies pitch and roll
  const mouse = useRef({ x: 0, y: 0 });
  const lastTap2 = useRef<{ t: number; x: number; y: number } | null>(null);   // the last touch on the view, for the double tap
  const dual = useRef(new Map<number, { side: 'L' | 'R'; x0: number; y0: number; x: number; y: number }>());   // acro: one finger per half of the view, like an FPV drone's two sticks (left: yaw, right: pitch and roll)
  const acroEl = useRef<{ L: HTMLDivElement | null; R: HTMLDivElement | null }>({ L: null, R: null });
  const touchStick = useRef<{ x: number; y: number; id: number } | null>(null);   // a finger down on the view: the stick starts where it touched and goes away when it lifts
  const [speed] = useState(3);
  const [pitch, setPitch] = useState(initial.plane.pitch);
  const [wind, setWind] = useState(initial.moon ? { ...initial.wind, enabled: false, strength: 0 } : { ...initial.wind });
  const windLive = useRef(wind), windSeen = useRef(wind);   // the wind as it is now: the natural wind wanders it from the loop (no render), a wind set by hand comes through the state
  if (windSeen.current !== wind) { windSeen.current = wind; windLive.current = wind; }
  const windTxt = useRef<HTMLElement>(null), windNum = useRef<HTMLElement>(null);
  const [windAuto, setWindAuto] = useState(prefs0.windAuto);   // natural wind: strength and direction drift over time (the dial, the sliders or a double tap take over)
  const altZoom = useRef(1);   // 1 near the ground, down to 0.15 high up (smooth)
  const [miniScale, setMiniScale] = useState(Math.min(prefs0.miniScale, BIG_MAP_SCALE / 2));   // world tiles per minimap pixel (a world never opens on the full-screen map, which stops time)
  const miniDirty = useRef(false);
  const [bigScale, setBigScale] = useState(0);   // the full-screen map's zoom (world tiles per map pixel, 0.5 to 16); 0: closed. It has its own zoom so + can go closer without closing it
  const bigScaleRef = useRef(0); bigScaleRef.current = bigScale;
  const bigPan = useRef({ x: 0, y: 0 });   // how far (world tiles) the full-screen map's middle is moved from the plane: dragging, the arrow keys or WASD pan it; C, Home or a double click bring it back
  const [panned, setPanned] = useState(false);
  useEffect(() => { if (!bigScale) return; const k = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setBigScale(0); return; }
    const c = bigMap.current, view = c ? Math.max(c.clientWidth, c.clientHeight) / 2 * bigScaleRef.current : 100, step = view * (e.shiftKey ? 0.5 : 0.12), P = bigPan.current, key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') P.x -= step; else if (key === 'arrowright' || key === 'd') P.x += step; else if (key === 'arrowup' || key === 'w') P.y -= step; else if (key === 'arrowdown' || key === 's') P.y += step;
    else if (key === 'c' || key === 'home') { P.x = 0; P.y = 0; }
    else return;
    e.preventDefault(); setPanned(P.x !== 0 || P.y !== 0);
  }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [bigScale > 0]);
  useEffect(() => { if (bigScale === 0) { bigPan.current.x = 0; bigPan.current.y = 0; setPanned(false); } }, [bigScale === 0]);
  /** Dragging the full-screen map: the picture slides with the pointer (a CSS shift, so it is smooth while the map refills), and the move is kept when the pointer lifts. A wheel notch zooms a step. */
  const mapDrag = useRef<{ id: number; x: number; y: number } | null>(null), mapWheelAt = useRef(0);
  const onMapDown = (e: React.PointerEvent<HTMLCanvasElement>) => { mapDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMapMove = (e: React.PointerEvent<HTMLCanvasElement>) => { const d = mapDrag.current; if (d && d.id === e.pointerId) e.currentTarget.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px)`; };
  const onMapUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = mapDrag.current; if (!d || d.id !== e.pointerId) return; mapDrag.current = null;
    const P = bigPan.current, k = bigScaleRef.current / 2;   // (a map pixel is two screen pixels: a screen pixel is half a map pixel of tiles)
    P.x -= (e.clientX - d.x) * k; P.y -= (e.clientY - d.y) * k; e.currentTarget.style.transform = ''; setPanned(P.x !== 0 || P.y !== 0);
  };
  const onMapWheel = (e: React.WheelEvent<HTMLCanvasElement>) => { const now = performance.now(); if (now - mapWheelAt.current < 180 || !e.deltaY) return; mapWheelAt.current = now; setBigScale(v => e.deltaY < 0 ? Math.max(0.5, v / 2) : Math.min(16, v * 2)); };   // (Escape closes it, like the back button)
  const [miniSize, setMiniSize] = useState(prefs0.miniSize);   // minimap size multiplier: 2 (standard) or 3; double tap toggles
  const lastTap = useRef(0);
  const [decoClouds, setDecoClouds] = useState(gfx0.clouds), [birds, setBirds] = useState(gfx0.birds);
  const [showRivers, setShowRivers] = useState(prefs0.showRivers);
  const [skyClouds, setSkyClouds] = useState(prefs0.skyClouds), [skyMount, setSkyMount] = useState(prefs0.skyMount), [skyTrees, setSkyTrees] = useState(prefs0.skyTrees);   // the skybox's cloud bands, mountain range and tree line (the menu shows them only when landed)
  const [milkyway, setMilkyway] = useState(prefs0.milkyway);   // the Milky Way's picture in the night sky (off: only the scattered stars)
  const [camDist] = useState(DEFAULT_CAMERA_DISTANCE);
  const [shaders, setShaders] = useState(gfx0.shaders);   // the 3D view's extras: living water, sunlight, glow and sun rays
  const gfxNow: Gfx = { res: resScale, auto: resAuto, cap: fpsCap, density: decoDensity, shaders, clouds: decoClouds, birds, draw: drawDist, crt };
  const gfxPreset = gfxPresetOf(gfxNow);
  const applyGfx = (g: Gfx) => { setResScale(g.res); setResAuto(g.auto); setFpsCap(g.cap); setDecoDensity(g.density); setShaders(g.shaders); setDecoClouds(g.clouds); setBirds(g.birds); setDrawDist(g.draw); setCrt(g.crt); };
  useEffect(() => { if (testing) return; try { localStorage.setItem(GFX_KEY, JSON.stringify(gfxNow)); } catch { /* not saved */ } }, [resScale, resAuto, fpsCap, decoDensity, shaders, decoClouds, birds, drawDist, crt]);
  const glCanvas = useRef<HTMLCanvasElement>(null), globeCv = useRef<HTMLCanvasElement>(null);   // (globeCv: a globe's view from space, drawn over the world as the sky turns to space; see domain/globemap.ts)
  const camAng = useRef(0);
  const chaseLift = useRef(0), planeRest = useRef<number | null>(null);   // how far the chase eye is raised over the ground in its way, and the least height (above the sea) the plane is drawn at: both eased
  const planeAbs = useRef(0);   // the plane's height above sea level (tiles) as it was drawn last frame: the camera looks at this, less the ground under the plane NOW, so a ledge never moves the view for a frame
  const planeH = useRef(0);   // the height (tiles above the ground) the plane was drawn at last frame: the chase camera looks at it
  const planeY = useRef(0);   // where the plane was on the stage last frame (px from the top)
  const camTilt = useRef(0);   // the tilt in use now (the slider's value, changed by the plane's pitch)
  const [tilt, setTilt] = useState(prefs0.tilt);   // 0 = flat; 1..16 = how far the ground tips away; starts at the top and fades to flat by 190 m
  const [kbOpen, setKbOpen] = useState(prefs0.kbOpen), kbOpenRef = useRef(false); kbOpenRef.current = kbOpen;   // the pattern keyboard (K, or R3 on a pad): symbols that fly a move, and queue the next while it flies (open or shut is remembered)
  const [kbPos, setKbPos] = useState(prefs0.kbPos);   // where its panel was dragged to (set when a drag ends)
  const [keyHotkeys, setKeyHotkeys] = useState<Record<string, string>>(prefs0.keyHotkeys), keyHotkeysRef = useRef(keyHotkeys); keyHotkeysRef.current = keyHotkeys;   // the player's own keys for it (the menu's list)
  const kbFocus = useRef<KeyFocus>(FOCUS_START), padSeen = useRef(false);   // a gamepad's highlight on it (the d-pad moves it, A presses it), shown once a pad has been used
  useEffect(() => { if (!testing) savePrefs({ invertPitch, aero, freeStall, showEco, showFps, showInst, showMini, showArrows, miniHoops, miniHeat, hints, fadeHigh, layout, showRivers, milkyway, skyClouds, skyMount, skyTrees, windAuto, muted, tilt, walkDist, mapUiSize, instSize, miniScale, miniSize, camMode, secs, kbOpen, kbPos, keyHotkeys }); }, [invertPitch, aero, freeStall, showEco, showFps, showInst, showMini, showArrows, miniHoops, miniHeat, hints, fadeHigh, layout, showRivers, milkyway, skyClouds, skyMount, skyTrees, windAuto, muted, tilt, walkDist, mapUiSize, instSize, miniScale, miniSize, camMode, secs, kbOpen, kbPos, keyHotkeys]);   // every choice in the menu is remembered
  const camZRef = useRef<number | null>(null);   // the height above the ground the camera works from: eased on hills, or the view would breathe with every bump
  const camPos = useRef({ x: initial.plane.x, y: initial.plane.y });
  const [paused, setPaused] = useState(false);
  const moonWorld = !!initial.moon;   // a moon: no weather, beavers, bushes, sticks or stones, grey ground, no air
  const [ecoPaused, setEcoPaused] = useState(moonWorld || testing);   // the living world (weather, water, beavers, bushes) stands still while the plane goes on flying: its own button, apart from pausing time (not kept between visits)
  // numbers on screen live in a ref and are read by tiny components on a timer, so the 4-times-a-second update never re-renders this whole screen
  const hudRef = useRef<Hud>({ landed: false, hour: initial.hour, temp: 20, weather: null, x: 0, y: 0, layer: 5, clouds: 0, water: 0, fps: 0, ms: 0, biome: '' });
  const knobEl = useRef<HTMLImageElement>(null);
  const setKnob = (k: { x: number; y: number }) => { if (knobEl.current) knobEl.current.style.transform = `translate(${k.x * Number(knobEl.current.dataset.travel ?? 45)}%, ${k.y * Number(knobEl.current.dataset.travel ?? 45)}%)`; };
  const live = useRef({ mouseFly, invertPitch, freeStall, aero, debugLift, debugLiftV, throttle, drawDist, walkDist, camMode, trimPitch, trimRoll, trimYaw, hideUi: hideUi || lookUi, lookUi, resScale, resAuto, crt, milkyway, skyClouds, skyMount, skyTrees, ecoPaused, fpsCap, decoDensity, lookFly, showInst, windAuto, aimText: t('worldAim'), turbText: t('worldTurb'), geText: t('worldGroundEffect'), mowerText: t('worldTrickMower'), invertedText: t('worldTrickInverted'), skimText: t('worldTrickSkim'), comboText: t('worldCombo'), slalomTrick: t('worldTrickSlalom'), stallTrick: t('worldTrickStall'), thermalTrick: t('worldTrickThermal'), rollTrick: t('worldTrickRoll'), loopTrick: t('worldTrickLoop'), immelmanTrick: t('worldTrickImmelman'), splitSTrick: t('worldTrickSplitS'), turn90Trick: t('worldTrickTurn90'), uTurnTrick: t('worldTrickUTurn'), miniHoops, miniHeat, hints, fadeHigh, glideKeys: t('worldGlideKeys'), boostText: t('worldBoost'), hoopsText: t('worldHoops'), bestText: t('worldBest'), hoopText: t('worldHoop'), skyText: t('worldSky'), gateText: t('worldGate'), rungText: (n: number) => t('worldRung', { n }), landedText: t('worldLanded'), stallText: t('worldStall'), wetText: t('worldWet'), liftText: (n: string) => t('worldLift', { n }), miniScale, mode, speed, pitch, wind, decoClouds, birds, showRivers, camDist, tilt, shaders, paused, volume: muted || !volume ? 0 : 1 });
  live.current = { mouseFly, invertPitch, freeStall, aero, debugLift, debugLiftV, throttle, drawDist, walkDist, camMode, trimPitch, trimRoll, trimYaw, hideUi: hideUi || lookUi, lookUi, resScale, resAuto, crt, milkyway, skyClouds, skyMount, skyTrees, ecoPaused, fpsCap, decoDensity, lookFly, showInst, windAuto, aimText: t('worldAim'), turbText: t('worldTurb'), geText: t('worldGroundEffect'), mowerText: t('worldTrickMower'), invertedText: t('worldTrickInverted'), skimText: t('worldTrickSkim'), comboText: t('worldCombo'), slalomTrick: t('worldTrickSlalom'), stallTrick: t('worldTrickStall'), thermalTrick: t('worldTrickThermal'), rollTrick: t('worldTrickRoll'), loopTrick: t('worldTrickLoop'), immelmanTrick: t('worldTrickImmelman'), splitSTrick: t('worldTrickSplitS'), turn90Trick: t('worldTrickTurn90'), uTurnTrick: t('worldTrickUTurn'), miniHoops, miniHeat, hints, fadeHigh, glideKeys: t('worldGlideKeys'), boostText: t('worldBoost'), hoopsText: t('worldHoops'), bestText: t('worldBest'), hoopText: t('worldHoop'), skyText: t('worldSky'), gateText: t('worldGate'), rungText: (n: number) => t('worldRung', { n }), landedText: t('worldLanded'), stallText: t('worldStall'), wetText: t('worldWet'), liftText: (n: string) => t('worldLift', { n }), miniScale, mode, speed, pitch, wind: windLive.current, decoClouds, birds, showRivers, camDist, tilt, shaders, paused, volume: muted || !volume ? 0 : 1 };

  useEffect(() => { const s = sim.current!; s.flight.mode = mode; s.flight.speed = speed; s.flight.pitch = pitch; }, [mode, speed, pitch]);
  const startedLanded = useRef(false);
  useEffect(() => {   // picking glide throws the plane from where it is, the way it points
    const s = sim.current!;
    if (mode === 'glide' && !startedLanded.current) {   // (opening the world: no throw, the plane starts landed, Throw ready)
      startedLanded.current = true;
      if (handRef.current) { /* (a flight from the other body: the plane is already in the air, as the handoff made it) */ }
      else if ((s.world.kind === 'lakedistrict' || s.world.field) && !initial.plane.landed) { throwPlane(s.glider, s.flight.x, -s.flight.y, s.flight.heading, LAKE_START_ALT, LAKE_START_SPEED, 0); s.flight.glideAlt = LAKE_START_ALT; s.flight.glideLanded = false; }   // the Lake District and the terraced hills open in the air: 50 m up, 7 m/s, level, so the first view shows the terraces from above (unless it was saved on the ground: then it stays there, on foot)
      else { s.glider.landed = true; s.glider.z = 0; s.glider.vx = s.glider.vy = s.glider.vz = 0; s.glider.impact = null; s.flight.glideAlt = 0; s.flight.glideLanded = true; }
      runStat.current = { startZ: s.glider.z, peakZ: s.glider.z };
    } else if (mode === 'glide') { throwPlane(s.glider, s.flight.x, -s.flight.y, s.flight.heading); s.flight.glideAlt = s.glider.z; s.flight.glideLanded = false; runStat.current = { startZ: s.glider.z, peakZ: s.glider.z }; }
  }, [mode]);
  useEffect(() => { miniDirty.current = true; }, [miniScale, miniHoops, miniHeat]);
  useEffect(() => { sim.current!.eco.wind = { ...wind }; }, [wind]);

  // full screen: the browser's own full screen on the whole screen when it can, else a fixed layer over the app
  const toggleFull = async () => {
    if (full) { setFull(false); setPanelOpen(false); if (viaApi.current) { viaApi.current = false; await exitFullscreen(); } return; }
    setFull(true);
    const el = root.current as (HTMLElement & { requestFullscreen?: (o?: object) => Promise<void> }) | null;
    try { if (el?.requestFullscreen) { await el.requestFullscreen({ navigationUI: 'hide' }); viaApi.current = true; } } catch { /* keep the fixed layer */ }
  };
  useEffect(() => {   // leaving with Esc / back also leaves our mode
    const onChange = () => { if (viaApi.current && !document.fullscreenElement) { viaApi.current = false; setFull(false); setPanelOpen(false); } };
    document.addEventListener('fullscreenchange', onChange);
    return () => { document.removeEventListener('fullscreenchange', onChange); if (viaApi.current && isFullscreen()) void exitFullscreen(); };
  }, []);

  // load the sheet, build the shadow sprite
  const sceneryImg = useRef<HTMLImageElement | undefined>(undefined);
  const shadowSprite = useRef<HTMLCanvasElement | null>(null);
  const stickImg = useRef<HTMLImageElement | null>(null), leafImgs = useRef<(HTMLImageElement | null)[]>([null, null, null]), stoneImg = useRef<HTMLImageElement | null>(null), moonImg = useRef<HTMLImageElement | null>(null), berryImg = useRef<HTMLImageElement | null>(null);   // the ground stick, then the autumn leaf, the maple leaf and the pollen
  const planeModel = useRef<Awaited<ReturnType<typeof loadPlaneModel>> | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      sheet.current = img;
      const sh = document.createElement('canvas'); sh.width = sh.height = TILE_PX;
      const g = sh.getContext('2d')!;
      g.drawImage(img, SHEET.cloud[0] * TILE_PX, SHEET.cloud[1] * TILE_PX, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, TILE_PX, TILE_PX);
      shadowSprite.current = sh;
      const loadImg = (name: string, put: (im: HTMLImageElement) => void) => new Promise<void>(res => { const im = new Image(); im.onload = () => { put(im); res(); }; im.onerror = () => res(); im.src = rawUrl(name); });
      const sdone = Promise.all([loadImg('stick', im => { stickImg.current = im; }), loadImg('leaf', im => { leafImgs.current[0] = im; }), loadImg('leaf_maple', im => { leafImgs.current[1] = im; }), loadImg('pollen', im => { leafImgs.current[2] = im; }), loadImg('stone', im => { stoneImg.current = im; }), loadImg('berry', im => { berryImg.current = im; }), loadImg('moonrock', im => { moonImg.current = im; })]);
      const scenery = moonWorld ? undefined : new Promise<void>(resolve => {
        const image = new Image();
        image.onload = () => { sceneryImg.current = image; resolve(); };
        image.onerror = () => resolve(); // Keep the original tile art available offline.
        image.src = SCENERY_URL;
      });
      Promise.all([scenery, loadCloudSprites(), loadFireSprites(), loadBeaverSprites(), loadPlaneModel().then(m => { planeModel.current = m; }).catch(e => console.warn('plane model:', e)), sdone]).finally(() => { setReady(true); });   // (the world starts once the plane model is in too, so the flat sprite never shows first)
    };
    img.onerror = () => setFailed(true);
    img.src = SHEET_URL;
  }, []);

  // the ground launch: pressing Throw (or Space) on the ground holds the plane 1 m up while you aim (slide sideways, A / D, or the mouse), the longer the hold the harder the throw; letting go launches it
  const startAim = (x0: number | null = null) => { const s = sim.current!; if (live.current.mode !== 'glide' || !s.glider.landed || aim.current.on) return; aim.current = { on: true, t: 0, x0, dx: 0 }; s.glider.z = launchHeight(upRef.current.launch); setRunResult(null); setShopOpen(false); };
  const releaseAim = () => {
    const a = aim.current; if (!a.on) return; aim.current = { on: false, t: 0, x0: null, dx: 0 };
    const s = sim.current!;
    launchPlane(s.glider, s.flight.x, -s.flight.y, s.glider.psi, Math.max(launchMinPower(upRef.current.launch), aimPower(a.t)), launchHeight(upRef.current.launch)); s.flight.glideLanded = false;
    runStat.current = { startZ: launchHeight(upRef.current.launch), peakZ: launchHeight(upRef.current.launch) };   // a new flight: height is counted from where it started
  };
  // Space: in the air a boost of speed and lift; on the ground it starts the aim (and the key coming up throws)
  const dogMsg = (text: string) => { const el = dogMsgEl.current; if (!el) return; el.textContent = text; el.style.display = 'block'; clearTimeout(dogMsgTimer.current); dogMsgTimer.current = window.setTimeout(() => { el.style.display = 'none'; }, 1600); };
  const dogEvents = (evs: DogEvent[]) => {   // what happened in the match this frame: sounds, banners, the result
    const D = dog.current, tx = dogTxt.current, parts: string[] = [];
    for (const e of evs) {
      if (e === 'shotOpen' && D?.shot) { setDogShot({ key: Date.now(), specs: D.shot.specs }); audio.current?.play('blip'); }
      else if (e === 'incoming') { parts.push(tx.incoming); audio.current?.play('blip'); }
      else if (e === 'hit') { parts.push(tx.hit); setDogShot(null); audio.current?.play('hit'); }
      else if (e === 'hurt') { parts.push(tx.hurt); setDogShot(null); audio.current?.play('crash', 0.3); }
      else if (e === 'miss') { parts.push(tx.miss); setDogShot(null); audio.current?.play('shot'); }
      else if (e === 'dodged') { parts.push(tx.dodged); audio.current?.play('ready'); }
      else if (e === 'swap' && D) parts.push(D.role === 'chase' ? tx.chase : tx.flee);
      else if (e === 'over' && D) {
        parts.push(D.winner === 'you' ? tx.win : tx.lose); setDogShot(null); setDogOn(false); dog.current = null; setCamMode(m => (m === 'duel' ? 'chase' : m));   // (the match is over: its tag points wait for the run's summary)
      }
    }
    if (parts.length) dogMsg(parts.join(' - '));
  };
  const dogEvRef = useRef(dogEvents); dogEvRef.current = dogEvents;
  const dogTap = () => { const s = sim.current, D = dog.current; if (!s || !D || D.phase !== 'shot' || D.shot?.who !== 'you') return false; dogEvents(tapShot(D, s.glider)); return true; };
  const dogToggle = () => { const s = sim.current; if (!s || live.current.mode !== 'glide') return; if (dog.current) { dog.current = null; setDogOn(false); setDogShot(null); setCamMode(m => (m === 'duel' ? 'chase' : m)); return; } if (s.glider.landed || aim.current.on) return; dog.current = startDogfight(s.glider, 'chase'); setDogOn(true); if (poseOkRef.current) setCamMode('duel');   // (the duel view shows both planes)
  dogMsg(dogTxt.current.chase); audio.current?.play('ready'); };
  const dogToggleRef = useRef(dogToggle); dogToggleRef.current = dogToggle;
  const spaceNow = (x0?: number) => { const s = sim.current!; if (live.current.mode !== 'glide') return; if (dogTap()) return; if (s.glider.landed) startAim(x0 ?? null); else boostPlane(s.glider); };
  const throwRef = useRef(spaceNow); throwRef.current = spaceNow;
  const patternNow = () => { const s = sim.current; if (!s || live.current.mode !== 'glide') return; if (man.current) { man.current = null; return; } const p = patsRef.current.patterns[patsRef.current.sel]; if (s.glider.landed || aim.current.on || !p || !p.steps.length) return; man.current = startManeuver(p, s.glider); };
  const patternRef = useRef(patternNow); patternRef.current = patternNow;
  const [armed, setArmed] = useState(false);   // ARM: pressing a pattern in the editor flies it at once (instead of just picking it)
  const firePattern = (p: Pattern) => { const s = sim.current; if (!s || live.current.mode !== 'glide' || s.glider.landed || aim.current.on || !p.steps.length) return; man.current = startManeuver(p, s.glider); };
  const kbRun = useRef<KeyRun | null>(null);
  const pressKey = (id: string) => { const s = sim.current, k = keyById(id); if (!s || !k || live.current.mode !== 'glide' || s.glider.landed || aim.current.on) return; const r = pressPatternKey(man.current, kbRun.current, k, s.glider); if (!r) return; man.current = r.man; kbRun.current = r.run; };
  const pressKeyRef = useRef(pressKey); pressKeyRef.current = pressKey;
  const kbProgress = useRef(() => runProgress(man.current, kbRun.current)).current;
  const kbStop = useRef(() => { man.current = null; }).current;
  const kbFocusId = useRef(() => (padSeen.current ? keyAtFocus(kbFocus.current)?.id ?? null : null)).current;
  const [, setSasMode] = useState<SasMode>('off'), sasRef = useRef(newSas('off'));   // stability assist (T): the plane holds its climb angle and bank, the stick only asks for a change
  const cycleSas = () => setSasMode(m => { const gl0 = sim.current?.glider, n = nextSasMode(m, !!dog.current, !!gl0 && !gl0.landed && airDensity(gl0.z + (gl0.gnd ?? 0)) < 0.15, upRef.current.rocket > 0); sasRef.current.mode = n; sasRef.current.engaged = false; return n; });
  const cycleSasRef = useRef(cycleSas); cycleSasRef.current = cycleSas;
  const toggleAuto = () => { if (upRef.current.rocket <= 0) return; setSasMode(m => { const n: SasMode = m === 'auto' ? 'off' : 'auto'; sasRef.current.mode = n; sasRef.current.engaged = false; if (n === 'auto') { const g0 = sim.current?.glider; sasRef.current.auto = newAuto(g0 && sim.current?.world.size ? defaultAscent(g0) : undefined); } return n; }); };   // (the plain auto orbit forgets a chosen ascent)   // (O: the rocket flies itself to orbit; on the ground it waits for the throw)
  const toggleAutoRef = useRef(toggleAuto); toggleAutoRef.current = toggleAuto;
  useEffect(() => {   // where the mouse is, in stage pixels; Esc lets go of it
    const move = (e: PointerEvent) => {
      if (lookCam.current.on && (e.buttons > 0 || e.pointerType === 'touch') && stage.current?.contains(e.target as Node)) {   // looking round: the drag turns the bobr and tips the view
        const g = sim.current?.glider, l = lookLast.current, mx = l && l.id === e.pointerId ? e.clientX - l.x : 0, my = l && l.id === e.pointerId ? e.clientY - l.y : 0;   // (measured here: a finger's pointer events carry no movement of their own everywhere)
        lookLast.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        if (g?.landed && !aim.current.on) { g.psi -= mx * 0.006; lookCam.current.pitch = Math.max(-1.1, Math.min(1.2, lookCam.current.pitch - my * 0.005)); }
      }
      if (live.current.lookFly && sim.current && !sim.current.glider.landed && (e.buttons > 0 || e.pointerType === 'touch') && stage.current?.contains(e.target as Node)) {   // looking round in flight
        const l = lookLast.current, mx = l && l.id === e.pointerId ? e.clientX - l.x : 0, my = l && l.id === e.pointerId ? e.clientY - l.y : 0;
        lookLast.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        const pn = pinch.current;
        if (pn.pts.has(e.pointerId)) pn.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pn.pts.size >= 2) {   // two fingers: spreading them brings the camera in
          const [a, b] = [...pn.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pn.d > 20 && d > 20) camZoom.current.free = pinchBy('free', camZoom.current.free, d / pn.d);
          pn.d = d;
        } else {
          const ly = lookYaw.current - mx * 0.006; lookYaw.current = Math.atan2(Math.sin(ly), Math.cos(ly));   // (all the way round: past straight behind it carries on)
          freeTilt.current = Math.max(FREE_TILT_RANGE[0], Math.min(FREE_TILT_RANGE[1], freeTilt.current - my * 0.005));
        }
      }
      if (aim.current.on && aim.current.x0 !== null) aim.current.dx = Math.max(-1, Math.min(1, (e.clientX - aim.current.x0) / 40));   // aiming from a button: slide sideways to turn
      const r = stage.current?.getBoundingClientRect(); if (!r) return;
      if (e.pointerType === 'touch' && !stage.current!.contains(e.target as Node)) return;   // a finger on a button or slider does not steer
      { const d = dual.current.get(e.pointerId); if (d) { d.x = e.clientX - r.left; d.y = e.clientY - r.top; return; } }
      mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const press = (e: PointerEvent) => {
      const r = stage.current?.getBoundingClientRect();
      if (e.pointerType === 'touch' && live.current.lookFly && stage.current?.contains(e.target as Node)) { pinch.current.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current.d = 0; }
      if (e.pointerType === 'mouse' && e.button === 0 && live.current.mouseFly && !live.current.lookFly && live.current.mode === 'glide' && stage.current?.contains(e.target as Node)) { throwRef.current(e.clientX); return; }   // flying with the mouse: a click is the boost (on the ground it starts the aim)
      if ((e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button === 0)) && live.current.mode === 'glide' && stage.current?.contains(e.target as Node)) {   // a double tap (or double click) on the view is the boost (on the ground it starts the aim)
        const lt = lastTap2.current, x = e.clientX, y = e.clientY;
        if (lt && e.timeStamp - lt.t < 320 && Math.hypot(x - lt.x, y - lt.y) < 60) { lastTap2.current = null; throwRef.current(x); } else lastTap2.current = { t: e.timeStamp, x, y };
      }
      const lookingNow = lookCam.current.on && !!sim.current?.glider.landed && !aim.current.on, grab = !lookingNow && !live.current.lookFly && (e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button === 0 && !live.current.mouseFly));   // a finger, or the mouse button, grabs the stick wherever it lands
      if (r && e.pointerType === 'touch' && live.current.aero && live.current.mode === 'glide' && !lookingNow && !live.current.lookFly && stage.current!.contains(e.target as Node)) {   // acro: the left half of the view is the yaw stick, the right half the pitch and roll stick, each where the finger lands
        const x = e.clientX - r.left, y = e.clientY - r.top, side = x < r.width / 2 ? 'L' : 'R';
        if (![...dual.current.values()].some(d => d.side === side)) dual.current.set(e.pointerId, { side, x0: x, y0: y, x, y });
        return;
      }
      if (r && grab && !touchStick.current && stage.current!.contains(e.target as Node)) touchStick.current = { x: e.clientX - r.left, y: e.clientY - r.top, id: e.pointerId };
    };
    const lift = (e: PointerEvent) => { lookLast.current = null; pinch.current.pts.delete(e.pointerId); pinch.current.d = 0; releaseAim(); if (touchStick.current?.id === e.pointerId) touchStick.current = null; dual.current.delete(e.pointerId); const r = stage.current?.getBoundingClientRect(); if (r && e.pointerType === 'touch') mouse.current = { x: r.width / 2, y: r.height / 2 }; };   // finger up: the stick springs back to the middle, so the plane levels itself
    const wheel = (e: WheelEvent) => {   // the wheel zooms whichever camera is on: up is always closer to the plane
      if (!stage.current?.contains(e.target as Node)) return;
      e.preventDefault();
      const m = camEffRef.current; camZoom.current[m] = zoomBy(m, camZoom.current[m], e.deltaY * (e.deltaMode === 1 ? 33 : 1));
    };
    addEventListener('wheel', wheel, { passive: false });
    addEventListener('pointermove', move); addEventListener('pointerdown', move); addEventListener('pointerdown', press); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMouseFly(false); };
    addEventListener('keydown', esc);
    return () => { removeEventListener('wheel', wheel); removeEventListener('pointermove', move); removeEventListener('pointerdown', move); removeEventListener('pointerdown', press); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); removeEventListener('keydown', esc); };
  }, []);
  // gamepad: left stick pitch + roll (walks on foot), right stick yaw (looks round on foot), RT rocket, L3 run; A throws / boosts, X interact, Y camera, LB autopilot, RB pattern, Back dog, Start pauses
  const padPrev = useRef<ReadonlySet<number>>(new Set()), padPressRef = useRef((_b: number) => {});
  const kbLive = () => kbOpenRef.current && live.current.mode === 'glide' && !footRef.current && !live.current.hideUi;   // (the panel is on the screen)
  padPressRef.current = (b: number) => {
    if (b === PAD.R3) { setKbOpen(v => !v); return; }   // the right stick's click opens and shuts the pattern keyboard
    if (kbLive()) {   // while it is open the d-pad moves its highlight, A presses that key and B shuts it (the sticks still fly)
      const dir = b === PAD.UP ? 'up' : b === PAD.DOWN ? 'down' : b === PAD.LEFT ? 'left' : b === PAD.RIGHT ? 'right' : null;
      if (dir) { kbFocus.current = moveFocus(kbFocus.current, dir); return; }
      if (b === PAD.A) { const k = keyAtFocus(kbFocus.current); if (k) pressKeyRef.current(k.id); return; }
      if (b === PAD.B) { setKbOpen(false); return; }
    }
    if (b === PAD.A) throwRef.current();
    else if (b === PAD.X) interactRef.current();
    else if (b === PAD.Y) cycleCamRef.current();
    else if (b === PAD.RB) patternRef.current();
    else if (b === PAD.LB) cycleSasRef.current();
    else if (b === PAD.BACK) dogToggleRef.current();
    else if (b === PAD.START) setPaused(p => !p);
  };
  // keyboard: arrows / WASD fly (in glide: W/S pitch, A/D roll, Q/E yaw, Space throws), Q / E lower / raise the plane otherwise, P pauses
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'e'].includes(k)) { keys.current.add(k); e.preventDefault(); }
      else if (k === 'shift') keys.current.add(k);
      else if (k === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) keys.current.add(k);   // the rocket burns while R is held
      else if (k === ' ') { e.preventDefault(); if (!e.repeat) throwRef.current(); }
      else if (k === 'p') setPaused(p => !p);
      else if (k === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey) interactRef.current();
      else if (k === 'c' && !e.repeat && !e.ctrlKey && !e.metaKey) cycleCamRef.current();
      else if (k === 'x' && !e.repeat && !e.ctrlKey && !e.metaKey) patternRef.current();
      else if (k === 'g' && !e.repeat && !e.ctrlKey && !e.metaKey) dogToggleRef.current();
      else if (k === 't' && !e.repeat && !e.ctrlKey && !e.metaKey) cycleSasRef.current();
      else if (k === 'l' && !e.repeat && !e.ctrlKey && !e.metaKey) cycleLockRef.current();
      else if (k === 'm' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) togglePanelRef.current('planner');
      else if (k === 'y' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) togglePanelRef.current('overview');
      else if (k === 'o' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleAutoRef.current();
      else if (k === 'k' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setKbOpen(v => !v);
      else if ((k === '.' || k === ',') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !kbOpenRef.current) { if (k === ',') { autoWarpRef.current = false; warpToRef.current = null; unlockSoi(); setAutoWarp(false); } warpRef.current = nextWarp(warpRef.current, k === '.' ? 1 : -1); }   // time warp up / down (it only holds on a quiet orbit: see the loop)
      else if (kbOpenRef.current && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { const pk = keyByHotkey(k, keyHotkeysRef.current); if (pk) pressKeyRef.current(pk.id); }   // (the keyboard's own keys, while it is open)
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.key.toLowerCase()); if (e.key === ' ') releaseAim(); };
    addEventListener('keydown', down); addEventListener('keyup', up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); };
  }, []);

  // the game loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current!, el = stage.current!, ctx = cv.getContext('2d')!, img = sheet.current!;
    const s = sim.current!;
    const startedAt = performance.now();
    // Hold the clock until the spawn and the coarse backdrop are uploaded. The rest streams in flight.
    let loading = true, loadT0 = 0, loadBest = -1, loadMoved = performance.now();
    let hop: { t: number; up: boolean } | null = null;   // on foot: the hop over the last ledge (see hopOffset)
    let raf = 0, last = performance.now(), windT = 0, windT0 = Math.floor(Math.random() * 600), windAcc = 0, windShown = { letter: -1, strength: -9 }, liftAcc = 0, hoopAcc = 0, hoopBest: { x: number; y: number; d: number } | null = null, liftBest: { x: number; y: number; r: number; d: number } | null = null, hudAcc = 0, miniAcc = 99, lastMiniH = 0, saveAcc = 0, frames = 0, fpsAcc = 0, fps = 0, anim = 0, wildlifeTime = 0, tilt = 0, fpvK = 0, walkPh = 0, lastLayer = 5, skyOff = DECO_LAYERS.map(() => ({ x: 0, y: 0 })), sphOff = SKY_BANDS.map(() => ({ x: 0, y: 0 })), lastMini = { x: 1e9, y: 1e9 };
    let W = 1, H = 1, dpr = 1;
    const glCv = glCanvas.current!;
    let glr: WorldGL | null = null, glFailed = false, glFrames = 0, planeSky: { seed: number; sky: PlaneSky } | null = null;
    const hoopsDone = new Set<string>();   // the hoops passed this visit
    // the 3D canvas drops its resolution when frames are slow (and creeps back up when they are quick): fill rate is what runs out first on a phone
    let autoK = 1, autoDraw = 1, glScale = 1, frameEma = 1 / 60, scaleClock = 0, lastScaleChange = 0;
    const pickedSticks = sim.current!.beavers.picked.sticks, pickedStones = sim.current!.beavers.picked.stones;   // shared with the beavers: what they take is gone for the player
    const pickFx: { x: number; y: number; a: number; age: number; stone: boolean; berry?: boolean }[] = [];   // a stick that has just been picked up: it hops up, spins and fades
    // things drifting in the air: autumn and maple leaves that fall from the trees and tumble, pollen that floats up off bushes; all are carried by the wind, pollen
    // closely and leaves loosely, and a wind tunnel (see windtunnel.ts) sweeps them along its line
    type Mote = { x: number; y: number; h: number; vx: number; vy: number; vh: number; kind: 0 | 1 | 2; rot: number; rv: number; ph: number; age: number; life: number; grounded: number };
    const motes: Mote[] = []; let moteAcc = 0;
    // every trick flown in this run, by name: how many times and what it paid (shown when the plane is down)
    const runTricks = new Map<string, { n: number; pts: number }>();
    const noteTrick = (name: string, pts: number, fresh: boolean) => { const e = runTricks.get(name) ?? { n: 0, pts: 0 }; if (fresh) e.n++; e.pts += pts; runTricks.set(name, e); };
    let tagPts = 0;   // this run's dogfight tag points
    const cubeWorld = s.world.size > 0;
    // Only rings that fit inside the chart can wrap across a cut edge. The faces cover the rest.
    const farLods = s.world.realTerrain ? TERRACE_FAR_LODS : cubeWorld
      ? TERRACE_FAR_LODS_HILLS.filter(l => l.half <= extMargin() - 100) : TERRACE_FAR_LODS_HILLS;
    const farFrom = s.world.realTerrain ? FAR_LEVEL_FROM : FAR_LEVEL_FROM_HILLS.slice(0, farLods.length);
    const farAt: (RingCentre | null)[] = farLods.map(() => null);
    const faceDone = cubeWorld ? FACES.map(() => false) : [];
    const FACE_STEP = faceStepFor(s.world.size), FACE_UP = Math.max(1, Math.min(4, Math.round(+(new URLSearchParams(location.search).get('faceup') ?? 2)) || 2)), FACE_INSET = 0;
    let fastFlight = false;
    const course = new CourseTracker(); let farLat = 0.4;   // (where the plane is heading, and how long a far ring takes from being asked for to being drawn, s: the ground is fetched for where the plane will be, see flightStream.ts)
    const lookAhead = () => !dbgOn('noahead') && !photoPrep.current && !photoBoost.current;   // (a photo wants everything in the view, behind the plane too)
    /** Where a far ring is to be centred: ahead of the plane, unless that lies past a cut edge of its face (the chart does not go on straight there). */
    const ringAim = (i: number): RingCentre => {
      const at = { x: s.flight.x, y: s.flight.y }; if (!lookAhead()) return at;
      const p = ringLead(at.x, at.y, course.now, farLat, farLods[i].moveBy, farLods[i].half);
      if (cubeWorld) { canonInto(p.x, p.y, AIMC); if (AIMC.moved) return at; }
      return p;
    };
    const AIMC = newCanon();
    let farJob: { i: number; centre: RingCentre; asked: number; gen?: Generator<null, TerraceFarMesh, void>; wait?: boolean; up?: Generator<void, void, void> } | null = null;
    let lodOnly = false;   // high above the ground (over 200 m): no detailed terrain, trees or sprites, only the far mesh (LOD)
    let runHeat = 0, orbitPts = 0;   // the hottest the paper got this run (a heat shield is used up by it), and the orbit bonus once this run has reached orbit
    let landJob: Generator<void, LandingProjection, void> | null = null;   // the landing prediction under way (see projectLandingSteps)
    const scanAt = { x: NaN, y: NaN, r: 0 };   // (where the wide scan of the map was last made, and how wide)
    let landEnv: GlideEnv | null = null, landT = 0, landAt: { x: number; y: number; kind: 'crash' | 'splash' | 'soft' | 'skim' | 'far' } | null = null, landShow: { x: number; y: number } | null = null, lakeTick = 0, trickPts = 0, mowT = 0, mowGain = 0, skimT = 0, skimGain = 0, invT = 0, invGain = 0, combo = newCombo(), splash: { x: number; y: number; h: number; vx: number; vy: number; vh: number; life: number }[] = [], tricks = newTrickState(), trickMsg = '', trickMsgT = 0, hoopCount = 0, hoopMsg = '', ladder = newLadder(), flown = 0, bestHoops = Math.max(0, ...scoresRef.current.map(r => r.hoops)), bestFlown = Math.max(0, ...scoresRef.current.map(r => r.metres)), hoopFlash = 0, prevP: { x: number; y: number; h: number } | null = null;
    // The stage's real size, never 0: if layout has not settled (or the observer missed a change) fall back to the box around it or the window.
    const measure = () => {
      const r = el.getBoundingClientRect(), p = el.parentElement;
      return { w: Math.round(r.width) || el.clientWidth || p?.clientWidth || window.innerWidth, h: Math.round(r.height) || el.clientHeight || p?.clientHeight || window.innerHeight };
    };
    const fit = () => {
      const d = Math.min(2, window.devicePixelRatio || 1), m = measure();   // above 2x the extra pixels cost fill rate and show nothing
      dpr = d; W = m.w; H = m.h;
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    addEventListener('resize', fit);
    let syncAcc = 0;

    // A chunk is built in slices (a few rows of tiles at a time, see `stepChunk`), straight into a pixel array: each tile is a 16 x 16 block, already laid over the water
    // colour, copied row by row. No canvas: drawing tiles on a canvas and reading it back for the 3D view cost a 256 KB read-back per chunk, and the canvases were heavy to free.
    const CPX = CHUNK * TILE_PX;
    const tileBlocks = new Map<number, Uint8ClampedArray>();   // (sheet cell, road or not) -> its 16 x 16 pixels over water
    const blockCv = document.createElement('canvas'); blockCv.width = blockCv.height = TILE_PX;
    const blockG = blockCv.getContext('2d', { willReadFrequently: true })!; blockG.imageSmoothingEnabled = false;
    const tileBlock = (col: number, row: number, road: boolean) => {
      const k = ((col * 256 + row) << 1) | (road ? 1 : 0);
      let b = tileBlocks.get(k);
      if (!b) {   // made once per kind of tile, exactly as the chunk canvas used to draw it: water underneath (water and shore tiles are partly see-through), the tile, a road darkened like tarmac
        const g = blockG; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, TILE_PX, TILE_PX);
        if (road) {
          const t = document.createElement('canvas'); t.width = t.height = TILE_PX; const tg = t.getContext('2d')!; tg.imageSmoothingEnabled = false;
          tg.drawImage(img, col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);
          tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = 'rgba(34,32,38,0.68)'; tg.fillRect(0, 0, TILE_PX, TILE_PX);
          g.fillStyle = TERRAIN_COLOR[0]; g.fillRect(0, 0, TILE_PX, TILE_PX); g.drawImage(t, 0, 0);
        } else { g.fillStyle = TERRAIN_COLOR[0]; g.fillRect(0, 0, TILE_PX, TILE_PX); g.drawImage(img, col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX); }
        b = g.getImageData(0, 0, TILE_PX, TILE_PX).data; tileBlocks.set(k, b);
      }
      return b;
    };
    // The chunk worker (see chunkclient.ts): the ground's pictures are built off the main thread, from a copy of the ground made now and kept current by the changes `World.record` reports.
    // Not for the Lake District (its map data and roads live on this thread), not without Workers, and not with `?noworker` (to compare). If it fails, the code below builds on this thread as it always did.
    let cw: ChunkClient | null = null;
    if (s.world.kind !== 'lakedistrict' && !s.world.realTerrain && typeof Worker !== 'undefined' && !/[?&]noworker\b/.test(location.search)) {
      const table = new Uint8ClampedArray(BLOCK_TABLE_BYTES);   // (every cell of the sheet, drawn here with the canvas as always, so the worker's pictures are the same pixels; the road variants are for the Lake District and stay empty)
      for (let row = 0; row < SHEET_ROWS; row++) for (let col = 0; col < SHEET_COLS; col++) table.set(tileBlock(col, row, false), blockIndex(col, row, false) * BLOCK_BYTES);
      const snap = s.world.snapshot();
      // One worker builds about 50 chunks a second, too few over 80 m/s. A machine with cores to spare gets more of them (each holds its own copy of the ground, so not a small phone); `?crew=1` to compare.
      const cores = navigator.hardwareConcurrency || 2, chunkCrew = !s.world.field ? 1 : Math.max(1, Math.min(4, Number(new URLSearchParams(location.search).get('crew')) || (cores >= 6 ? 2 : 1)));
      cw = new ChunkClient(() => new Worker(new URL('../workers/chunk.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike, { seed: s.world.seed, kind: s.world.kind, size: s.world.size, gen: s.world.settings, changes: snap.changes, table, ops: snap.ops }, { workers: chunkCrew, maxInFlight: chunkCrew > 1 ? 3 : 4, epoch: () => s.world.field?.epoch ?? 0 });
      const client = cw;
      s.world.record(op => client.push(op));
    }
    // The far levels of the terraced ground come from a second worker (they need no world state and take longer than a chunk: they must not hold chunks up).
    let far: FarClient | null = null;
    if (s.world.field && !s.world.realTerrain && typeof Worker !== 'undefined' && !/[?&]noworker\b/.test(location.search)) far = new FarClient(() => new Worker(new URL('../workers/chunk.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike);
    const pxPool: Uint8ClampedArray<ArrayBuffer>[] = [];   // pixel arrays of dropped chunks, used again (256 KB each)
    const freeChunk = (ch: ChunkImg | undefined) => { if (ch && pxPool.length < 24) pxPool.push(ch.src.px); };
    const dropChunk = (key: number) => { freeChunk(chunks.current.get(key)); chunks.current.delete(key); };
    function* buildChunkGen(cx: number, cy: number): Generator<void, ChunkImg> {   // (the same builder the worker runs: domain/chunkbuild.ts)
      const px = pxPool.pop() ?? new Uint8ClampedArray(CPX * CPX * 4);
      const cover: number[] = [];
      const decos = yield* chunkPixels(s.world, tileBlock, s.world.realMap || s.world.realTerrain ? (x, y) => !!lakeRoadAt(x, y) : null, cx, cy, px, cover);
      return { src: { px, size: CPX }, decos, cover: new Uint32Array(cover), coverZ: coverHeights(s.world, cx, cy, cover) };
    }
    /** Is the ground at this point built? Where it is not, looks and guesses take a rough height (`World.quickHeightAt`): the exact one would be worked out here, on the page, about 8 ms a chunk. */
    const isBuilt = (x: number, y: number) => chunks.current.has(tileKey(chunkOf(Math.floor(x)), chunkOf(Math.floor(y))));
    const quickZ = (x: number, y: number) => isBuilt(x, y) ? s.world.groundZAt(x, y) : s.world.quickGroundZAt(x, y);
    // ground the beavers want for choosing a dam site: asked of the worker, after what the view needs, until its tiles and heights are here
    const wanted = new Map<number, { cx: number; cy: number }>();
    s.beavers.ready = (x, y, reach) => {
      if (!s.world.field || !cw || cw.state === 'failed') return true;
      let ok = true;
      const want = (cx: number, cy: number) => { ok = false; wanted.set(tileKey(cx, cy), { cx, cy }); };
      for (let cy = chunkOf(Math.floor(y - reach)); cy <= chunkOf(Math.ceil(y + reach)); cy++) for (let cx = chunkOf(Math.floor(x - reach)); cx <= chunkOf(Math.ceil(x + reach)); cx++) {
        if (!s.world.hasTiles(cx, cy)) want(cx, cy);
        const [hx, hy] = canonChunk(cx, cy);   // (heights are read at the canonical place)
        if (!s.world.field.has(hx, hy)) want(hx, hy);
      }
      return ok;
    };
    // what stands on ground past the built chunks, from the worker too (see TREES_FAR)
    const farDecos = new Map<number, { decos: Deco[]; born: number; stale?: boolean }>(), farAsked = new Set<number>();
    let treesR = 0, densNow = -1;
    const arrive = (key: number, ch: ChunkImg, old: ChunkImg | undefined) => {
      const now = loading ? -1e9 : performance.now();
      ch.born = old?.born ?? now; ch.decoBorn = old?.decoBorn ?? farDecos.get(key)?.born ?? now;
      return ch;
    };
    const miniCache = new MiniCache();
    const building = new Map<number, Generator<void, ChunkImg>>();
    /** Work on a chunk until `endAt` (ms, performance.now) or until it is done (at least one slice); true when it is finished and stored. */
    const stepChunk = (cx: number, cy: number, endAt: number): boolean => {
      if (cw && cw.state !== 'failed') { cw.request(cx, cy); return false; }   // (the worker builds it and `takeChunks` stores it; while it starts, the ground waits)
      const key = tileKey(cx, cy);
      let gen = building.get(key);
      if (!gen) { if (building.size > 80) building.clear(); gen = buildChunkGen(cx, cy); building.set(key, gen); }
      let r = gen.next();
      while (!r.done && performance.now() < endAt) r = gen.next();
      if (!r.done) return false;
      const old = chunks.current.get(key); freeChunk(old); chunks.current.set(key, arrive(key, r.value, old)); building.delete(key); return true;
    };
    /** Is a changed chunk to be built again now? With the worker, a chunk that keeps changing (a shore) is rebuilt at most every 1.5 s: the build is not instant, so asking again at once would never end. */
    const rebuildDue = (ch: ChunkImg) => !!ch.stale && (!cw?.active || performance.now() - (ch.at ?? 0) > 1500);
    /** Store what the worker has finished (once a frame, before anything asks what is missing). */
    const takeChunks = (x: number, y: number) => {
      if (!cw) return;
      cw.wantMesh = !!glr && !!s.world.field;   // (the 3D view cuts hills from meshes; the worker can make them too)
      const now = performance.now();
      if (wanted.size) {
        const base = cw.cost, near = (cx: number, cy: number) => Math.hypot((cx + 0.5) * CHUNK - x, (cy + 0.5) * CHUNK - y);
        cw.cost = (cx, cy) => { const c = base ? base(cx, cy) : near(cx, cy); return wanted.has(tileKey(cx, cy)) ? Math.min(c, 1e6) : c; };   // (last in the queue, but never thrown out of it)
        for (const { cx, cy } of wanted.values()) cw.request(cx, cy);
      }
      for (const b of cw.tick(x, y)) {
        wanted.delete(b.key);
        if (b.tiles) s.world.adoptTiles(b.cx, b.cy, b.tiles, b.epoch);
        if (b.grid && s.world.field) s.world.field.adoptGrid(b.cx, b.cy, b.grid.e, b.grid.base, b.epoch);
        const old = chunks.current.get(b.key), sig = b.mesh?.sig;
        // a rebuild that came out the same (the ecosystem is always touching the edges of chunks by a lake): keep what is there, so nothing is uploaded again and nothing flickers
        if (old && sameBytes(old.src.px, b.px) && sameDecos(old.decos, b.decos) && (sig === undefined || sig === old.sig)) { old.cover = b.cover; old.coverZ = b.coverZ; old.stale = b.stale || undefined; old.at = now; continue; }
        freeChunk(old);
        chunks.current.set(b.key, arrive(b.key, { src: { px: b.px as Uint8ClampedArray<ArrayBuffer>, size: CPX }, decos: b.decos, cover: b.cover, coverZ: b.coverZ, stale: b.stale || undefined, mesh: b.mesh, at: now, sig }, old));
      }
    };

    // thermals: warm bare ground makes the strongest rising air, water and forest the weakest; heat waves help, cold snaps hurt
    const heatAt = (x: number, y: number) => {
      const r = s.world.roughAt(Math.floor(x), Math.floor(y)), t = r.t;   // (a point sample where the chunk is not built: the thermals ask about ground far off)
      if (t === WATER) return 0;
      const b = r.b.id;
      return t === SAND ? (b === 'desert' ? 1 : 0.75) : b === 'forest' ? 0.3 : b === 'wetland' ? 0.35 : 0.6;
    };
    const tEnv: ThermalEnv = { seed: s.world.seed, hour: 0, warm: 1, heatAt, memo: new Map() };
    let memoVer = s.world.version, memoAt = 0;
    const thermalEnv = () => {
      tEnv.hour = s.hour; tEnv.warm = Math.max(0.6, Math.min(1.4, 1 + (s.eco.temperature - BASE_TEMPERATURE) / 25));
      if (s.world.version !== memoVer && performance.now() - memoAt > 5000) { memoVer = s.world.version; memoAt = performance.now(); tEnv.memo!.clear(); }   // (the ground changed: the thermals' heat is read again, at most every 5 s)
      return tEnv;
    };

    let flyHeld = false, lastRunAt = 0, workMs = 0, workN = 0, lastStrike = 0, flashK = 0;
    if (/perf/.test(location.href)) { try { new PerformanceObserver(l => { for (const e of l.getEntries()) { perfStat.lt++; perfStat.ltMax = Math.max(perfStat.ltMax, e.duration); } }).observe({ entryTypes: ['longtask'] }); } catch { /* no long-task support */ } }
    const mark = (k: string) => { if (!perf.on) return; const t = performance.now(); perf.ph[k] = (perf.ph[k] ?? 0) + (t - perf.pt); perf.pt = t; };   // (?perf: where the frame's time goes, averaged over 2 s)
    const perf = { on: /perf/.test(location.href), lastNow: 0, gap: 0, work: 0, build: 0, persist: 0, ground: 0, gpu: 0, mini: 0, builtN: 0, since: 0, txt: '', f: { work: 0, build: 0, built: 0, ground: 0, persist: 0, gpu: 0, mini: 0, ev: '', far: 0, near: null as number | null, rings: 0 }, gpuWait: !testing && !/nogpu/.test(location.href), holeMin: Infinity, hitches: [] as string[], ph: {} as Record<string, number>, pt: 0, n: 0, avg: '', gaps: [] as number[], sections: [] as Section[], panelAt: null as Section[] | null, hitchTop: undefined as string | undefined, panel: null as PerfPanel | null, grDraws: 0, grTris: 0, log: [] as object[] };
    const test = testing ? new FlightTest(location.search, () => ({ size: glr ? `${glr.gl.drawingBufferWidth}x${glr.gl.drawingBufferHeight}, shown at ${W}x${H}` : '', renderer: glr?.gpuInfo ?? '' }), PXF) : null;
    if (test) (window as unknown as { __flight?: FlightTest }).__flight = test;
    let prof: GlProfile | null = null;   // (?perf: draw/triangle/upload counters and the async GPU timer, made at the first frame drawn; glprofile.ts)   // (add `perf` to the address, e.g. ?perf: the worst frame in each 2 seconds, and what took the time)
    let mapWasOpen = false, bigFill: BigMapFill | null = null, uploadBoost = 0;
    /** One frame of the full-screen map: fill more of it (a few ms), then build and upload the ground round the plane and read chunks for the small minimap, so closing the map finds them ready. */
    const mapFrame = (scale: number) => {
      const bc = bigMap.current!, t0 = performance.now(), f = s.flight;
      const mw = Math.max(40, Math.round(bc.clientWidth / 2)), mh = Math.max(40, Math.round(bc.clientHeight / 2));
      const fx = Math.round((f.x + bigPan.current.x) / scale) * scale, fy = Math.round((f.y + bigPan.current.y) / scale) * scale;   // (the middle of the map: the plane, moved by the pan, snapped to the map's own pixel grid so a pan is a whole number of pixels; a map pixel is 2 x 2 screen pixels)
      const g = bc.getContext('2d')!;
      let fresh = false;
      if (!bigFill || bigFill.w !== mw || bigFill.h !== mh || bigFill.scale !== scale || bigFill.x !== fx || bigFill.y !== fy) {   // (the map moved: the picture it has is kept as far as it can be, see moveFill)
        if (bc.width !== mw || bc.height !== mh) { bc.width = mw; bc.height = mh; }
        bigFill = moveFill(bigFill, mw, mh, scale, fx, fy, (w, h) => g.createImageData(w, h)) as BigMapFill; fresh = true;
      }
      const B = bigFill! as BigMapFill, d = B.img.data, ok = B.ok, lay = B.lay;
      let filled = false;
      while (B.rem > 0 && performance.now() - t0 < 6) {   // a row at a time, only its pixels not done yet: a chunk the small minimap already read is used as it is, the rest is sampled point by point
        while (B.row < mh && B.pend[B.row] === 0) B.row++;
        if (B.row >= mh) break;
        const j = B.row++, y = Math.floor(fy + (j - mh / 2) * scale), cy = chunkOf(y);
        let lastKey = NaN, seen = false, terr: Uint8Array | undefined, tl: Int8Array | undefined;
        const hills = !!s.world.field;
        for (let i = 0; i < mw; i++) {
          const idx = j * mw + i; if (ok[idx]) continue;
          const x = Math.floor(fx + (i - mw / 2) * scale), cx = chunkOf(x), key = tileKey(cx, cy), o = idx * 4;
          ok[idx] = 1;
          if (key !== lastKey) { lastKey = key; seen = s.explored.has(exKey(cx, cy)); terr = seen ? miniCache.terr.get(key) : undefined; tl = terr && hills ? miniCache.lay.get(key) : undefined; }
          if (!seen) { lay[idx] = NO_LAYER; d[o] = d[o + 1] = d[o + 2] = 10; continue; }
          const ti = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK), l = hills ? (tl ? tl[ti] : s.world.mapLayer(x, y)) : 0;
          const tt = terr ? terr[ti] as Terrain : s.world.mapSample(x, y, l);
          if (hills) {
            const left = i > 0 && ok[idx - 1] ? lay[idx - 1] : NO_LAYER, up = j > 0 && ok[idx - mw] ? lay[idx - mw] : NO_LAYER;   // (the neighbours' layers draw the contour lines; one not done yet draws none)
            terracePixel(d, o, tt, l, left === NO_LAYER ? l : left, up === NO_LAYER ? l : up, 1, scale); lay[idx] = l;
          } else { const c = MINI_RGB[tt]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; }
          const tk = tt === GRASS ? Math.min(0.85, s.world.mapTrees(x, y, Math.ceil(scale)) * 7) : 0;   // trees: the pixel darkens toward the tree green by how many stand in its patch
          if (tk > 0) { d[o] += (TREE_RGB[0] - d[o]) * tk; d[o + 1] += (TREE_RGB[1] - d[o + 1]) * tk; d[o + 2] += (TREE_RGB[2] - d[o + 2]) * tk; }
        }
        B.rem -= B.pend[j]; B.pend[j] = 0; filled = true;
      }
      if (fresh || filled) {
        g.putImageData(B.img as ImageData, 0, 0);
        const px = mw / 2 + (f.x - fx) / scale, py = mh / 2 + (f.y - fy) / scale, dx = Math.cos(f.heading), dy = -Math.sin(f.heading), qx = -dy, qy = dx;   // the plane
        g.beginPath(); g.moveTo(px + dx * 7, py + dy * 7); g.lineTo(px - dx * 4 + qx * 4.5, py - dy * 4 + qy * 4.5); g.lineTo(px - dx * 1.5, py - dy * 1.5); g.lineTo(px - dx * 4 - qx * 4.5, py - dy * 4 - qy * 4.5); g.closePath();
        g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineJoin = 'round'; g.stroke();
        if (B.rem > 0) { g.fillStyle = '#ffd54f'; g.fillRect(0, mh - 2, Math.round(mw * (1 - B.rem / B.todo)), 2); }   // (how far the filling has got)
      }
      // the ground round the plane, nearest first: built, then (3D view) uploaded, a few ms each
      const pcx = chunkOf(f.x), pcy = chunkOf(f.y), R = s.world.hilly ? 4 : 7, ring: GroundChunk[] = [];
      const near: [number, number][] = [];
      for (let cy = pcy - R; cy <= pcy + R; cy++) for (let cx = pcx - R; cx <= pcx + R; cx++) if (Math.hypot(cx - pcx, cy - pcy) <= R + 0.5) near.push([cx, cy]);
      near.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcy) - Math.hypot(b[0] - pcx, b[1] - pcy));
      const t1 = performance.now();
      for (const [cx, cy] of near) { if (performance.now() - t1 > 6) break; const ch = chunks.current.get(tileKey(cx, cy)); if (!ch || rebuildDue(ch)) stepChunk(cx, cy, t1 + 6); }
      if (glr) { for (const [cx, cy] of near) { const ch = chunks.current.get(tileKey(cx, cy)); if (ch) ring.push({ key: tileKey(cx, cy), cx, cy, src: ch.src, meshBox: ch }); } glr.preload(ring, CHUNK, 4); }
      // the small minimap's chunks round the plane (out to what its widest zoom shows), so it is whole when the map closes
      const t2 = performance.now(), MR = Math.ceil(52 * (BIG_MAP_SCALE / 2) / CHUNK) + 1;
      for (let r = 0; r <= MR && performance.now() - t2 < 3; r++) for (let cy = pcy - r; cy <= pcy + r; cy++) for (let cx = pcx - r; cx <= pcx + r; cx++) {
        if (Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)) !== r) continue;   // (ring by ring, nearest first)
        const key = tileKey(cx, cy);
        if (s.explored.has(exKey(cx, cy)) && !miniCache.terr.has(key) && performance.now() - t2 < 3) miniCache.read(s.world, cx, cy);
      }
    };
    // A globe from space: the map of the whole world is worked out a few rows a frame, and drawn as a ball over the view once the sky is space (the ground view fades under it).
    const REFC = newCanon();   // (the canon of the plane's place when it is past a cut edge of the cube planet)
    let windTurn = 0;
    const spaceHop = (gl: Glider, st: SpaceState, att: Att3) => {   // the 3D state put on the chart; across a cut edge (or a long rails hop) what is tied to the chart's direction is turned with it
      const ox = gl.x, oy = gl.y, dp = spaceToGlider(st, gl, att);
      if (dp !== null && Math.hypot(gl.x - ox, gl.y - oy) > 60) { camAng.current += dp; windTurn += dp; const lp = lastPose.current; lastPose.current = { ...lp, x: gl.x, y: -gl.y }; hopDp = dp; }
    };
    let hopDp: number | null = null;
    // the edge of the moon's sphere of influence, crossed in either direction: the plane goes on in the other body's world, in the same 3D state (no jump: its position, velocity, nose and the clock are carried over)
    const soiCross = (gl: Glider, st: SpaceState, att: Att3, paused: boolean) => {
      if (tripRef.current || paused || !sim.current?.world.size) return;
      const t = st.t, now = sim.current!, here = `/games/paperplane/play/${id}`;
      const inside = moonWorld ? len3(st.r) <= MOON_SOI_R * 1.02 : len3(sub3(st.r, moonState(t).r)) < MOON_SOI_R, crossing = moonWorld ? !inside : inside;
      // the other body's world is built beside this one as soon as the path is going to cross (or has crossed) the edge, so the crossing is a change of which is shown, not a load
      if (++stageTick.current % 40 === 0) {
        const wanted = crossing || nextEvent(st, 6000).kind === (moonWorld ? 'soi-out' : 'soi-in'), sg = getStage();
        if (wanted) { stageQuiet.current = 0; const to = moonWorld ? initial.moon?.parent ?? null : actions.moonOf(id); if (to && sg.id !== to && sg.live !== to) stageStart(to, { from: here }); }
        else if (++stageQuiet.current > 8 && sg.id && sg.from === here && !sg.go) stageClear();   // (the path no longer goes there: the hidden world goes)
      }
      if (!crossing) return;
      const to = moonWorld ? initial.moon?.parent ?? null : actions.moonOf(id), sg = getStage();
      if (!to || sg.id !== to || !sg.ready) return;   // (not built yet: the flight goes on)
      const t0 = moonWorld ? moonT0.current ?? t : t, f = moonWorld ? fromMoonFrame(t0, t, st) : toMoonFrame(t, t, st), rot = moonWorld ? (v: V3) => dirFromMoon(t0, v) : (v: V3) => dirToMoon(t, v);
      setHandoff(to, { days: now.days, fuel: gl.fuel, r: f.r, v: f.v, fwd: rot(att.fwd), top: rot(att.top), wing: rot(att.wing), t0: moonWorld ? t : t, spinHold: spinHold.current, from: id, ui: { sas: sasRef.current.mode === 'node' || sasRef.current.mode === 'auto' ? 'off' : sasRef.current.mode, planner: uiRef.current.planner, overview: uiRef.current.overview, autoWarp: autoWarpRef.current, home: moonWorld && !!homeRef.current } });
      actions.flewOverLake(moonWorld ? 'ev:moon_return' : 'ev:moon_encounter'); tripRef.current = true; warpRef.current = 1;
      stageSwap(); navigate(`/games/paperplane/play/${to}`);   // (the world built beside this one takes the screen: the plane is put in it as it starts to run)
    };   // (how far the chart has turned the wind from the natural wind's own direction, after crossings)
    const globeMap = s.world.size && s.world.field ? new GlobeMap(s.world, moonWorld) : null;
    let globeImg: ImageData | null = null, globeFrame = 0;
    const drawGlobe = () => {
      const cv = globeCv.current, gm = globeMap, st = stage.current; if (!cv || !gm || !st) return;
      if (glr) { if (cv.style.display !== 'none') cv.style.display = 'none'; return; }   // (with the 3D view the ground itself is the planet: see the vertex shader's uPlanet. This ball is for the flat canvas, which has no 3D)
      const f = s.flight, hA = f.mode === 'glide' ? s.glider.z + (s.glider.gnd ?? 0) : 0, sp = f.mode === 'glide' && !s.glider.landed ? spaceFactor(hA) : 0;
      if (!gm.done) gm.step(sp > 0 ? 10 : 2);   // (built in the background from the start; in a hurry once it is wanted)
      if (sp <= 0.002) { if (cv.style.display !== 'none') cv.style.display = 'none'; return; }
      if (cv.style.display !== 'block') cv.style.display = 'block';
      cv.style.opacity = String(sp);
      if ((globeFrame++ & 1) === 1) return;   // (every other frame: a ball is slow to turn)
      const aspect = Math.max(0.5, Math.min(2.5, st.clientWidth / Math.max(1, st.clientHeight))), ph = 120, pw = Math.round(ph * aspect);
      if (cv.width !== pw || cv.height !== ph || !globeImg) { cv.width = pw; cv.height = ph; globeImg = new ImageData(pw, ph); }
      const fr = eyeFrame(f.x, f.y); if (!fr) return;
      renderGlobe(globeImg.data, pw, ph, gm, { up: fr.up, east: fr.east, south: fr.south, heading: f.course, alt: hA, R: ORBIT.R, hour: s.hour });
      cv.getContext('2d')!.putImageData(globeImg, 0, 0);
    };
    // The other body as a picture in the sky: its map (the same low-detail globe as the planet's) is built a few rows a frame, and the sky shader draws the ball from it, turned into its own frame.
    const skyFor = (fz: { east: readonly number[]; south: readonly number[]; up: readonly number[] }) => moonWorld ? (() => { const t = s.days * DAY_SECONDS, t0 = moonT0.current ?? t, pr = moonState(t).r, pl = len3(pr) || 1; return moonSkyReal(dirToMoon(t0, [-pr[0] / pl, -pr[1] / pl, -pr[2] / pl]), dirToMoon(t0, sunInPlanetFrame(s.days, s.days - spinHold.current)), fz, pl / MOON.R, PLANET.R / MOON.R); })() : skyReal(s.days, s.days - spinHold.current, fz, ((m, R) => [m[0] / R, m[1] / R, m[2] / R] as [number, number, number])(moonState(s.days * DAY_SECONDS).r, cubeRadius(s.world.size)), MOON.R / cubeRadius(s.world.size));   // (the sky as an eye with these axes sees it: the sun, and the moon or the planet)
    const farRef = { fb: null as FarBody | null, saved: null as SavedWorld | null, wait: 0 };
    if (globeMap && !moonWorld) shareMap(saved0, s.world, globeMap);   // (this world's own map, if it was ever built, is the far body of the moon's screen)
    const farUpdate = (G: WorldGL, fz: { east: ArrayLike<number>; south: ArrayLike<number>; up: ArrayLike<number> }, t: number, t0: number) => {
      if (!farRef.fb) {
        if (++farRef.wait < 180) return;   // (a few seconds after the start, so the first frames are not shared with it)
        const list = store.getState().worlds.list;
        farRef.saved = (moonWorld ? list.find(w => w.id === initial.moon?.parent) : list.find(w => w.moon?.parent === id && w.size === MOON_N)) ?? null;
        if (!farRef.saved && !moonWorld && !s.glider.landed && s.glider.z > ORBIT.TOP * 0.5) { const mid = actions.moonOf(id); farRef.saved = mid ? store.getState().worlds.list.find(w => w.id === mid) ?? null : null; }   // (the moon world is made when the plane first goes high)
        if (!farRef.saved || !farRef.saved.size) { farRef.wait = 100; return; }
        farRef.fb = farBody(farRef.saved, s.world);
      }
      const fb = farRef.fb, high = !s.glider.landed && s.glider.z > ORBIT.TOP * 0.25;
      if (!fb.map.done) stepFarBody(fb, s.world, high || tripRef.current || warpToRef.current !== null ? 5 : 1.2);
      G.setFarBody(fb.map.done ? fb.map.px : null, fb.map.rows, farAxes(fz, !moonWorld, t, t0));
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      { const cap = live.current.fpsCap; if (cap > 0 && now - lastRunAt < 1000 / cap - 2) return; lastRunAt = now; }   // (the frame cap: a steady 30 feels smoother than a 22-40 that keeps jumping)
      { const sw = sim.current; if (sw) { sw.world.activate(); if (moonWorld && sw.world.size) setBody(cubeRadius(sw.world.size), { g: G0 * MOON_GRAVITY, airless: true }); else setPlanetRadius(sw.world.size ? cubeRadius(sw.world.size) : null); } }   // (a flight to the other body builds its world beside this one: the module globals the ground and the orbit read belong to the world whose frame this is)
      const w0 = performance.now();
      if (perf.on) {
        const gp = perf.lastNow ? now - perf.lastNow : 0;
        if (gp > 0) { perf.gap = Math.max(perf.gap, gp); perf.gaps.push(gp); }
        if (gp > 100) { const o = perf.f; perf.hitches.unshift(`${gp.toFixed(0)}ms w${o.work.toFixed(0)} ch${o.build.toFixed(0)}/${o.built} gr${o.ground.toFixed(0)} sv${o.persist.toFixed(0)} mk${(glr?.oneMs ?? 0).toFixed(0)} up${glr?.oneN ?? 0} mi${o.mini.toFixed(1)} gpu${o.gpu.toFixed(0)}${o.ev} @${(now / 1000).toFixed(1)}s`); perf.hitches.length = Math.min(perf.hitches.length, 5); }   // (the gap before this frame: what the frame before it was doing)
        if (test && glr && prof) test.add({ t: test.t, gap: gp, work: perf.f.work, upMs: Math.max(glr.oneMs, perf.f.far), upKB: prof.last.upBytes / 1024, near: perf.f.near, rings: perf.f.rings, tris: prof.last.tris, gpuMs: prof.gpuMs, tex: glr.texCount, chunks: chunks.current.size, heapMB: ((performance as any).memory?.usedJSHeapSize ?? 0) / 1048576 });
        perf.f = { work: 0, build: 0, built: 0, ground: 0, persist: 0, gpu: 0, mini: 0, ev: '', far: 0, near: null, rings: 0 }; if (glr) { glr.oneMs = 0; glr.oneN = 0; }
        perf.lastNow = now; perf.pt = performance.now(); perf.n++;
      }
      syncAcc += 1;
      if (syncAcc >= 20) { syncAcc = 0; const m = measure(); if (m.w !== W || m.h !== H || Math.min(2, window.devicePixelRatio || 1) !== dpr) fit(); }   // belt and braces: a canvas that disagrees with its box is refitted within a third of a second
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const L = loading ? { ...live.current, paused: true } : photoBoost.current || photoPrep.current || photoOnRef.current ? { ...live.current, hideUi: true } : live.current, f = s.flight, decoK = s.world.kind === 'lakedistrict' ? Math.max(LAKE_DECO_MIN, LAKE_DECO_M / (lakeData()?.tileM ?? 50)) : 1, treeTopM = 4 * decoK / 0.18, planeK = f.mode === 'glide' ? planeLenRef.current / (s.world.kind === 'lakedistrict' ? lakeData()?.tileM ?? 50 : 1) / 2.4 : 1, camK = f.mode === 'glide' ? Math.max(planeK, CAM_MIN) : 1, camC = f.mode === 'glide' ? chaseCamScale(planeK, PLANE_SIZES[0] / (s.world.kind === 'lakedistrict' ? lakeData()?.tileM ?? 50 : 1) / 2.4) : 1;   // camC: the chase camera's own scale (see chaseCamScale): the plane grows and shrinks on screen with the size setting   // (every camera's distances shrink with the plane, but not below LAKE_CAM_MIN: the plane flies a tile a metre, so a camera that close would see the ground rush by)
      hull.k = planeK;
      if (cw) {
        course.step(f.mode === 'glide' && !s.glider.landed ? s.glider.vx : 0, f.mode === 'glide' && !s.glider.landed ? s.glider.vy : 0, dt);
        if (!lookAhead()) { cw.cost = null; if (glr) glr.uploadCost = null; }
        else {   // (a chunk asked for now is on the screen after the worker's turn and a frame or two; one that is built, after the frame)
          const build = Math.min(1.2, (cw.latency + frameEma * 1000 * 1.5) / 1000), up = Math.min(0.4, frameEma * 1.5);
          const a = aheadPoint(f.x, f.y, course.now, build), b = aheadPoint(f.x, f.y, course.now, up), h = course.now;
          cw.cost = (cx, cy) => chunkCost(cx, cy, a, h, h.speed * build);
          if (glr) glr.uploadCost = (cx, cy) => chunkCost(cx, cy, b, h, h.speed * up);
        }
      }
      takeChunks(f.x, f.y);   // (what the chunk worker has finished since the last frame, and the next requests sent to it)
      mark('take');
      // the full-screen map (minimap zoom 3 to 5): time stops, nothing is drawn behind it, and the frame goes on filling the map and building the ground round the plane instead
      { const open = bigScaleRef.current > 0 && !!bigMap.current;
        if (open) { mapFrame(bigScaleRef.current); workMs += performance.now() - w0; workN++; mapWasOpen = true; return; }
        if (mapWasOpen) { mapWasOpen = false; bigFill = null; miniDirty.current = true; uploadBoost = 90; } }
      const simDt = L.paused ? 0 : dt;   // the world's own clock: everything that lives in it (the plane, the beavers, the weather, the score) runs on this; the camera and the menus go on with the real one
      // the 3D view (WebGL) takes over while tilt or the behind-plane view is on; the flat canvas stays for everything else
      const camEff: CamMode = L.mode === 'glide' && !glFailed ? (lockRef.current !== 'off' && skyDirRef.current && L.camMode !== 'fpv' && L.camMode !== 'duel' ? 'free' : L.camMode) : 'chase';   // (the free view and the flyby are for the glider, in the 3D view)
      camEffRef.current = camEff; poseOkRef.current = !glFailed;
      for (const m of ['chase', 'free', 'flyby', 'duel', 'fpv'] as const) camZoomNow.current[m] += (camZoom.current[m] - camZoomNow.current[m]) * (1 - Math.exp(-12 * dt));
      const wantGL = !glFailed;   // (the world is always the 3D view)
      if (wantGL && !glr && sheet.current && shadowSprite.current) { glr = WorldGL.create(glCv, sheet.current, shadowSprite.current, [...cloudSprites, ...cirrusSprites], [stickImg.current, ...leafImgs.current, stoneImg.current, berryImg.current, moonImg.current], { flames: flameSprites, bolt: boltSprite.current }, beaverSprites, sceneryImg.current); if (!glr) { glFailed = true; setFailed(true); } else { if (planeModel.current) glr.setModel(planeModel.current); if (s.world.hilly) { glr.terrain = (x, y) => isBuilt(x, y) ? s.world.heightAt(x, y) : s.world.quickHeightAt(x, y); glr.terrainSoft = s.world.field ? (x, y) => isBuilt(x, y) ? s.world.field!.softHeightAt(x, y) : s.world.field!.quickSoftHeightAt(x, y) : null; glr.terrainSub = s.world.field ? TERRACE_SUB : 1; if (s.world.field) { const fld = s.world.field; glr.terraceMesh = (cx, cy) => terraceChunkMesh(fld.grid(cx, cy).e, cx, cy, (x, y) => fld.waterSheetAt(x, y), (x, y) => fld.heightAt(x, y)); } glr.terraceStep = s.world.field ? TERRACE_STEP : 0; } glr.setFar(s.world.realMap ? lakeFarLods() : null); } }
      const useGL = wantGL && !!glr;
      if (import.meta.env.DEV && glr) (window as unknown as Record<string, unknown>).__wgl = glr;   // (dev builds only: for headless tests that starve the chunk uploads)
      if (glr) { glr.drawK = L.drawDist / 100 * (L.resAuto && s.world.field ? autoDraw : 1); glr.walkK = L.walkDist / 100; if (s.world.field && !s.world.realTerrain) { { const base = Math.max(NEAR_ALL, HILLS_NEAR * Math.max(0.5, glr.drawK)), hu = s.glider.landed ? 0 : Math.max(0, Math.min(1, (s.glider.z - 500) / 600)); glr.nearCap = base + (6 - base) * hu * hu * (3 - 2 * hu); } glr.farRing = [90, 260, 820, 2600, 8000]; } else { glr.nearCap = Infinity; glr.farRing = null; } if (photoPrep.current || photoBoost.current) { const hiP = !s.glider.landed && s.glider.z > 500; glr.drawK = Math.max(glr.drawK, hiP ? 3 : 2); if (!hiP) glr.nearCap = Infinity; } }   // (a photo low down wants the real ground out as far as it reaches, not the usual near ring; high up there is no near ring at all, so no lighter disc round the plane, and the far levels are drawn finer)   // (from 500 m up the real ground's ring shrinks, to almost nothing at 1.1 km: from there the far levels are all that is seen, so the chunks are not drawn or built, and the colour seam round the plane is gone)
      glCv.style.display = useGL ? 'block' : 'none';
      // a throw is a landing played backwards: the eye starts at the plane's nose (it is held at the eye), and as the plane climbs the eye slides back behind it, then the chase view takes over. No special launch camera.
      const poseOn = camEff !== 'chase' && camEff !== 'fpv' && useGL && f.mode === 'glide' && !footRef.current;   // the free view or the flyby: the camera stands where the cameraman puts it
      const chasePoseOn = camEff === 'chase' && useGL && f.mode === 'glide' && !footRef.current;   // the chase view in 3D is an orbit round the plane itself (like the free view, always behind it), not a ground point scaled by the 2D map's zoom
      const viewChase = true;   // (the 3D camera turns to the plane's heading, eased along the shortest way round; the flat canvas always stays north-up)
      f.course = f.mode === 'glide' ? (s.glider.landed ? s.glider.psi : s.glider.course) : f.heading;   // the way the view looks: the heading, but for a glider it holds through loops and rolls (see glider.ts)
      if (viewChase) { let d = (f.course - Math.PI / 2 - camAng.current) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; camAng.current += d * (1 - Math.exp(-(poseOn ? 14 : 5) * dt)); } else camAng.current = 0;
      if (!L.ecoPaused) wildlifeTime += simDt;
      anim += simDt; frames++; fpsAcc += dt; const warming = performance.now() - startedAt < 2500;   // (the first couple of seconds fill the screen quickly. `frames` is the fps count, reset every second: it used to stand in for this, and so it held at the start's budgets for good)   // (the scenery clouds are time and stop with it; the skybox is drawn by the shader on the real clock and keeps moving)
      if (L.windAuto && L.wind.enabled && !L.paused) {                                // natural wind: wander on a slow curve, written to the sim at once and to the dial twice a second
        windT += dt; windAcc += dt;
        if (windAcc >= 0.25) {
          windAcc = 0; const nw = naturalWind(s.world.seed, windT + windT0); s.eco.wind = { ...s.eco.wind, strength: nw.strength, dir: nw.dir + windTurn }; L.wind = { ...L.wind, strength: nw.strength, dir: nw.dir + windTurn };
          // the dial turns, changes colour and prints its letter and strength straight on the element: React is never told (a render of this whole screen is a visible hitch on a phone)
          const dEl = windDial.current; if (dEl) { dEl.style.setProperty('--dir', `${-nw.dir}rad`); dEl.style.setProperty('--h', String(Math.round(200 - nw.strength * 22))); }
          const letter = Math.round((((nw.dir * 180 / Math.PI) % 360 + 360) % 360) / 45) % 8;
          windLive.current = L.wind;   // (what the screen draws the dial from when it renders for something else)
          if (letter !== windShown.letter || Math.abs(nw.strength - windShown.strength) >= 1) { windShown = { letter, strength: nw.strength }; const lt = WIND_LETTERS[letter]; if (windTxt.current) windTxt.current.textContent = lt; if (windNum.current) windNum.current.textContent = String(nw.strength); dEl?.setAttribute('aria-valuenow', String(nw.strength)); dEl?.setAttribute('aria-valuetext', `${lt} ${nw.strength}`); }   // (and the letter and the number too, on the element: no render of this whole screen)
        }
      }
      frameEma += (dt - frameEma) * 0.04; scaleClock += dt;
      if (hop) { hop.t += dt; if (hop.t > 0.5) hop = null; }
      if (useGL && scaleClock >= 1) {
        scaleClock = 0;
        if (L.resAuto) { if (frameEma > 0.036 && autoK > 0.4) autoK = Math.max(0.4, autoK * 0.85); else if (frameEma < 0.024 && autoK < 1) autoK = Math.min(1, autoK / 0.85); }   // (a slow phone: fewer trees, bushes and rocks to draw, too; the same ones are dropped each time)
        // When the resolution is already as low as it goes and frames are still slow, the cost is geometry (a steep range is a million triangles of ledges and walls in the real chunks): the ring of real chunks shrinks, and the coarser far level fills in. It grows back when frames are fast again.
        if (L.resAuto && s.world.field) { if (frameEma > 0.045 && glScale <= 0.55 && autoDraw > AUTO_DRAW_MIN) autoDraw = Math.max(AUTO_DRAW_MIN, autoDraw * 0.85); else if (frameEma < 0.026 && autoDraw < 1) autoDraw = Math.min(1, autoDraw / 0.9); }
        const minScale = frameEma > 0.07 ? 0.35 : 0.5;   // (a very slow GPU, under ~14 fps at half size: the floor goes lower, and comes back to the usual half as soon as it is under ~22 fps)
        if (frameEma > 0.03 && glScale > minScale) { glScale = Math.max(minScale, glScale * 0.85); lastScaleChange = anim; }
        else if (glScale < 0.5 && frameEma < 0.045) { glScale = Math.min(0.5, glScale / 0.85); lastScaleChange = anim; }
        else if (frameEma < 0.0185 && glScale < 1 && anim - lastScaleChange > 4) { glScale = Math.min(1, glScale / 0.85); lastScaleChange = anim; }
      }
      if (fpsAcc >= 1) { fps = frames; frames = 0; fpsAcc = 0; }

      // input: joystick, gamepad or keys
      const pd = typeof navigator !== 'undefined' && navigator.getGamepads ? readPad(pickPad(navigator.getGamepads()), { dpadStick: !kbLive() }) : NO_PAD; if (pd.active) padSeen.current = true;
      if (pd.active || padPrev.current.size) { const ev = padEdges(padPrev.current, pd.down); padPrev.current = pd.down; for (const b of ev.pressed) padPressRef.current(b); if (ev.released.includes(PAD.A)) releaseAim(); }
      let dx = stick.current.dx + pd.lx, dy = stick.current.dy + pd.ly;
      const k = keys.current;
      if (k.size) { dx += (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0); dy += (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0); }
      const climb = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0) - pd.ry;                   // E up (lower layer number), Q down
      if (climb && f.mode !== 'glide') { const np = Math.max(-45, Math.min(45, f.pitch + climb * 40 * dt)); f.pitch = np; setPitch(Math.round(np * 10) / 10); }
      if (!L.paused && !s.world.size) s.hour = advanceHour(s.hour, dt);
      else if (s.world.size) {   // a planet's clock: days go by at the warp's rate, and the hour is the local solar time under the plane (the planet spins under the sun, so it is not the same everywhere)
        { const dd = simDt * DAYS_PER_SECOND * (spaceRef.current ? 1 : Math.min(warpRef.current, SKY_WARP_MAX));   // (in space the clock runs at the true warp too, but only by what the rails really cover, added below: the moon and the plane then never part; the sky's SPIN stops there, so a fast clock does not whip the stars round)
          s.days += dd; spinHold.current += dd * Math.max(spaceRef.current ? 1 : 0, spaceFactor(s.glider.z + (s.glider.gnd ?? 0))); }
        const fr = eyeFrame(s.flight.x, s.flight.y); if (fr && test) s.days = shiftToHour(0, fr.up, initial.hour);   // (the flight test: late morning wherever it is, so the light is the same in every run and the ground can be seen)
        if (fr) s.hour = localHour(s.days, fr.up, s.days - spinHold.current);
      }
      const gl = s.glider;
      if (!arrived.current) {   // the plane comes in from the other body (this world was built beside the old one): put it as the 3D flight had it, and go on
        const h = peekHandoff(id);
        if (h) {
          takeHandoff(id); arrived.current = true; handRef.current = h; moonT0.current = h.t0; spinHold.current = h.spinHold; s.days = h.days;
          spaceToGlider({ body: moonWorld ? 'moon' : 'planet', r: h.r, v: h.v, t: h.days * DAY_SECONDS, nose: h.fwd, thrust: 0 }, gl, { fwd: h.fwd, top: h.top, wing: h.wing });
          gl.landed = false; gl.impact = null; gl.alpha = 0; gl.fuel = h.fuel; gl.heat = 0; spaceRef.current = null; wasLanded.current = false;
          s.flight.mode = 'glide'; s.flight.x = gl.x; s.flight.y = -gl.y; s.flight.glideAlt = gl.z; s.flight.glideLanded = false; s.flight.heading = gl.psi; setMode('glide'); setPaused(false);
          if (h.ui) { const m = h.ui.sas as SasMode; sasRef.current.mode = m; sasRef.current.engaged = false; setSasMode(m); setPlanner(h.ui.planner); setOverview(h.ui.overview); autoWarpRef.current = h.ui.autoWarp; setAutoWarp(h.ui.autoWarp); if (h.ui.home) homeRef.current = { phase: 'trim', n: 0, tries: 0 }; }   // (the pilot's settings go on across the crossing)
          if (import.meta.env.DEV && hookRef.current) (window as unknown as Record<string, unknown>).__paperplane = hookRef.current;
        }
      }
      const tenv = thermalEnv();
      let layer: number, walking = false;
      if (f.mode === 'glide') {
        // W / S pitch (W pushes the nose down like a stick), A / D roll, Q / E yaw; the touch stick does pitch and roll
        let mx = 0, my = 0;
        // the stick: with mouse flying on it is the mouse (or a finger) relative to the middle of the view; otherwise a finger on the view makes a stick right where it touched
        const ts = L.mouseFly ? null : touchStick.current;
        if (!L.lookFly && (L.mouseFly || ts)) {
          const R = Math.min(W, H) * 0.3, ddx = mouse.current.x - (ts ? ts.x : W / 2), ddy = mouse.current.y - (ts ? ts.y : H / 2), len = Math.hypot(ddx, ddy) / R;   // a round stick: full deflection at the outer ring, a small dead spot in the middle
          if (len > 0.08) { const k2 = Math.min(1, len) / len; mx = (ddx / R) * k2; my = (ddy / R) * k2; }
        }
        if (instStick.current && gl.landed) instStick.current = null;   // landing takes the instrument off the screen, so its finger-up never comes: the stick would stay held and walk by itself
        if (instStick.current) {   // a finger on the instrument: the offset from its middle is the stick (full at its rim)
          const st = instStick.current, ddx = (st.x - st.cx) / st.r, ddy = (st.y - st.cy) / st.r, len = Math.hypot(ddx, ddy);
          if (len > 0.1) { const k2 = Math.min(1, len) / len; mx = ddx * k2; my = ddy * k2; }
        }
        let dyaw = 0;
        if (L.aero && dual.current.size) {   // the two acro sticks: a short throw (a fifth of the screen) is full deflection, with a small dead spot
          const R = ACRO_R, dz = (a: number) => (Math.abs(a) < 0.08 ? 0 : Math.max(-1, Math.min(1, a)));
          for (const d of dual.current.values()) { const ax = dz((d.x - d.x0) / R), ay = dz((d.y - d.y0) / R); if (d.side === 'L') dyaw = ax; else { mx = ax; my = ay; } }
        }
        const pull = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0) + stick.current.dy + pd.ly + my;
        const roll = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + stick.current.dx + pd.lx + mx;
        const yaw = Math.max(-1, Math.min(1, (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0) + dyaw + yawStick.current.dx + (gl.landed ? 0 : pd.rx)));
        if (aim.current.on && gl.landed) { aim.current.t += dt; gl.psi -= Math.max(-1, Math.min(1, roll + aim.current.dx)) * 2.2 * dt; gl.z = launchHeight(upRef.current.launch); }   // holding the plane up at the launch height (1 m on the ground, higher with the shop's launchers), turning it to where it will go
        // landed: the plane turns into the bobr, who walks about in first person (W / S forward and back, A / D turn, Q / E sidestep); Space picks the plane up to throw it again
        walking = !test && useGL && gl.landed && !aim.current.on && !L.paused;
        if (gl.landed && !aim.current.on && !L.paused && (lookStick.current.dx || lookStick.current.dy || pd.rx || pd.ry)) { gl.psi -= (lookStick.current.dx + pd.rx) * 2.4 * dt; lookCam.current.pitch = Math.max(-1.1, Math.min(1.2, lookCam.current.pitch - (lookStick.current.dy + pd.ry) * 1.6 * dt)); }   // the look joystick turns the bobr and tips the view
        if (walking) {
          const fwd = -pull, turn = roll, side = yaw, run = k.has('shift') || pd.down.has(PAD.L3) ? 2 : 1, moving = Math.hypot(fwd, side) > 0.05;
          gl.psi -= turn * 1.9 * dt;
          if (moving) {
            const sp = WALK_SPEED * run * dt, hx = Math.cos(gl.psi), hy = Math.sin(gl.psi);
            let vx = (hx * fwd + hy * side) * sp, vy = (hy * fwd - hx * side) * sp;
            const lm = Math.hypot(vx, vy); if (lm > sp) { vx *= sp / lm; vy *= sp / lm; }
            if (s.world.hilly) {                                                // hills: steep ground is a climb (slower), a cliff is a wall (a terrace ledge is a step: one layer can be climbed, a stack of them cannot)
              const rise = (s.world.heightAt(gl.x + vx, -(gl.y + vy)) - s.world.heightAt(gl.x, -gl.y)) / (lm || 1);
              if (s.world.field) { const up = s.world.heightAt(gl.x + vx, -(gl.y + vy)) - s.world.heightAt(gl.x, -gl.y); if (up > TERRACE_STEP * 1.5) { vx = 0; vy = 0; } else if (up > 0.05) { vx *= 0.55; vy *= 0.55; } }   // (a step up is a climb: slower, while the eye eases up over it)   // (the terraces are right-angled: one layer up is a step the bobr climbs, two are a wall)
              else if (rise > 1.0) { vx = 0; vy = 0; } else if (rise > 0) { const k = 1 / (1 + rise * 1.6); vx *= k; vy *= k; }
            }
            const wet = (x: number, y: number) => !moonWorld && s.world.terrainAt(Math.round(x), Math.round(-y)) === WATER;
            if (!wet(gl.x + vx, gl.y + vy) || wet(gl.x, gl.y)) { const h0 = s.world.field ? s.world.heightAt(gl.x, -gl.y) : 0; gl.x += vx; gl.y += vy; walkPh += dt * 7 * run; if (s.world.field) { const st = ledgeStep(h0, s.world.heightAt(gl.x, -gl.y)); if (st) hop = { t: 0, up: st === 'up' }; } }   // (a ledge crossed: the eye hops up it, or dips as the bobr lands below)   // (no wading in: only out of the water you landed in)
          }
        }
        if (walking || (useGL && aim.current.on && gl.landed)) camAng.current = gl.psi - Math.PI / 2;                      // the eyes look the way the bobr faces, at once
        const hilly = s.world.hilly, ridgeLift = (x: number, y: number, wx: number, wy: number, agl: number) => {   // the wind climbing a slope: the air over the windward side of a fell rises (slope soaring), fading with height (on the terraces the slope is measured over four tiles each way: a ledge is a jump of a whole layer in the ground, and over 0.6 tiles it was a spike of lift that jolted the plane, and with it the camera, at every ledge)
          const e = s.world.field ? 4 : 0.6, gx = (quickZ(x + e, -y) - quickZ(x - e, -y)) / (2 * e), gy = (quickZ(x, -(y + e)) - quickZ(x, -(y - e))) / (2 * e);
          return Math.max(-3, Math.min(8, (wx * gx + wy * gy) * 0.8)) * Math.max(0, 1 - agl / 70);
        };
        const wv = s.eco.windSpeed * 1.5, wd = s.eco.wind.dir, gLayer = () => 1 + (1 - Math.max(0, Math.min(1, gl.z / 120))) * 9;   // (the plane's cloud layer from its height: above a cloud it is out of that cloud's rain)
        let mc: MCtl | null = null;   // a flight pattern flies the plane until it is done, the pilot moves the stick hard, or the plane lands
        if (man.current) { if (gl.landed || aim.current.on || Math.max(Math.abs(pull), Math.abs(roll), Math.abs(yaw)) > 0.6) man.current = null; else { mc = stepManeuver(man.current, gl, simDt); if (!mc) man.current = null; } }
        let sc: { pitch: number; roll: number; yaw: number; aero?: boolean; rocket?: boolean } | null = null;   // the stability assist flies the stick's changes (not while a pattern flies, or on the ground: it takes the plane's attitude again afterwards)
        const sasOn = sasRef.current.mode !== 'off';
        { const sr = sasRef.current; if (autoWarpRef.current && sr.mode === 'node' && sr.node && !sr.burning && !L.paused && !gl.landed && warpAllowed(gl, 0, false)) warpRef.current = nodeWarpCap(sr, simDt); }   // (armed: the warp follows the node)
        if (warpToRef.current !== null) {   // (warping to a moment: as fast as a quarter of what is left per frame, back to 1x on arrival or when the plane is no longer on rails)
          const sp = spaceRef.current, left = sp ? warpToRef.current - sp.t : 0;
          if (!sp || left <= 0 || L.paused || gl.landed) { warpToRef.current = null; warpSoi.current = false; if (left <= 0) warpRef.current = 1; if (soiLock.current !== null) setTimeout(unlockSoi, 25000); }   /* (the lock on the moon is given back a little after the arrival) */ else if (warpAllowed({ orbited: true, rocketOn: gl.rocketOn, landed: gl.landed, heat: gl.heat, z: gl.z, gnd: gl.gnd }, 0, false)) { let want = Math.max(1, Math.min(5000, Math.floor(left / (4 * simDt)))); const cur = warpRef.current;
            if (warpSoi.current && !moonWorld && sp) { const m = moonState(sp.t), rx = sp.r[0] - m.r[0], ry = sp.r[1] - m.r[1], rz = sp.r[2] - m.r[2], d = Math.hypot(rx, ry, rz) || 1, cl = -((rx * (sp.v[0] - m.v[0]) + ry * (sp.v[1] - m.v[1]) + rz * (sp.v[2] - m.v[2])) / d); if (cl > 1) want = Math.max(2, Math.min(want, Math.floor((0.45 * d) / cl))); }   // (the way to the moon: the warp is held so the moon grows at a steady rate on screen, about a doubling in 1.5 s, instead of crawling and then all at once)
 warpRef.current = want > cur ? Math.min(want, Math.ceil(cur * 1.05) + 1) : want; }   // (on rails any path may warp, a falling one too: it stops short of the air; it winds up smoothly, and down as the end comes near)
        }
        if (sasRef.current.finished) { if (nodeRef.current === sasRef.current.finished) nodeRef.current = null; sasRef.current.finished = null; if (soiAfterNode.current) { soiAfterNode.current = false; warpTo('soi'); } }   // (a burn flown: the node is used up)
        { const ld = landRef.current;   // (the landing autopilot)
          if (ld) {
            const sr = sasRef.current, spn = spaceRef.current, aglL = gl.z + (gl.gnd ?? 0) - (hilly ? s.world.groundZAt(gl.x, -gl.y) : 0);
            if (gl.landed || !moonWorld) { landRef.current = null; if (sr.mode === 'land') { sr.mode = 'off'; sr.engaged = false; setSasMode('off'); } }
            else if (ld.phase !== 'final' && ((ld.phase === 'fall' && aglL < 1300) || aglL < 250)) { /* (the last burn starts once the path is a fall to the ground, or when already low; an orbit that is merely low is not one) */ ld.phase = 'final'; sr.node = null; sr.burning = false; sr.mode = 'land'; sr.engaged = false; setSasMode('land'); warpRef.current = 1; warpToRef.current = null; nodeRef.current = null; }
            else if (ld.phase === 'burn' && sr.mode === 'node' && !sr.node && !sr.burning) ld.phase = 'plan';
            else if (ld.phase === 'plan' && spn && !L.paused) {
              const body = BODIES.moon, el = elements3({ r: spn.r, v: spn.v }, body.mu); let n3: ReturnType<typeof deorbitNode3> | null = null;
              if (!el.bound) { if (el.tPeri > 12) n3 = circulariseNode3(spn, el.tPeri); else { landRef.current = null; } }   // (a path in from outside: first the capture burn at its low point)
              else if (el.peri > body.R + 250) { let tt = apsisTime(spn, 'ap') ?? 10; if (tt < 15) tt += el.period; n3 = deorbitNode3(spn, tt, body.R + 120); }   // (then the low point goes down to just over the ground)
              else { ld.phase = 'fall'; warpTo('pe'); }
              if (n3) { nodeRef.current = { t: n3.t, pro: n3.pro, rad: n3.radial, nrm: n3.normal }; autoWarpRef.current = true; setAutoWarp(true); flyNode(); ld.phase = 'burn'; }
            } else if (ld.phase === 'fall' && spn && warpRef.current === 1 && warpToRef.current === null && ++ld.n % 60 === 0) warpTo('pe');
          }
        }
        { const hm = homeRef.current;   // (the autopilot home from the moon)
          if (hm && !L.paused) {
            const sr = sasRef.current, sp = spaceRef.current, still = Math.max(Math.abs(pull), Math.abs(roll), Math.abs(yaw)) < 0.05, hAll = gl.z + (gl.gnd ?? 0);
            const fly = (n: Node3) => { nodeRef.current = { t: n.t, pro: n.pro, rad: n.radial, nrm: n.normal }; autoWarpRef.current = true; setAutoWarp(true); flyNode(); };
            const drop = (k: 'noFuel' | 'noWay' | 'lost') => { stopHome(); homeSay(k); };
            hm.n++;
            if (gl.landed || deadRef.current) homeRef.current = null;
            else if (hm.phase === 'plan' && moonWorld) {
              if (!sp) drop('noWay');
              else if (hm.tries++ > 3) drop('lost');
              else { moonT0.current ??= sp.t; const w = homeWindow(sp, moonT0.current, ORBIT.THRUST * gl.fuel); if (!w) drop('noWay'); else if (w === 'fuel') drop('noFuel'); else { fly(w.node); hm.phase = 'burn'; } }
            } else if (hm.phase === 'burn' || hm.phase === 'push') {
              if (sr.mode !== 'node') homeRef.current = null;   // (the pilot chose another assist: the plane is theirs)
              else if (!sr.node && !sr.burning) { hm.n = 0; hm.phase = hm.phase === 'burn' ? 'coast' : 'trim'; }
            } else if (hm.phase === 'coast' && moonWorld) {   // (the crossing itself is soiCross's: it takes this along)
              if (!sp) drop('lost');
              else if (hm.n % 60 === 1 && warpToRef.current === null && warpRef.current === 1 && still && len3(sp.r) < MOON_SOI_R * 0.98) { if (nextEvent(sp, 30000).kind === 'soi-out') warpTo('soi'); else hm.phase = 'plan'; }   // (the burn did not carry it out: once more)
            } else if (hm.phase === 'trim' && !moonWorld) {
              if (!sp) { if (hm.n > 30) hm.phase = 'entry'; }   // (the first frames over here: the 3D state is read off the plane in a moment)
              else { const n = homeTrim(sp); if (!n || gl.fuel <= 0) { if (n) homeSay('noFuel'); hm.phase = 'fall'; } else if (hm.tries++ > 3) hm.phase = 'fall'; else { fly(n); hm.phase = 'push'; } hm.n = 0; }
            } else if (hm.phase === 'fall') {
              if (!sp) { hm.phase = 'entry'; hm.n = 0; warpToRef.current = null; warpRef.current = 1; sr.mode = 'entry'; sr.node = null; sr.burning = false; sr.engaged = false; setSasMode('entry'); }
              else if (hAll < ORBIT.TOP * 1.05) { if (still && warpToRef.current === null && warpRef.current === 1) warpRef.current = 5; }   // (the last of the way before the air is felt: still on rails)
              else if (hm.n % 60 === 1 && warpToRef.current === null && warpRef.current === 1 && still) warpTo('pe');
            } else if (hm.phase === 'entry') {   // belly first down to where the wing carries it, a few times as fast (the paper is cool), then wings level in a shallow glide, and the pilot has it
              if (sr.mode !== 'entry') homeRef.current = null;
              else if (thinness(airDensity(hAll)) <= 0 && Math.hypot(gl.vx, gl.vy, gl.vz) < 40) { homeRef.current = null; warpRef.current = 1; sr.mode = 'level'; captureSas(sr, gl); sr.gammaT = -0.12; setSasMode('level'); homeSay('done'); }
              else if (still && gl.heat < 0.3) warpRef.current = Math.hypot(gl.vx, gl.vy, gl.vz) < 25 ? HOME_WARP : ASCENT_WARP_MAX;   // (once it only floats down there is nothing to watch)
            }
          }
        }
        sasRef.current.warp = warpRef.current;
        if (sasOn && !mc && !gl.landed && !aim.current.on) sc = stepSas(sasRef.current, gl, { pitch: L.invertPitch ? -pull : pull, roll, yaw, agl: gl.z + (gl.gnd ?? 0) - (hilly ? s.world.groundZAt(gl.x, -gl.y) : 0) }, simDt, L.throttle / 100, dog.current && dog.current.phase !== 'over' ? dog.current.ai : null); else if (sasOn) sasRef.current.engaged = false;
        const glCtl: GlideControls = mc ? { pitch: mc.pitch, roll: mc.roll, yaw: mc.yaw, aero: mc.aero, thrust: L.throttle / 100, rocket: keys.current.has('r') || rocketTouch.current || pd.down.has(PAD.RT) } : sc ? { pitch: sc.pitch, roll: sc.roll, yaw: Math.max(-1, Math.min(1, sc.yaw + L.trimYaw / 100)), freeStall: L.freeStall, aero: sc.aero ?? L.aero, thrust: L.throttle / 100, rocket: keys.current.has('r') || rocketTouch.current || pd.down.has(PAD.RT) || !!sc.rocket } : { pitch: Math.max(-1, Math.min(1, (L.invertPitch ? -pull : pull) + L.trimPitch / 100)), roll: Math.max(-1, Math.min(1, roll + L.trimRoll / 100)), yaw: Math.max(-1, Math.min(1, yaw + L.trimYaw / 100)), freeStall: L.freeStall, aero: L.aero, thrust: L.throttle / 100, rocket: keys.current.has('r') || rocketTouch.current || pd.down.has(PAD.RT), attHold: true };
        const spc0 = test ? null : spaceRef.current, spc = spc0 && !gl.landed ? gliderToSpace(gl, s.days * DAY_SECONDS, moonWorld ? 'moon' : 'planet') : null, spF = spc ? gliderFrame(gl) : null;   // (the 3D state is read off the glider each step: a throw, a teleport or a landing then needs no care here; the mirror is exact)
        if (spc0 && !spc) spaceRef.current = null;
        if (test) { const was = test.t; flyRoute(gl, loading ? was : test.clock(now, startedAt), was, (x, y) => s.world.groundZAt(x, y)); wasLanded.current = gl.landed; }   // (the flight test: the plane is put on its route, no physics)
        else stepGlider(gl, spc ? { ...glCtl, space: true } : glCtl, (landEnv = { windX: Math.cos(wd) * wv, windY: Math.sin(wd) * wv, ground: hilly ? (x, y) => s.world.groundZAt(x, -y) : undefined, air: (x, y, t) => { if (moonWorld) return 0; if (L.debugLift) return L.debugLiftV; const r = s.eco.rainAt(x, -y, gLayer()) * paperRain(upRef.current.paper); return airVertical(tenv, x, -y, t) + (route.current?.state === 'flying' ? routeLift(route.current.route, x, -y, t) : 0) + (hilly ? ridgeLift(x, y, wv * Math.cos(wd), wv * Math.sin(wd), gl.z) : 0) + s.eco.fireHeat(x, -y) * 6 - r * (3.2 + 1.6 * Math.sin(t * 7.3 + x * 0.9) * Math.sin(t * 5.1 + y * 0.7)); }, turb: (x, y) => moonWorld ? 0 : s.eco.rainAt(x, -y, gLayer()) * paperRain(upRef.current.paper), heat: (x, y) => moonWorld ? 0 : Math.max(Math.max(0, gl.airLift) / 5, s.eco.fireHeat(x, -y), tunnelAt(s.world.seed, x, -y).k) }), simDt);
        if (spc && spF) {   // space mode: the stage flew the nose and the thrust; the motion is the exact 3D orbit (gravity of the planet only)
          const att: Att3 = attitudeOf(gl, spF), st = coast({ ...spc, v: chartTo3(spF, gl.vx, gl.vy, gl.vz), nose: chartTo3(spF, gl.fwd[0], gl.fwd[1], gl.fwd[2]) }, simDt);
          spaceRef.current = st; spaceHop(gl, st, att); soiCross(gl, st, att, L.paused);
        } else if (!test && !spc && s.world.size && !gl.landed && gl.z > ORBIT.TOP * 1.02) spaceRef.current = gliderToSpace(gl, s.days * DAY_SECONDS, moonWorld ? 'moon' : 'planet');   // (up through the air: from here the 3D orbit flies it)
        if (hopDp !== null) { const dth = hopDp; hopDp = null; s.eco.wind = { ...s.eco.wind, dir: s.eco.wind.dir + dth }; L.wind = { ...L.wind, dir: L.wind.dir + dth }; windLive.current = L.wind; s.eco.reframe(); ladder.rung = null; prevP = null; }
        if (spaceRef.current && gl.z + (gl.gnd ?? 0) - (hilly ? s.world.groundZAt(gl.x, -gl.y) : 0) < ORBIT.TOP * 0.85) spaceRef.current = null;   // (back down into the air: the flight physics takes over, the velocity unchanged)
   // under rain the air sinks and is gusty: the plane is dragged down and jolted
        if (spaceRef.current && warpRef.current > 1) {   // time warp in space: rails (the orbit moved on analytically, stopping short of the air)
          const nodeCoast = sasRef.current.mode === 'node' && !sasRef.current.burning;
          warpRef.current = Math.min(warpRef.current, nodeWarpCap(sasRef.current, simDt));
          if (L.paused || !warpAllowed({ orbited: true, rocketOn: gl.rocketOn, landed: gl.landed, heat: gl.heat, z: gl.z, gnd: gl.gnd }, Math.max(Math.abs(pull), Math.abs(roll), Math.abs(yaw)), !!mc || (!!sc && !nodeCoast))) warpRef.current = 1;
          else { const sp = spaceRef.current, T = simDt * (warpRef.current - 1), ev = nextEvent(sp, T), dtA = ev.kind !== 'none' ? Math.max(0, ev.dt - 2) : T; if (ev.kind !== 'none') { warpRef.current = 1; warpToRef.current = null; } if (dtA > 0) { s.days += dtA * DAYS_PER_SECOND; spinHold.current += dtA * DAYS_PER_SECOND; const f1 = gliderFrame(gl); if (f1) { const att = attitudeOf(gl, f1), st = coast(sp, dtA); spaceRef.current = st; spaceHop(gl, st, att); soiCross(gl, st, att, L.paused); } } }
        } else if (warpRef.current > 1) {   // time warp: the same step again, as many times over, while the orbit stays quiet (any stick, pattern, SAS or auto orbit, a burn or heat drops it to 1x at once)
          const nodeCoast = sasRef.current.mode === 'node' && !sasRef.current.burning;   // (waiting for a node: the assist only holds the nose, and time may run fast until the burn is close)
          warpRef.current = Math.min(warpRef.current, nodeWarpCap(sasRef.current, simDt));
          const steer = Math.max(Math.abs(pull), Math.abs(roll), Math.abs(yaw)), full = warpAllowed(gl, steer, !!mc || (!!sc && !nodeCoast));
          const slow = !full && ascentWarpOk(gl, steer, !mc && (!sc || sasRef.current.mode !== 'target')) && (gl.rocketOn || sasRef.current.mode !== 'off' || gl.z > ORBIT.TOP * 0.3);   // (a climb: a few times faster, with the rocket burning or an assist or the auto ascent flying)
          if (L.paused || (!full && !slow)) warpRef.current = 1;
          else {
            if (slow) warpRef.current = Math.min(warpRef.current, homeRef.current?.phase === 'entry' ? HOME_WARP : ASCENT_WARP_MAX);
            const keyRk = keys.current.has('r') || rocketTouch.current || pd.down.has(PAD.RT);
            for (let k = 1; k < Math.min(50, warpRef.current) && (full ? warpAllowed(gl, 0, false) : ascentWarpOk(gl, 0, true)); k++) {
              let ctl = glCtl;
              if (slow && sc && sasOn) { const s2 = stepSas(sasRef.current, gl, { pitch: L.invertPitch ? -pull : pull, roll, yaw, agl: gl.z + (gl.gnd ?? 0) - (hilly ? s.world.groundZAt(gl.x, -gl.y) : 0) }, simDt, L.throttle / 100, null); ctl = { ...glCtl, pitch: s2.pitch, roll: s2.roll, rocket: keyRk || !!s2.rocket }; }   // (the assist steers on every step it is sped up through, not once a frame: a climb flown five steps to a frame would swing)
              stepGlider(gl, ctl, landEnv as GlideEnv, simDt);
            }
          }
        }
        if (route.current && !test) {
          const R = route.current, rs = s.world.terrainAt(Math.round(gl.x), Math.round(-gl.y)) === WATER || (gl.impact?.sink ?? 0) > SOFT_SINK * 3;
          if (gl.rocketOn || gl.boost > 0) R.assisted = true;
          if (ladder.on && R.state === 'flying') ladder = newLadder();   // (one challenge at a time)
          if (!L.paused) {
            const over = stepRun(R, { x: gl.x, y: -gl.y, z: gl.z + (gl.gnd ?? 0), psi: gl.psi, phi: gl.phi, landed: gl.landed, hard: rs }, dt);
            if (over) {
              const old = routeBest.current; R.newBest = beats(R, old);
              if (R.newBest) saveBest(routeKey(id, R.route), { ms: Math.round(R.t * 1000), off: Math.round(R.off * 10) / 10, ghost: R.rec }, Date.now());
              setRouteCard({ home: over === 'home', ms: Math.round(R.t * 1000), off: Math.round(R.off), best: old?.ms ?? null, newBest: R.newBest, assisted: R.assisted });
            }
          }
        }
        if (moonWorld) gl.wet = 0;
        if (!gl.landed) floated.current = false;
        else if (!moonWorld && wasLanded.current && !floated.current && gl.wet < 1 && s.world.terrainAt(Math.round(f.x), Math.round(f.y)) === WATER) soakPlane(gl);   // standing in water (spawned in it, or it rose under the plane): soaked, whatever the landing was (a float upgrade only saves the touchdown itself)
        if (!moonWorld) { const rn = s.eco.rainAt(gl.x, -gl.y, gLayer()) * paperRain(upRef.current.paper); if (rn > 0.05 && !L.paused) gl.wet = Math.min(1, gl.wet + rn * dt / 12); }   // rain soaks the paper too (a thick cloud in about ten seconds), and it dries as before
        if (!test && !gl.landed && gl.z < 6) {   // flying into a tree or a bush is a crash: a standing plant is a few metres tall (by its size) and fills the middle of its tile
          const tx = Math.floor(gl.x), ty = Math.floor(-gl.y), dc = s.world.drawn(tx, ty).deco, top = dc === SHEET.bush ? 1.3 : dc === SHEET.conifer ? 4.5 : dc === SHEET.deciduous ? 4 : 0;
          if (top > 0 && gl.z < top * decoK * (dc === SHEET.bush ? BUSH_K : 1) * s.world.stateAt(tx, ty).s && Math.hypot(gl.x - tx - 0.5, -gl.y - ty - 0.5) < 0.38 * decoK * (dc === SHEET.bush ? BUSH_K : 1)) {
            gl.impact = { sink: 5, speed: Math.hypot(gl.vx, gl.vy), bank: Math.abs(gl.phi) }; gl.landed = true; gl.vx = gl.vy = gl.vz = 0; gl.z = Math.max(0, gl.z - 0.5);
          }
        }
        if (s.world.size) {   // a cube planet: past a cut edge of its faces the plane is put on the neighbour face, turned with the chart (see cube.ts); the view, the wind and the clouds follow
          canonInto(gl.x, -gl.y, REFC);
          if (REFC.moved) {
            if (route.current) endRoute();   // (over the edge of the planet's face: the route's places are on the other chart)
            const dth = reframeGlider(gl, REFC); camAng.current += dth; windTurn += dth;
            { const lp = lastPose.current, [lx, ly] = applyCanon(lp.x, lp.y, REFC); lastPose.current = { ...lp, x: lx, y: ly }; }
            s.eco.wind = { ...s.eco.wind, dir: s.eco.wind.dir + dth }; L.wind = { ...L.wind, dir: L.wind.dir + dth }; windLive.current = L.wind;
            s.eco.reframe(); ladder.rung = null; prevP = null;   // (the sky ladder's rung is made again ahead of the plane on the new face)
          }
        }
        f.x = gl.x; f.y = -gl.y; f.heading = gl.psi; f.course = gl.landed ? gl.psi : gl.course; f.glideAlt = gl.z; f.glideLanded = gl.landed;
        { const D = dog.current;   // dogfight tag: the AI plane flies in the same air; landing ends the match
          if (D && D.phase !== 'over') { if (gl.landed) { endDogfight(D); dogEvRef.current(['over']); } else if (!L.paused) { const before = D.score, evs = stepDog(D, gl, { ...(landEnv as GlideEnv), heat: (x, y) => s.eco.fireHeat(x, -y) }, dt), gain = D.score - before; if (gain > 0) tagPts += gain; dogLast.current = { you: D.tally.you, ai: D.tally.ai }; dogEvRef.current(evs); } } }   // tag points (time spent fleeing or chasing, and hits) are kept apart: they are a part of the run's score summary
        if (!gl.landed && gl.z > runStat.current.peakZ) runStat.current.peakZ = gl.z;
        if (!gl.landed) {
          runHeat = Math.max(runHeat, gl.heat);
          if (gl.orbited && !orbitPts) {   // the periapsis has cleared the air and stayed clear: orbit
            orbitPts = ORBIT_BONUS; const o = addOrbit(orbitRef.current, gl.apo, gl.peri, Date.now()); orbitRef.current = o; actions.saveWorld(id, { orbit: o }); if (moonWorld) actions.flewOverLake('ev:moon_orbit'); else actions.reachedOrbit(); setOrbitPop({ key: Date.now(), o, apo: gl.apo, peri: gl.peri }); audio.current?.play('ready');
          }
        }
        if (gl.landed && !wasLanded.current) { if (perf.on) perf.f.ev += ' LAND'; setTrimPitch(0); setTrimRoll(0); setTrimYaw(0); setMouseFly(false);
          {
            const ls = landingScore(moonWorld && gl.impact ? { ...gl.impact, bank: 0 } : gl.impact, !moonWorld && s.world.terrainAt(Math.round(f.x), Math.round(f.y)) === WATER), now = Date.now();
            if (moonWorld) { actions.flewOverLake('ev:moon_landing'); if (ls.soft) actions.flewOverLake('ev:moon_soft'); }   // (the moon: landing at all, and without a bump)   // a soft landing earns points, a hard one costs them
            let u = upRef.current, bonus = ls.bonus, saved: 'insurance' | 'float' | null = null;
            if (bonus < 0) {                                                     // what was bought in the shop softens a bad landing (water: the float first)
              if (ls.water && u.float > 0) { bonus = 0; saved = 'float'; u = { ...u, float: u.float - 1 }; }
              else if (u.insurance > 0) { bonus = 0; saved = 'insurance'; u = { ...u, insurance: u.insurance - 1 }; }
            }
            floated.current = saved === 'float';
            if (ls.water && saved !== 'float') soakPlane(gl);                   // down in the water: the paper is soaked, and the next throw is a heavy one until it dries
            const trickSum = Math.round(trickPts), trickList = [...runTricks].map(([name, v]) => ({ name, n: v.n, pts: Math.round(v.pts) })).filter(x => x.pts > 0);
            if (trickList.length) trickList[trickList.length - 1].pts += trickSum - trickList.reduce((a, x) => a + x.pts, 0);   // (the rows add up to what was paid)
            bonus += trickSum;   // tricks flown in the run count with the landing bonus
            bonus += orbitPts;   // and so does an orbit
            if (runHeat > 0.05 && u.heatshield > 0) u = { ...u, heatshield: u.heatshield - 1 };   // a heat shield that was there for a hot reentry is used up
            const tagSum = Math.round(tagPts); bonus += tagSum;   // and so do the tag points (shown as their own row)
            const climb = Math.max(0, Math.round(runStat.current.peakZ - runStat.current.startZ));            // how far above the launch point it got
            const base = Math.max(0, hoopCount * 100 + Math.round(flown) + heightPoints(climb) + bonus);
            let dbl = 0; if (u.double > 0 && base > 0) { dbl = base; u = { ...u, double: u.double - 1 }; }   // score x2: the whole run counts twice
            if (u !== upRef.current) setUpgrades(u);
            const next = addRunScore(scoresRef.current, hoopCount, flown, now, bonus + dbl, climb);                    // the finished run goes on the leaderboard
            if (next !== scoresRef.current) { scoresRef.current = next; actions.saveWorld(id, { scores: next }); }
            const earned = coinsFor(runPoints(hoopCount, flown, bonus + dbl, climb)); if (earned > 0) addCoins(earned);
            if (hoopCount > 0 || flown >= 10 || climb >= 5 || trickList.length || tagSum > 0) if (!route.current) setRunResult({ hoops: hoopCount, metres: Math.round(flown), height: climb, bonus, soft: ls.soft, water: ls.water, saved, dbl, coins: earned, key: now, trick: trickSum, tag: tagSum > 0 ? { pts: tagSum, you: dogLast.current.you, ai: dogLast.current.ai } : undefined, tricks: trickList });
          }
          bestHoops = Math.max(bestHoops, hoopCount); bestFlown = Math.max(bestFlown, flown);   // a crash ends the run: the score is kept as the best, the run starts again from nothing
          hoopCount = 0; flown = 0; trickPts = 0; tagPts = 0; orbitPts = 0; runHeat = 0; dogLast.current = { you: 0, ai: 0 }; runTricks.clear(); mowT = 0; mowGain = 0; skimT = 0; skimGain = 0; invT = 0; invGain = 0; combo = newCombo(); resetTricks(tricks, gl); hoopsDone.clear(); ladder = newLadder(); }   // (the boosts in hand carry over to the next run)
        if (gl.landed) { refuel(gl, rocketFuel(upRef.current.rocket)); gl.heatK = upRef.current.heatshield > 0 ? HEATSHIELD_K : 1; }   // on the ground the stage is filled and the shield fitted for the next throw
        if (!test && f.mode === 'glide' && !L.paused && !deadRef.current && ((!gl.landed && gl.heat >= 1) || (gl.z < 8 && s.eco.fireHeat(f.x, f.y) > (gl.landed ? 0.3 : 0.5)) || s.eco.strikes.some(b => b.age < 0.8 && gl.z * 0.18 < cloudOver(b.layer) && Math.hypot(b.x - f.x, b.y - f.y) < 1.5))) {   // in the flames, or struck by a bolt: the screen is swallowed by fire, GAME OVER; the Respawn button brings it back to the very start
          deadRef.current = true; burnedRef.current++; actions.saveWorld(id, { burned: burnedRef.current }); actions.flewOverLake('ev:burned'); setBurnPop({ n: burnedRef.current, key: Date.now() }); setPaused(true); audio.current?.play('crash', 1);
        }
        if (respawnReq.current) {   // Respawn pressed
          respawnReq.current = false; deadRef.current = false;
          const o = spawnRef.current ?? (s.world.kind === 'lakedistrict' || s.world.realTerrain ? lakeSpawnFor(initial.map ?? 'lakes') : s.world.field ? terracePlaneSpawn(s.world.seed) : { x: 0, y: 0, heading: Math.PI / 2, pitch: 0 });   // (a spawn set from the Debug menu wins)
          f.x = o.x; f.y = o.y; f.heading = o.heading; f.course = o.heading; gl.wet = 0; gl.boost = 0; gl.impact = null;
          if (s.world.kind === 'lakedistrict' || s.world.field) { throwPlane(gl, f.x, -f.y, f.heading, LAKE_START_ALT, LAKE_START_SPEED, 0); refuel(gl, rocketFuel(upRef.current.rocket)); f.glideAlt = LAKE_START_ALT; f.glideLanded = false; }
          else { gl.x = f.x; gl.y = -f.y; gl.psi = f.heading; gl.landed = true; gl.z = 0; gl.vx = gl.vy = gl.vz = 0; f.glideAlt = 0; f.glideLanded = true; }
          runStat.current = { startZ: gl.z, peakZ: gl.z };
          hoopCount = 0; flown = 0; trickPts = 0; tagPts = 0; orbitPts = 0; runHeat = 0; dogLast.current = { you: 0, ai: 0 }; runTricks.clear(); mowT = 0; mowGain = 0; skimT = 0; skimGain = 0; invT = 0; invGain = 0; combo = newCombo(); resetTricks(tricks, gl); hoopsDone.clear(); ladder = newLadder();
        }
        wasLanded.current = gl.landed;
        layer = currentLayer(f);
        dx = 0; dy = 0;
        const i = inst.current;
        i.airspeed = gl.landed ? 0 : gl.airspeed; i.stallSpeed = STALL_SPEED; i.bestGlide = TRIM_SPEED; i.altitude = gl.z + (gl.gnd ?? 0); i.vsi = gl.vsi; i.energyRate = gl.energyRate;
        i.heading = (((90 - (gl.psi * 180) / Math.PI) % 360) + 360) % 360; i.pitch = gl.pitch; i.gamma = gl.gamma; i.bank = gl.phi; i.turnRate = gl.turnRate; i.slip = -gl.rud; i.stalled = gl.stalled && !gl.landed; i.load = gl.load; i.landed = gl.landed; i.fuel = gl.fuel; i.fuelMax = Math.max(gl.fuel, rocketFuel(upRef.current.rocket)); i.apo = gl.apo; i.tApo = gl.tApo; i.tPeri = gl.tPeri; i.peri = gl.peri; i.heat = gl.heat; i.orbited = gl.orbited; i.warp = warpRef.current; i.rocketOn = gl.rocketOn; i.auto = sasRef.current.mode === 'auto' && !gl.landed ? sasRef.current.auto.phase : ''; i.mouse = L.mouseFly;
        { const D = dog.current; if (D && D.phase !== 'over' && !gl.landed) { const b = foeBearing(gl, D.ai); i.foe = { theta: b.theta, phi: b.phi, dist: b.dist, hunter: D.role === 'flee', lock: D.cooldown > 0 ? 0 : Math.min(1, D.lock / (D.role === 'chase' ? 1 : 1.4)) }; } else i.foe = null; }   // the dogfight opponent on the instrument
        {   // sound: wind in two ears, the stall whistle, rain (nothing while paused)
          const rainHere = moonWorld ? 0 : Math.max(s.eco.rainAt(f.x, f.y, layer), gl.z < 600 ? planeSky?.sky.rain(f.x, f.y) ?? 0 : 0) * paperRain(upRef.current.paper);
          const au = audio.current, sf = sfx.current;
          au?.update(L.paused ? SILENT : soundParams(gl, { windX: Math.cos(s.eco.wind.dir) * s.eco.windSpeed * 1.5, windY: Math.sin(s.eco.wind.dir) * s.eco.windSpeed * 1.5, air: () => 0 }, rainHere, rainHere, { hour: s.hour, charge: aim.current.on && gl.landed ? Math.max(0.05, aimPower(aim.current.t)) : 0 }), L.volume);
          if (!L.paused) {
            if (gl.boost > 0 && sf.boost <= 0) au?.play('boost');                       // Space: the kick
            if (gl.boostCd <= 0 && sf.cd > 0 && !gl.landed && !sf.landed) au?.play('ready');            // the pause is over: boost ready again
            if (!gl.landed && sf.landed) au?.play('throw');                              // let go: the throw
            if (gl.landed && !sf.landed && gl.impact) {                                  // touchdown: how hard, and on what
              const hard = gl.impact.sink > 4 || gl.impact.bank > 0.7, water = !moonWorld && s.world.terrainAt(Math.round(f.x), Math.round(f.y)) === WATER;
              au?.play(water ? 'splash' : hard ? 'crash' : 'land', Math.min(1, gl.impact.sink / 6));
            }
          }
          sf.boost = gl.boost; sf.cd = gl.boostCd; sf.landed = gl.landed;
        }
      } else { layer = stepFlight(f, { dx, dy }, simDt); audio.current?.update(SILENT, 0); }

      // 3rd-person camera: the view eases to a point ahead of the plane while it flies, and back when it stops
      // how far ahead it looks grows with speed (0 when slow); the tilt starts at the slider's value and fades to flat at 190 m, so the floor follows it
      const camZ = (camZRef.current = !s.world.hilly || gl.landed || camZRef.current === null || Math.abs(gl.z - camZRef.current) > 150 ? gl.z : camZRef.current + (gl.z - camZRef.current) * (1 - Math.exp(-dt / 1.5)));
      const altK = f.mode === 'glide' ? (s.world.hilly ? 0.8 : tiltAltitudeFactor(camZ)) : 1;   // (over the fells the view keeps most of its tilt: looking straight down, the hills read as flat ground)
      // (the view no longer follows the plane's pitch or speed: the tilt is the slider's value (fading with height) and nothing looks ahead, so the picture, and the ground it needs, stay the same)
      const tiltSet = tiltPin.current ?? L.tilt, tiltNow = tiltPin.current !== null ? tiltPin.current : L.tilt * altK;
      tiltEff.current = chasePoseOn ? L.tilt : tiltNow;   // (in the 3D chase view the tilt is the camera's angle behind the plane and does not fade with height)
      { const foot = f.mode === 'glide' && useGL && gl.landed && !aim.current.on; if (foot !== footRef.current) { footRef.current = foot; setOnFoot(foot); if (!foot) setFullUi(false); } }
      const lookingFly = L.lookFly && f.mode === 'glide' && !gl.landed && useGL;
      if ((!lookCam.current.on || !walking) && !lookingFly) lookCam.current.pitch *= Math.exp(-6 * dt);
      if (!lookingFly) { lookYaw.current *= Math.exp(-6 * dt); if (Math.abs(lookYaw.current) < 0.001) lookYaw.current = 0; }   // (not looking: the view settles back level)
      // Stay at the selected chase distance during low flight. Move into the on-foot
      // view only at touchdown, once the plane is leaving the frame.
      const lowSlow = useGL && chasePoseOn && !gl.landed && !aim.current.on ? 1 - sstep(gl.z, GROUND_ALT, 3) : 0;
      const photoCam = photoOnRef.current && !!photoAim.current && useGL && f.mode === 'glide';   // the photo camera: the eye at the plane, turned by the finger (PhotoCam), the plane held still
      const fpvMode = (photoCam && !gl.landed) || (camEff === 'fpv' && useGL && f.mode === 'glide' && !gl.landed && !footRef.current);   // the FPV camera: the eye is the plane's nose and turns with it (the plane itself is not drawn)
      const aiming = useGL && f.mode === 'glide' && gl.landed && aim.current.on;   // holding the plane up to throw: the same eye as on foot, and the path it will fly is drawn
      fpvK += (((walking || aiming || fpvMode) ? 1 : lowSlow) - fpvK) * (1 - Math.exp(-4 * dt)); if (photoCam) fpvK = 1;
      if (!walking && fpvK > 0.002 && f.mode === 'glide') {                       // the view turns to where the plane points as it comes in (on foot it already does)
        let da = (f.course - Math.PI / 2 - camAng.current) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
        camAng.current += da * (1 - Math.exp(-8 * dt * fpvK));
      }
      const camX = f.x, camY = f.y;   // (the camera looks at the plane: nothing looks ahead of it)
      camPos.current = { x: camX, y: camY };

      // the tilt the slider sets (and the plane's pitch moves: nose up tips the ground further away, nose down brings the view over the top of it) is the 3D camera's angle; the flat canvas is never tipped or turned
      const sliderOn = tiltSet > 0, taBase = sliderOn ? tiltUnit(tiltNow) : 0, taMaxV = sliderOn ? Math.min(TILT_CAP, tiltUnit(tiltSet) + PITCH_TILT) : 0;
      const taTarget = sliderOn ? Math.max(Math.min(0.03, taBase), Math.min(taMaxV, taBase)) : 0;
      camTilt.current = sliderOn ? camTilt.current + (taTarget - camTilt.current) * (1 - Math.exp(-4 * dt)) : 0;
      const ta = camTilt.current, th = ta * TILT_RAD;   // (the 3D camera tips by th)
      const VW = W, VH = H, CX = W / 2, CY = H / 2;
      const bw = Math.max(1, Math.round(W * dpr)), bh = Math.max(1, Math.round(H * dpr));
      if (cv.width !== bw) cv.width = bw;
      if (cv.height !== bh) cv.height = bh;
      const g = ctx;
      // the higher it flies the farther the view pulls back (from ~80 m, on down to 0.15x at about 1 km), eased so it never jumps, or the plane fills the screen
      const altZoomTarget = f.mode === 'glide' ? Math.max(0.15, 1 / (1 + Math.max(0, camZ - 80) / 160)) : 1;
      altZoom.current += (altZoomTarget - altZoom.current) * (1 - Math.exp(-2.5 * dt));
      // however small the plane is next to the map's tiles (0.3 m on the 50 m map), the camera sits at most CHASE_DEFAULT_LENGTHS plane lengths behind it at the usual zoom (the wheel's zoom is relative to that), and at most as close as CHASE_MIN_LENGTHS (the wheel stops there instead of winding up unseen)
      const planeLen = 2.4 * planeK, dRef = (H / 2) * camC / (TILE_PX * altZoom.current * Math.tan(0.36));   // dRef: the chase distance at a zoom of 1
      const fitK = f.mode === 'glide' ? Math.max(1, dRef / ZOOM_DEFAULT.chase / (CHASE_DEFAULT_LENGTHS * planeLen)) : 1;
      const chaseCap = f.mode !== 'glide' ? ZOOM_RANGE.chase[1] : chasePoseOn ? Math.max(ZOOM_RANGE.chase[0], ZOOM_DEFAULT.chase * CHASE_DEFAULT_LENGTHS / CHASE_MIN_LENGTHS) : Math.max(ZOOM_RANGE.chase[0], dRef / (CHASE_MIN_LENGTHS * planeLen * fitK));
      if (camZoom.current.chase > chaseCap) camZoom.current.chase = chaseCap;
      const zoom = Math.min(camZoomNow.current.chase, chaseCap);   // (the wheel, in the chase view)
      const Tn = TILE_PX * zoom * fitK * altZoom.current / camC;
      // after a throw the camera starts close behind the plane and backs off to the normal distance (and from a flat look down the line of flight to the normal tilt)
      const T = Tn, tiltNow2 = th;
      let Tv = T;   // pixels a tile at the plane, as the camera in use sees it (the free view and the flyby set their own)
      let cx0 = 0, cx1 = 0, cy0 = 0, cy1 = 0;
      let chunkVis: (cx: number, cy: number) => boolean = () => true;
      let fp: ReturnType<WorldGL['footprint']> | null = null;
      if (useGL) {
        // the 3D camera: the visible ground (clamped at the reach, where everything has faded into the sky) says which chunks are needed
        const aUp = camAng.current + (gl.landed ? 0 : lookYaw.current);   // (the look button turns the view round the plane, or the eye's head)
        const upX = -Math.sin(aUp), upY = -Math.cos(aUp);
        let tiltV = gl.landed ? tiltNow2 : Math.max(0.05, Math.min(1.45, tiltNow2 + lookCam.current.pitch * 0.9));
        // a globe from high up: the camera does not look past the planet's rim (the angle from straight down to the tangent: it looks at the ball, a little short of the rim), so the ball stays in view, as it does from orbit in KSP
        const hAbsV = f.mode === 'glide' && !gl.landed ? Math.max(0, gl.z + (gl.gnd ?? 0)) : 0, bodyV = moonWorld ? 'moon' as const : 'planet' as const; glr!.sink = glr!.planet > 0 && glr!.curveK >= 1 ? groundSink(hAbsV, bodyV) : 0;   // (far out the world shrinks to its true size: viewheight.ts)
        const rimCap = (t: number): number => { if (!(glr!.planet > 0 && glr!.curveK > 0) || gl.landed) return t; const H = hAbsV * heightScale(hAbsV, bodyV), phi = Math.asin(glr!.planet / (glr!.planet + H)), w = pullBack(hAbsV, bodyV), far = Math.atan(Math.tan(phi * 0.3 + 0.03) / (1 + (hAbsV * LOW_SCALE) / glr!.planet)), cap = phi * 0.6 + 0.08; return t + (Math.min(t, cap + (far - cap) * w) - t) * glr!.curveK; };   // (once the ball is small it hangs just under the plane, over the dial. `far` undoes what the bend round the ball adds to the angle this high)
        tiltV = rimCap(tiltV);
        const lookHstd = f.mode === 'glide' ? Math.max(0, planeAbs.current - s.world.heightAt(f.x, f.y)) : (1 - 0.5 * camC) * Math.min(25, 4 + (10 - layer) * 2);   // (the camera looks at the plane itself, at the height it is drawn at, so it sits in the middle of the view)
        void camZ;   // (the last part: the plane's height above the ground, less its eased value, is exactly what the ground's bumps take away, so the look point stays on the plane's own smooth height and the plane does not bob on screen)   // (half way up with the plane: it still looks high above the ground, and stays in view)
        // the free view and the flyby put the eye where the cameraman says, looking at the plane; coming and going, the view eases between that and the chase view
        const poseWant = (poseOn || chasePoseOn) && !gl.landed;
        poseK.current += ((poseWant ? 1 : 0) - poseK.current) * (1 - Math.exp(-8 * dt)); if (!poseWant && poseK.current < 0.002) poseK.current = 0;
        if (camEff !== 'flyby') flyby.current.on = false;
        let tgt: [number, number, number] = [camX, camY, lookHstd], eyeV: [number, number, number] | undefined;
        if (poseK.current > 0) {
          let pt = { x: f.x, y: f.y, h: gl.z * 0.18 };   // (the camera follows the plane up: it used to stop at 120 here, about 670 m, and a rocket never seemed to get any higher)
          if (poseWant && camEff === 'duel') {   // the duel view: the middle of the pair, seen from behind you along the line to the opponent
            const D = dog.current, foe = D && D.phase !== 'over' ? { x: D.ai.x, y: -D.ai.y, h: D.ai.z * 0.18 } : null, ln = duelLine(pt, foe, [Math.cos(f.heading), -Math.sin(f.heading)]);
            if (duelAng.current === null) duelAng.current = ln.ang; else { let d = ln.ang - duelAng.current; d = Math.atan2(Math.sin(d), Math.cos(d)); duelAng.current += d * (1 - Math.exp(-3 * dt)); }
            const dp = duelPose(pt, foe, duelAng.current, duelTilt.current, camZoomNow.current.duel, camK, MIN_EYE_H * camK);
            lastPose.current = { ...dp.eye, h: Math.max(MIN_EYE_H * camK, dp.eye.h + s.world.heightAt(dp.target.x, dp.target.y) - s.world.heightAt(dp.eye.x, dp.eye.y)) }; pt = dp.target;
          } else if (poseWant && camEff === 'chase') {   // the chase view: the camera sits behind the plane and above it, at an angle (the tilt slider) and a distance (the wheel, in plane lengths) that do not depend on the height or on the ground
            const lenP = 2.4 * planeK, zc = Math.min(camZoomNow.current.chase, chaseCap), radC = Math.max(CHASE_MIN_LENGTHS * lenP, CHASE_DEFAULT_LENGTHS * lenP * ZOOM_DEFAULT.chase / zc), angC = rimCap(Math.max(0.05, Math.min(1.45, tiltUnit(L.tilt) * TILT_RAD + lookCam.current.pitch * 0.9)));
            const e = orbitEye(pt, upX, upY, angC, radC, MIN_EYE_H * camK);
            // near the ground the eye rises over what stands in its way, a cliff behind the plane or a ridge between them, and comes down again slowly (measured on the ground without its steps, so it does not climb them one by one)
            const gp = s.world.heightAt(pt.x, pt.y), soft = (x: number, y: number) => s.world.field ? s.world.field.softHeightAt(x, y) : s.world.heightAt(x, y);
            const over = pt.h < 60 ? cliffLift({ ...e, h: e.h + gp }, { ...pt, h: pt.h + gp }, soft, 1.2 * camK) : 0;
            chaseLift.current = easeTo(chaseLift.current, over, dt, 0.18, 0.9);
            lastPose.current = { ...e, h: Math.max(MIN_EYE_H * camK, e.h + chaseLift.current + gp - s.world.heightAt(e.x, e.y)) };
          } else if (poseWant && camEff === 'free') { const rad = camZoomNow.current.free * camK * Math.min(1, CHASE_DEFAULT_LENGTHS * 2.4 * planeK / (ZOOM_DEFAULT.free * camK)), sd = lockRef.current !== 'off' ? (s.world.size && eyeFrame(f.x, f.y) ? skyFor(eyeFrame(f.x, f.y)!) : skyDirRef.current) : null, lk0 = sd ? (lockRef.current === 'sun' ? sd.sun : sd.moon) : null, mdist = (sd as { moonDist?: number } | null)?.moonDist, lk = lk0 && lockRef.current === 'moon' && glr!.planet > 0 && mdist ? ((): number[] => { const eh = 1 + hAbsV / glr!.planet, v = [lk0[0] * mdist, lk0[1] * mdist, lk0[2] * mdist + eh], l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; })() : lk0;   // (the moon is not at infinity: from high up its direction is off the one seen from the planet's middle, as the sky draws it)
            const e = lk ? { x: pt.x - lk[0] * rad, y: pt.y - lk[1] * rad, h: pt.h + lk[2] * rad } : orbitEye(pt, upX, upY, freeTilt.current, rad, MIN_EYE_H * camK);   // (locked: the eye is on the far side of the plane from the body, so the body is behind it in the view; z is down in the sky's frame)
            lastPose.current = lk ? { ...e, h: Math.max(MIN_EYE_H * camK, e.h) } : { ...e, h: Math.max(MIN_EYE_H * camK, e.h + s.world.heightAt(pt.x, pt.y) - s.world.heightAt(e.x, e.y)) }; }   // (locked on a body: the eye is exactly on the line from the body through the plane, no hill compensation, or the body drifts off the middle as the ground under the plane changes) (hills: the eye's height is above the ground under the eye, so it is the plane's own height plus the orbit's rise, whatever the ground does between them: the camera stays put in the air, not riding up and down the slopes)
          else if (poseWant) { const fb = flyby.current; if (flybyStep(fb, pt, gl.vx, -gl.vy, Math.cos(f.heading), -Math.sin(f.heading), camZoomNow.current.flyby * camK, camK)) fb.h = Math.max(MIN_EYE_H * camK, fb.h + s.world.heightAt(pt.x, pt.y) - s.world.heightAt(fb.x, fb.y)); lastPose.current = { x: fb.x, y: fb.y, h: fb.h }; }
          if (camEff !== 'duel') duelAng.current = null;
          const pe = lastPose.current, k = sstep(poseK.current, 0, 1), Dstd = (H / 2) / (T * Math.tan(0.36)), sT = Math.sin(tiltV), cT = Math.cos(tiltV);
          const sx = camX - upX * Dstd * sT, sy = camY - upY * Dstd * sT, sh = lookHstd + Dstd * cT;   // (where the chase view's eye is)
          eyeV = [sx + (pe.x - sx) * k, sy + (pe.y - sy) * k, sh + (pe.h - sh) * k];
          tgt = [camX + (pt.x - camX) * k, camY + (pt.y - camY) * k, lookHstd + (pt.h - lookHstd) * k];
          Tv = (H / 2) / (Math.max(0.5, Math.hypot(eyeV[0] - tgt[0], eyeV[1] - tgt[1], eyeV[2] - tgt[2])) * Math.tan(0.36));
        }
        // the FPV camera's attitude: the plane's own, eased (pitch slowly, so its swing up and down after a throw does not lurch the view; the stick makes it follow at once)
        let fpvB: { f: ArrayLike<number>; u: ArrayLike<number> } | undefined;
        if (photoCam) { fpvB = fpvBasis({ h: photoAim.current!.h, p: photoAim.current!.p, phi: 0 }); fpvView.current = null; inst.current.view = null; }
        else if (fpvMode) {
          const want = fpvAttitude(gl.fwd, gl.top, fpvView.current?.h ?? gl.psi), cur = fpvView.current ?? want, v = fpvView.current = fpvEase(cur, want, gl.elev, Math.max(Math.abs(gl.ail), Math.abs(gl.rud)), Math.min(dt, 0.1));
          fpvB = fpvBasis(v); const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
          inst.current.view = { pitch: v.p, bank: v.phi, heading: (((90 - (v.h * 180) / Math.PI) % 360) + 360) % 360, nosePitch: want.p, noseDh: wrap(want.h - v.h), pathDh: wrap(gl.psi - v.h) };
        } else { fpvView.current = null; inst.current.view = null; }
        glr!.setCamera({ x: tgt[0], y: tgt[1], upX, upY, tilt: tiltV, T, W, H, eye: eyeV, lockTo: f.mode === 'glide' && !gl.landed ? [tgt[0], tgt[1]] : undefined,   // (the ground under what the camera looks at is taken exactly in every view, free and flyby too: eased, it lags a ledge the plane's height above the ground has already stepped over, and the plane twitches
           fullView: true, fpv: fpvK > 0.002 ? (() => {
          if (fpvMode) { const F = gl.fwd, a = 0.5 * camK; return { k: fpvK, air: true, gx: f.x, gy: f.y, x: f.x + F[0] * a, y: f.y - F[1] * a, eyeH: gl.z * 0.18 + F[2] * a + 0.12 * camK, pitch: gl.pitch, basis: fpvB }; }   // (FPV: at the nose, looking where it points, wings and all, eased)
          const onFoot = walking || aiming;
          // on foot: the eye at the bobr; in the air: at the plane's nose, as high as the plane is, looking where it points (the nose offset and the height go to the on-foot values as it touches down)
          const airK = onFoot ? 0 : sstep(gl.z, 0, 3);
          // coming down, the eye goes low behind the plane and stays there until it has touched down, both wings in view (it used to slide forward to the nose, through the plane); only a photo is taken from the nose
          const near = onFoot ? 1 : 1 - sstep(gl.z, treeTopM * 0.4, treeTopM), tail = !onFoot && !photoCam, ahead = onFoot ? 0 : tail ? -Math.max(2.5 * camK, 1.6 * 2.4 * planeK) : (-2.5 * (1 - near) + 0.5 * airK * near) * camK;
          return { ...(photoCam ? { basis: fpvB } : {}), k: fpvK, air: !onFoot && !gl.landed, gx: f.x, gy: f.y, x: f.x + Math.cos(f.heading) * ahead, y: f.y - Math.sin(f.heading) * ahead, eyeH: 0.55 * camK + (onFoot ? (walking ? Math.sin(walkPh) * 0.025 * camK : 0) + (hop ? hopOffset(hop.t, hop.up) * camK : 0) : gl.z * 0.18 + 0.3 * camK * (tail ? 1 : 1 - near)), pitch: (tail ? -0.16 : 0.03) + lookCam.current.pitch + (onFoot ? 0 : gl.pitch * 0.7 * airK) };
        })() : undefined, lookH: tgt[2] });
        fp = glr!.footprint();
        // everything round the plane is always wanted, whatever the camera looks at (looking up, or from off to one side, the polygon of rays can miss the ground under the plane, and with it every sprite standing there)
        const NEARC = s.world.field && !s.world.realTerrain ? Math.ceil(NEAR_ALL / CHUNK) : 3, NR = NEARC * CHUNK, pcx = chunkOf(f.x), pcy = chunkOf(f.y);
        cx0 = Math.min(chunkOf(fp.minX) - 1, pcx - NEARC); cx1 = Math.max(chunkOf(fp.maxX) + 1, pcx + NEARC); cy0 = Math.min(chunkOf(fp.minY) - 1, pcy - NEARC); cy1 = Math.max(chunkOf(fp.maxY) + 1, pcy + NEARC);
        const rawFp = fp;
        fp = { minX: Math.min(rawFp.minX, f.x - NR), maxX: Math.max(rawFp.maxX, f.x + NR), minY: Math.min(rawFp.minY, f.y - NR), maxY: Math.max(rawFp.maxY, f.y + NR), inside: (x: number, y: number, m: number) => (Math.abs(x - f.x) <= NR + m && Math.abs(y - f.y) <= NR + m) || rawFp.inside(x, y, m) };
        const wide = fp;
        const base = (cx: number, cy: number) => wide.inside((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK, CHUNK * 0.75);
        // At a long draw distance more chunks are in view than the chunk budget holds (the held ones are dropped, farthest first, then asked for again: the edge of the real ground jumped about every frame). So ask only for the nearest MAX_REAL; the far mesh covers the rest, and the limit eases (4 tiles a frame), never jumps.
        const ds: number[] = [];
        for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (base(cx, cy)) ds.push(Math.hypot((cx + 0.5) * CHUNK - camX, (cy + 0.5) * CHUNK - camY));
        ds.sort((a, b) => a - b);
        const maxReal = photoPrep.current || photoBoost.current ? PHOTO_REAL : MAX_REAL, want = ds.length > maxReal ? ds[maxReal - 1] : 1e5, cur = glr!.capD;
        glr!.capD = photoPrep.current ? want : cur + Math.max(-4, Math.min(4, want - cur));
        const capD = glr!.capD;
        chunkVis = (cx: number, cy: number) => base(cx, cy) && Math.hypot((cx + 0.5) * CHUNK - camX, (cy + 0.5) * CHUNK - camY) <= capD;
      } else {
        // the flat canvas is the stage itself (north-up, never tipped or turned): the chunks it shows are the ones its rectangle reaches
        cx0 = chunkOf(camX - CX / T) - 1; cx1 = chunkOf(camX + (VW - CX) / T) + 1; cy0 = chunkOf(camY - CY / T) - 1; cy1 = chunkOf(camY + (VH - CY) / T) + 1;
      }
      s.eco.hour = s.hour;
      if (useGL) { const w0 = chunkOf(camX - 26) - 1, w1 = chunkOf(camX + 26) + 1, v0 = chunkOf(camY - 26) - 1, v1 = chunkOf(camY + 26) + 1; s.eco.setWatchedArea(Math.max(cx0 - 1, w0) * CHUNK, Math.max(cy0 - 1, v0) * CHUNK, (Math.min(cx1 + 2, w1 + 2)) * CHUNK - 1, (Math.min(cy1 + 2, v1 + 2)) * CHUNK - 1); }   // (far ground is only looked at)
      else s.eco.setWatchedArea((cx0 - 1) * CHUNK, (cy0 - 1) * CHUNK, (cx1 + 2) * CHUNK - 1, (cy1 + 2) * CHUNK - 1);
      if (!L.ecoPaused) s.beavers.step(simDt);                                                                                // the beavers fetch and build
      if (s.beavers.dirty) { s.beavers.dirty = false; actions.saveWorld(id, { sticks: [...pickedSticks], stones: [...pickedStones], beavers: s.beavers.toSaved() }); }
      s.beavers.player = walking ? { x: f.x, y: f.y, berries: berryRef.current } : null;   // (trusting colonies come to a player who holds berries)
      if (!L.ecoPaused) s.berries.step(simDt);                                                                                // picked bushes ripen again
      if (s.berries.dirty) { s.berries.dirty = false; actions.saveWorld(id, { berries: s.berries.toSaved() }); }
      {   // what the player on foot stands by (told to the panel only when it changes)
        const n = walking ? s.beavers.needsAt(f.x, f.y) : NO_NEED, bush = walking && !moonWorld ? s.berries.near(f.x, f.y) : null, bv = walking ? s.beavers.beaverNear(f.x, f.y) : null, trust = bv ? s.beavers.colonies.get(bv.colony)?.trust ?? 0 : 0;
        const key = `${n.stick ? 1 : 0}${n.stone ? 1 : 0}${n.brk ? 1 : 0}|${bush ? `${bush.x},${bush.y}` : ''}|${bv ? `${bv.id}:${bv.full > 0 ? 1 : 0}:${trust}` : ''}`;
        if (key !== actKey.current) { actKey.current = key; const a: Act = { dam: n, bush, beaver: bv ? { id: bv.id, sex: bv.sex, full: bv.full > 0, trust } : null }; actRef.current = a; setAct(a); }
      }
      mark('before'); s.eco.profOn = perf.on; if (!moonWorld && !L.ecoPaused) { s.eco.step(simDt); s.eco.easeClouds(simDt); } mark('eco');                                                              // the world keeps living while you fly
      // What the weather changes (rain wets and floods tiles, ponds and becks fill and dry, fire scorches) is redrawn only on the ground: a flight keeps the pictures it has, and every chunk changed meanwhile is redrawn
      // once the plane has landed (the sets keep filling), instead of a chunk or a mesh being rebuilt every few seconds of rain, which was the stutter.
      const airborne = f.mode === 'manual' || (f.mode === 'glide' && !s.glider.landed);
      if (!airborne) {
        for (const key of s.eco.dirty) { const old = chunks.current.get(key); if (old) old.stale = true; const fd = farDecos.get(key); if (fd) fd.stale = true; cw?.noteDirty(key); miniCache.terr.delete(key); }   // (the minimap's copy of that chunk is made again too)   // keep showing the old picture until the new one is ready
        s.eco.dirty.clear();
        if (s.world.field && glr) { const wet = s.world.field.takeDirty(); if (wet.length) glr.dropTerrainMeshes(wet.map(([cx, cy]) => tileKey(cx, cy))); }   // (water laid over, or taken off, the terraces: those chunks' meshes are cut again)
      }
      const aloft = f.mode === 'glide' && !s.glider.landed ? s.glider.z : 0, weatherK = 1 - sstep(aloft, ...WEATHER_TOP), skyK = 1 - sstep(aloft, ...SKY_TOP);   // how much of the weather, and of the clouds, is still there this high up
      for (const b of s.eco.strikes) if (b.id > lastStrike) {            // a new bolt: the flash and the thunder, both weaker with distance
        lastStrike = b.id;
        if (weatherK <= 0) continue;
        const d = Math.hypot(b.x - f.x, b.y - f.y, aloft * 0.18), heard = weatherK / (1 + (d / 40) ** 2), seen = weatherK / (1 + (d / 70) ** 2);   // (it fades smoothly with distance, not to a floor: a bolt a few tiles off is deafening and blinding, one at the edge of the storm a mutter and a flicker; light carries further than sound)
        flashK = Math.max(flashK, seen); audio.current?.play('thunder', heard);
      }
      flashK = Math.max(0, flashK - dt * 3.5);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (cx >= cx0 + 1 && cx <= cx1 - 1 && cy >= cy0 + 1 && cy <= cy1 - 1) s.explored.add(exKey(cx, cy));
      {   // the higher the plane, the wider the ground it sees: a disc of chunks round it is scanned into the map (about 2.5 chunks over a kilometre, 40 at the edge of space), once for each chunk it crosses
        const hA = f.mode === 'glide' && !s.glider.landed ? s.glider.z + (s.glider.gnd ?? 0) : 0, rr = Math.min(40, Math.floor(Math.sqrt(Math.max(0, hA - 150)) * 0.45)), pcx = chunkOf(f.x), pcy = chunkOf(f.y);
        if (rr > 3 && (pcx !== scanAt.x || pcy !== scanAt.y || rr !== scanAt.r)) {
          scanAt.x = pcx; scanAt.y = pcy; scanAt.r = rr;
          for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr) s.explored.add(exKey(pcx + dx, pcy + dy));
        }
      }

      if (useGL) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); }   // this canvas is only the overlay now: night, text, the wind dial
      else {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.imageSmoothingEnabled = false;
        g.fillStyle = TERRAIN_COLOR[0]; g.fillRect(0, 0, VW, VH);
      }

      mark('camera');
      // ground: chunks that never existed are built first, then changed ones, within ~6 ms a frame (at least one);
      // a changed chunk keeps its old picture on screen meanwhile, so nothing flashes
      { const hg = s.glider, up = f.mode === 'glide' && useGL && s.world.hilly && !hg.landed ? hg.z : 0; lodOnly = (photoPrep.current || photoBoost.current) ? false : lodOnly ? up > LOD_ONLY_ALT - 10 : up > LOD_ONLY_ALT; }   // (200 m up it goes to the far mesh only, and back to detail below 190)
      if (glr && s.world.field) {
        const lod = flightLod(glr.eyeHeight, Math.hypot(gl.vx, gl.vy, gl.vz), farFrom, glr.farMin, fastFlight);
        // Bring detailed chunks back before their weight starts rising on descent.
        glr.nearDetail = gl.landed || f.mode !== 'glide' || photoPrep.current || photoBoost.current
          ? 1 : 1 - sstep(gl.z, LOD_ONLY_ALT - 55, LOD_ONLY_ALT - 10);
        glr.farMin = lod.level;
        fastFlight = lod.fast;
        if (cubeWorld) { glr.cubeN = s.world.size; glr.ringCount = farLods.length; }
      }
      const visibleFaces = cubeWorld && glr && faceDone.includes(false) ? visibleGroundFaces(s.world.size, glr.eye) : [];
      const decos: Deco[] = [], glChunks: GroundChunk[] = [], decoRuns: { to: number; born: number }[] = [];   // (decoRuns: which of `decos` came together, and when)
      const arrivedK = (born: number | undefined) => photoPrep.current || photoBoost.current ? 1 : Math.max(0, Math.min(1, (performance.now() - (born ?? -1e9)) / FADE_IN_MS));   // (a photo is taken the moment all is there)
      const missing: [number, number][] = [], stale: [number, number][] = [];
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        if (lodOnly || !chunkVis(cx, cy)) continue;
        const ch = chunks.current.get(tileKey(cx, cy));
        if (!ch) missing.push([cx, cy]); else if (rebuildDue(ch)) stale.push([cx, cy]);
      }
      const t0 = performance.now();
      let built = 0;
      if (loading) {
        loadT0 ||= t0;
        const streaming = !!(glr && s.world.field);
        const R = streaming ? 1 : 5, pcx = chunkOf(camX), pcy = chunkOf(camY), need: [number, number][] = [];
        if (!lodOnly) for (let cy = pcy - R; cy <= pcy + R; cy++) for (let cx = pcx - R; cx <= pcx + R; cx++) if (Math.hypot(cx - pcx, cy - pcy) <= R + 0.3) need.push([cx, cy]);
        need.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcy) - Math.hypot(b[0] - pcx, b[1] - pcy));
        for (const [cx, cy] of need) { if (performance.now() - t0 >= 30) break; if (!chunks.current.has(tileKey(cx, cy)) && stepChunk(cx, cy, t0 + 30)) built++; }
        const have: GroundChunk[] = [];
        for (const [cx, cy] of need) { const ch = chunks.current.get(tileKey(cx, cy)); if (ch) have.push({ key: tileKey(cx, cy), cx, cy, src: ch.src, meshBox: ch }); }
        if (glr) glr.preload(have, CHUNK, 25);
        const up = glr ? have.filter(c => glr!.has(c.key)).length : have.length;
        // A globe needs the visible faces, an endless map its widest ring. Neither
        // needs to wait for every intermediate resolution, even on a high-altitude start.
        const farTotal = !streaming ? 0 : cubeWorld ? visibleFaces.length : 1;
        const farBuilt = !streaming ? 0 : cubeWorld ? visibleFaces.filter(i => faceDone[i]).length : Number(!!farAt[farAt.length - 1]);
        const farOk = farBuilt === farTotal;
        const glOk = !wantGL || !!glr;
        const farK = farTotal ? farBuilt / farTotal : 1, pct = need.length ? (have.length * 0.5 + up * 0.4) / need.length + 0.1 * farK : farK;
        const prog = have.length + up + farBuilt; if (prog > loadBest) { loadBest = prog; loadMoved = performance.now(); }
        const timedOut = performance.now() - loadT0 > 60000 || performance.now() - loadMoved > 10000;   // (gives up when nothing has arrived for 10 s, or after a minute: slow machines load for a long time, but a stuck one must not hold the player)
        if (loadBar.current) loadBar.current.style.width = `${Math.round(Math.min(1, pct) * 100)}%`;
        if (loadPct.current) loadPct.current.textContent = `${Math.round(Math.min(1, pct) * 100)}%`;
        setWorldIntroProgress(pct); stageProgress(Math.min(1, pct));
        setWorldIntroStatus(wantGL && !glr ? 'starting the 3D view' : have.length < need.length ? `building ground tiles ${have.length}/${need.length}` : up < need.length ? `uploading tiles ${up}/${need.length}` : !farOk ? `far terrain ${farBuilt}/${farTotal}` : 'ready');
        if ((timedOut || (glOk && have.length === need.length && up === need.length && farOk)) && getStage().id === id && !getStage().go) stageReady();   // (all there, hidden: it waits for FLY!)
        else if (timedOut || (glOk && have.length === need.length && up === need.length && farOk)) {
          loading = false;
          endWorldIntro();   // 100%: the picture flies past and dissolves into the world
          const el = loadEl.current; if (el) { el.classList.add('done'); setTimeout(() => { el.style.display = 'none'; }, 500); }
        }
      }
      if (photoPrep.current && !loading && glr && useGL) {   // a photo: build every ground chunk in the view (up to 400 tiles out) and every far level, however long it takes, then draw the picture
        const pp = photoPrep.current, lim = 400 + CHUNK, need: [number, number][] = [];
        pp.t0 ||= performance.now();
        for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (chunkVis(cx, cy) && Math.hypot((cx + 0.5) * CHUNK - camX, (cy + 0.5) * CHUNK - camY) <= lim) need.push([cx, cy]);
        need.sort((a, b) => Math.hypot((a[0] + 0.5) * CHUNK - camX, (a[1] + 0.5) * CHUNK - camY) - Math.hypot((b[0] + 0.5) * CHUNK - camX, (b[1] + 0.5) * CHUNK - camY));
        for (const [cx, cy] of need) { if (performance.now() - t0 >= 40) break; if (!chunks.current.has(tileKey(cx, cy)) && stepChunk(cx, cy, t0 + 40)) built++; }
        const have: GroundChunk[] = [];
        for (const [cx, cy] of need) { const ch = chunks.current.get(tileKey(cx, cy)); if (ch) have.push({ key: tileKey(cx, cy), cx, cy, src: ch.src, meshBox: ch }); }
        glr.preload(have, CHUNK, 25);
        const up = have.filter(c => glr!.has(c.key)).length;
        let farTotal = visibleFaces.length, farBuilt = visibleFaces.filter(i => faceDone[i]).length;
        if (s.world.field) for (let i = glr.farMin; i < farLods.length; i++) {
          const at = farAt[i];
          farTotal++;
          if (at && Math.hypot(at.x - f.x, at.y - f.y) < farLods[i].moveBy) farBuilt++;
        }
        const prog = have.length + up + farBuilt, now = performance.now(); if (prog > pp.best) { pp.best = prog; pp.moved = now; }
        const ready = have.length === need.length && up === need.length && farBuilt === farTotal, stuck = now - pp.moved > 20000 || now - pp.t0 > 150000;
        photoProg.current = Math.min(0.98, need.length ? (have.length * 0.5 + up * 0.4) / need.length + 0.1 * (farTotal ? farBuilt / farTotal : 1) : 0.5);
        if (ready || stuck) { photoPrep.current = null; photoProg.current = 1; photoBoost.current = true; photoReq.current = true; }   // (this very frame is the picture)
      }
      const nearest = (a: [number, number], b: [number, number]) => Math.hypot((a[0] + 0.5) * CHUNK - camX, (a[1] + 0.5) * CHUNK - camY) - Math.hypot((b[0] + 0.5) * CHUNK - camX, (b[1] + 0.5) * CHUNK - camY);
      missing.sort(nearest);                                                         // the ground under you first, the horizon last
      const share = Math.min(20, frameEma * 1000 * 0.2);   // (a fifth of a slow frame: a fixed few ms a frame is a few ms a SECOND at 5 fps, too little for the ground to keep up, and then the coarse far mesh shows close by)
      const closeGap = !loading && missing.length > 0 && Math.hypot((missing[0][0] + 0.5) * CHUNK - camX, (missing[0][1] + 0.5) * CHUNK - camY) < NEAR_ALL + CHUNK;   // (ground within the near ring is missing: a hole in front of the plane, so build at full speed until it is filled)
      const budget = loading ? 2 : Math.max(warming ? 14 : aim.current.on && f.mode === 'glide' ? 8 : closeGap ? 12 : 3.5, share);   // (the first couple of seconds fill the screen quickly; after that the ground is built a few ms a frame)                  // (holding a throw: the view is about to drop to the ground, so build faster)
      for (const [cx, cy] of [...missing, ...stale]) {
        if (performance.now() - t0 >= budget) break;
        if (stepChunk(cx, cy, t0 + budget)) built++;
      }
      if (glr) { let cover = Infinity; for (const [cx, cy] of missing) if (!chunks.current.has(tileKey(cx, cy))) cover = Math.min(cover, Math.hypot((cx + 0.5) * CHUNK - camX, (cy + 0.5) * CHUNK - camY) - CHUNK); glr.cover = lodOnly ? 0 : Math.min(Math.max(0, cover), glr.capD); }   // (the far mesh covers the ground whose chunks are not built yet: no gap between the chunks and the far hills)
      // keep the ground round the plane built ahead of time (a few chunks a frame, nearest first), so a throw or a landing, which brings the eye down to the ground, finds it there and does not draw it in from nothing
      if (f.mode === 'glide' && useGL && !lodOnly && s.glider.z < 1500 && performance.now() - t0 < 3) {   // (not high up, on a rocket flight over a flat world: a landing is minutes away, and the ground in view needs the budget)
        // (only the ring right round the plane and a wedge ahead of it, 60 degrees either side of the course: what is behind is not where a throw or a landing looks)
        const R = s.world.field && !s.world.realTerrain ? Math.ceil(NEAR_ALL / CHUNK) : s.world.hilly ? 3 : 6, pcx = chunkOf(f.x), pcy = chunkOf(f.y), near: [number, number][] = [], hx = Math.cos(f.course), hy = -Math.sin(f.course);
        for (let cy = pcy - R; cy <= pcy + R; cy++) for (let cx = pcx - R; cx <= pcx + R; cx++) {
          const dx = cx - pcx, dy = cy - pcy, dd = Math.hypot(dx, dy);
          if (dd > R + 0.5 || dd > 1.5 && (dx * hx + dy * hy) / dd < 0.5) continue;
          if (!chunks.current.has(tileKey(cx, cy))) near.push([cx, cy]);
        }
        near.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcy) - Math.hypot(b[0] - pcx, b[1] - pcy));
        if (s.world.field && !cw?.active) {   // (the workers send the grids along with the chunks)   the terraced world: the height grids of the same wedge, one ring further out (a chunk's tiles read its neighbours' grids too), a little each frame and before the chunks, so the chunk building finds them cached
          const warm: [number, number][] = [];
          for (let cy = pcy - R - 1; cy <= pcy + R + 1; cy++) for (let cx = pcx - R - 1; cx <= pcx + R + 1; cx++) {
            const dx = cx - pcx, dy = cy - pcy, dd = Math.hypot(dx, dy);
            if (dd > R + 1.5 || dd > 1.5 && (dx * hx + dy * hy) / dd < 0.35) continue;
            warm.push([cx, cy]);
          }
          warm.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcy) - Math.hypot(b[0] - pcx, b[1] - pcy));
          s.world.field.prewarm(warm, 1.2);
        }
        for (const [cx, cy] of near) { if (performance.now() - t0 > 4) break; if (stepChunk(cx, cy, t0 + 4)) built++; }
      }
      if (glr && s.world.field) {
        if (!farJob) {
          const i = nextGroundMesh(farLods, farAt, glr.farMin, f.x, f.y, visibleFaces, faceDone, ringAim);
          if (i !== null) {
            const face = i >= farLods.length ? FACES[i - farLods.length] : null, N = s.world.size;
            const level = face ? { step: FACE_STEP, half: N / 2, stepped: false, open: 0, up: FACE_UP } : farLods[i];
            const { step, half, stepped, open, up } = level, inset = face ? FACE_INSET : 0;
            const aim = face ? null : ringAim(i);
            const x = face ? face.ix * N : Math.round(aim!.x / step) * step;
            const y = face ? face.iy * N : Math.round(aim!.y / step) * step;
            farJob = { i, centre: { x, y }, asked: performance.now() };
            if (far?.active) {
              far.request(s.world.seed, x, y, step, half, stepped, open, N, up, inset, s.world.settings);
              farJob.wait = true;
            } else farJob.gen = terraceFarMesh(s.world.seed, x, y, step, half, stepped, open, up, inset);
          }
        }
        if (perf.on) { let lv = glr.farMin; while (lv < farLods.length - 1 && !(farAt[lv] && Math.hypot(farAt[lv]!.x - f.x, farAt[lv]!.y - f.y) < farLods[lv].half * 0.7)) lv++; perf.f.rings = lv - glr.farMin; }
        const tf = performance.now(), farMs = loading ? 14 : glr.farMin >= (s.world.realTerrain ? 2 : 3) ? 10 : Math.max(warming ? 6 : 2, share * 0.4);
        while (farJob && performance.now() - tf < farMs) {
          if (farJob.up) {
            const u0 = performance.now(), upDone = farJob.up.next().done; if (perf.on) perf.f.far = Math.max(perf.f.far, performance.now() - u0);
            if (upDone) {
              if (farJob.i < farLods.length) { farAt[farJob.i] = farJob.centre; const took = (performance.now() - farJob.asked) / 1000; farLat += (Math.min(3, took) - farLat) * 0.3; }
              else faceDone[farJob.i - farLods.length] = true;
              farJob = null;
            }
            continue;
          }
          if (farJob.wait) {
            const m = far?.take();
            if (m) { farJob.up = glr.farLodUpload(farJob.i, { buffers: m.buffers, idx: farIndices(m.cols) }); continue; }
            if (!far?.active) farJob = null;   // retry on the main thread
            break;
          }
          const r = farJob.gen!.next();
          if (r.done) farJob.up = glr.farLodUpload(farJob.i, r.value);
        }
      }
      if (perf.on) { perf.build = Math.max(perf.build, performance.now() - t0); perf.builtN += built; perf.f.build = performance.now() - t0; perf.f.built = built; mark('chunks'); }
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        if (lodOnly || !chunkVis(cx, cy)) continue;
        const ch = chunks.current.get(tileKey(cx, cy));
        if (ch) { if (useGL) glChunks.push({ key: tileKey(cx, cy), cx, cy, src: ch.src, cover: ch.cover, coverZ: ch.coverZ, fade: arrivedK(ch.born), meshBox: ch }); if (!moonWorld) { for (const d of ch.decos) decos.push(d); decoRuns.push({ to: decos.length, born: ch.decoBorn ?? -1e9 }); } }
      }
      if (chunks.current.size > (cx1 - cx0 + 1) * (cy1 - cy0 + 1) * 3) {                // drop the far chunks; they rebuild exactly from the seed
        for (const key of chunks.current.keys()) { const x = keyX(key), y = keyY(key); if (x < Math.min(cx0, chunkOf(f.x) - 6) - 3 || x > Math.max(cx1, chunkOf(f.x) + 6) + 3 || y < Math.min(cy0, chunkOf(f.y) - 6) - 3 || y > Math.max(cy1, chunkOf(f.y) + 6) + 3) dropChunk(key); }
      }
      const heldCap = Math.max(240, Math.ceil(glChunks.length * 1.25) + 40);   // (never fewer than what is on screen, or they would be dropped and rebuilt every frame)
      if (chunks.current.size > heldCap) {   // a hard cap: every chunk's picture is 256 KB of memory, and a phone has to hold the GPU copies as well; the farthest from the plane go first
        const far = [...chunks.current.keys()].sort((a, b) => Math.hypot(keyX(b) - chunkOf(f.x), keyY(b) - chunkOf(f.y)) - Math.hypot(keyX(a) - chunkOf(f.x), keyY(a) - chunkOf(f.y)));
        for (const k of far.slice(0, chunks.current.size - (heldCap - 40))) dropChunk(k);
      }

      // shared by both views: the plane's state, thermals, the sky's drift
      const glide = f.mode === 'glide';
      const alt = glide ? gl.z : 0;
      const fadeK = moonWorld || photoOnRef.current ? 0 : glide && L.fadeHigh ? 1 - ((u: number) => u * u * (3 - 2 * u))(Math.max(0, Math.min(1, (gl.z - 80) / 40))) : 1;   // (in photo mode there are no hoops and no hot-air pockets; above 100 m the hoops and the hot-air pockets fade out: 1 below 80 m, 0 above 120 m; the sky ladder's rung is not one of them)
      const ps = T * 2 * layerScale(layer);
      const skyT = useGL ? TILE_PX * 2 : T, skyZoom = useGL ? 2 : zoom;   // (in the 3D view the sky is laid out in the world, not on the screen: zooming the camera must not slide or squash it)
      const vLayer = dt > 0 ? (layer - lastLayer) / dt : 0; lastLayer = layer;
      tilt += ((glide ? Math.max(-1, Math.min(1, gl.pitch / 0.5)) : Math.max(-1, Math.min(1, -vLayer / 3))) - tilt) * Math.min(1, dt * 6);
      const thermals = glide && L.hints && fadeK > 0 ? (useGL ? thermalsIn(tenv, Math.max(fp!.minX, camX - 40), Math.max(fp!.minY, camY - 40), Math.min(fp!.maxX, camX + 40), Math.min(fp!.maxY, camY + 40), gl.t, 20) : thermalsIn(tenv, camX - CX / T, camY - CY / T, camX + (VW - CX) / T, camY + (VH - CY) / T, gl.t, 20)) : [];
      {
        const wv = s.eco.windSpeed, wd = s.eco.wind.dir;
        DECO_LAYERS.forEach((cfg, li) => {
          const calm = wv < 0.02, v = (calm ? cfg.drift * skyZoom * 0.5 : wv * skyT * (cfg.parallax / 1.5)) * 0.35;   // (a slow drift: the sky clouds are scenery)
          skyOff[li].x += (calm ? 1 : Math.cos(wd)) * v * simDt; skyOff[li].y += (calm ? 0 : -Math.sin(wd)) * v * simDt;   // (the scenery clouds stop when time does; the skybox bands below keep drifting)
        });
        SKY_BANDS.forEach((b, bi) => { const v = (calm0(wv) ? 1 : 0.4 + wv * 2) * b.drift; sphOff[bi].x += (calm0(wv) ? 1 : Math.cos(wd)) * v * simDt; sphOff[bi].y += (calm0(wv) ? 0 : -Math.sin(wd)) * v * simDt; });
      }
      // lakes: flying (not landed) over a named lake counts for the lake achievements; checked a few times a second
      if (glide && !gl.landed && s.world.kind === 'lakedistrict' && (lakeTick = (lakeTick + 1) % 6) === 0) {
        if (lakeWaterAt(Math.round(f.x), Math.round(f.y)) === LAKE_WATER) {
          const w = lakeWatersFrom(f.x, f.y)[0];
          if (w && w.tiles < 12) actions.flewOverLake(w.name);
        } else if (lakeRoadAt(f.x, f.y, 0.8) === M6) actions.flewOverLake(M6);   // (the M6 is remembered in the same list)
      }
      // hoops: passed when the plane's path since the last frame goes through the disc (heights in tiles, as drawn: 0.18 per metre when gliding)
      {
        const hl = glide ? gl.z * 0.18 : 4 + (10 - layer) * 2, pv = prevP;
        prevP = { x: f.x, y: f.y, h: hl }; hoopFlash = Math.max(0, hoopFlash - dt);
        if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ladder = ladder;   // (dev builds: headless tests read the sky ladder)
        if (pv && !(glide && gl.landed) && Math.hypot(f.x - pv.x, f.y - pv.y) < 4) {          // (a throw or a jump is not a flight through anything)
          flown += Math.hypot(f.x - pv.x, f.y - pv.y);                                      // the distance flown, in tiles (= metres)
          for (const hp of moonHoops(s.world.seed, Math.min(pv.x, f.x) - 5, Math.min(pv.y, f.y) - 5, Math.max(pv.x, f.x) + 5, Math.max(pv.y, f.y) + 5)) {
            if (hoopsDone.has(hp.key) || fadeK < 0.5 || !passedHoop(hp, pv.x, pv.y, pv.h, f.x, f.y, hl)) continue;
            hoopsDone.add(hp.key); hoopCount++; hoopFlash = 1.4; miniDirty.current = true;
            { const sf = sfx.current; sf.streak = anim - sf.streakAt < 8 ? Math.min(12, sf.streak + 1) : 0; sf.streakAt = anim; audio.current?.play('hoop', sf.streak / 12); }   // a chime that climbs with hoops flown in quick succession
            if (glide) { gl.boostCd = 0; hoopBoost(gl); }                                       // a reward: the boost is ready again, and a kick of ground speed
            hoopMsg = L.hoopText;
            if (glide && !ladder.on && !gl.orbited && !gl.landed && !route.current) { startLadder(ladder, gl); hoopMsg = L.skyText; setSkyOn(true); }   // any hoop starts the sky ladder: rungs that climb, each one fuel for the rocket, the last an orbit
          }
        }
        if (glide && ladder.on) {   // the sky ladder: the rung ahead (made from the plane's own state), flown through, flown past, or the way ended
          const jump = !pv || Math.hypot(f.x - pv.x, f.y - pv.y) > 80;   // (a throw, a face change: no path through anything; a plane at 300 m/s moves a few tiles a frame)
          const ev = stepLadder(ladder, gl, jump ? null : pv);
          if (ev === 'pass' || ev === 'gate') {
            hoopCount++; hoopFlash = 1.4; miniDirty.current = true; hoopMsg = ev === 'gate' ? L.gateText : L.rungText(ladder.n);
            { const sf = sfx.current; sf.streak = anim - sf.streakAt < 8 ? Math.min(12, sf.streak + 1) : 0; sf.streakAt = anim; audio.current?.play('hoop', sf.streak / 12); }
            if (ev === 'gate') insertOrbit(gl);   // through the gate: level, on a circular orbit at that height (the periapsis then counts as orbit once it has stayed clear of the air)
          } else if (ev === 'spawn' || ev === 'miss') miniDirty.current = true;
          if (ev === 'end' || ev === 'gate') setSkyOn(false);
        }
      }
      if (!moonWorld) {   // drifting leaves and pollen
        const wsp = L.wind.enabled ? L.wind.strength * 0.45 : 0, wdx = Math.cos(L.wind.dir), wdy = -Math.sin(L.wind.dir), seed = s.world.seed, dm = Math.max(0.001, Math.min(dt, 0.1));
        if (T >= 9 && !L.paused) {
          moteAcc += dm * 7;
          while (moteAcc >= 1 && motes.length < 110) {
            moteAcc -= 1;
            let x = 0, y = 0, h = 0, kind: 0 | 1 | 2 = 2, found = false;
            if (Math.random() < 0.12) {   // now and then one starts inside a wind tunnel in view, so its line shows
              for (let tries = 0; tries < 8 && !found; tries++) { x = camX + (Math.random() * 2 - 1) * CX / T; y = camY + (Math.random() * 2 - 1) * CY / T; if (tunnelAt(seed, x, y).k > 0.3) { found = true; h = 0.4 + Math.random() * 1.5; kind = Math.random() < 0.5 ? 2 : (Math.random() < 0.5 ? 0 : 1); } }
            }
            if (!found && decos.length) {
              const d = decos[Math.floor(Math.random() * decos.length)], tree = d.cell === SHEET.deciduous, bush = d.cell === SHEET.bush;
              if (!tree && !bush) continue;
              x = d.x + 0.5 + (Math.random() - 0.5) * 0.8; y = d.y + 0.5 + (Math.random() - 0.5) * 0.4;
              if (tree && Math.random() < 0.8) { kind = Math.random() < 0.6 ? 1 : 0; h = 2.2 + Math.random() * 2; } else { kind = 2; h = (tree ? 2 : 0.4) + Math.random() * 0.6; }
              found = true;
            }
            if (found) motes.push({ x, y, h, vx: 0, vy: 0, vh: 0, kind, rot: Math.random() * 6.28, rv: (Math.random() - 0.5) * 3, ph: Math.random() * 6.28, age: 0, life: kind === 2 ? 8 + Math.random() * 6 : 12 + Math.random() * 6, grounded: 0 });
          }
        }
        const range = Math.max(CX, CY) / T + 12;
        for (let i = motes.length - 1; i >= 0; i--) {
          const m = motes[i]; m.age += dm;
          if (m.age > m.life || Math.hypot(m.x - camX, m.y - camY) > range || T < 9) { motes.splice(i, 1); continue; }
          let tx = wdx * wsp, ty = wdy * wsp;
          const tn = tunnelAt(seed, m.x, m.y);
          if (tn.k > 0.01) { const sg = tn.dx * wdx + tn.dy * wdy >= 0 ? 1 : -1, tk = tn.k * (m.kind === 2 ? 1 : 0.8); tx += (tn.dx * sg * 9 - tx) * tk; ty += (tn.dy * sg * 9 - ty) * tk; }   // inside a tunnel the air runs along it
          if (m.grounded > 0) { m.grounded += dm; m.vx *= 0.8; m.vy *= 0.8; m.vh = 0; if (m.grounded > 1.5) m.age = m.life + 1; m.x += m.vx * dm; m.y += m.vy * dm; continue; }
          if (m.kind === 2) {   // pollen: follows the air closely, sways, and rises a little
            const k = Math.min(1, dm * 3), sw = Math.sin(m.age * 1.7 + m.ph) * 0.35;
            m.vx += (tx - wdy * sw - m.vx) * k; m.vy += (ty + wdx * sw - m.vy) * k; m.vh += (0.12 + Math.sin(m.age * 0.9 + m.ph) * 0.12 - m.vh) * Math.min(1, dm * 2);
          } else {              // leaves: lag behind the wind, flutter from side to side, tumble and sink
            const k = Math.min(1, dm * 1.3), fl = Math.sin(m.age * 3 + m.ph) * 0.9;
            m.vx += (tx * 0.6 - wdy * fl - m.vx) * k; m.vy += (ty * 0.6 + wdx * fl - m.vy) * k; m.vh += (-(0.4 + 0.25 * Math.sin(m.age * 2.1 + m.ph)) - m.vh) * Math.min(1, dm * 2);
            m.rot += m.rv * dm * (1 + Math.hypot(m.vx, m.vy) * 0.3);
          }
          m.x += m.vx * dm; m.y += m.vy * dm; m.h += m.vh * dm;
          if (m.h <= 0.03) { m.h = 0.03; if (m.kind !== 2) m.grounded = 0.001; else m.vh = 0.1; }
        }
      }
      {   // tricks. LAWN MOWER and WATER SKIM pay by the metre while skimming under 2.5 m (land or lake); the manoeuvres, the slalom, the stall hang and the thermal climb pay when done. Tricks in quick succession build the combo multiplier.
        trickMsgT = Math.max(0, trickMsgT - dt);
        if (newFx.current.length) pickFx.push(...newFx.current.splice(0));
        for (let i = pickFx.length - 1; i >= 0; i--) { pickFx[i].age += dt; if (pickFx[i].age > 0.7) pickFx.splice(i, 1); }
        if (walking) {   // sticks lying about: walk over one to pick it up
          if (moonWorld && initial.moon) for (const r of relicsIn(s.world.seed, f.x - 2, f.y - 2, f.x + 2, f.y + 2)) {   // relics lying about on the moon: walk over one to take it
            if (relicsFound.current.has(r.id) || Math.hypot(r.x - f.x, r.y - f.y) > RELIC_PICK_RADIUS) continue;
            relicsFound.current.add(r.id); const list = [...relicsFound.current];
            actions.saveWorld(id, { moon: { parent: initial.moon.parent, relics: list } });
            for (const e of relicEvents(list)) actions.flewOverLake(e);
            pickFx.push({ x: r.x, y: r.y, a: 0, age: 0, stone: false }); trickMsg = `${RELIC_KINDS[r.kind].name}  ${list.length}`; trickMsgT = 3.2; audio.current?.play('hoop', 0.7);
          }
          if (!moonWorld) for (const st of sticksIn(s.world.seed, f.x - 1, f.y - 1, f.x + 1, f.y + 1)) {
            if (pickedSticks.has(st.key) || Math.hypot(st.x - f.x, st.y - f.y) > STICK_PICK_RADIUS || s.world.terrainAt(Math.round(st.x), Math.round(st.y)) === WATER) continue;
            pickedSticks.add(st.key); pickFx.push({ x: st.x, y: st.y, a: st.angle, age: 0, stone: false }); actions.addItem('stick', 1); actions.saveWorld(id, { sticks: [...pickedSticks] }); setPickToast(prev => { const fresh = !!prev && prev.item === 'stick' && Date.now() - prev.at < 2200, from = fresh ? prev!.to : stickRef.current; return { item: 'stick', from, to: from + 1, at: Date.now() }; }); audio.current?.play('ready');
          }
        }
        if (walking) {   // stones stand about too
          for (const st of stonesIn(s.world.seed, f.x - 1, f.y - 1, f.x + 1, f.y + 1)) {   // (on the moon they are moon rocks: a different item, kept in the inventory beside the stones)
            if (pickedStones.has(st.key) || Math.hypot(st.x - f.x, st.y - f.y) > STICK_PICK_RADIUS || s.world.terrainAt(Math.round(st.x), Math.round(st.y)) === WATER) continue;
            const what: PickItem = moonWorld ? 'moonrock' : 'stone';
            pickedStones.add(st.key); pickFx.push({ x: st.x, y: st.y, a: 0, age: 0, stone: true }); actions.addItem(what, 1); actions.saveWorld(id, { stones: [...pickedStones] });
            setPickToast(prev => { const fresh = !!prev && prev.item === what && Date.now() - prev.at < 2200, from = fresh ? prev!.to : (moonWorld ? moonRockRef.current : stoneRef.current); return { item: what, from, to: from + 1, at: Date.now() }; }); audio.current?.play('ready');
          }
        }
        const low = glide && !gl.landed && gl.z < GROUND_ALT + 2.5 && gl.airspeed > 3, wet = low && !moonWorld && s.world.terrainAt(Math.round(f.x), Math.round(f.y)) === WATER, mow = low && !wet, hdx0 = Math.cos(f.heading), hdy0 = -Math.sin(f.heading);
        const mult = comboMult(combo), add = gl.airspeed * simDt * 0.5 * mult;
        if (mow) { mowT += simDt; trickPts += add; noteTrick(L.mowerText, add, mowGain === 0); mowGain += add; } else { mowT = Math.max(0, mowT - simDt * 2); if (mowT <= 0) mowGain = 0; }
        if (wet) {
          if (skimT <= 0) audio.current?.play('splash', 0.35);
          skimT += simDt; trickPts += add; noteTrick(L.skimText, add, skimGain === 0); skimGain += add;
          for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI - Math.PI / 2, sp = 0.6 + Math.random() * 1.2; splash.push({ x: f.x - hdx0 * 0.4, y: f.y - hdy0 * 0.4, h: 0.1, vx: (-hdx0 * Math.cos(a) + hdy0 * Math.sin(a)) * sp, vy: (-hdy0 * Math.cos(a) - hdx0 * Math.sin(a)) * sp, vh: 2 + Math.random() * 2.5, life: 0.8 }); }
        } else { skimT = Math.max(0, skimT - simDt * 2); if (skimT <= 0) skimGain = 0; }
        for (let i = splash.length - 1; i >= 0; i--) { const q = splash[i]; q.life -= simDt; if (q.life <= 0) { splash.splice(i, 1); continue; } q.x += q.vx * simDt; q.y += q.vy * simDt; q.h = Math.max(0, q.h + q.vh * simDt); q.vh -= 9 * simDt; }
        const inv = glide && !gl.landed && Math.abs(gl.phi) > 2.2 && gl.airspeed > 3 && gl.z > 2;   // upside down: 15 points a second
        if (inv) { invT += simDt; const ia = 15 * simDt * mult; trickPts += ia; noteTrick(L.invertedText, ia, invGain === 0); invGain += ia; } else { invT = Math.max(0, invT - simDt * 2); if (invT <= 0) invGain = 0; }
        if (glide && !gl.landed && gl.wet > 0.1 && Math.random() < gl.wet * 0.5) splash.push({ x: f.x + (Math.random() - 0.5) * 0.8, y: f.y + (Math.random() - 0.5) * 0.8, h: Math.min(20, gl.z * 0.18), vx: 0, vy: 0, vh: 0, life: 0.5 });   // a wet plane drips
        comboStep(combo, simDt, mow || wet || inv);
        if (glide) {
          const trees: TreeRef[] = [];
          if (!gl.landed && gl.z < 8) { const cx = Math.floor(f.x), cy = Math.floor(f.y); for (let yy = -3; yy <= 3; yy++) for (let xx = -3; xx <= 3; xx++) { const tx = cx + xx, ty = cy + yy, dc = s.world.drawn(tx, ty).deco, top = dc === SHEET.conifer ? 4.5 : dc === SHEET.deciduous ? 4 : 0; if (top > 0) trees.push({ key: tx * 100003 + ty, x: tx + 0.5, y: ty + 0.5, top: top * decoK * s.world.stateAt(tx, ty).s }); } }
          for (const k of L.paused ? [] : stepTricks(tricks, gl, dt, { px: f.x, py: f.y, hx: hdx0, hy: hdy0, lift: L.debugLift ? 0 : gl.airLift, trees })) {
            const aw = comboAward(combo, TRICK_POINTS[k]), nm = k === 'roll' ? L.rollTrick : k === 'loop' ? L.loopTrick : k === 'immelman' ? L.immelmanTrick : k === 'splitS' ? L.splitSTrick : k === 'slalom' ? L.slalomTrick : k === 'stallHang' ? L.stallTrick : k === 'turn90' ? L.turn90Trick : k === 'uTurn' ? L.uTurnTrick : L.thermalTrick;
            trickPts += aw.pts; noteTrick(nm, aw.pts, true); trickMsg = `${nm} +${aw.pts}${aw.mult > 1 ? ` x${aw.mult}` : ''}`; trickMsgT = 2.4;
          }
        }
      }
      const placeLabels: { x: number; y: number; text: string; d: number; summit: boolean }[] = [];   // the Lake District's lake and fell names, over the places they name
      const hoopLabels: { x: number; y: number; text: string; size: number; done: boolean }[] = [];   // each hoop's height, on the stage, drawn over its middle
      let pp: [number, number] = [W / 2, H / 2], pg: [number, number] = [W / 2, H / 2];   // the plane and its shadow on the stage

      if (useGL) {
        // ---- the 3D view: the same things the flat map draws, placed in the world and seen through the camera ----------------------
        const G = glr!, ffp = fp!, cdrop = G.cell(SHEET.drop[0], SHEET.drop[1]), cplane = G.cell(SHEET.plane[0], SHEET.plane[1]);
        const at = G.atlas, cells = at.clouds.slice(0, cloudSprites.length), pickIdx = (n: number) => cloudPickOf(n, Math.abs(Math.floor(n)) % 3 === 0), pickCell = (n: number) => cells[pickIdx(n)], ex = G.eye[0], ey = G.eye[1], lim2 = (G.reach * 0.98) * (G.reach * 0.98);
        const densTo = L.decoDensity * (L.resAuto ? autoK : 1); densNow = densNow < 0 ? densTo : densNow + Math.max(-dt * 25, Math.min(dt * 25, densTo - densNow));   // (the governor's steps are eased, so trees thin out and come back a few at a time)
        const dens = densNow, densBand = Math.min(6, Math.abs(densTo - dens)), px0 = f.x, py0 = f.y;   // (how far things are drawn is measured from the plane, not from the camera: the free view's camera stands off to one side, and the distance would change with where it is)
        const nearM = (s.world.kind === 'lakedistrict' ? lakeData()?.tileM ?? 50 : 1), nearFx = (x: number, y: number, hAbs: number): boolean => { const dz = f.mode === 'glide' ? (hAbs - planeAbs.current) / 0.18 : 0, dx = (x - px0) * nearM, dy = (y - py0) * nearM; const lim = NEAR_FX_M; return dx * dx + dy * dy + dz * dz <= lim * lim; };   // (is a spot, at this height in tiles above the sea, within NEAR_FX_M metres of the plane)
        const far = (x: number, y: number) => (x - px0) * (x - px0) + (y - py0) * (y - py0) > lim2;
        // heights above the ground, in tiles: layer 10 (low) 4 .. layer 1 (high) 22, for the plane and the clouds alike, so a plane on layer 5 flies between
        // the clouds of layer 4 and 6. Nothing goes above the camera (it hangs about 28 tiles up, lower when it is tipped back).
        const capH = Math.max(-G.eye[2] * 0.88, fpvK > 0.002 || poseK.current > 0 ? 24 : 0);   // (on foot the eye is low, but the clouds still hang where they did)
        const cloudH = (ly: number) => 4 + (10 - ly) * 2;   // (the clouds hang where they hang, however close the camera comes: zoomed in under them they are simply out of the view)
        const eyeH = -G.eye[2], nearFade = (x: number, y: number, h: number) => Math.max(0, Math.min(1, (Math.hypot(x - ex, y - ey, h - eyeH) - 3) / 8));   // (a cloud the camera is passing through thins out instead of filling the screen)
        { const rc = L.resScale / 100; glScale = L.resAuto ? Math.min(glScale, rc) : rc; }   // (the resolution setting is the ceiling; with auto on it still drops by itself when frames are slow)
        const hiK = photoBoost.current ? Math.max(1, Math.min(2, 4096 / (Math.max(W, H) * dpr))) : 1, gs = photoBoost.current ? hiK : glScale;   // (a photo is drawn at the screen's full resolution, up to twice that where the GPU allows: this one frame; the far mountains then show every layer as a terrace)
        G.photo = photoBoost.current;
        if (L.crt && !photoBoost.current) { G.crt = true; G.renderScale = gs; G.resize(W, H, dpr, glCv); } else { G.crt = false; G.renderScale = 1; G.resize(W, H, dpr * gs, glCv); }   // (the CRT look draws the scene small into a texture and stretches it over a canvas of the screen's own size)
        { let sunE = sunElevation(s.hour); { const fz = s.world.size ? eyeFrame(G.eye[0], G.eye[1]) : null; if (fz) { const sk = skyFor(fz); G.airless = moonWorld; farUpdate(G, fz, s.days * DAY_SECONDS, moonT0.current ?? s.days * DAY_SECONDS); G.setCelestial(sk, s.hour); G.eyeTrueH = Math.max(0, gl.z + (gl.gnd ?? 0)); eclRef.current = moonWorld ? 0 : G.eclipseNow(); if (moonWorld && !earthrised.current && s.glider.landed && -sk.moon[2] > 0.15 && sk.moonK > 0.1) { earthrised.current = true; actions.flewOverLake('ev:earthrise'); } skyDirRef.current = sk; sunE = -sk.sun[2]; if (photoOnRef.current && photoAim.current) { const a = photoAim.current, wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), mk = (d: ArrayLike<number>) => { const hd = Math.atan2(-d[1], d[0]), pd = Math.asin(Math.max(-1, Math.min(1, -d[2]))), sc = G.project(G.eye[0] + d[0] * 1e4, G.eye[1] + d[1] * 1e4, G.eye[2] + d[2] * 1e4); return { x: sc ? sc[0] : 0, y: sc ? sc[1] : 0, on: !!sc && sc[0] >= 0 && sc[0] <= W && sc[1] >= 0 && sc[1] <= H && Math.abs(wrap(hd - a.h)) < 1.5, az: wrap(hd - a.h), el: pd - a.p, alt: Math.round((pd * 180) / Math.PI) }; }; photoMarks.current = { sun: mk(sk.sun), moon: mk(sk.moon), hour: s.hour, note: '' }; } if (f.mode === 'glide' && !s.glider.landed && !moonWorld) { const ec = G.eclipseNow(); if (ec > 0.97 && !ECL_SEEN.tot) { ECL_SEEN.tot = true; actions.flewOverLake('ev:eclipse'); } if (ec > 0.97 && G.milkyway && !ECL_SEEN.mw) { ECL_SEEN.mw = true; actions.flewOverLake('ev:eclipse_mw'); } } } else G.setHour(s.hour); } /* (a planet's sun and moon stand where its spin, year and month put them over the eye; any other world has the old sun on its one great circle) */ G.space = f.mode === 'glide' ? spaceFactor(s.glider.z + (s.glider.gnd ?? 0)) : 0; { const hA = f.mode === 'glide' ? s.glider.z + (s.glider.gnd ?? 0) : 0, kR = ORBIT.R / 15000, k = Math.max(0, Math.min(1, (hA - 2000 * kR) / (6000 * kR))); const kc = s.world.size ? 1 : k * k * (3 - 2 * k); G.curveC = kc * 0.18 / (2 * ORBIT.R); G.planet = s.world.size ? ORBIT.R : 0; G.cubeN = s.world.size; G.curveK = kc; }   /* (a cube planet is a ball at every height: the ground is bent by its true curve from the first metre, so climbing does not fold a flat chart up into a sphere) */ /* the small planet's curve, eased in from 2 to 8 km up (a sim metre is a tile across and 0.18 of one up) */ const dk = darkness(sunE); G.night = dk > 0 ? [6 / 255, 10 / 255, 36 / 255, dk] : [0, 0, 0, 0]; }   // (the night tint is done on the GPU in this view)
        G.fx = L.shaders; { const fly = s.flight.mode === 'glide' && !s.glider.landed; const fly2 = fly && !photoOnRef.current; G.milkyway = L.milkyway; G.skyClouds = L.skyClouds && !fly2 && !moonWorld; G.skyMount = L.skyMount && !fly && !moonWorld; G.skyTrees = L.skyTrees && !fly && !moonWorld;   /* (a photo has the cloud layers too; the painted mountain and forest strips are not the far ground, which is the real terraced terrain) */ /* (the moon has no clouds, and the planet's mountain and forest pictures are not its skyline) */ }   // (the skybox layers are drawn only when landed, not while flying)
        if (perf.on && !prof) prof = new GlProfile(G.gl);
        prof?.frameBegin();
        G.begin();
        if (uploadBoost > 0) uploadBoost--;
        G.uploadMax = loading || warming || aim.current.on || uploadBoost > 0 ? 6 : !lookAhead() ? Math.max(frameEma < 0.02 ? 2 : 1, Math.min(4, Math.round(frameEma * 40))) : Math.max(2, Math.min(6, Math.round(frameEma * 120)));   // (about 120 a second, as many as the workers can make: one takes under half a millisecond, and the renderer stops after 3 ms whatever this says)   // (slow frames: more a frame, or the ground arrives a few chunks a second)   // (chunk textures a frame: plenty while the screen fills, a throw drops the eye to the ground or the big map has just closed, then one or two)
        { const g0 = performance.now(), c0 = prof?.snap(); G.ground(glChunks, CHUNK); if (prof && c0) { const c1 = prof.snap(); perf.grDraws += c1.draws - c0.draws; perf.grTris += c1.tris - c0.tris; } if (perf.on) { perf.ground = Math.max(perf.ground, performance.now() - g0); perf.f.ground = performance.now() - g0; mark('ground'); } }
        if (++glFrames % (course.now.speed > 40 ? 8 : 40) === 0) G.prune(k => chunks.current.has(k), k => { const ch = chunks.current.get(k); if (ch && !ch.mesh && cw?.active && s.world.field) dropChunk(k); });   // (its mesh went to the GPU and is gone with it: kept, the chunk would be cut again here, 10 to 30 ms, when it comes back into view; dropped, a worker makes it)
        if (perf.on) { const near = G.holeInfo.near, gi = G.groundInfo; perf.holeMin = Math.min(perf.holeMin, G.holeInfo.hole); perf.f.near = lodOnly || !(near > 0) ? null : Math.max(0, Math.min(1, Math.min(gi.cover, gi.undrawn) / near)); }   // conservative coverage for ground decals

        if (L.showRivers) for (const rk of s.eco.riverTiles) { const rx = keyX(rk) + 0.5, ry = keyY(rk) + 0.5; if (far(rx, ry) || !ffp.inside(rx, ry, 1)) continue; G.flat('decal', rx, ry, 0.02, 0.5, 0.5, 0, -1, at.dot, 0.51, 0.9, 1, 0.45); }
        for (const c of moonWorld || weatherK <= 0 ? [] : s.eco.clouds) {                                               // cloud shadows on the ground
          const hh = cloudOver(c.rl ?? c.layer), sx = (c.rx ?? c.x) + hh * 0.25, sy = (c.ry ?? c.y) + hh * 0.4, size = 2 * c.size;
          if (far(sx, sy) || !ffp.inside(sx, sy, size)) continue;
          if (cells.length) G.flat('decal', sx, sy, 0.01, size * 2.1, size * 2.1 * CLOUD_ASPECT, 0, -1, at.cloudShadows[pickIdx(c.id)], 0, 0, 0, 0.22 * (c.fade ?? 1) * weatherK);   // (the shadow of the very picture that is up there)
        }
        for (const pf of pickFx) {   // the picked-up stick pops up, spins and fades
          if (pf.age < 0) continue;
          const u = pf.age / 0.7, e = 1 - (1 - u) * (1 - u), spin = pf.a + u * 9;
          if (pf.berry) G.board('blend', pf.x, pf.y, 0.3 + e * 1.3, 0.5 + 0.2 * e, 0.5 + 0.2 * e, true, at.berry, 1, 1, 1, 1 - u * u);
          else if (pf.stone) G.board('blend', pf.x, pf.y, 0.05 + e * 1.6, 1 + 0.4 * e, 1 + 0.4 * e, true, at.stone, 1, 1, 1, 1 - u * u);
          else G.flat('blend', pf.x, pf.y, 0.1 + e * 1.8, 1.3 + 0.5 * e, 1.3 + 0.5 * e, Math.cos(spin), Math.sin(spin), at.stick, 1, 1, 1, 1 - u * u, 0.9 * e, 0.8 * e);
        }
        for (const m of motes) {   // leaves tumble (rolling and pitching as they flutter), pollen is a small speck facing the camera
          const a = Math.min(1, m.age * 1.5, (m.life - m.age) * 0.8) * (m.kind === 2 ? 0.9 : 1);
          if (m.kind === 2) G.board('blend', m.x, m.y, m.h, 0.34, 0.34, false, at.pollen, 1, 1, 1, a);
          else if (m.grounded > 0) G.flat('decal', m.x, m.y, 0.03, 0.7, 0.7, Math.cos(m.rot), Math.sin(m.rot), m.kind === 1 ? at.maple : at.leaf, 1, 1, 1, Math.min(1, 1.5 - m.grounded));
          else G.flat('blend', m.x, m.y, m.h, 0.7, 0.7, Math.cos(m.rot), Math.sin(m.rot), m.kind === 1 ? at.maple : at.leaf, 1, 1, 1, a, Math.sin(m.age * 3 + m.ph) * 0.9, Math.cos(m.age * 2.3 + m.ph) * 0.6);
        }
        mark('gl-setup');
        // The whole lot fades out on the way up to where only the far ground is drawn (see LOD_ONLY_ALT), as the near ground does.
        const highFade = s.world.hilly && glide && !s.glider.landed && !photoPrep.current && !photoBoost.current ? 1 - sstep(s.glider.z, LOD_ONLY_ALT - 55, LOD_ONLY_ALT - 10) : 1;
        const itemR = G.holeInfo.near > 0 ? G.holeInfo.near : G.reach * 0.98;   // stones and sticks lie on built ground only
        const itemK = (x: number, y: number) => highFade * Math.max(0.001, Math.min(1, (1 - Math.hypot(x - px0, y - py0) / itemR) * 4)) * arrivedK(chunks.current.get(tileKey(chunkOf(x), chunkOf(y)))?.born);
        if (Tv >= 9 && moonWorld) for (const r of relicsIn(s.world.seed, ffp.minX, ffp.minY, ffp.maxX, ffp.maxY)) {   // the moon's relics: a tinted stone with a glint ring that breathes
          if (relicsFound.current.has(r.id) || far(r.x, r.y) || !ffp.inside(r.x, r.y, 1) || !chunks.current.has(tileKey(chunkOf(r.x), chunkOf(r.y)))) continue;
          const tn = RARE_ROCK_TINT, pu = 0.75 + 0.25 * Math.sin(performance.now() / 260 + r.kind);   // (a relic is the rare moon rock: the moon rock picture in platinum gold, with a glint ring that breathes)
          G.board('solid', r.x, r.y, -(moonImg.current ? itemBottomPad(moonImg.current) : 0) * 0.9, 0.9, 0.9, true, at.moonrock, tn[0] * pu, tn[1] * pu, tn[2] * pu);
          G.flat('decal', r.x, r.y, 0.02, 1.5, 1.5, 0, -1, at.shadow, tn[0], tn[1], tn[2], 0.3 * pu);
        }
        if (Tv >= 9) for (const st of stonesIn(s.world.seed, ffp.minX, ffp.minY, ffp.maxX, ffp.maxY)) {   // stones stand up like banners, facing the camera (a sprite that lies flat would show only its edge)
          if (pickedStones.has(st.key) || far(st.x, st.y) || !ffp.inside(st.x, st.y, 1) || !chunks.current.has(tileKey(chunkOf(st.x), chunkOf(st.y))) || s.world.roughAt(Math.round(st.x), Math.round(st.y)).t === WATER) continue;   // (only on ground that is built: past it the far mesh has no stones, and asking for the terrain there would generate whole chunks every frame)
          if (moonWorld) {   // the only kind of rock on the moon is the inventory's moon rock, with the same breathing glint as the rare ones (in cool silver)
            const pu = 0.8 + 0.2 * Math.sin(performance.now() / 300 + st.x * 1.7);
            G.board('solid', st.x, st.y, -(moonImg.current ? itemBottomPad(moonImg.current) : 0) * 0.55, 0.55, 0.55, true, at.moonrock);
            G.flat('decal', st.x, st.y, 0.02, 1.1, 1.1, 0, -1, at.shadow, MOON_ROCK_GLINT[0], MOON_ROCK_GLINT[1], MOON_ROCK_GLINT[2], 0.28 * pu);
          } else G.board('solid', st.x, st.y, -(stoneImg.current ? itemBottomPad(stoneImg.current) : 0) * 0.55, 0.55, 0.55, true, at.stone, 1, 1, 1, itemK(st.x, st.y));   // (sunk by the empty rows under the stone, so it sits on the ground)
        }
        if (Tv >= 9 && !moonWorld) for (const st of sticksIn(s.world.seed, ffp.minX, ffp.minY, ffp.maxX, ffp.maxY)) {   // sticks lying on the ground (gone once picked up)
          if (pickedSticks.has(st.key) || far(st.x, st.y) || !ffp.inside(st.x, st.y, 1) || !chunks.current.has(tileKey(chunkOf(st.x), chunkOf(st.y))) || s.world.roughAt(Math.round(st.x), Math.round(st.y)).t === WATER) continue;
          G.board('solid', st.x, st.y, -(stickImg.current ? itemBottomPad(stickImg.current) : 0) * 1.1, 1.1, 1.1, true, at.stick, 1, 1, 1, itemK(st.x, st.y));   // the stick item's own picture, standing up like a banner facing the camera (lying flat it showed only an edge from low down)
        }
        if (Tv >= 9) {   // the beavers' works: the burrow is a heap of sticks with a stone on it, a dam is its sticks laid across the water with its stones on top (stand-ins until their own pictures come)
          for (const c of s.beavers.colonies.values()) {
            if (far(c.bx, c.by) || !ffp.inside(c.bx, c.by, 2)) continue;
            // a lodge with height: sticks standing up and facing the camera, stacked in three rows that narrow to the top (3, 2, 1), every other one mirrored
            const flip = { u0: at.stick.u1, v0: at.stick.v0, u1: at.stick.u0, v1: at.stick.v1 };
            let n = 0;
            if (c.bsticks < 1) G.flat('decal', c.bx, c.by + 0.2, 0.02, 1.6, 1.2, 0, -1, at.dot, 0.2, 0.14, 0.08, 0.7);   // a bare spot: trodden earth where the burrow will stand
            for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++, n++) {
              if (n >= c.bsticks) continue;                                   // one stick of the lodge for each laid: 3 (bottom row), then 2, then 1 on top
              const j = hash01(c.bx, c.by, n, 411) - 0.5, sx = (i - (2 - row) / 2) * 0.75 + j * 0.2, sh = 0.72 + 0.12 * hash01(c.bx, c.by, n, 416);
              G.board('solid', c.bx + sx, c.by + (hash01(c.bx, c.by, n, 417) - 0.5) * 0.5, row * 0.55 - 0.15, 1.5, 1.5, true, n % 2 ? flip : at.stick, sh, sh, sh);
            }
            if (isHome(c)) G.board('solid', c.bx, c.by + 0.3, -0.1, 0.8, 0.8, true, at.stone, 0.3, 0.25, 0.22);   // the way in: a dark hole at the front (only once it is a home)
          }
          for (const d of s.beavers.damTiles()) {
            if (far(d.x, d.y) || !ffp.inside(d.x, d.y, 2)) continue;
            for (let i = 0; i < d.sticks; i++) { const a = hash01(d.x, d.y, i, 412) * Math.PI; G.flat('decal', d.x + (hash01(d.x, d.y, i, 413) - 0.5) * 0.4, d.y + (hash01(d.x, d.y, i, 414) - 0.5) * 0.4, 0.04 + i * 0.01, 1.5, 1.5, Math.cos(a), Math.sin(a), at.stick); }
            for (let i = 0; i < d.stones; i++) G.board('solid', d.x + (hash01(d.x, d.y, i, 415) - 0.5) * 0.5, d.y + 0.1, -0.1, 0.8, 0.8, true, at.stone);
          }
          if (at.beavers.length) for (const b of s.beavers.beavers) {
            if (b.inside || far(b.x, b.y) || !ffp.inside(b.x, b.y, 2)) continue;
            const look = beaverLook(b), cell = at.beavers[look.cell], side = b.hx * G.R[0] + b.hy * G.R[1] >= 0 ? 1 : -1, uv = side > 0 ? cell : { u0: cell.u1, v0: cell.v0, u1: cell.u0, v1: cell.v1 };   // the pictures look to their right: mirrored when the beaver is headed to the left of the screen (which way that is in the world depends on where the camera looks)
            const swim = s.world.terrainAt(Math.round(b.x), Math.round(b.y)) === WATER, hop = b.eat > 0 ? Math.abs(Math.sin(b.eat * 14)) * 0.07 : b.state === 'gnaw' ? Math.abs(Math.sin(b.timer * 12)) * 0.06 : look.hops && b.moving && !swim ? Math.abs(Math.sin(b.phase * 9)) * 0.12 * look.size : 0, bw = 1.5 * look.size, bh = bw * BEAVER_ASPECT;   // (eating: it nods over the berry)
            G.board('solid', b.x, b.y, hop - (swim ? bh * 0.3 : 0), bw, bh, true, uv);                 // (swimming: sunk to the shoulders)
            if (b.eat > 0) { const dx = ex - b.x, dy = ey - b.y, dl = Math.hypot(dx, dy) || 1; G.board('solid', b.x + (dx / dl) * 0.06 + G.R[0] * side * 0.45, b.y + (dy / dl) * 0.06 + G.R[1] * side * 0.45, swim ? 0 : bh * 0.2, 0.4, 0.4, true, at.berry); }   // the berry it was handed
            else if (b.carry) { const dx = ex - b.x, dy = ey - b.y, dl = Math.hypot(dx, dy) || 1; G.board('solid', b.x + (dx / dl) * 0.06 + G.R[0] * side * 0.45, b.y + (dy / dl) * 0.06 + G.R[1] * side * 0.45, hop + (swim ? 0 : bh * 0.25), 0.6, 0.6, true, b.carry === 'stick' ? at.stick : at.stone); }   // what it carries, held out in front
          }
        }
        mark('stones-sticks');
        if (!moonWorld && Tv >= 9) {
          G.groundCover(glChunks, px0, py0, dens, decoK, ffp.inside, highFade);
          G.drawAnimals(glChunks, px0, py0, s.world.seed, wildlifeTime, dens, decoK, L.birds, highFade);
        }
        const nearR = G.holeInfo.near > 0 ? G.holeInfo.near : G.reach * 0.98, photoNow = !!(photoPrep.current || photoBoost.current);
        const wantR = s.world.field && !s.world.realTerrain && cw?.active && !moonWorld && !photoNow && L.drawDist > 50 ? Math.max(nearR, Math.min(TREES_FAR, TREES_FAR * G.drawK)) : nearR;
        treesR = photoNow || loading || !treesR ? wantR : treesR + Math.max(-40 * dt, Math.min(40 * dt, wantR - treesR));   // (eased: the governor changes the draw distance in steps)
        const edgeR = s.world.kind === 'lakedistrict' ? Math.min(DECO_VIEW, treesR) : treesR;
        // trees, bushes and rocks fill in over the last quarter of the way they can be seen, and as their ground comes
        const edgeK = (x: number, y: number) => photoNow ? 1 : Math.max(0, Math.min(1, (1 - Math.hypot(x - px0, y - py0) / edgeR) * 4)) * highFade;
        const thinK = (d: Deco) => { const h = hash01(d.x, d.y, 5) * 100; return h >= dens ? 0 : densBand > 0.01 ? Math.min(1, (dens - h) / densBand) : 1; };   // (the density setting thins the trees, bushes and rocks out, the same ones each time)
        const decoSize = (d: Deco) => d.scale * decoK * (d.cell === SHEET.conifer || d.cell === SHEET.deciduous ? 1 : d.cell === SHEET.bush ? BUSH_K : ROCK_K);   // (bushes and rocks are a fraction of a tree)
        if (cw) for (const a of cw.takeDecos()) { const key = tileKey(a.cx, a.cy), old = farDecos.get(key); farAsked.delete(key); farDecos.set(key, { decos: a.decos, born: old?.born ?? (loading ? -1e9 : performance.now()) }); }
        if (edgeR > nearR && cw?.active && !lodOnly && !loading) {   // what stands past the built ground: drawn on the far ground, and asked of the worker when it has nothing better to do, what is in view first
          const shown = new Set<number>(), ask: { cx: number; cy: number; d: number }[] = [], n = Math.ceil(edgeR / CHUNK) + 1, pcx = chunkOf(px0), pcy = chunkOf(py0);
          for (const c of glChunks) shown.add(c.key);
          for (let cy = pcy - n; cy <= pcy + n; cy++) for (let cx = pcx - n; cx <= pcx + n; cx++) {
            const mx = (cx + 0.5) * CHUNK, my = (cy + 0.5) * CHUNK, d = Math.hypot(mx - px0, my - py0), key = tileKey(cx, cy); if (d > edgeR + 12) continue;
            if (shown.has(key)) continue;
            const held = chunks.current.get(key), fd = held ? { decos: held.decos, born: held.decoBorn ?? -1e9, stale: false } : farDecos.get(key);   // (built ground can be just outside what is drawn: its own trees then)
            const first = fd?.decos[0], seen = G.inView(mx, my, first ? first.z : s.world.quickGroundZAt(mx, my), 24);
            if ((!fd || fd.stale) && !farAsked.has(key)) ask.push({ cx, cy, d: d + (seen ? 0 : 1000) });
            if (!fd || !seen || Tv < 9) continue;
            const came = arrivedK(fd.born);
            for (const o of fd.decos) {
              const wx = o.x + 0.5, wy = o.y + 1, k = edgeK(wx, wy) * came; if (k <= 0) continue;
              const t = thinK(o) * k; if (t > 0) G.sceneryBoard(o, wx, wy, decoSize(o), t, false);
            }
          }
          if (ask.length) { ask.sort((a, b) => a.d - b.d); for (const a of ask) { if (!cw.requestDecos(a.cx, a.cy)) break; farAsked.add(tileKey(a.cx, a.cy)); } }
          if (farDecos.size > 900) for (const key of farDecos.keys()) if (Math.hypot((keyX(key) + 0.5) * CHUNK - px0, (keyY(key) + 0.5) * CHUNK - py0) > edgeR + 64) farDecos.delete(key);
        }
        let run = 0, came = decoRuns.length ? arrivedK(decoRuns[0].born) : 1;
        if (Tv >= 9) for (let di = 0; di < decos.length; di++) {
          const d = decos[di]; while (di >= decoRuns[run].to) came = arrivedK(decoRuns[++run].born);
                                                    // trees, bushes and rocks stand on their tile, facing the camera (not when zoomed far out: they are a pixel or two, and thousands of them cost more than the ground)
          const wx = d.x + 0.5, wy = d.y + 1, ds = decoSize(d), fade = Math.min(edgeK(wx, wy), came) * thinK(d);
          if (fade <= 0) continue;
          if (far(wx, wy) || (edgeR > nearR ? !G.inView(wx, wy, d.z, 3 * ds) : !ffp.inside(wx, wy, ds)) || (s.world.kind === 'lakedistrict' && (wx - px0) * (wx - px0) + (wy - py0) * (wy - py0) > DECO_VIEW * DECO_VIEW)) continue;   // (on the hilly world trees, bushes and rocks are only built to 100 tiles: past that they are a pixel or two)
          if (!G.sceneryBoard(d, wx, wy, ds, fade)) G.board('solid', wx, wy, -bottomPad(img, d.cell) * ds, ds, ds, true, G.cell(d.cell[0], d.cell[1]), 1, 1, 1, fade);   // (sunk by the empty rows under the art, so a bush or rock sits on the ground instead of hovering)
          if (d.cell === SHEET.bush && s.berries.ripeBush(d.x, d.y)) {   // ripe berries hang on the bush, a touch nearer the eye than its leaves
            const dx = ex - wx, dy = ey - wy, dl = Math.hypot(dx, dy) || 1, nx = dx / dl, ny = dy / dl;
            for (let i = 0; i < 3; i++) { const o = BERRY_SPOTS[i]; G.board('solid', wx + nx * 0.05 - ny * o[0] * ds, wy + ny * 0.05 + nx * o[0] * ds, o[1] * ds, 0.2 * ds, 0.2 * ds, true, at.berry, 1, 1, 1, fade); }
          }
        }

        if (route.current && !photoOnRef.current) {   // the thermal route: its rising air in the look of any other, the ring to land in, and the best flight as a pale plane
          const R = route.current, T0 = R.route.target, near = (x: number, y: number) => Math.hypot(x - f.x, y - f.y) < 260;
          if (R.state === 'flying') R.route.lifts.forEach((l, i) => { if (i >= R.leg && near(l.x, l.y)) thermals.push({ x: l.x, y: l.y, r: l.r, w: l.w, heat: 1, age: 0.5 }); });
          if (near(T0.x, T0.y)) for (const k of [2, 1]) G.flat('decal', T0.x, T0.y, 0.04, T0.r * k, T0.r * k, 0, -1, at.ring, 1, 0.84, 0.31, Math.min(0.95, (R.leg >= R.route.lifts.length ? 0.75 + 0.2 * Math.sin(anim * 4) : 0.5) / k + 0.2) + GLOW);   // (it shines by itself: the ring has to be found at night too)
          const g = R.state === 'flying' && routeBest.current ? ghostAt(routeBest.current.ghost, R.t) : null;
          if (g && G.hasModel && near(g.x, g.y) && Math.hypot(g.x - f.x, g.y - f.y) > 1.5 * planeK) G.drawModel(g.x, g.y, Math.max(0.1, g.z * 0.18 - s.world.heightAt(g.x, g.y)), Math.cos(g.psi), -Math.sin(g.psi), g.phi, 0, 2.4 * planeK, 0, 0.12, 0.25, undefined, [0.62, 0.86, 1], true);
        }
        // thermals: haze on the hot ground, dust rising in it, a small cumulus on top of the strong ones
        for (const th of thermals) {
          const k = Math.min(1, th.w / 4);
          G.flat('decal', th.x, th.y, 0.03, th.r * 2, th.r * 2, 0, -1, at.haze, 1, 1, 1, 0.34 * k * fadeK);
          for (let i = 0; i < 16; i++) {
            const ph = (anim * (0.22 + 0.2 * k) + hash01(i, th.x | 0, th.y | 0, 5)) % 1, a = hash01(i, th.x | 0, th.y | 0, 6) * Math.PI * 2, d = Math.sqrt(hash01(i, th.x | 0, th.y | 0, 7)) * th.r * 0.55 * (1 - ph * 0.3);
            G.board('blend', th.x + Math.cos(a) * d + Math.sin(anim * 2 + i) * 0.06, th.y + Math.sin(a) * d * 0.7, ph * th.r * 0.5, 0.14, 0.14, false, at.dot, 1, 0.94, 0.78, Math.sin(ph * Math.PI) * 0.9 * fadeK);
          }
          if (th.w >= 1.6 && th.age >= 0.12 && th.age <= 0.92) {
            const sz = 1.3 + th.w * 0.22, al = Math.min(0.85, (th.w - 1.4) * 0.35) * fadeK;
            if (cells.length) G.board('blend', th.x, th.y, 6, sz * 2.7, sz * 2.7 * CLOUD_ASPECT, false, pickCell(Math.round(th.x * 7 + th.y * 13)), 1, 1, 1, al);
          }
        }

        // the paper plane: flat in the air, nose along its heading, banked and pitched like the glider (or the layer change), with its shadow below
        const gPhi = glide && !gl.landed ? gl.phi : 0, gPitch = glide && !gl.landed ? gl.pitch : 0;                 // lying flat once landed
        const groundT = glide ? s.world.heightAt(f.x, f.y) : 0;
        // no part of the plane may go into the ground: its corners are held over the ground under each of them, here and where it will be in a moment, so it is already rising when it comes to a step
        let clear = 0;
        if (glide && alt * 0.18 < 40 * Math.max(1, planeK)) {
          const ax = planeAxes(Math.cos(f.heading), -Math.sin(f.heading), gPhi, gPitch, gl.landed ? undefined : { f: gl.fwd, u: gl.top }), hAt = (x: number, y: number) => s.world.heightAt(x, y), len = 2.4 * planeK, gap = 0.06 * planeK;
          const need = (x: number, y: number) => restHeight(ax, len, x, y, hAt, gap) + hAt(x, y), here = need(f.x, f.y);
          let want = here; if (!gl.landed) for (const q of [0.08, 0.16, 0.24]) want = Math.max(want, need(f.x + gl.vx * q, f.y - gl.vy * q));
          planeRest.current = planeRest.current === null || Math.abs(want - planeRest.current) > 20 ? want : easeTo(planeRest.current, want, dt, 0.07, 0.3);
          clear = Math.max(here, planeRest.current) - groundT;
        } else planeRest.current = null;
        const planeCap0 = Math.max(0.55 * -G.eye[2], 0), planeCap = planeCap0 + (120 - planeCap0) * sstep(fpvMode ? 1 : poseK.current, 0, 1);   // (the free view and the flyby may look up at it: then it flies as high as it is)   // (looking straight down the plane must stay well below the camera: the nearer it is, the more a look-ahead shifts it on screen, until it slides off the view or under the instrument)
        // the plane's height is its height above SEA LEVEL (the plane's own, which the flight keeps continuous: z less the ground's rise under it), and so is the camera's, and so is the cap below: the ground under it takes no part,
        // whatever its steps and slopes do. (The height above the ground, which is all that is drawn, is that less the ground at this spot. The cap used to be taken against the height above the ground: it moved with the ground, and the plane with it.)
        // (over about 300 m the cap gives way to the true height: it used to hold the plane, and with it the camera, at a fixed height above 1 km, so a rocket never seemed to get any higher)
        const hP = glide ? Math.max(clear, Math.min(alt * 0.18 + groundT, planeCap + Math.max(0, alt - 300) * 0.18) - groundT) : Math.min(cloudH(layer), capH), hdx = Math.cos(f.heading), hdy = -Math.sin(f.heading);
        if (glide) { planeH.current = hP; planeAbs.current = hP + groundT; }   // (the chase camera looks at this)
        const shx = f.x + hP * 0.12, shy = f.y + hP * 0.25;
        {
          const sa = glide ? Math.max(0.12, 0.34 - alt / 500) : 0.25, ssz = 2 * planeK * (glide ? 1 - Math.min(0.35, alt / 300) : 1);
          if (fpvK < 0.3 && !G.hasModel) G.flat('decal', shx, shy, 0.02, ssz * (glide ? Math.max(0.35, Math.cos(gl.phi)) : 1), ssz, hdx, hdy, at.shadow, 0, 0, 0, sa);
          for (const q of splash) G.board('blend', q.x, q.y, q.h, 0.32, 0.32, false, cdrop, 0.85, 0.95, 1, Math.min(0.9, q.life * 1.5));   // the spray of a water skim
          if (!fpvMode && (fpvK < 0.3 || (!walking && !aiming && !photoCam))) { if (G.hasModel) G.drawModel(f.x, f.y, hP, hdx, hdy, glide ? gPhi : 0, glide ? gPitch : tilt * 0.35, 2.4 * planeK, sa, 0.12, 0.25, glide && !gl.landed ? { f: gl.fwd, u: gl.top } : undefined); else G.flat('solid', f.x, f.y, hP, 2 * planeK, 2 * planeK, hdx, hdy, cplane, 1, 1, 1, 1, glide ? gPhi : 0, glide ? gPitch : tilt * 0.35); }
          { const D = dog.current; if (D && D.phase !== 'over' && glide && G.hasModel) { const a = D.ai; G.drawModel(a.x, -a.y, Math.max(0.1, Math.min(a.z * 0.18, planeCap + 4)), Math.cos(a.psi), -Math.sin(a.psi), a.phi, a.pitch, 2.4 * 1.8 * planeK, sa, 0.12, 0.25, { f: a.fwd, u: a.top }, D.role === 'flee' ? [1, 0.45, 0.4] : [0.5, 0.65, 1]); } }   // the opponent: red when it hunts you, blue when you hunt it
        }

        // where the plane comes down if the controls are let go now: a copy of it is flown on with the real physics (thermals, wind, the hills, trees) every half second, and a ring shows where it ends
        // (not on a rocket flight: with the stage burning, or fast, or high, the prediction would fly 45 s of hills at hundreds of m/s, thousands of height lookups far from the plane, and the pointer means nothing)
        if (glide && !gl.landed && !L.hideUi && landEnv && !L.paused && !gl.rocketOn && Math.hypot(gl.vx, gl.vy) < 60 && gl.z < 1000) {
          landT -= dt;
          if (landT <= 0 && !landJob) {
            landT = 0.5;
            const env: GlideEnv = { ...landEnv, ground: s.world.hilly ? (x, y) => quickZ(x, -y) : undefined };   // (it looks far ahead, over ground the worker has not built: a rough height there, and no trees; the next one, half a second on, knows more)
            const blocked = (x: number, y: number, z: number) => {   // (the same trees and bushes that crash the plane for real)
              if (z > treeTopM * 1.1) return false;
              const tx = Math.floor(x), ty = Math.floor(-y), d = chunks.current.get(tileKey(chunkOf(tx), chunkOf(ty)))?.decos.find(o => o.x === tx && o.y === ty); if (!d) return false;   // (from the built chunk's own list: asking the world may work its ground out here, on the page)
              const dc = d.cell, bush = dc === SHEET.bush, top = bush ? 1.3 : dc === SHEET.conifer ? 4.5 : dc === SHEET.deciduous ? 4 : 0;
              return top > 0 && z < top * decoK * (bush ? BUSH_K : 1) * d.scale && Math.hypot(x - tx - 0.5, -y - ty - 0.5) < 0.38 * decoK * (bush ? BUSH_K : 1);
            };
            landJob = projectLandingSteps(gl, { pitch: 0, roll: 0, yaw: 0, freeStall: false, aero: false, thrust: L.throttle / 100 }, env, { maxT: 45, dt: 0.5, blocked });   // (45 s of flight is some 4000 of the physics' steps: worked through a millisecond or two a frame, not in one go)
          }
          if (landJob) {
            const j0 = performance.now(); let it = landJob.next();
            while (!it.done && performance.now() - j0 < 1.5) it = landJob.next();
            if (it.done) { landJob = null; const r = it.value;
            const wet = r.end !== 'blocked' && !moonWorld && s.world.roughAt(Math.round(r.x), Math.round(-r.y)).t === WATER, softHit = !!r.impact && r.impact.sink <= SOFT_SINK && r.impact.bank <= SOFT_BANK;
            landAt = { x: r.x, y: -r.y, kind: r.end === 'time' ? 'far' : r.end === 'blocked' ? 'crash' : wet ? (softHit ? 'skim' : 'splash') : softHit ? 'soft' : 'crash' };   // red: a crash (or a tree); blue: a splash; green: a soft landing; flashing green and blue: a soft touch on the water (the tail drags)
            }
          }
          if (landAt) {
            if (!landShow || Math.hypot(landShow.x - landAt.x, landShow.y - landAt.y) > 40) landShow = { x: landAt.x, y: landAt.y };
            const k = 1 - Math.exp(-8 * dt); landShow.x += (landAt.x - landShow.x) * k; landShow.y += (landAt.y - landShow.y) * k;
            const dist = Math.hypot(landShow.x - ex, landShow.y - ey), sz = Math.max(0.25, Math.min(4, dist * 0.03)), flash = Math.sin(anim * 9) > 0;   // (the farther off, the bigger, so it can be seen)
            const col: [number, number, number] = landAt.kind === 'crash' ? [1, 0.2, 0.15] : landAt.kind === 'splash' ? [0.25, 0.55, 1] : landAt.kind === 'soft' ? [0.3, 1, 0.4] : landAt.kind === 'skim' ? (flash ? [0.3, 1, 0.4] : [0.25, 0.55, 1]) : [0.85, 0.85, 0.85];
            {   // (no draw-distance cut: it is a marker, you must see it however far the ground is drawn)
              // a pointer made of eight spinning cuboids, each a little narrower than the one above, ending in a point on the landing spot
              const x0 = landShow.x, y0 = landShow.y, gz = G.groundH(x0, y0), spin = anim * 1.6, N = 8, hl = sz * 0.24, bob = 0.15 * sz * (1 + Math.sin(anim * 3));
              for (let i = 0; i < N; i++) {
                const w = sz * 0.3 * Math.pow(1 - i / N, 1.25) + sz * 0.012, zc = -(gz + bob + (N - 1 - i) * hl + hl / 2), a0 = spin + i * 0.2;
                for (let k = 0; k < 4; k++) {
                  const a = a0 + k * Math.PI / 2, ca = Math.cos(a), sa2 = Math.sin(a), sh = 0.62 + 0.38 * Math.cos(a - 0.9);
                  G.quad('solid', x0 + ca * w, y0 + sa2 * w, zc, -sa2 * w, ca * w, 0, 0, 0, -hl / 2, at.dot, col[0] * sh, col[1] * sh, col[2] * sh, 1);
                }
                G.quad('solid', x0, y0, zc - hl / 2, Math.cos(a0) * w, Math.sin(a0) * w, 0, -Math.sin(a0) * w, Math.cos(a0) * w, 0, at.dot, col[0], col[1], col[2], 1);
              }
            }
          }
        } else { landAt = null; landShow = null; landT = 0; landJob = null; }
        mark('decos');
        // water-cycle clouds and the rain under them
        G.skyMode = true;
        {
          const dirX = Math.cos(L.wind.dir), dirY = -Math.sin(L.wind.dir), reach = L.wind.enabled ? L.wind.strength : 0;
          for (const c of moonWorld || weatherK <= 0 ? [] : s.eco.clouds) {
            const cx = c.rx ?? c.x, cy = c.ry ?? c.y, size = 2 * c.size, rl = c.rl ?? c.layer, fd = c.fade ?? 1, dist = Math.hypot(cx - px0, cy - py0);
            if (dist > RAIN_VIEW || !G.inView(cx, cy, G.groundH(cx, cy) + cloudOver(rl) / 2, cloudOver(rl) + size + reach)) continue;
            const hh = Math.max(0, G.terrainSoft?.(cx, cy) ?? G.groundH(cx, cy)) + cloudOver(rl), edge = Math.min(1, (RAIN_VIEW - dist) / 40) * weatherK;   // (above sea level: the cloud rides over the hills)
            if (cells.length) G.board('blend', cx, cy, hh, size * 2.1, size * 2.1 * CLOUD_ASPECT, false, pickCell(c.id), 1, 1, 1, Math.min(1, 0.45 + rl * 0.06 + Math.min(0.3, c.water * 0.3)) * fd * edge * nearFade(cx, cy, hh));
            const drop = G.rainCells;
            if (c.raining && drop) drawShower(G, drop, { x: cx + dirX * reach, y: cy + dirY * reach, r: (0.8 + 2.4 * c.rain) * RAIN_SCALE, top: hh, drops: 60, alpha: Math.min(1, c.rain * 4) * fd * edge, seed: c.id }, anim, dirX * reach, dirY * reach, dist);
          }
        }
        G.skyMode = false;

        // fire: a flame on every burning tile with its glow on the ground, and the bolts from cloud to ground; both shine at night
        const decalR2 = G.farHole ** 2;   // (patches on the ground only where the real chunks are: past them the far mesh's coarse triangles lie above or below the true ground and would cut them into straight-edged pieces)
        for (const [k, t0] of s.eco.scorched) {                                       // charred ground where a fire went out, fading as it recovers
          const wx = keyX(k) + 0.5, wy = keyY(k) + 0.5;
          if (far(wx, wy) || !ffp.inside(wx, wy, 1) || (wx - ex) * (wx - ex) + (wy - ey) * (wy - ey) > decalR2) continue;
          const sk = Math.max(0, 1 - (s.eco.now - t0) / SCORCH_COOLDOWN);
          if (L.shaders) G.flat('decal', wx, wy, 0.012, 1.7, 1.7, 0, -1, FX_UV, FX_SCORCH, sk, hash01(keyX(k), keyY(k), 7), 1 + FX_MARK);   // (drawn by the shader: char, ash and embers, in a ragged patch)
          else G.flat('decal', wx, wy, 0.012, 1.04, 1.04, 0, -1, at.dot, 0.07, 0.05, 0.04, 0.62 * sk);
        }
        if (L.shaders) for (const [k, until] of s.eco.wetUntil) {                     // grass the rain has wetted: dark, with the sky's sheen, puddles and glints, drying off as the tile does
          const tx = keyX(k), ty = keyY(k), wx = tx + 0.5, wy = ty + 0.5;
          if (far(wx, wy) || !ffp.inside(wx, wy, 1) || (wx - ex) * (wx - ex) + (wy - ey) * (wy - ey) > decalR2 || s.world.terrainAt(tx, ty) === WATER) continue;
          G.flat('decal', wx, wy, 0.011, 1.7, 1.7, 0, -1, FX_UV, FX_WET, Math.max(0, Math.min(1, (until - s.eco.now) / WET_TIME)), hash01(tx, ty, 8), 1 + FX_MARK);
        }
        if (!moonWorld && L.shaders) {                                                              // wind tunnels: streaks of air running along each corridor, the way it blows today
          const wdx2 = Math.cos(L.wind.dir), wdy2 = -Math.sin(L.wind.dir), R = Math.min(G.reach, 260) + TUNNEL_HALF_LENGTH;
          for (let j = Math.floor((G.eye[1] - R) / TUNNEL_CELL); j <= Math.floor((G.eye[1] + R) / TUNNEL_CELL); j++) for (let i = Math.floor((G.eye[0] - R) / TUNNEL_CELL); i <= Math.floor((G.eye[0] + R) / TUNNEL_CELL); i++) {
            const tn = tunnelInCell(s.world.seed, i, j); if (!tn || Math.hypot(tn.x - G.eye[0], tn.y - G.eye[1]) > R || !ffp.inside(tn.x, tn.y, TUNNEL_HALF_LENGTH)) continue;
            const ax = Math.cos(tn.angle), ay = Math.sin(tn.angle);
            G.flat('blend', tn.x, tn.y, 1.4, TUNNEL_HALF_WIDTH * 2, TUNNEL_HALF_LENGTH * 2, ax, ay, FX_UV, FX_TUNNEL, ax * wdx2 + ay * wdy2 >= 0 ? 1 : -1, hash01(i, j, 5), 1 + FX_MARK);
          }
        }
        if (at.flames.length || L.shaders) for (const fr of s.eco.fires.values()) {
          const wx = fr.x + 0.5, wy = fr.y + 0.7;
          if (far(wx, wy) || !ffp.inside(wx, wy, 2)) continue;
          const k = Math.min(1, fr.age * 3, 0.35 + fr.fuel * 0.6) * (0.9 + Math.min(0.9, fr.total * 0.09)), fi = (Math.floor(anim * 9) + fr.x * 3 + fr.y * 5) % at.flames.length;
          G.flat('decal', wx, wy - 0.2, 0.025, 2.6 * k, 2.6 * k, 0, -1, at.haze, 1, 1, 1, 0.55 + 0.15 * Math.sin(anim * 13 + fr.x) + GLOW);
          if (L.shaders) G.board('blend', wx, wy, 0, 1.5 * k, 2.25 * k, true, FX_UV, FX_FLAME, 0, hash01(fr.x, fr.y, 3), 1 + GLOW + FX_MARK);   // (a flame the shader draws: it licks and throws sparks)
          else G.board('blend', wx, wy, 0, 1.25 * k, 1.25 * k * FLAME_ASPECT, true, at.flames[Math.abs(fi)], 1, 1, 1, 1 + GLOW);
        }
        if (at.bolt && weatherK > 0) for (const b of s.eco.strikes) {
          if (far(b.x, b.y) || !nearFx(b.x, b.y, G.groundH(b.x, b.y)) || (b.age > 0.12 && Math.floor(b.age * 30) % 2 === 0)) continue;   // it flickers after the first instant
          const hh = cloudOver(b.layer), w = Math.max(hh * 1.15, hh / BOLT_ASPECT * 0.6);
          G.board('blend', b.x + G.R[0] * w * (0.5 - BOLT_TIP), b.y + G.R[1] * w * (0.5 - BOLT_TIP), 0, w, hh, true, at.bolt, 1, 1, 1, 1 + GLOW);
          G.flat('decal', b.x, b.y, 0.03, 4, 4, 0, -1, at.haze, 0.7, 0.85, 1, 0.8 + GLOW);
        }

        // the sky: clouds in a sphere round the plane (cumulus low, stratocumulus in the middle, cirrus high), fixed to the world and drifting with the wind
        G.skyMode = true;
        if (L.decoClouds && !moonWorld && at.clouds.length && (!planeSky || planeSky.seed !== s.world.seed)) { planeSky?.sky.dispose(); planeSky = { seed: s.world.seed, sky: createPlaneSky(s.world.seed) }; }
        const skyDone = moonWorld || skyK <= 0 ? true :   // (over all the clouds the sky is not even stepped: it catches up by itself on the way down)
          L.decoClouds && at.clouds.length && planeSky ? planeSky.sky.frame(dt, anim, f.x, f.y, s.hour, (x, y, z, w, cell, r, g, b, al) => {
          const p = G.project(x, y, -z); if (!p) return;
          const dist = Math.hypot(x - ex, y - ey, z - eyeH), half = (w / 2) / Math.max(dist, 1) * H * 1.6, m = half + 40;
          if (p[0] < -m || p[0] > W + m || p[1] < -m || p[1] > H + m) return;
          G.board('blend', x, y, z, w, w * CLOUD_ASPECT, false, at.clouds[cell], r, g, b, al * skyK * nearFade(x, y, z));
        }) : false;
        if (L.decoClouds && planeSky && !moonWorld && weatherK > 0) {   // the sky's own showers: curtains far off, and drops round the plane when it is in one
          const drop = G.rainCells, lx = Math.cos(L.wind.dir) * (L.wind.enabled ? L.wind.strength : 0), ly = -Math.sin(L.wind.dir) * (L.wind.enabled ? L.wind.strength : 0);
          if (drop) {
            let wet = 0, top = 0; const seen: { x: number; y: number; r: number; k: number; top: number; i: number; d: number }[] = [];
            planeSky.sky.showers((x, y, r, k, h, i) => {
              const d = Math.hypot(x - px0, y - py0), inK = k * Math.min(1, Math.max(0, (r - d) / 10 + 1));   // (how hard it rains on the plane)
              if (inK > wet) { wet = inK; top = h; }
              if (d - r > 0 && d - r < RAIN_VIEW) seen.push({ x, y, r, k, top: h, i, d });
            });
            // (a shower is kilometres wide: one set of drops, round the plane, as hard as the hardest it is under)
            if (wet > 0.01) drawShower(G, drop, { x: f.x, y: f.y, r: 22, top: Math.min(top, G.groundH(f.x, f.y) + alt * 0.18 + 14), drops: Math.round(60 + 160 * wet), alpha: Math.min(1, wet * 3) * weatherK, seed: 7000 }, anim, lx, ly, 0);
            // and the three nearest others as curtains on their near side
            for (const o of seen.sort((p, q) => p.d - p.r - (q.d - q.r)).slice(0, 3)) {
              const ux = (o.x - px0) / o.d, uy = (o.y - py0) / o.d, front = Math.max(30, o.d - o.r);
              for (let j = -1; j <= 1; j++) {
                const cx = px0 + ux * front - uy * j * 26, cy = py0 + uy * front + ux * j * 26;
                if (Math.hypot(cx - o.x, cy - o.y) > o.r + 5 || !G.inView(cx, cy, o.top / 2, o.top)) continue;
                drawShower(G, drop, { x: cx, y: cy, r: 12, top: o.top, drops: 0, alpha: weatherK * Math.min(1, o.k * 2.5) * Math.max(0, Math.min(1, (RAIN_VIEW - front) / 40)), seed: 8000 + o.i * 8 + j }, anim, 0, 0, 1e3);
              }
            }
          }
        }
        if (L.decoClouds && at.clouds.length && !skyDone) emitSkyClouds((x, y, z, w, sprite, al) => {
          const p = G.project(x, y, -z); if (!p) return;
          const dist = Math.hypot(x - ex, y - ey, z - eyeH), half = (w / 2) / Math.max(dist, 1) * H * 1.6, m = half + 40;
          if (p[0] < -m || p[0] > W + m || p[1] < -m || p[1] > H + m) return;   // (a cloud wholly off the screen is never built)
          G.board('blend', x, y, z, w, w * CLOUD_ASPECT, false, at.clouds[sprite], 1, 1, 1, al * skyK * nearFade(x, y, z));
        }, s.world.seed, f.x, f.y, hP, anim, sphOff);
        G.skyMode = false;
        // hoops: upright discs standing in the air, gold until the plane has flown through, then a faint green; a shadow on the ground shows where
        mark('beavers-clouds');
        if (fadeK > 0.02) for (const hp of moonHoops(s.world.seed, ffp.minX - 5, ffp.minY - 5, ffp.maxX + 5, ffp.maxY + 5)) {
          if (far(hp.x, hp.y) || !ffp.inside(hp.x, hp.y, hp.r + 2) || !nearFx(hp.x, hp.y, hp.h + G.groundH(hp.x, hp.y))) continue;   // (hoops are seen within NEAR_FX_M metres, however far the ground is drawn)
          const done = hoopsDone.has(hp.key), tx = -Math.sin(hp.angle), ty = Math.cos(hp.angle);
          G.quad('blend', hp.x, hp.y, -hp.h - G.groundH(hp.x, hp.y), tx * hp.r, ty * hp.r, 0, 0, 0, -hp.r, at.ring, done ? 0.4 : 1, done ? 1 : 0.78, done ? 0.5 : 0.15, (done ? 0.45 : 0.85 + 0.15 * Math.sin(anim * 3 + hp.x)) * fadeK);
          G.flat('decal', hp.x, hp.y, 0.02, hp.r * 0.75, hp.r * 2, tx, ty, at.ring, 0, 0, 0, (done ? 0.16 : 0.3) * fadeK);   // the shadow of an upright ring is a squashed ring on the ground, as wide as the hoop and not as deep
          const hc = G.projectAgl(hp.x, hp.y, hp.h), he = G.projectAgl(hp.x, hp.y, hp.h + hp.r);
          if (hc && he && hc[0] > -40 && hc[0] < W + 40 && hc[1] > -40 && hc[1] < H + 40) hoopLabels.push({ x: hc[0], y: hc[1], text: altText(hp.h, quickZ(hp.x, hp.y)), size: Math.max(10, Math.min(22, Math.abs(he[1] - hc[1]) * 0.45)), done });
        }
        {   // the sky ladder's rung (cyan; pink for the orbit gate): as far off as it can be seen, the further the bigger
          const rg = ladder.on && !photoOnRef.current ? ladder.rung : null;
          if (rg && nearFx(rg.x, rg.y, rg.h + G.groundH(rg.x, rg.y))) {
            const tx = -Math.sin(rg.angle), ty = Math.cos(rg.angle), pulse = 0.85 + 0.15 * Math.sin(anim * 4);
            G.quad('blend', rg.x, rg.y, -rg.h - G.groundH(rg.x, rg.y), tx * rg.r, ty * rg.r, 0, 0, 0, -rg.r, at.ring, rg.gate ? 1 : 0.3, rg.gate ? 0.4 : 0.9, rg.gate ? 0.9 : 1, pulse);
            const hc = G.projectAgl(rg.x, rg.y, rg.h), he = G.projectAgl(rg.x, rg.y, rg.h + rg.r);
            if (hc && he && hc[0] > -40 && hc[0] < W + 40 && hc[1] > -40 && hc[1] < H + 40) hoopLabels.push({ x: hc[0], y: hc[1], text: altText(rg.h, s.glider.gnd ?? 0), size: Math.max(10, Math.min(22, Math.abs(he[1] - hc[1]) * 0.45)), done: false });
          }
        }
        // the names of the lakes and fells, floating over them, as far off as they can be read
        if ((s.world.kind === 'lakedistrict' || s.world.realTerrain) && (!L.hideUi || L.lookUi)) {
          const tileM = lakeData()?.tileM ?? 50, lift = s.world.realTerrain ? 0.4 : 1;   // (the terraced ground is far squatter than the real one: its names float closer to it)
          for (const pl of lakePlaceLabels()) {
            const d = Math.hypot(pl.x - f.x, pl.y - f.y) * tileM, max = pl.kind === 'lake' ? 14000 : 9000;
            if (d > max || d < 60) continue;
            const c = G.projectAgl(pl.x, pl.y, (pl.kind === 'lake' ? 5 : 7) * lift);
            if (c && c[0] > 40 && c[0] < W - 40 && c[1] > 20 && c[1] < H - 20) placeLabels.push({ x: c[0], y: c[1], text: pl.kind === 'summit' ? `${pl.name} ${pl.m} m` : pl.name, d: d / max, summit: pl.kind === 'summit' });
          }
        }
        G.end();
        prof?.frameEnd();
        mark('hoops-model-end'); if (perf.on && perf.gpuWait) { perf.f.gpu = G.gpuWaitMs(); perf.gpu = Math.max(perf.gpu, perf.f.gpu); mark('gpuwait'); }   // (it makes the frame wait for the GPU, so the readout itself slows things down a little; ?perf=nogpu leaves it out)
        pp = G.projectAgl(f.x, f.y, hP) ?? pp; pg = G.projectAgl(shx, shy, 0) ?? pg; planeY.current = pp[1];
      }
      // night
      const dark = darkness(sunElevation(s.hour));
      if (dark > 0 && !useGL) { ctx.fillStyle = `rgba(6,10,36,${dark})`; ctx.fillRect(0, 0, VW, VH); }
      if (flashK > 0.01) { ctx.fillStyle = `rgba(225,238,255,${(flashK * 0.4).toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); }   // lightning lights the whole view for a moment

      ctx.save();
      // glide messages: stall, lift, landed, and the keys for a few seconds
      if (glide) {
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        const say = (txt: string, y: number, size: number, color: string) => {
          if (L.hideUi) return;
          ctx.font = `${size}px ${PXF}`;
          const wide = ctx.measureText(txt).width; if (wide > W - 16) ctx.font = `${Math.max(8, Math.floor((size * (W - 16)) / wide))}px ${PXF}`;   // never wider than the screen
          ctx.strokeText(txt, W / 2, y); ctx.fillStyle = color; ctx.fillText(txt, W / 2, y);
        };
        // actual height above the ground, right above the plane, with a thin line down to its shadow
        if (!gl.landed && !L.hideUi && fpvK < 0.5 && gl.z < 10) {   // (not from the nose: the plane is not in view then; and only within 10 m of the ground)
          ctx.textAlign = 'center'; ctx.font = `11px ${PXF}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          const label = `${Math.max(0, Math.round(gl.z))} m`, ly = pp[1] - ps * 0.6; ctx.strokeText(label, pp[0], ly); ctx.fillStyle = '#ff8a80';   // (the height above the ground in the same metres as the altimeter, not the drawn one) ctx.fillText(label, pp[0], ly);
        }
        if (gl.wet > 0.02 && (!L.hideUi || L.lookUi)) {   // soaked paper: how wet it still is (under the plane in the air, under the message on the ground)
          const wl = `${L.wetText} ${Math.max(1, Math.round(gl.wet * 100))}%`;
          if (gl.landed) say(wl, H * 0.36, 12, '#81d4fa');
          else if (fpvK < 0.5) { ctx.font = `10px ${PXF}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(wl, pp[0], pp[1] + ps * 0.75); ctx.fillStyle = '#81d4fa'; ctx.fillText(wl, pp[0], pp[1] + ps * 0.75); }
          else say(wl, H * 0.42, 11, '#81d4fa');
        }
        if (gl.boost > 0 && !gl.landed) say(L.boostText, H * 0.37, 16, '#ffb74d');
        if (gl.landed && aim.current.on) {   // the aim: (flat view) an arrow along the way it will fly; the power shows on the Throw button
          const pw = aimPower(aim.current.t);
          if (!useGL) { const ax = Math.cos(f.heading), ay = -Math.sin(f.heading), len = 28 + 90 * pw; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(pp[0], pp[1]); ctx.lineTo(pp[0] + ax * len, pp[1] + ay * len); ctx.stroke(); ctx.setLineDash([]); }
          say(L.aimText, H * 0.3, 14, '#ffd54f');
        } else if (gl.landed) say(L.landedText, H * 0.3, 16, '#fff');
        else if (mowT > 0.5) say(`${L.mowerText} +${Math.round(mowGain)}`, H * 0.3, 14, '#9ccc65');
        else if (invT > 0.5) say(`${L.invertedText} +${Math.round(invGain)}`, H * 0.3, 14, '#ce93d8');
        else if (skimT > 0.5) say(`${L.skimText} +${Math.round(skimGain)}`, H * 0.3, 14, '#4dd0e1');
        else if (gl.stalled && Math.floor(anim * 4) % 2 === 0) say(L.stallText, H * 0.3, 18, '#ff5252');
        else if (!moonWorld && s.eco.rainAt(f.x, f.y, layer) > 0.25 && Math.floor(anim * 3) % 2 === 0) say(L.turbText, H * 0.3, 14, '#80d8ff');
        if (combo.n >= 1 && combo.t > 0 && !gl.landed) say(`${L.comboText} x${comboMult(combo).toFixed(1)}`, H * 0.14, 11, '#ff8a65');
        if (trickMsgT > 0 && !gl.landed) { ctx.globalAlpha = Math.min(1, trickMsgT); say(trickMsg, H * 0.18, 16, '#ffd54f'); ctx.globalAlpha = 1; }
        if (!gl.landed && gl.airspeed > 2) { const ge = groundEffect(gl.z); if (ge > 0.05) { ctx.globalAlpha = Math.min(1, 0.4 + ge); say(L.geText, H * 0.24, 10, '#4dd0e1'); ctx.globalAlpha = 1; } }   // ground effect: the cushion under the wing
        {   // the acro sticks: a joystick sprite where each finger landed, its knob following the finger (the left one only goes sideways)
          const R = ACRO_R;
          for (const side of ['L', 'R'] as const) {
            const el2 = acroEl.current[side]; if (!el2) continue;
            const d = L.aero && !gl.landed ? [...dual.current.values()].find(v => v.side === side) : undefined;
            if (!d) { if (el2.style.display !== 'none') el2.style.display = 'none'; continue; }
            let ox = d.x - d.x0, oy = side === 'L' ? 0 : d.y - d.y0; const m = Math.hypot(ox, oy); if (m > R) { ox = (ox / m) * R; oy = (oy / m) * R; }
            el2.style.display = 'block'; el2.style.left = `${d.x0}px`; el2.style.top = `${d.y0}px`; el2.style.setProperty('--s', `${ACRO_BASE}px`); el2.style.setProperty('--k', `${ACRO_KNOB}px`);
            (el2.lastElementChild as HTMLElement).style.transform = `translate(${ox}px, ${oy}px)`;
          }
        }
        const tsd = L.mouseFly ? null : touchStick.current;
        if ((L.mouseFly || tsd) && !gl.landed) {   // the stick, like a space game's flight reticle: a ring round its middle (the view's middle, or where the finger touched), a cursor ring on a line out to the mouse or finger
          const R = Math.min(W, H) * 0.3, cx = tsd ? tsd.x : W / 2, cy = tsd ? tsd.y : H / 2;
          let ox = mouse.current.x - cx, oy = mouse.current.y - cy; const d = Math.hypot(ox, oy); if (d > R) { ox = (ox / d) * R; oy = (oy / d) * R; }
          ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2); ctx.stroke();   // only the inner ring
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.stroke();
          if (Math.hypot(ox, oy) > R * 0.08) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + ox, cy + oy); ctx.stroke(); }
          ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 14, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 2.5, 0, Math.PI * 2); ctx.fill();
        }
        if (W > 520 && H > 500 && (anim < 12 || gl.landed)) say(L.glideKeys, H * 0.22, 8, 'rgba(255,255,255,0.9)');
        ctx.restore();
      }

      // hoops passed, and a flash when one has just been flown through (the hoops' heights stay even when the controls are hidden)
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      for (const hl of hoopLabels) {                                                    // each hoop's height, right in its middle
        ctx.font = `${Math.max(8, Math.round(hl.size * 0.6))}px ${PXF}`; ctx.globalAlpha = hl.done ? 0.55 : 1;
        ctx.strokeText(hl.text, hl.x, hl.y); ctx.fillStyle = hl.done ? '#9cff8a' : '#ffd54f'; ctx.fillText(hl.text, hl.x, hl.y);
      }
      if (placeLabels.length) {                                                          // lake and fell names: nearest first, one that would sit on another is left out
        const taken: { x0: number; y0: number; x1: number; y1: number }[] = [];
        for (const pl of placeLabels.sort((a, b) => a.d - b.d)) {
          const size = Math.round(10 - 3 * pl.d); ctx.font = `${size}px ${PXF}`;
          const w = ctx.measureText(pl.text).width, r = { x0: pl.x - w / 2 - 4, y0: pl.y - size, x1: pl.x + w / 2 + 4, y1: pl.y + size };
          if (taken.some(q => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)) continue;
          taken.push(r);
          ctx.globalAlpha = 1 - 0.55 * pl.d; ctx.strokeText(pl.text, pl.x, pl.y); ctx.fillStyle = pl.summit ? '#ffe082' : '#81d4fa'; ctx.fillText(pl.text, pl.x, pl.y);
        }
      }
      ctx.globalAlpha = 1;
      if (!L.hideUi) {
      ctx.font = `10px ${PXF}`; { const dist = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`), label = `${L.hoopsText} ${hoopCount}  |  ${dist(flown)}`; const so = layOffOf(scoreEl.current); if (so) { ctx.strokeText(label, W / 2 + so[0], 24 + so[1]); ctx.fillStyle = '#ffd54f'; ctx.fillText(label, W / 2 + so[0], 24 + so[1]); }
        const bo = layOffOf(bestEl.current); if (bo && (bestHoops > 0 || bestFlown > 0)) { ctx.font = `8px ${PXF}`; const best = `${L.bestText} ${Math.max(bestHoops, hoopCount)}  |  ${dist(Math.max(bestFlown, flown))}`; ctx.strokeText(best, W / 2 + bo[0], 42 + bo[1]); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText(best, W / 2 + bo[0], 42 + bo[1]); } }
      if (hoopFlash > 0) { ctx.globalAlpha = Math.min(1, hoopFlash); ctx.font = `18px ${PXF}`; ctx.strokeText(hoopMsg || L.hoopText, W / 2, H * 0.44); ctx.fillStyle = '#ffd54f'; ctx.fillText(hoopMsg || L.hoopText, W / 2, H * 0.44); }
      }
      ctx.restore();

      if (L.hideUi && glide && !gl.landed && !photoOnRef.current) {                           // the controls are hidden: your height still shows, at the top of the screen, the number the altimeter reads (not in a photo)
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.font = `14px ${PXF}`;
        const hm = `${Math.round(gl.z + (gl.gnd ?? 0))} m`, ho = layOffOf(heightEl.current); if (ho) { ctx.strokeText(hm, W / 2 + ho[0], 26 + ho[1]); ctx.fillStyle = gl.z < 10 ? '#ff8a80' : '#fff'; ctx.fillText(hm, W / 2 + ho[0], 26 + ho[1]); } ctx.restore();
      }
      if (glide && !gl.landed && !photoOnRef.current && gl.airLift > 0.4 && (L.hideUi || !L.showInst)) {   // no instruments on screen: rising air is shown on the view itself, as chevrons climbing above the plane and the climb rate at the top
        const k = Math.min(1, gl.airLift / 3);
        ctx.save(); ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
        for (let i = 0; i < 3; i++) {
          const ph = (anim * 1.4 + i / 3) % 1, y = pp[1] - ps * 0.9 - ph * (34 + 18 * k), a = Math.sin(ph * Math.PI) * (0.5 + 0.5 * k);
          ctx.globalAlpha = a; ctx.strokeStyle = '#9cff8a'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(pp[0] - 10, y + 5); ctx.lineTo(pp[0], y - 5); ctx.lineTo(pp[0] + 10, y + 5); ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.font = `10px ${PXF}`;
        const lm = `+${gl.airLift.toFixed(1)} m/s`; ctx.strokeText(lm, W / 2, L.hideUi ? 48 : 26); ctx.fillStyle = '#9cff8a'; ctx.fillText(lm, W / 2, L.hideUi ? 48 : 26);
        ctx.restore();
      }

      ctx.restore();

      // the arrow to the nearest rising air: relative to the nose (up = straight ahead), with the distance; gone when no lift is near or the plane is in it
      if (liftHint.current) {
        let show = false;
        if (glide && L.hints && fadeK > 0 && !gl.landed) {
          liftAcc += dt;
          if (liftAcc > 0.15) { liftAcc = 0; liftBest = null; let bd = 1e9, fd = 1e9, fall: { x: number; y: number; r: number; d: number } | null = null; for (const th of thermalsIn(thermalEnv(), f.x - 90, f.y - 90, f.x + 90, f.y + 90, gl.t, 0)) { if (th.w < 0.5) continue; const d = Math.hypot(th.x - f.x, th.y - f.y); if (inCone(f, th.x, th.y) && d < bd) { bd = d; liftBest = { x: th.x, y: th.y, r: th.r, d }; } if (d < fd) { fd = d; fall = { x: th.x, y: th.y, r: th.r, d }; } } liftBest = liftBest ?? fall; }
          const b = liftBest;
          if (b) { const d = Math.hypot(b.x - f.x, b.y - f.y); if (d > b.r * 0.7) {
            show = true; const bearing = Math.atan2(-(b.y - f.y), b.x - f.x);
            liftArrow.current!.style.transform = `rotate(${(Math.atan2(Math.sin(f.course - bearing), Math.cos(f.course - bearing)) * 180) / Math.PI}deg)`; liftDist.current!.textContent = `${realDist(d)} m`;
          } }
        } else liftBest = null;
        liftHint.current.style.display = show ? 'flex' : 'none'; liftHint.current.style.opacity = String(fadeK);
      }
      if (liftMsg.current) {
        const up = glide && !gl.landed && gl.airLift > 0.4;
        if (up) liftMsg.current.textContent = `+${gl.airLift.toFixed(1)} m/s`;
        liftMsg.current.style.display = up ? 'block' : 'none';
      }
      if (hoopHint.current) {                                                            // the arrow to the nearest hoop still to fly (any flight mode)
        hoopAcc += dt;
        if (hoopAcc > 0.3) { hoopAcc = 0; hoopBest = null; let bd = 1e9, fd = 1e9, fall: { x: number; y: number; d: number } | null = null; for (const hp of moonHoops(s.world.seed, f.x - 150, f.y - 150, f.x + 150, f.y + 150)) { if (hoopsDone.has(hp.key)) continue; const d = Math.hypot(hp.x - f.x, hp.y - f.y); if (inCone(f, hp.x, hp.y) && d < bd) { bd = d; hoopBest = { x: hp.x, y: hp.y, d }; } if (d < fd) { fd = d; fall = { x: hp.x, y: hp.y, d }; } } hoopBest = hoopBest ?? fall; }
        if (glide && ladder.on && ladder.rung) hoopBest = { x: ladder.rung.x, y: ladder.rung.y, d: 0 };   // (the sky ladder's rung is the one to fly to)
        const R = route.current?.state === 'flying' ? route.current : null; if (glide && R) { const a = routeAim(R); hoopBest = { x: a.x, y: a.y, d: 0 }; }   // (on a thermal route the arrow shows the next lift, then the ring)
        if (routeHud.current && R) { const b = routeBest.current; routeHud.current.textContent = lapText(R.t * 1000) + (b ? ` / ${lapText(b.ms)}` : ''); }
        const hb = hoopBest, ladderOn = glide && (!!R || (ladder.on && !!ladder.rung)), ok = !!hb && !(glide && gl.landed) && (fadeK > 0 || ladderOn);
        if (ok) { const bearing = Math.atan2(-(hb!.y - f.y), hb!.x - f.x), d = Math.hypot(hb!.x - f.x, hb!.y - f.y); hoopArrow.current!.style.transform = `rotate(${(Math.atan2(Math.sin(f.course - bearing), Math.cos(f.course - bearing)) * 180) / Math.PI}deg)`; hoopDist.current!.textContent = `${realDist(d)} m`; }
        hoopHint.current.style.display = ok ? 'flex' : 'none'; hoopHint.current.style.opacity = String(ladderOn ? 1 : fadeK);
      }
      { const D = dog.current, on = !!D && D.phase !== 'over' && f.mode === 'glide' && !gl.landed;   // dogfight: the arrow to the other plane, the role, the tally and the lock
        if (dogHint.current) {
          if (on && D) { const a = D.ai, ay = -a.y, bearing = Math.atan2(-(ay - f.y), a.x - f.x), d = Math.hypot(a.x - f.x, ay - f.y); dogArrow.current!.style.transform = `rotate(${(Math.atan2(Math.sin(f.course - bearing), Math.cos(f.course - bearing)) * 180) / Math.PI}deg)`; dogDist.current!.textContent = `${realDist(d)} m`; }
          dogHint.current.style.display = on ? 'flex' : 'none';
        }
        if (dogHud.current) {
          if (on && D) { const tx = dogTxt.current, txt = `${D.role === 'chase' ? tx.chase : tx.flee}  ${D.tally.you}-${D.tally.ai}  ${Math.round(D.score)}${D.lock > 0 ? `  ${tx.lock} ${Math.min(100, Math.round(D.lock / (D.role === 'chase' ? 1 : 1.4) * 100))}%` : ''}`; if (dogHud.current.textContent !== txt) dogHud.current.textContent = txt; dogHud.current.dataset.role = D.role; }
          dogHud.current.style.display = on ? 'block' : 'none';
        }
      }
      // HUD numbers 4x a second, the minimap when we moved or the world changed (on a frame that built or uploaded no chunk, unless it has waited a second)
      hudAcc += dt; miniAcc += dt; saveAcc += dt;
      if (hudAcc >= 0.25) {
        hudAcc = 0;
        hudRef.current = { landed: glide && gl.landed, ms: workN ? Math.round((workMs / workN) * 10) / 10 : 0, hour: s.hour, temp: s.eco.temperature, weather: s.eco.weather?.kind ?? null, x: Math.round(canonInto(f.x, f.y, HUD_C).x), y: Math.round(HUD_C.y), layer: Math.round(layer * 10) / 10, clouds: s.eco.clouds.length, water: s.eco.waterTiles, fps, biome: s.world.biomeOf(Math.round(f.x), Math.round(f.y)).id };
        workMs = 0; workN = 0;
      }
      const highFast = glide && (gl.z + (gl.gnd ?? 0) > 2500 || Math.hypot(gl.vx, gl.vy) > 60);   // a rocket flight: the ground goes by too quickly for the little map to keep up
      if (mini.current && (highFast ? miniAcc > 1 : (miniAcc > 1 || built === 0 && (!useGL || !glr || glr.lastMade === 0)) && (miniDirty.current || miniAcc > 0.15 && Math.abs(Math.atan2(Math.sin(f.course - lastMiniH), Math.cos(f.course - lastMiniH))) > 0.12 || miniAcc > 0.4 && (Math.hypot(f.x - lastMini.x, f.y - lastMini.y) >= 4 || miniAcc > 2)))) {   // at most 2.5 times a second (once a second when fast and high)
         miniDirty.current = false; miniAcc = 0; lastMini = { x: f.x, y: f.y }; lastMiniH = f.course; {
          const span = 52 * L.miniScale, marks: MiniMark[] = [];   // the hoops (gold, green once flown) and, in the glider, the thermals (hot air, orange) that are on the little map
          if (route.current?.state === 'flying') {   // the thermal route: the lifts still ahead, the ring, and the best flight
            const R = route.current, g = routeBest.current ? ghostAt(routeBest.current.ghost, R.t) : null;
            R.route.lifts.forEach((l, i) => { if (i >= R.leg) marks.push({ x: l.x, y: l.y, kind: 'heat', r: l.r }); });
            marks.push({ ...R.route.target, kind: 'hoop' }); if (g) marks.push({ x: g.x, y: g.y, kind: 'ghost', r: 1 });
          } else if (L.miniHoops && fadeK > 0) for (const hp of moonHoops(s.world.seed, f.x - span, f.y - span, f.x + span, f.y + span)) marks.push({ x: hp.x, y: hp.y, kind: hoopsDone.has(hp.key) ? 'done' : 'hoop', r: hp.r });
          if (moonWorld) for (const r of relicsIn(s.world.seed, f.x - span, f.y - span, f.x + span, f.y + span)) if (!relicsFound.current.has(r.id)) marks.push({ x: r.x, y: r.y, kind: 'relic', r: 1 });   // (the moon's relics show on the map as small cyan marks)
          if (L.miniHoops && ladder.on && ladder.rung) marks.push({ x: ladder.rung.x, y: ladder.rung.y, kind: 'hoop', r: ladder.rung.r });
          if (glide && L.hints && L.miniHeat && fadeK > 0) for (const th of thermalsIn(thermalEnv(), f.x - span, f.y - span, f.x + span, f.y + span, gl.t, 0)) if (th.w > 0.3) marks.push({ x: th.x, y: th.y, kind: 'heat', r: th.r });
          const m0 = performance.now(); if (drawMinimap(mini.current, miniCache, s.world, s.explored, f, cx0, cx1, cy0, cy1, L.miniScale, marks, highFast)) miniDirty.current = true;   // (true: some chunks were left for the next draw)
          if (perf.on) { perf.f.mini = performance.now() - m0; perf.mini = Math.max(perf.mini, perf.f.mini); } }
        }
      mark('overlay');
      { const fl = f.mode === 'glide' && !gl.landed; if (fl !== flyHeld) { flyHeld = fl; holdSync(fl); if (!fl && saveAcc >= 10) saveAcc = 45; } }   // (in flight the cloud sync waits and the periodic save is put off: both come when the plane lands)
      if (saveAcc >= 45 && !flyHeld) { saveAcc = 0; const p0 = performance.now(); persist(); if (perf.on) { perf.persist = Math.max(perf.persist, performance.now() - p0); perf.f.persist = performance.now() - p0; } }
      if (perf.on) {
        perf.work = Math.max(perf.work, performance.now() - w0); perf.f.work = performance.now() - w0;
        if (now - perf.since > 2000) {   // the readout, a few short lines (worst values of the last 2 s)
          const hp = ((performance as any).memory?.usedJSHeapSize ?? 0) / 1048576; if (perfStat.heap - hp > 2) perfStat.gcN++; perfStat.heap = hp;
          {   // the readout: sections that fold, values coloured by how bad they are (perfpanel.ts); the same text goes to window.__perfTxt
            const fs = summarize(perf.gaps), pr = prof, nf = Math.max(1, pr?.frames ?? 1), gw = pr ? pr.gpuWin : [], gpuAvg = gw.length ? gw.reduce((a, b) => a + b, 0) / gw.length : NaN, gpuMax = gw.length ? Math.max(...gw) : NaN;
            const tris = pr ? pr.win.tris / nf : NaN, draws = pr ? pr.win.draws / nf : NaN, upKB = pr ? pr.win.upBytes / 1024 / nf : NaN, phs = Object.entries(perf.ph).map(([k, x]) => [k, x / Math.max(1, perf.n)] as const).sort((a, b) => b[1] - a[1]);
            const eco = Object.entries(s.eco.stepMs).sort((a, b) => b[1].max - a[1].max).slice(0, 4).filter(([, x]) => x.max >= 0.5);
            const ring = (() => {   // the ring of chunks round the plane (5 chunks): how many exist, how many are on the GPU, and the nearest that is missing (tiles), so a patch of missing ground can be told apart: never built, built but not uploaded, or not drawn
              const pcx = chunkOf(f.x), pcy = chunkOf(f.y); let tot = 0, built = 0, gpu = 0, near = Infinity, nearGpu = Infinity;
              for (let cy = pcy - 5; cy <= pcy + 5; cy++) for (let cx = pcx - 5; cx <= pcx + 5; cx++) {
                const d = Math.hypot((cx + 0.5) * CHUNK - f.x, (cy + 0.5) * CHUNK - f.y); tot++;
                if (chunks.current.has(tileKey(cx, cy))) built++; else near = Math.min(near, d);
                if (glr?.has(tileKey(cx, cy))) gpu++; else nearGpu = Math.min(nearGpu, d);
              }
              return { tot, built, gpu, near, nearGpu };
            })();
            const gi = glr?.groundInfo, num = (x: number) => (isFinite(x) ? x.toFixed(0) : '-'), instMs = (window as unknown as { __instMs?: number }).__instMs ?? 0, hCalls = s.world.field ? Math.round((s.world.field.calls - perfStat.hc) / Math.max(1, perf.n)) : 0;
            const latAvg = cw && cw.latN ? cw.latSum / cw.latN : 0;
            const secs: Section[] = [
              { id: 'frame', title: 'Frame', open: true, head: [v(fs.p50, tone(fs.p50, 20, 33), 0), 'ms p50  ', v(fs.p99, tone(fs.p99, 40, 100), 0), 'ms p99  ', v(fs.avgFps, tone(fs.avgFps, 50, 25, true), 0), 'fps'], rows: [
                ['p50 ', v(fs.p50, tone(fs.p50, 20, 33), 1), '  p95 ', v(fs.p95, tone(fs.p95, 33, 66), 1), '  p99 ', v(fs.p99, tone(fs.p99, 40, 100), 1), '  max ', v(fs.max, tone(fs.max, 50, 150))],
                [v(fs.avgFps, tone(fs.avgFps, 50, 25, true)), ' fps   1% low ', v(fs.low1Fps, tone(fs.low1Fps, 30, 15, true))],
                ['worst gap ', v(perf.gap, tone(perf.gap, 33, 100)), '  work ', v(perf.work, tone(perf.work, 16, 50)), '  gpu wait ', v(perf.gpu, tone(perf.gpu, 16, 40)), ' ms'],
                ['canvas ', glr ? v(`${glr.gl.drawingBufferWidth}x${glr.gl.drawingBufferHeight}`) : v('-', 'dim'), '  scale ', v(glScale, glScale < 0.5 ? 'warn' : 'n', 2), '  auto ', v(autoK, autoK < 0.6 ? 'warn' : 'n', 2), '/', v(autoDraw, autoDraw < 0.9 ? 'warn' : 'n', 2)],
              ] },
              { id: 'gpu', title: 'GPU', open: true, head: [v(tris / 1000, tone(tris / 1000, 200, 600), 0), 'k tris  ', isNaN(gpuAvg) ? v('gpu n/a', 'dim') : [`${gpuAvg.toFixed(1)}ms gpu`, tone(gpuAvg, 8, 16)]], rows: [
                ['draws ', v(draws, tone(draws, 100, 200)), '  tris ', v(tris / 1000, tone(tris / 1000, 200, 600)), 'k (ground ', v(pr ? perf.grDraws / nf : NaN), ' / ', v(pr ? perf.grTris / 1000 / nf : NaN), 'k)  passes ', v(pr ? pr.win.passes / nf : NaN)],
                ['upload ', v(upKB, tone(upKB, 512, 1536)), 'KB/frame  max ', v(pr ? pr.maxUp / 1024 : NaN, tone(pr ? pr.maxUp / 1024 : NaN, 1024, 2048)), 'KB'],
                !pr ? [v('no counters', 'dim')] : !pr.timerSupported ? ['gpu timer ', v('n/a (browser)', 'dim')] : isNaN(gpuAvg) ? ['gpu timer ', v('no result yet', 'dim')] : ['gpu ', v(gpuAvg, tone(gpuAvg, 8, 16), 1), 'ms avg  max ', v(gpuMax, tone(gpuMax, 16, 33)), (pr.disjoint ? ` (${pr.disjoint} disjoint)` : '')],
                ['far culling: faces ', v(glr?.facesCulled ?? 0), ' (x2 passes)  tiles ', v(glr?.tilesDrawn ?? 0), ' drawn / ', v(glr?.tilesCulled ?? 0), ' culled'],
                ['near chunks: ', v(glr?.nearDrawn ?? 0), ' drawn / ', v(glr?.nearCulled ?? 0), ' culled'],
                ...(DBG_FLAGS.some(f => dbgOn(f)) ? [['debug switches ON: ', v(DBG_FLAGS.filter(f => dbgOn(f)).join(' '), 'bad'), '  (World menu > Debug; nolod and the *cull ones draw everything)'] as const] : []),
                ...(glr ? [[v(glr.gpuInfo, 'dim')] as const] : []),
              ] },
              { id: 'cpu', title: 'CPU (ms per frame)', open: true, head: [phs[0] ? v(`${phs[0][0]} ${phs[0][1].toFixed(1)}`, tone(phs[0][1], 4, 10)) : v('-', 'dim'), ...(eco.length ? ['  eco peak ', v(eco[0][1].max, tone(eco[0][1].max, 10, 50)), 'ms'] : [])], rows: [
                ...phs.slice(0, 12).reduce<Part[][]>((rows, [k, x], i) => { if (i % 3 === 0) rows.push([]); rows[rows.length - 1].push(`${k} `, v(x, x < 0.5 ? 'dim' : tone(x, 4, 10), 1), '   '); return rows; }, []),
              ] },
              { id: 'eco', title: 'Ecosystem worst (ms)', head: eco[0] ? [`${eco[0][0]} `, v(eco[0][1].max, tone(eco[0][1].max, 10, 50))] : [v('quiet', 'dim')], rows: eco.length ? eco.map(([k, x]) => [`${k} `, v(x.max, tone(x.max, 10, 50)), '   sum ', v(x.sum, tone(x.sum, 20, 80))] as Row) : [[v('nothing over 0.5 ms', 'dim')]] },
              { id: 'stream', title: 'Streaming', head: [`ring `, v(ring.built, tone(ring.built / ring.tot, 0.9, 0.5, true) , 0), `/${ring.tot}  worker `, cw ? v(latAvg, tone(latAvg, 60, 200)) : v('off', 'dim'), 'ms'], rows: [
                ['chunks: ', v(perf.build, tone(perf.build, 6, 20)), 'ms/', v(perf.builtN), ' built  ground ', v(perf.ground, tone(perf.ground, 6, 20)), '  uploads ', v(glr?.madeMs ?? 0, tone(glr?.madeMs ?? 0, 4, 12)), 'ms/', v(glr?.madeN ?? 0), '  save ', v(perf.persist, tone(perf.persist, 10, 40)), '  minimap ', v(perf.mini, tone(perf.mini, 4, 12), 1)],
                ['ring: ', v(ring.built, tone(ring.built / ring.tot, 0.9, 0.5, true)), '/', v(ring.tot), ' built (first missing ', v(num(ring.near)), '), ', v(ring.gpu, tone(ring.gpu / ring.tot, 0.9, 0.5, true)), '/', v(ring.tot), ' on GPU (first missing ', v(num(ring.nearGpu)), ')'],
                ...(gi ? [['undrawn ', v(num(gi.undrawn)), '  cover ', v(num(gi.cover)), '  smooth ', v(num(gi.coverSm))] as Row] : []),
                ['far ', far ? (far.active ? v(`${far.builtN} built, last ${far.lastMs.toFixed(0)}ms, lat ${far.lastLat.toFixed(0)}ms`, far.lastLat > 600 ? 'warn' : 'n') : v('failed (' + far.failure + ')', 'bad')) : v('off', 'dim'), '   detail radius ', glr ? v(`${perf.holeMin < 1e8 ? perf.holeMin.toFixed(0) : '-'}/${glr.holeInfo.near.toFixed(0)}`) : v('-', 'dim')],
                ['worker ', cw ? (cw.state === 'failed' ? v('failed (' + cw.failure + ')', 'bad') : v(`${cw.state}, ${cw.builtN} built, last ${cw.lastMs.toFixed(0)}ms`)) : v('off', 'dim'), ...(cw ? ['   queued ', v(cw.busy, tone(cw.busy, 4, 12)), '  latency ', v(latAvg, tone(latAvg, 60, 200)), '/', v(cw.latMax, tone(cw.latMax, 150, 500)), 'ms  stale ', v(cw.staleN, cw.staleN ? 'warn' : 'n')] : [])],
              ] },
              { id: 'mem', title: 'Memory and main thread', head: [v(hp, tone(hp, 150, 400), 0), 'MB heap  ', v(perfStat.lt, perfStat.lt ? 'warn' : 'n'), ' long tasks'], rows: [
                ['chunks held ', v(chunks.current.size), ' (~', v(chunks.current.size / 4), 'MB)  gl tex ', v(glr?.texCount ?? 0), ' (~', v((glr?.texCount ?? 0) * 0.35), 'MB)'],
                ['heap ', v(hp, tone(hp, 150, 400)), 'MB  gc ', v(perfStat.gcN, perfStat.gcN > 2 ? 'warn' : 'n'), '  long tasks ', v(perfStat.lt, perfStat.lt ? 'warn' : 'n'), '/', v(perfStat.ltMax, tone(perfStat.ltMax, 50, 150)), 'ms'],
                ['react ', v(perfStat.r, tone(perfStat.r, 2, 6)), '/', v(perfStat.rMax, tone(perfStat.rMax, 8, 20)), 'ms  instrument ', v(instMs, tone(instMs, 2, 6), 1), 'ms  heightAt ', v(hCalls, tone(hCalls, 1000, 3000)), '/frame'],
                ...(perfStat.why ? [['why ', v(perfStat.why, 'warn')] as Row] : []),
              ] },
            ];
            perf.sections = secs;
            perf.txt = toText(secs);
          }
          {   // one machine-readable row per 2 s window, for benchmark scripts: window.__perfLog (last 900 = 30 min)
            const fs = summarize(perf.gaps), pr = prof, nf = Math.max(1, pr?.frames ?? 1), gw = pr?.gpuWin ?? [];
            perf.log.push({ t: +(now / 1000).toFixed(1), frame: fs, draws: pr ? pr.win.draws / nf : null, tris: pr ? pr.win.tris / nf : null, groundTris: pr ? perf.grTris / nf : null, passes: pr ? pr.win.passes / nf : null, upKB: pr ? pr.win.upBytes / 1024 / nf : null, upMaxKB: pr ? pr.maxUp / 1024 : null,
              gpuMs: gw.length ? gw.reduce((a, b) => a + b, 0) / gw.length : null, gpuMaxMs: gw.length ? Math.max(...gw) : null, w: glr?.gl.drawingBufferWidth ?? 0, h: glr?.gl.drawingBufferHeight ?? 0, glScale, heapMB: hp, texCount: glr?.texCount ?? 0, chunksHeld: chunks.current.size,
              workerLatMs: cw && cw.latN ? cw.latSum / cw.latN : null, workerLatMax: cw?.latMax ?? null, staleResults: cw?.staleN ?? 0, farLatMs: far?.lastLat ?? null });
            if (perf.log.length > 900) perf.log.shift();
            (window as unknown as { __perfLog?: object[] }).__perfLog = perf.log;
            perf.gaps.length = 0; perf.grDraws = perf.grTris = 0; prof?.resetWindow(); if (cw) cw.latSum = cw.latN = cw.latMax = cw.staleN = 0;
          }
          (window as unknown as { __instMs?: number }).__instMs = 0;
          for (const k of Object.keys(s.eco.stepMs)) delete s.eco.stepMs[k];
          perfStat.hc = s.world.field?.calls ?? 0; perfStat.why = ''; perfStat.r = perfStat.rMax = perfStat.lt = perfStat.ltMax = perfStat.gcN = 0; perf.ph = {}; perf.n = 0; perf.since = now;
          perf.gap = perf.work = perf.build = perf.persist = perf.ground = perf.gpu = perf.mini = 0; perf.holeMin = Infinity; perf.builtN = 0; if (glr) { glr.madeMs = 0; glr.madeN = 0; glr.oneMs = 0; }
        }
        (window as unknown as { __perfTxt?: string }).__perfTxt = perf.txt;
        if (!test && (!perf.panel || perf.panelAt !== perf.sections || perf.hitches[0] !== perf.hitchTop)) { (perf.panel ??= new PerfPanel(PXF)).update(perf.sections, perf.hitches); perf.panelAt = perf.sections; perf.hitchTop = perf.hitches[0]; }   // (only when a window has ended or a hitch was added: the panel is DOM, not redrawn every frame)
      }
      workMs += performance.now() - w0; workN++;
      drawGlobe();
      if (photoReq.current) {   // a photo: every canvas of the view, the 2:3 frame of it, drawn small (64 px on the short side) to keep and drawn at the screen's full resolution to look at
        photoReq.current = false; photoBoost.current = false;
        try {
          const rr = root.current!.getBoundingClientRect(), pr = photoRect(rr.width, rr.height), [pw, ph] = photoSize(rr.width, rr.height), els = [glCv, canvas.current, globeCv.current].filter((el): el is HTMLCanvasElement => !!el && el.style.display !== 'none' && el.getBoundingClientRect().width > 0);
          const draw = (out: HTMLCanvasElement, c: { x: number; y: number; w: number; h: number }) => {
            const c2 = out.getContext('2d')!; c2.imageSmoothingEnabled = true; c2.imageSmoothingQuality = 'high'; c2.fillStyle = '#000'; c2.fillRect(0, 0, out.width, out.height);
            for (const el of els) { const b = el.getBoundingClientRect(), kx = el.width / b.width, ky = el.height / b.height; c2.drawImage(el, (rr.left + c.x - b.left) * kx, (rr.top + c.y - b.top) * ky, c.w * kx, c.h * ky, 0, 0, out.width, out.height); }
          };
          const small = document.createElement('canvas'); small.width = pw; small.height = ph; draw(small, pr);
          const url = small.toDataURL('image/png');
          try { const g = JSON.parse(localStorage.getItem('scrypture:photos') ?? '[]') as { t: number; url: string }[]; g.unshift({ t: Date.now(), url }); localStorage.setItem('scrypture:photos', JSON.stringify(g.slice(0, 12))); } catch { /* no storage */ }
          if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) { const a = document.createElement('a'), d = new Date(), z = (n: number) => String(n).padStart(2, '0'); a.href = url; a.download = `paperplane-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`; a.click(); }
          const kMax = Math.max(1, ...els.map(el => el.width / el.getBoundingClientRect().width)), cap = Math.min(1, 4096 / (Math.max(rr.width, rr.height) * kMax)), big = document.createElement('canvas'); big.width = Math.round(rr.width * kMax * cap); big.height = Math.round(rr.height * kMax * cap); draw(big, { x: 0, y: 0, w: rr.width, h: rr.height });   // (the picture to look at is the whole screen: no strips)
          big.toBlob(blob => photoDone.current(url, blob ? URL.createObjectURL(blob) : undefined), 'image/png');
        } catch { photoDone.current(''); }
      }
    };

    let savedExplored = -1;   // (the explored list is big: it is only written, and so only synced to the cloud, when it grew)
    const persist = () => {
      const f = s.flight;
      const plane = savedPlane(f.x, f.y, f.heading, f.pitch, s.glider.landed);
      const grew = s.explored.size !== savedExplored; savedExplored = s.explored.size; actions.saveWorld(id, { boosts: s.glider.boostCharges, changes: encodeChanges(s.world.changes, plane), hour: s.hour, ...(s.world.size ? { days: s.days } : {}), wind: { ...s.eco.wind }, plane,  ...(grew ? { explored: [...s.explored].slice(-20000) } : {}), beavers: s.beavers.toSaved(), berries: s.berries.toSaved() });
    };
    raf = requestAnimationFrame(frame);
    const onHide = () => persist();
    addEventListener('pagehide', onHide);
    const eng = createAudioEngine(); audio.current = eng;   // the browser only lets sound start after a key or a touch
    const activeWorld = () => location.hash === `#/games/paperplane/play/${id}`;
    const unlock = () => { if (activeWorld()) eng?.unlock(); };
    const blip = (e: Event) => { if (activeWorld() && live.current.volume && e.target instanceof Element && e.target.closest('button')) playEffect('tap', .5, 'ui'); };   // every button in the world screen clicks
    unlock();   // a world may open after a previous gesture, including on a gamepad
    addEventListener('hashchange', unlock); addEventListener('keydown', unlock); addEventListener('pointerdown', unlock); addEventListener('click', blip);
    return () => { holdSync(false); removeEventListener('hashchange', unlock); removeEventListener('keydown', unlock); removeEventListener('pointerdown', unlock); removeEventListener('click', blip); eng?.dispose(); planeSky?.sky.dispose(); planeSky = null; prof?.dispose(); perf.panel?.dispose(); test?.dispose(); audio.current = null; cancelAnimationFrame(raf); cw?.terminate(); far?.terminate(); s.world.record(null); ro.disconnect(); removeEventListener('resize', fit); removeEventListener('pagehide', onHide); persist(); };
  }, [ready, id]);

  // joystick
  const joy = useRef<HTMLDivElement>(null);
  const joyActive = useRef(false);
  const moveStick = (e: RPointerEvent) => {
    const r = joy.current!.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - r.left - R) / (R * 0.8), dy = (e.clientY - r.top - R) / (R * 0.8);
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    stick.current = { dx, dy }; setKnob({ x: dx, y: dy });
  };
  const windActive = useRef(false);
  const lastWindTap = useRef(0);
  const windDial = useRef<HTMLDivElement>(null);
  /** Dragging the dial: the angle is the wind direction, the distance from the centre is its strength (0..10). */
  const setWindFromPointer = (e: RPointerEvent) => {
    const r = windDial.current!.getBoundingClientRect(), R = r.width / 2;
    const dx = e.clientX - r.left - R, dy = e.clientY - r.top - R, m = Math.hypot(dx, dy) / R;
    const strength = m > 1.05 ? 10 : Math.min(9, Math.round(Math.min(m, 1) * 18) / 2);   // 10 only by sliding out past the rim
    setWindAuto(false); setWind(() => ({ ...windLive.current, enabled: strength > 0, strength, dir: strength > 0 ? Math.atan2(-dy, dx) : windLive.current.dir }));
  };
  const releaseStick = () => { joyActive.current = false; stick.current = { dx: 0, dy: 0 }; setKnob({ x: 0, y: 0 }); };

  const layer = currentLayer({ ...sim.current!.flight, mode, pitch });
  const MODES: [FlightMode, Key][] = [['glide', 'worldGlide'], ['manual', 'worldManual'], ['off', 'worldOff']];
  const compass = (deg: number) => ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  const wNow = windLive.current;   // (the natural wind has moved it on since the last render)
  const windLetter = WIND_LETTERS[Math.round((((wNow.dir * 180 / Math.PI) % 360 + 360) % 360) / 45) % 8];
  const windHue = wNow.enabled ? Math.round(200 - wNow.strength * 22) : 210;   // calm blue -> green -> yellow -> orange -> pink at full strength
  const windDeg = Math.round(((wNow.dir * 180 / Math.PI) % 360 + 360) % 360);

  /** The Lightning button: a bolt comes down a few tiles ahead of the plane, on the best fuel it can find there (a tree if there is one), from the nearest cloud. */
  const ecoOf = useRef(() => sim.current?.eco ?? null).current;   // (stable, so the stats window does not restart its reader on every render)
  const strikeNow = () => {
    const s = sim.current; if (!s || moonWorld) return;
    const f = s.flight, hx = Math.cos(f.heading), hy = -Math.sin(f.heading);
    let bx = Math.floor(f.x + hx * 6), by = Math.floor(f.y + hy * 6), bv = -1;
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(f.x + hx * 7 + (Math.random() - 0.5) * 10), y = Math.floor(f.y + hy * 7 + (Math.random() - 0.5) * 10), v = flammability(s.world.stateAt(x, y)) + Math.random() * 0.1;
      if (v > bv) { bv = v; bx = x; by = y; }
    }
    let from: (typeof s.eco.clouds)[number] | undefined, bd = 15;
    for (const c of s.eco.clouds) { const d = Math.hypot(c.x - bx, c.y - by); if (d < bd) { bd = d; from = c; } }
    s.eco.strike(bx + 0.5, by + 0.5, from, true);
  };

  const perfWhy = useRef<Record<string, unknown>>({});   // (?perf: which state made this screen render again)
  useEffect(() => {
    if (!/perf/.test(location.href)) return;
    const now: Record<string, unknown> = { scores, coins, act, pickToast, up, mode, trimPitch, trimRoll, trimYaw, pitch, wind, onFoot, fullUi, burnPop, runResult, paused, camMode, hideUi, instSize, shopOpen, miniScale, aero, armed, bigScale, camDist, debugLift, debugLiftV, decoClouds, birds, decoDensity, dogOn, dogShot, drawDist, failed, fpsCap, freeStall, full, hints, invertPitch, kbOpen, mapUiSize, miniHeat, miniHoops, miniSize, mouseFly, muted, orbitPop, panelOpen, pats, planeSizeI, ready, resAuto, resScale, secs, shaders, showArrows, showEco, showFps, showInfo, showInst, showMini, showRivers, speed, throttle, tilt, walkDist, watersOpen, windAuto };   // (every state of this screen: the readout's `why` names whichever changed)
    const ch = Object.keys(now).filter(k => perfWhy.current[k] !== undefined && perfWhy.current[k] !== now[k]);
    perfWhy.current = now; if (ch.length) perfStat.why = [...new Set([...perfStat.why.split(','), ...ch])].filter(Boolean).join(',');
  });
  return (
    <div ref={root} onDragStart={e => e.preventDefault()} className={`screen world ${panelOpen ? 'open' : ''} ${hideUi || lookUi ? 'hideui' : ''} ${lookUi ? 'lookui' : ''} ${photo ? 'photomode' : ''}`} data-arrows={showArrows ? 'on' : 'off'} style={{ '--sheet-img': `url(${SHEET_URL})`, '--mz': miniSize } as CSSProperties}>
      <div ref={stage} className="world-stage">
        <canvas ref={glCanvas} className="world-gl" aria-hidden="true" style={{ display: 'none' }} />
        <canvas ref={canvas} role="img" aria-label={t('world')} />
        <canvas ref={globeCv} className="world-globe" aria-hidden="true" style={{ display: 'none', pointerEvents: 'none' }} />
        {(['L', 'R'] as const).map(side => (
          <div key={side} ref={el2 => { acroEl.current[side] = el2; }} className="acro-stick" style={{ display: 'none' }} aria-hidden="true">
            <img className="world-joybase" src={rawUrl('joystick_base')} alt="" draggable={false} />
            <img className="world-knob" src={rawUrl('joystick_knob')} alt="" draggable={false} />
          </div>
        ))}
        {!ready && <div className="world-msg">{failed ? t('worldLoadFail') : '...'}</div>}
        <div ref={loadEl} className="world-loading" role="status" aria-live="polite">
          <PixelFrame theme="green_ornate" scale={1} className="world-loading-box">
            <div className="world-loading-title">{t('worldLoadingGround')}</div>
            <div className="world-loading-bar"><i ref={loadBar} /></div>
            <div className="muted small">{t('worldLoadingHint')}</div>
            <div ref={loadPct} className="world-loading-pct">0%</div>
          </PixelFrame>
        </div>
      </div>

      {(act.beaver || act.bush || act.dam.stick || act.dam.stone || act.dam.brk) && (
        <ActPanel act={act} sticks={stickRef.current} stones={stoneRef.current} berries={berryRef.current} primary={primaryAct(act)} onGive={giveToDam} onBreak={breakDam} onPick={pickBush} onFeed={feedBeaver} t={t} />
      )}
      {mode === 'glide' && !onFoot && <OrbitReadout inst={inst} t={t} hud={camMode === 'fpv' && !hideUi} node={() => { const n = nodeRef.current; if (!n) return null; const sr = sasRef.current, b = burnSeconds(nodeDv(n)); return { t: n.t - b / 2, dv: nodeDv(n), armed: sr.mode === 'node' && sr.node === n, burning: sr.mode === 'node' && sr.burning }; }} onWarp={dir => { warpRef.current = nextWarp(warpRef.current, dir); }} />}   {/* (in the FPV camera the numbers are on its head-up display: only the reentry glow stays) */}
      {mode === 'glide' && !onFoot && !!sim.current?.world.size && <AltitudeBar alt={() => inst.current.altitude} show={() => !inst.current.landed && inst.current.altitude > 40} t={t} />}   {/* (the air's height, with the plane on it) */}
      {mode === 'glide' && !onFoot && !!sim.current?.world.size && <AscentGuide covered={planner || overview} read={() => { const sr = sasRef.current, i2 = inst.current; return { on: sr.mode === 'auto', phase: sr.auto.phase, landed: !!i2.landed, alt: i2.altitude, apo: i2.apo, peri: i2.peri, fuel: i2.fuel, goal: sr.auto.target?.apo ?? 0, warp: warpRef.current }; }} t={t} />}
      {editLay && mode === 'glide' && <LayoutEditor root={root} layout={layout} setLayout={setLayout} onClose={endEdit} ctx={layCtx} hideUi={hideUi} onHideUi={() => setHideUi(v => !v)} t={t} />}
      <PhotoCam state={photo} onSnap={photoSnap} progress={() => photoProg.current} onCancel={photoCancel} onAim={photoAimBy} marks={() => ({ ...photoMarks.current, note: photoNote.current })} onTime={photoTime} canTime={!moonWorld && !!sim.current?.world.size} onShow={() => setPhoto(p => (p && p.phase === 'developing' ? { phase: 'show', url: p.url, big: p.big } : p))} onClose={() => (photoPrep.current ? photoAbort() : photoEnd())} t={t} />
      {mode === 'glide' && !onFoot && (up.rocket > 0 || skyOn) && !lookFly && <RocketButton label={t('worldRocket')} hold={holdRocket} fuel={rocketFuelNow} autoLabel={t('worldAuto')} auto={autoOn} onAuto={() => toggleAutoRef.current()} />}   {/* (the free view has it in its right-hand corner group, over the joystick) */}
      {orbitPop && <OrbitPopup key={orbitPop.key} pop={orbitPop} t={t} onDone={() => setOrbitPop(p => (p && p.key === orbitPop.key ? null : p))} />}
      {pickToast && <PickToast key={pickToast.at} item={pickToast.item} from={pickToast.from} to={pickToast.to} onDone={() => setPickToast(p => (p && p.at === pickToast.at ? null : p))} />}

      {/* the FPV camera's head-up display: laid over the view from the plane's nose */}
      {mode === 'glide' && !onFoot && camMode === 'fpv' && !hideUi && <FpvHud data={inst} label={t('worldCamFpv')} />}

      {/* the eye: hides every control, label and instrument so only the view is left; tap again to bring them back */}
      <div className="wui wui-hide"><PixelFrame as="button" theme="bronze" scale={1} className="wui-btn" aria-pressed={hideUi} aria-label={t('worldHideUi')} title={t('worldHideUi')} onClick={() => (lookUi ? setFullUi(true) : onFoot && fullUi ? setFullUi(false) : setHideUi(v => !v))}><Icon name="symbol_eye" size={24} alt="" /></PixelFrame>
        {mode === 'glide' && !onFoot && (up.rocket > 0 || skyOn) && !!sim.current?.world.size && <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn" data-lay="sky" aria-pressed={overview} aria-label={t('sysTip')} title={t('sysTip')} onClick={() => togglePanel('overview')}><span>{t('sysBtn')}</span></PixelFrame>}
        {mode === 'glide' && !onFoot && (up.rocket > 0 || skyOn) && <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn" data-lay="node" aria-pressed={planner} aria-label={t('nodeTip')} title={`${t('nodeTip')}`} onClick={() => togglePanel('planner')}><span>{t('nodeBtn')}</span></PixelFrame>}
        {mode === 'glide' && !onFoot && !!sim.current?.world.size && <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn" data-lay="lock" aria-pressed={lockBody !== 'off'} aria-label={t('worldLockTip')} title={`${t('worldLockTip')} (L)`} onClick={cycleLock}><span>{t(lockBody === 'off' ? 'worldLockOff' : lockBody === 'sun' ? 'worldLockSun' : 'worldLockMoon')}</span></PixelFrame>}
        {mode === 'glide' && !onFoot && <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn" data-lay="chase" aria-pressed={camMode !== 'chase'} aria-label={t('worldCamTip')} title={t('worldCamTip')} onClick={cycleCam}><span>{t(camMode === 'chase' ? 'worldCamChase' : camMode === 'free' ? 'worldCamFree' : camMode === 'duel' ? 'worldCamDuel' : camMode === 'fpv' ? 'worldCamFpv' : 'worldCamFlyby')}</span></PixelFrame>}
        {mode === 'glide' && !onFoot && !editLay && <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn wui-presetbtn" aria-label={`${t('layQuick')}: ${t(PRESET_KEY[layout.active])}`} title={`${t('layQuick')}: ${t(PRESET_KEY[layout.active])}`} onClick={() => setLayout(l => setActive(l, nextPreset(l.active)))}><span>{t(PRESET_KEY[layout.active]).slice(0, 3).toUpperCase()}</span></PixelFrame>}
        {mode === 'glide' && <PhotoBtn can={() => { const g = sim.current?.glider; return editLay || (!!g && (g.landed || spaceRef.current !== null)); }} label={t('photoBtn')} tip={t('photoTip')} onClick={startPhoto} />}   {/* (photos are for the ground and for space: landed, in orbit or above the air) */}
        <div className="wui-camsl">
          {camMode !== 'fpv' && <PolledSlider cls="wui-zoom" color="red" label={t('worldCamZoom')} read={zoomNow} write={setZoomTo} />}
          {mode === 'glide' && !onFoot && camMode !== 'flyby' && camMode !== 'fpv' && <PolledSlider cls="wui-zoom wui-tiltsl" color="green" label={t('worldTilt')} read={tiltPosNow} write={setTiltTo} />}
        </div></div>

      {/* top left: close */}
      <div className={`wui wui-tl ${lookUi ? 'wui-keep' : ''}`}>
        <div className="wui-row">
          <PixelButton size="compact" scale={1} variant="red" className="wui-exit" aria-label={t('worldClose')} onClick={() => navigate(worldExitPath())}><Icon name={lookUi ? 'home' : 'symbol_cross'} size={24} alt="" /></PixelButton>   {/* (on foot it is the home button, the one thing kept of the top left) */}
        </div>
      </div>

      {/* under the close button: the settings menu and the zoom */}
      {mode === 'glide' && <div ref={heightEl} className="wui wui-keep wui-height" aria-hidden="true"><span>{t('lay_height')}</span></div>}
      {mode === 'glide' && <div ref={scoreEl} className="wui wui-score" aria-hidden="true"><span>{t('lay_score')}</span></div>}
      {mode === 'glide' && <div ref={bestEl} className="wui wui-best" aria-hidden="true"><span>{t('lay_best')}</span></div>}
      <div className="wui wui-tl2">
        <div className="wui-row">
          <PixelFrame as="button" theme="bronze" scale={1} className="wui-round" aria-label={t('worldControls')} aria-pressed={panelOpen} onClick={() => setPanelOpen(o => !o)}><span /><span /><span /></PixelFrame>
        </div>
      </div>

      {/* top right: minimap in a wooden frame, temperature, menu */}
      <div className="wui wui-tr" style={{ transform: `scale(${mapUiSize / 100})`, transformOrigin: 'top right' }}>
        <PixelFrame theme="wood_steel" scale={1} className="wui-mapframe" style={{ '--mz': miniSize } as CSSProperties}>
          {showMini && <div className="wui-mapbox">
            <canvas ref={mini} className="world-mini" width={100} height={100} aria-label={t('worldMap')} role="img"
              onPointerUp={e => { const n = e.timeStamp; if (n - lastTap.current < 320) { lastTap.current = 0; setMiniSize(v => (v >= 3 ? 2 : 3)); } else lastTap.current = n; }} />
            <div className="wui-minizoom">
              <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-mini" aria-label={t('worldMapZoomIn')} onClick={() => setMiniScale(v => Math.max(1, v / 2))}><Icon name="symbol_plus" size={16} alt="" /></PixelFrame>
              <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-mini" aria-label={t('worldMapZoomOut')} onClick={() => { if (miniScale >= BIG_MAP_SCALE / 2) setBigScale(BIG_MAP_SCALE); else setMiniScale(v => v * 2); }}><Icon name="symbol_minus" size={16} alt="" /></PixelFrame>
            </div>
          </div>}
            <PixelFrame as={initial.kind === 'lakedistrict' ? 'button' : undefined} theme="green_ornate" scale={1} className="wui-banner wui-mapbanner" onClick={initial.kind === 'lakedistrict' ? () => setWatersOpen(v => !v) : undefined}><span className="wui-ellip"><HudText hud={hudRef} pick={h => initial.kind === 'lakedistrict' ? placeText(h.x, h.y, t).toUpperCase() : t(`worldBiome_${h.biome || 'grassland'}` as Key).toUpperCase()} /></span></PixelFrame>
            {watersOpen && initial.kind === 'lakedistrict' && root.current && createPortal(<WatersList hud={hudRef} t={t} onClose={() => setWatersOpen(false)} />, root.current)}
            {!moonWorld && <div ref={windDial} className="wui-dial" role="slider" aria-label={t('worldWind')} aria-valuemin={0} aria-valuemax={10} aria-valuenow={wNow.strength} aria-valuetext={`${windLetter} ${wNow.strength}`}
              style={{ '--dir': `${-wNow.dir}rad`, '--h': windHue, '--base': `url(${rawUrl('joystick_base')})` } as CSSProperties} data-on={wNow.enabled && wNow.strength > 0}
              onPointerDown={e => {
                if (e.timeStamp - lastWindTap.current < 320) { lastWindTap.current = 0; windActive.current = false; setWindAuto(false); setWind(() => ({ ...windLive.current, enabled: false, strength: 0 })); return; }   // double tap: no wind
                lastWindTap.current = e.timeStamp; windActive.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setWindFromPointer(e);
              }}
              onPointerMove={e => { if (windActive.current) setWindFromPointer(e); }} onPointerUp={() => { windActive.current = false; }} onPointerCancel={() => { windActive.current = false; }}>
              <i className="wui-dialleaf" />
              <span className="wui-dialdisc"><b ref={windTxt}>{windLetter}</b><em ref={windNum}>{wNow.enabled ? wNow.strength : 0}</em></span>
            </div>}
          <PixelFrame theme="bronze" scale={1} className="wui-temp"><span className="wui-temptxt"><span><HudText hud={hudRef} pick={h => clockText(h.hour)} /></span>{!moonWorld && <span><HudText hud={hudRef} pick={h => `${Math.round(h.temp)}°`} /></span>}</span></PixelFrame>
        </PixelFrame>
      </div>

      {/* bottom left: the menu, the fps box */}
      <div className="wui wui-bl">
        <div className="wui-row">
        {showFps && !(lookFly && mode === 'glide' && !onFoot) && <PixelFrame theme="green_ornate" scale={1} className="wui-count" aria-label={t('worldFps')}><HudText hud={hudRef} pick={h => String(h.fps)} /></PixelFrame>}   {/* (the free view's left joystick covers this corner: there it heads the left-hand group) */}
        </div>
      </div>

      {mode === 'glide' && !onFoot && !hideUi && kbOpen && <PatternKeyboard onPress={id => pressKeyRef.current(id)} onStop={kbStop} onClose={() => setKbOpen(false)} run={kbProgress} instScale={instSize / 100} hotkeys={keyHotkeys} focus={kbFocusId} pos0={kbPos} onMoved={setKbPos} title={t('worldKeysTitle')} hint={t('worldKeysHint')} stopLabel={t('worldKeysStop')} closeLabel={t('worldKeysClose')} />}

      {/* bottom middle: flight mode and the joystick */}
      <div className="wui wui-bm">
        <div className="wui-modebar">
          {mode === 'glide' && !onFoot && !showInst && <BoostButton cls="wui-boostrow" label={t('worldBoost')} cooldown={() => (sim.current ? sim.current.glider.boostCd / BOOST_COOLDOWN : 0)} charges={() => sim.current?.glider.boostCharges ?? 0} onBoost={x => throwRef.current(x)} />}
        </div>
        {mode === 'glide' && !onFoot ? (showInst && (   // (the instrument is for flying: on foot the joystick takes its place)
          <div className="world-instwrap" style={{ '--is': instSize / 100 } as CSSProperties}>
            <div ref={liftMsg} className="world-liftmsg" style={{ display: 'none' }} />
            <FlightInstruments data={inst} label={t('worldInstruments')} />
            {!lookFly && <PatternButton cls="wui-pattern" label={t('worldPattern')} name={() => pats.patterns[pats.sel]?.name ?? ''} running={() => man.current !== null} onPress={() => patternRef.current()} />}
            {!lookFly && <PatternButton cls="wui-sas" label={t('worldSas')} hint="T" icon="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4" name={() => sasRef.current.mode} running={() => sasRef.current.mode !== 'off'} onPress={() => cycleSasRef.current()} />}
            {!lookFly && <PatternButton cls="wui-keysbtn" label={t('worldKeysTitle')} hint="K" icon="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z" name={() => t('worldKeys')} running={() => kbOpenRef.current} onPress={() => setKbOpen(v => !v)} />}
            {!lookFly && <PixelFrame as="button" theme={aero ? 'red_thick' : 'bronze'} scale={1} className="wui-acro" style={{ '--bw': 5 } as CSSProperties} aria-pressed={aero} aria-label={t('worldAero')} title={t('worldAero')} onClick={() => setAero(v => !v)}><span>ACRO</span></PixelFrame>}
            {!lookFly && <BoostButton cls="wui-boostrow wui-boostside" label={t('worldBoost')} cooldown={() => (sim.current ? sim.current.glider.boostCd / BOOST_COOLDOWN : 0)} charges={() => sim.current?.glider.boostCharges ?? 0} onBoost={x => throwRef.current(x)} />}
            <button type="button" className="world-mousebtn" aria-label={t('worldMouseFly')} title={t('worldMouseFly')}
              onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); instStick.current = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2, x: e.clientX, y: e.clientY, id: e.pointerId }; }}
              onPointerMove={e => { const st = instStick.current; if (st && st.id === e.pointerId) { st.x = e.clientX; st.y = e.clientY; } }}
              onPointerUp={e => { if (instStick.current?.id === e.pointerId) instStick.current = null; }} onPointerCancel={e => { if (instStick.current?.id === e.pointerId) instStick.current = null; }} />
          </div>
        )) : !lookUi && (
        <div ref={joy} className="world-joy" role="group" aria-label={t('worldJoystick')}
          onPointerDown={e => { joyActive.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); moveStick(e); }}
          onPointerMove={e => { if (joyActive.current) moveStick(e); }} onPointerUp={releaseStick} onPointerCancel={releaseStick}>
          <img className="world-joybase" src={rawUrl('joystick_base')} alt="" draggable={false} />
          <img ref={knobEl} className="world-knob" src={rawUrl('joystick_knob')} alt="" draggable={false} />
        </div>
        )}
      </div>

      {/* the free view: dragging the picture turns the camera, so the plane is flown with two joysticks: left yaw, right pitch and roll, with ACRO and the boost above them */}
      {mode === 'glide' && !onFoot && lookFly && (
        <div className="wui world-fjoys">
          <div className="world-fjbtns">
            <div className="world-fjcol">   {/* (two stacks in the bottom corners, over the joysticks: the instrument sits in the middle and is left clear) */}
            {showFps && <PixelFrame theme="green_ornate" scale={1} className="wui-count world-fjfps" aria-label={t('worldFps')}><HudText hud={hudRef} pick={h => String(h.fps)} /></PixelFrame>}
            <PatternButton lay="pattern" cls="world-fjpattern" label={t('worldPattern')} name={() => pats.patterns[pats.sel]?.name ?? ''} running={() => man.current !== null} onPress={() => patternRef.current()} />
            <PatternButton lay="sas" cls="world-fjpattern" label={t('worldSas')} hint="T" icon="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4" name={() => sasRef.current.mode} running={() => sasRef.current.mode !== 'off'} onPress={() => cycleSasRef.current()} />
            <PatternButton lay="keys" cls="world-fjpattern" label={t('worldKeysTitle')} hint="K" icon="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z" name={() => t('worldKeys')} running={() => kbOpenRef.current} onPress={() => setKbOpen(v => !v)} />
            </div>
            <div className="world-fjcol">
            {up.rocket > 0 && <RocketButton cls="wui-rocket world-fjrocket" label={t('worldRocket')} hold={holdRocket} fuel={rocketFuelNow} autoLabel={t('worldAuto')} auto={autoOn} onAuto={() => toggleAutoRef.current()} />}
            <PixelFrame as="button" theme={aero ? 'red_thick' : 'bronze'} scale={1} className="wui-acro world-fjacro" style={{ '--bw': 5 } as CSSProperties} aria-pressed={aero} aria-label={t('worldAero')} title={t('worldAero')} onClick={() => setAero(v => !v)}><span>ACRO</span></PixelFrame>
            <BoostButton cls="world-fjboost" label={t('worldBoost')} cooldown={() => (sim.current ? sim.current.glider.boostCd / BOOST_COOLDOWN : 0)} charges={() => sim.current?.glider.boostCharges ?? 0} onBoost={x => throwRef.current(x)} />
            </div>
          </div>
          <div className="world-fjrow">
            <LookStick stick={yawStick} bare label={t('worldYaw')} />
            <LookStick stick={stick} bare label={t('worldJoystick')} />
          </div>
        </div>
      )}
      {/* glide: the throw button after landing (the instruments replace the stick above) and the throw button after landing */}
      {mode === 'glide' && !onFoot && !lookFly && <BoostButton cls="wui wui-boost" label={t('worldBoost')} cooldown={() => (sim.current ? sim.current.glider.boostCd / BOOST_COOLDOWN : 0)} charges={() => sim.current?.glider.boostCharges ?? 0} onBoost={x => throwRef.current(x)} />}
      <div ref={hoopHint} className="wui wui-hint wui-hint-hoop" style={{ display: 'none' }} aria-label={t('worldHoops')}>
        <img ref={hoopArrow} src={rawUrl('arrow_stone_up')} alt="" draggable={false} /><span ref={hoopDist} />
      </div>
      {mode === 'glide' && (
        <div ref={liftHint} className="wui wui-hint wui-hint-lift" style={{ display: 'none' }} aria-label={t('worldLiftHint')}>
          <img ref={liftArrow} src={rawUrl('arrow_stone_up')} alt="" draggable={false} /><span ref={liftDist} />
        </div>
      )}
      {burnPop && <BurnPopup key={burnPop.key} n={burnPop.n} onRespawn={() => { respawnReq.current = true; setBurnPop(null); setPaused(false); }} t={t} />}
      <div ref={dogHint} className="wui wui-hint wui-hint-dog" style={{ display: 'none' }} aria-label={t('worldDogfight')}>
        <img ref={dogArrow} src={rawUrl('arrow_stone_up')} alt="" draggable={false} /><span ref={dogDist} />
      </div>
      {routeOn && !routeCard && <div ref={routeHud} className="wui wui-routehud" role="timer" aria-label={t('worldRoute')} />}
      {routeCard?.none && <div className="world-popup" role="status"><PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-popbox"><div className="world-poprows">{t('worldRouteNone')}</div><div className="world-popbtns"><PixelButton size="compact" scale={1} variant="red" autoFocus style={{ touchAction: 'none' }} onClick={endRoute}>{t('close')}</PixelButton></div></PixelFrame></div>}
      {routeCard && !routeCard.none && (
        <div className="world-popup" role="status">
          <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-popbox">
            <div className={`world-poptitle ${routeCard.home ? 'good' : 'bad'}`}>{t(routeCard.home ? 'worldRouteHome' : 'worldRouteShort')}</div>
            <ul className="world-poprows">
              {routeCard.home && <li><span>{t('worldRouteTime')}</span><b>{lapText(routeCard.ms)}</b></li>}
              <li><span>{t('worldRouteOff')}</span><b>{routeCard.off} m</b></li>
              {routeCard.best !== null && <li><span>{t('worldRouteBest')}</span><b>{lapText(routeCard.best)}</b></li>}
              {routeCard.newBest ? <li className="gold total"><span>{t('worldRouteNewBest')}</span></li> : routeCard.home && routeCard.assisted ? <li><span>{t('worldRouteAssisted')}</span></li> : null}
            </ul>
            <div className="world-popbtns">
              <PixelButton size="compact" scale={1} variant="green" autoFocus style={{ touchAction: 'none' }} onClick={() => flyRouteFrom(route.current?.route ?? null)}>{t('worldRouteAgain')}</PixelButton>
              <PixelButton size="compact" scale={1} variant="red" style={{ touchAction: 'none' }} onClick={() => { routeN.current++; flyRouteFrom(null); }}>{t('worldRouteNext')}</PixelButton>
              <PixelButton size="compact" scale={1} variant="red" style={{ touchAction: 'none' }} onClick={endRoute}>{t('close')}</PixelButton>
            </div>
          </PixelFrame>
        </div>
      )}
      <div ref={dogHud} className="wui wui-doghud" style={{ display: 'none' }} role="status" />
      <div ref={dogMsgEl} className="wui wui-dogmsg" style={{ display: 'none' }} role="status" />
      {dogShot && <ShotMinigame key={dogShot.key} specs={dogShot.specs} getT={() => dog.current?.shot?.t ?? 0} getQ={() => dog.current?.shot?.q ?? 0} onTap={() => { dogTap(); }} label={t('worldDogTap')} />}
      {runResult && <RunPopup key={runResult.key} run={runResult} onClose={() => setRunResult(null)} onShop={() => { setRunResult(null); setShopOpen(true); }} t={t} />}
      {mode === 'glide' && <PreflightShop hud={hudRef} aiming={() => aim.current.on} open={shopOpen} onClose={() => setShopOpen(false)} coins={coins} boosts={() => sim.current?.glider.boostCharges ?? 0} up={up} onBuyBoost={buyBoost} onBuy={buyItem} t={t} />}
      {mode === 'glide' && <ThrowButton hud={hudRef} label={t('worldThrow')} shopLabel={t('worldShop')} orbitLabel={up.rocket > 0 || moonWorld ? t('guideOrbit') : undefined} onOrbit={() => { if (upRef.current.rocket <= 0) setShopOpen(true); else toOrbit(); }} looking={lookUi} trail={<LookStick stick={lookStick} label={t('worldLook')} />} lead={(
        <div ref={joy} className="world-joy world-joy-look" role="group" aria-label={t('worldJoystick')}
          onPointerDown={e => { joyActive.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); moveStick(e); }}
          onPointerMove={e => { if (joyActive.current) moveStick(e); }} onPointerUp={releaseStick} onPointerCancel={releaseStick}>
          <img className="world-joybase" src={rawUrl('joystick_base')} alt="" draggable={false} />
          <img ref={knobEl} className="world-knob" data-travel="20" src={rawUrl('joystick_knob')} alt="" draggable={false} />
        </div>)} hidden={shopOpen} power={() => (aim.current.on ? Math.max(launchMinPower(upRef.current.launch), aimPower(aim.current.t)) : null)} onPress={x => startAim(x)} onShop={() => setShopOpen(true)} />}

      {overview && mode === 'glide' && !!sim.current?.world.size && <SolarOverview space={() => { const sm = sim.current; if (!sm || !sm.world.size) return null; return spaceRef.current ?? (sm.glider.landed ? null : gliderToSpace(sm.glider, sm.days * DAY_SECONDS, moonWorld ? 'moon' : 'planet')); }} state={() => { const s = sim.current; if (!s || !s.world.size) return null; const fr = eyeFrame(s.flight.x, s.flight.y), g = s.glider; return fr ? { days: s.days, spinDays: s.days - spinHold.current, eye: fr, psi: g.psi, h: g.z + (g.gnd ?? 0), vh: Math.hypot(g.vx, g.vy), vz: g.vz, fuel: g.fuel } : null; }} nodeRef={nodeRef} onClose={() => setOverview(false)} t={t} />}
      {planner && mode === 'glide' && <NodePlanner glider={() => sim.current?.glider ?? null} round={!!sim.current?.world.size} onToOrbit={toOrbit} demo={() => { const sm = sim.current; return sm && sm.world.size && !moonWorld ? demoOrbit(sm.glider, sm.days * DAY_SECONDS) : null; }} space={() => { const sm = sim.current; if (!sm || !sm.world.size) return null; return spaceRef.current ?? (sm.glider.landed ? null : gliderToSpace(sm.glider, sm.days * DAY_SECONDS, moonWorld ? 'moon' : 'planet')); }} nodeRef={nodeRef} sas={() => sasRef.current} moonAlt={sim.current?.world.size && !moonWorld ? MOON_ORBIT.a - ORBIT.R : 0} onFly={flyNode} onWarpTo={warpTo} landing={() => landRef.current?.phase ?? null} onLand={on => (on ? startLanding() : stopLanding())} trip={tripPhase} onTrip={startTrip} home={homeState} onHome={on => (on ? startHome() : stopHome())} onAscend={ascend} autoWarp={autoWarp} onAutoWarp={setAutoWarp} onClose={() => setPlanner(false)} t={t} />}
      {!moonWorld && showEco && <EcoStats eco={ecoOf} beavers={() => sim.current?.beavers ?? null} onClose={() => setShowEco(false)} t={t} />}

      {/* the menu: everything else */}
      {panelOpen && (
        <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-sheet" role="dialog" aria-label={t('worldControls')}>
          <div className="world-sheet-head row between"><h2 className="subtitle">{t('worldControls')}</h2><span className="row"><PixelButton size="compact" scale={1} variant={showInfo ? 'green' : 'red'} aria-pressed={showInfo} aria-label={t('worldInfo')} title={t('worldInfo')} onClick={() => setShowInfo(v => !v)}>i</PixelButton><PixelButton size="compact" scale={1} variant="red" onClick={() => setPanelOpen(false)}>{t('worldClose')}</PixelButton></span></div>
          <div className="world-sheet-scroll">
            {/* always wanted: the screen, the clock, the sound */}
            <div className="row world-tools">
            <PixelButton size="compact" scale={1} variant={full ? 'green' : 'red'} aria-pressed={full} onClick={toggleFull}>{full ? t('worldExitFull') : t('worldFullscreen')}</PixelButton>
            <PixelButton size="compact" scale={1} variant={autoFull ? 'green' : 'red'} aria-pressed={autoFull} title={t('fullscreenOnHint')} onClick={() => actions.setSettings({ fullscreen: !autoFull })}>{t('worldAutoFull')}</PixelButton>
            <PixelButton size="compact" scale={1} variant={paused ? 'green' : 'red'} aria-pressed={paused} onClick={() => setPaused(p => !p)}>{paused ? t('worldResume') : t('worldPause')}</PixelButton>
            {!moonWorld && <PixelButton size="compact" scale={1} variant={ecoPaused ? 'green' : 'red'} aria-pressed={ecoPaused} title={t('worldEcoPauseHint')} onClick={() => setEcoPaused(p => !p)}>{ecoPaused ? t('worldEcoResume') : t('worldEcoPause')}</PixelButton>}
            <PixelButton size="compact" scale={1} variant={muted || volume === 0 ? 'red' : 'green'} aria-pressed={!muted && volume > 0} onClick={() => setMuted(v => !v)}>{t(muted || volume === 0 ? 'worldSoundOff' : 'worldSound')}</PixelButton>
            </div>
          <div className="world-panels">
            <Sec id="flight" title={t('worldFlight')} open={!!secs["flight"]} onToggle={toggleSec}>
              <div className="row">{MODES.map(([m, label]) => <PixelButton key={m} size="compact" scale={1} variant={mode === m ? 'green' : 'red'} aria-pressed={mode === m} onClick={() => setMode(m)}>{t(label)}</PixelButton>)}</div>
              <div className="row world-tools">
                <PixelButton size="compact" scale={1} variant={aero ? 'green' : 'red'} aria-pressed={aero} title={t('worldAero')} onClick={() => setAero(v => !v)}>ACRO</PixelButton>
                <PixelButton size="compact" scale={1} variant={dogOn ? 'green' : 'red'} aria-pressed={dogOn} title={t('worldDogfight')} onClick={() => dogToggle()}>TAG (G)</PixelButton>
                {mode === 'glide' && !moonWorld && !testing && <PixelButton size="compact" scale={1} variant={routeOn ? 'green' : 'red'} aria-pressed={routeOn} title={t('worldRouteHint')} onClick={() => { if (route.current) endRoute(); else flyRouteFrom(null); }}>{t('worldRoute')}</PixelButton>}
                <PixelButton size="compact" scale={1} variant={invertPitch ? 'green' : 'red'} aria-pressed={invertPitch} onClick={() => setInvertPitch(v => !v)}>{t('worldInvert')}</PixelButton>
              </div>
              {showInfo && !moonWorld && <div className="muted small">{t('worldRouteHint')}</div>}
              {showInfo && <div className="muted small">{t('worldGlideHelp')}</div>}
              {showInfo && <div className="muted small">{t('worldHelp')}</div>}
            </Sec>
            <Sec id="patterns" title={t('worldPatterns')} open={!!secs["patterns"]} onToggle={toggleSec}>
              <PatternEditor store={pats} set={f => setPats(s => stamped(f(s)))} t={t} armed={armed} onArm={() => setArmed(v => !v)} onFire={firePattern} editOpen={!!secs["patedit"]} onToggleEdit={toggleSec} />
              <Sec id="patkeys" nested title={t('worldKeysRemap')} open={!!secs["patkeys"]} onToggle={toggleSec}>
                <HotkeyEditor map={keyHotkeys} onChange={setKeyHotkeys} labels={{ hint: t('worldKeysRemapHint'), press: t('worldKeysRemapPress'), taken: t('worldKeysRemapTaken'), reset: t('worldKeysRemapReset') }} />
              </Sec>
            </Sec>
            <Sec id="camera" title={t('worldSecCamera')} open={!!secs["camera"]} onToggle={toggleSec}>
              <div className="row">{(['chase', 'free', 'fpv', 'flyby', 'duel'] as const).map(m => <PixelButton key={m} size="compact" scale={1} variant={camMode === m ? 'green' : 'red'} aria-pressed={camMode === m} onClick={() => setCamMode(m)}>{t(m === 'chase' ? 'worldCamChase' : m === 'free' ? 'worldCamFree' : m === 'duel' ? 'worldCamDuel' : m === 'fpv' ? 'worldCamFpv' : 'worldCamFlyby')}</PixelButton>)}</div>
              <div className="world-slider"><span>{t('worldPlaneSize')}</span><PixelSlider min={0} max={PLANE_SIZES.length - 1} step={1} value={planeSizeI} onChange={v => { setPlaneSizeI(v); try { localStorage.setItem('scrypture.planeSize', String(v)); } catch { /* private window: the choice just is not kept */ } }} label={t('worldPlaneSize')} valueText={`${PLANE_SIZES[planeSizeI]} m`} /><b>{PLANE_SIZES[planeSizeI]} m</b></div>
              {initial.kind === 'lakedistrict' && <div className="world-slider"><span>{t('worldWalkDist')}</span><PixelSlider min={25} max={200} step={25} value={walkDist} onChange={setWalkDist} label={t('worldWalkDist')} valueText={`${walkDist}%`} /><b>{walkDist}</b></div>}
              {<div className="world-slider"><span>{t('worldTilt')}</span><PixelSlider min={0} max={16} step={1} value={tilt} onChange={v => { tiltPin.current = null; setTilt(v); }} label={t('worldTilt')} valueText={String(tilt)} /><b>{tilt}</b></div>}
              {showInfo && <div className="muted small">{t('worldCamTip')}</div>}
            </Sec>
            <Sec id="graphics" title={t('worldSecGraphics')} open={!!secs["graphics"]} onToggle={toggleSec}>
              <div className="row world-tools">
                {(['low', 'med', 'high'] as const).map(k => <PixelButton key={k} size="compact" scale={1} variant={gfxPreset === k ? 'green' : 'red'} aria-pressed={gfxPreset === k} onClick={() => applyGfx(GFX_PRESETS[k])}>{t(k === 'low' ? 'worldGfxLow' : k === 'med' ? 'worldGfxMed' : 'worldGfxHigh')}</PixelButton>)}
                <PixelButton size="compact" scale={1} variant={gfxPreset === 'custom' ? 'green' : 'red'} aria-pressed={gfxPreset === 'custom'} disabled>{t('worldGfxCustom')}</PixelButton>
              </div>
              <div className="world-slider"><span>{t('worldRes')}</span><PixelSlider min={25} max={100} step={5} value={resScale} onChange={setResScale} label={t('worldRes')} valueText={`${resScale}%`} /><b>{resScale}%</b></div>
              <div className="row world-tools"><PixelButton size="compact" scale={1} variant={resAuto ? 'green' : 'red'} aria-pressed={resAuto} onClick={() => setResAuto(v => !v)}>{t('worldResAuto')}</PixelButton><PixelButton size="compact" scale={1} variant={crt ? 'green' : 'red'} aria-pressed={crt} title={t('worldCrtHint')} onClick={() => setCrt(v => !v)}>{t('worldCrt')}</PixelButton></div>
              <div className="world-slider"><span>{t('worldFpsCap')}</span><PixelSlider min={0} max={3} step={1} value={[0, 30, 45, 60].indexOf(fpsCap) < 0 ? 0 : [0, 30, 45, 60].indexOf(fpsCap)} onChange={v => setFpsCap([0, 30, 45, 60][v])} label={t('worldFpsCap')} valueText={fpsCap ? String(fpsCap) : t('worldFpsOff')} /><b>{fpsCap ? fpsCap : t('worldFpsOff')}</b></div>
              <div className="world-slider"><span>{t('worldDrawDist')}</span><PixelSlider min={10} max={initial.kind === 'lakedistrict' ? 500 : 150} step={10} value={drawDist} onChange={setDrawDist} label={t('worldDrawDist')} valueText={`${drawDist}%`} /><b>{drawDist}</b></div>
              <div className="world-slider"><span>{t('worldDecoDensity')}</span><PixelSlider min={20} max={100} step={10} value={decoDensity} onChange={setDecoDensity} label={t('worldDecoDensity')} valueText={`${decoDensity}%`} /><b>{decoDensity}%</b></div>
              <div className="row world-tools">
                <PixelButton size="compact" scale={1} variant={shaders ? 'green' : 'red'} aria-pressed={shaders} onClick={() => setShaders(v => !v)}>{t('worldShaders')}</PixelButton>
                {!moonWorld && <PixelButton size="compact" scale={1} variant={decoClouds ? 'green' : 'red'} aria-pressed={decoClouds} onClick={() => setDecoClouds(c => !c)}>{t('worldClouds')}</PixelButton>}
                {!moonWorld && <PixelButton size="compact" scale={1} variant={birds ? 'green' : 'red'} aria-pressed={birds} onClick={() => setBirds(b => !b)}>{t('worldBirds')}</PixelButton>}
              </div>
              <Sec id="skybox" nested title={t('worldSkybox')} open={!!secs["skybox"]} onToggle={toggleSec}>
                <div className="row world-tools">
                  <PixelButton size="compact" scale={1} variant={skyMount ? 'green' : 'red'} aria-pressed={skyMount} onClick={() => setSkyMount(v => !v)}>{t('worldSkyMountains')}</PixelButton>
                  <PixelButton size="compact" scale={1} variant={skyTrees ? 'green' : 'red'} aria-pressed={skyTrees} onClick={() => setSkyTrees(v => !v)}>{t('worldSkyTrees')}</PixelButton>
                  {!moonWorld && <PixelButton size="compact" scale={1} variant={skyClouds ? 'green' : 'red'} aria-pressed={skyClouds} onClick={() => setSkyClouds(v => !v)}>{t('worldSkyClouds')}</PixelButton>}
                  <PixelButton size="compact" scale={1} variant={milkyway ? 'green' : 'red'} aria-pressed={milkyway} onClick={() => setMilkyway(v => !v)}>{t('worldMilkyway')}</PixelButton>
                </div>
              </Sec>
            </Sec>
            <Sec id="display" title={t('worldSecDisplay')} open={!!secs["display"]} onToggle={toggleSec}>
              <div className="row world-tools">
              
                <PixelButton size="compact" scale={1} variant={showInst ? 'green' : 'red'} aria-pressed={showInst} onClick={() => setShowInst(v => !v)}>{t('worldInstruments')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={hints ? 'green' : 'red'} aria-pressed={hints} onClick={() => setHints(v => !v)}>{t('worldThermalHints')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={fadeHigh ? 'green' : 'red'} aria-pressed={fadeHigh} onClick={() => setFadeHigh(v => !v)}>{t('worldFadeHigh')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={showMini ? 'green' : 'red'} aria-pressed={showMini} onClick={() => setShowMini(v => !v)}>{t('worldShowMini')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={showArrows ? 'green' : 'red'} aria-pressed={showArrows} onClick={() => setShowArrows(v => !v)}>{t('worldShowArrows')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={miniHoops ? 'green' : 'red'} aria-pressed={miniHoops} onClick={() => setMiniHoops(v => !v)}>{t('worldMiniHoops')}</PixelButton>
                {!moonWorld && <PixelButton size="compact" scale={1} variant={miniHeat ? 'green' : 'red'} aria-pressed={miniHeat} onClick={() => setMiniHeat(v => !v)}>{t('worldMiniHeat')}</PixelButton>}
              </div>
              <div className="world-slider"><span>{t('worldMapUiSize')}</span><PixelSlider min={50} max={160} step={10} value={mapUiSize} onChange={setMapUiSize} label={t('worldMapUiSize')} valueText={`${mapUiSize}%`} /><b>{mapUiSize}%</b></div>
              <div className="world-slider"><span>{t('layPreset')}: {t(PRESET_KEY[layout.active])}</span><PixelButton size="compact" scale={1} onClick={() => setLayout(l => setActive(l, nextPreset(l.active)))}>{t('layQuick')}</PixelButton><PixelButton size="compact" scale={1} variant="green" onClick={startEdit}>{t('layEdit')}</PixelButton></div>
              <div className="world-slider"><span>{t('worldInstSize')}</span><PixelSlider min={50} max={160} step={10} value={instSize} onChange={setInstSize} label={t('worldInstSize')} valueText={`${instSize}%`} /><b>{instSize}%</b></div>
            </Sec>
            <Sec id="world" title={t('worldSecWorld')} open={!!secs["world"]} onToggle={toggleSec}>
              <TimeSlider hud={hudRef} label={t('worldTime')} onSet={h => { const s = sim.current; if (s) { const fr = s.world.size ? eyeFrame(s.flight.x, s.flight.y) : null; if (fr) s.days = shiftToHour(s.days, fr.up, h); s.hour = h; hudRef.current = { ...hudRef.current, hour: h }; } }} />
              <div className="row world-tools">
              {!moonWorld && <PixelButton size="compact" scale={1} onClick={strikeNow}>{t('worldStrike')}</PixelButton>}
              </div>
              <div className="muted small">{t('worldLayer', { n: Math.round(layer * 10) / 10, p: Math.round(parallax(layer) * 100) })}</div>
            </Sec>
            {!moonWorld && <Sec id="wind" title={t('worldWind')} open={!!secs["wind"]} onToggle={toggleSec}>
              <div className="row"><PixelButton size="compact" scale={1} variant={wind.enabled ? 'green' : 'red'} aria-pressed={wind.enabled} onClick={() => setWind(() => ({ ...windLive.current, enabled: !windLive.current.enabled }))}>{wind.enabled ? t('worldWindOn') : t('worldWindOff')}</PixelButton><PixelButton size="compact" scale={1} variant={windAuto ? 'green' : 'red'} aria-pressed={windAuto} onClick={() => setWindAuto(v => !v)}>{t('worldWindNatural')}</PixelButton></div>
              <div className="world-slider"><span>{t('worldStrength')}</span><PixelSlider min={0} max={10} step={0.5} value={wind.strength} onChange={v => { setWindAuto(false); setWind(() => ({ ...windLive.current, strength: v })); }} label={t('worldStrength')} valueText={String(wind.strength)} /><b>{wind.strength}</b></div>
              <div className="world-slider"><span>{t('worldDirection')}</span><PixelSlider min={0} max={359} step={5} value={windDeg} onChange={v => { setWindAuto(false); setWind(() => ({ ...windLive.current, dir: (v * Math.PI) / 180 })); }} label={t('worldDirection')} valueText={`${windDeg}`} /><b>{compass(windDeg)}</b></div>
              {showInfo && <div className="muted small">{t('worldWindHint')}</div>}
            </Sec>}
            <Sec id="debug" title={t('worldSecDebug')} open={!!secs["debug"]} onToggle={toggleSec}>
              <div className="row world-tools">
                {!moonWorld && <PixelButton size="compact" scale={1} variant={debugLift ? 'green' : 'red'} aria-pressed={debugLift} onClick={() => setDebugLift(v => !v)}>{t('worldDebugLift')}</PixelButton>}
                <PixelButton size="compact" scale={1} variant={spawnSet ? 'green' : 'red'} onClick={() => { const s = sim.current; if (!s) return; spawnRef.current = { x: s.flight.x, y: s.flight.y, heading: s.flight.heading }; saveSpawn(id, spawnRef.current); setSpawnSet(true); }}>{t('worldDbgSetSpawn')}</PixelButton>
                <PixelButton size="compact" scale={1} onClick={() => { respawnReq.current = true; }}>{t('worldDbgGoSpawn')}</PixelButton>
                <PixelButton size="compact" scale={1} onClick={() => {   // a circular orbit from where the plane is, along its heading, clear of the air; the stage is full for the way down
                  const s = sim.current; if (!s || s.flight.mode !== 'glide') return;
                  const g = s.glider, h = ORBIT.TOP + 4000 * ORBIT.S, v = circularSpeed(h), hd = g.landed ? s.flight.heading : g.psi;
                  throwPlane(g, g.x, g.y, hd, h - (g.gnd ?? 0), v, 0); refuel(g, rocketFuel(upRef.current.rocket)); g.heat = 0; g.landed = false; warpRef.current = 1;
                  s.flight.glideLanded = false; s.flight.glideAlt = h; setPaused(false);
                }}>{t('worldDbgOrbit')}</PixelButton>
                <PixelButton size="compact" scale={1} variant={freeStall ? 'green' : 'red'} aria-pressed={freeStall} onClick={() => setFreeStall(v => !v)}>{t('worldFreeStall')}</PixelButton>
                {!moonWorld && <PixelButton size="compact" scale={1} variant={showRivers ? 'green' : 'red'} aria-pressed={showRivers} onClick={() => setShowRivers(r => !r)}>{t('worldRivers')}</PixelButton>}
                <PixelButton size="compact" scale={1} variant={showFps ? 'green' : 'red'} aria-pressed={showFps} onClick={() => setShowFps(v => !v)}>{t('worldFps')}</PixelButton>
                {!moonWorld && <PixelButton size="compact" scale={1} variant={showEco ? 'green' : 'red'} aria-pressed={showEco} onClick={() => setShowEco(v => !v)}>{t('worldEcoButton')}</PixelButton>}
              </div>
              {(DBG_FLAGS.some(f => dbgOn(f)) || /[?&]dbg/.test(location.search)) && <>
              <div className="muted small">Red switches are active and saved in this browser. Use coarse to preview the lowest terrain detail while finer levels load. Choose All off for normal play. The nopond switch affects newly created water. The msaa switch needs glow and can slow the game.</div>
              <div className="row world-tools" data-tick={dbgTick}>
                <PixelButton size="compact" scale={1} variant="green" disabled={!DBG_FLAGS.some(f => dbgOn(f))} onClick={() => { for (const f of DBG_FLAGS) setDbg(f, false); setDbgTick(n => n + 1); }}>All off</PixelButton>
                {DBG_FLAGS.map((f: DbgFlag) => <PixelButton key={f} size="compact" scale={1} variant={dbgOn(f) ? 'red' : 'green'} aria-pressed={dbgOn(f)} onClick={() => { setDbg(f, !dbgOn(f)); setDbgTick(n => n + 1); }}>{dbgOn(f) ? `● ${f}` : f}</PixelButton>)}
              </div>
              </>}
              {!moonWorld && <div className="world-slider"><span>{t('worldDebugLiftV')}</span><PixelSlider min={-5} max={15} step={0.1} value={debugLiftV} onChange={v => setDebugLiftV(Math.round(v * 10) / 10)} label={t('worldDebugLiftV')} valueText={`${debugLiftV} m/s`} /><b>{debugLiftV}</b></div>}
              <div className="world-slider"><span>{t('worldThrottle')}</span><PixelSlider min={0} max={initial.kind === 'lakedistrict' ? LAKE_THROTTLE_MAX : 100} step={initial.kind === 'lakedistrict' ? 1 : 5} value={throttle} onChange={setThrottle} label={t('worldThrottle')} valueText={`${throttle}%`} /><b>{throttle}</b></div>
              <div className="muted small"><HudText hud={hudRef} pick={h => `${h.x}, ${h.y} - ${t('worldStats', { clouds: h.clouds, water: h.water })} - ${h.fps} fps, ${h.ms} ms, ${canvas.current?.width ?? 0}x${canvas.current?.height ?? 0}px`} /></div>
            </Sec>
            <Sec id="scores" title={t('worldLeaderboard')} open={!!secs["scores"]} onToggle={toggleSec}>
              {scores.length === 0 ? <div className="muted small">{t('worldNoScores')}</div> : (
                <ol className="world-scores">
                  {scores.map((r, i) => (
                    <li key={`${r.at}-${i}`}><b>{i + 1}</b><span>{r.points}</span><span>{r.hoops} {t('worldHoops')}</span><span>{r.metres < 1000 ? `${r.metres} m` : `${(r.metres / 1000).toFixed(2)} km`}</span></li>
                  ))}
                </ol>
              )}
            </Sec>
          </div>
          </div>
        </PixelFrame>
      )}
      {bigScale > 0 && (
        <div className="world-bigmap" role="dialog" aria-label={t('worldMap')}>
          <canvas ref={bigMap} className="world-bigmap-cv" aria-label={t('worldMap')} role="img" onPointerDown={onMapDown} onPointerMove={onMapMove} onPointerUp={onMapUp} onPointerCancel={onMapUp} onWheel={onMapWheel} onDoubleClick={() => { bigPan.current.x = 0; bigPan.current.y = 0; setPanned(false); }} />
          <div className="world-bigmap-bar">
            <PixelFrame theme="green_ornate" scale={1} className="wui-banner">{t('paused')}</PixelFrame>
            {panned && <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-banner" onClick={() => { bigPan.current.x = 0; bigPan.current.y = 0; setPanned(false); }}>{t('worldMapRecentre')}</PixelFrame>}
            <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-mini" aria-label={t('worldMapZoomIn')} onClick={() => setBigScale(v => Math.max(0.5, v / 2))}><Icon name="symbol_plus" size={16} alt="" /></PixelFrame>
            <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-mini" aria-label={t('worldMapZoomOut')} onClick={() => setBigScale(v => Math.min(16, v * 2))}><Icon name="symbol_minus" size={16} alt="" /></PixelFrame>
            <PixelFrame as="button" theme="green_ornate" scale={1} className="wui-mini" aria-label={t('close')} onClick={() => setBigScale(0)}><Icon name="symbol_cross" size={16} alt="" /></PixelFrame>
          </div>
        </div>
      )}
    </div>
  );
}

/** After landing: a Throw button (Space does the same), so a phone can fly again. */
/** The boost button for a phone held sideways: a square with a double chevron; a dark cover drains away over the cooldown (written straight to the style, no re-render). */
function BoostButton({ cls, label, cooldown, charges, onBoost }: { cls: string; label: string; cooldown: () => number; charges: () => number; onBoost: (clientX: number) => void }) {
  const el = useRef<HTMLButtonElement>(null), cnt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let was = true, off = 0;
    const id = setInterval(() => {
      const c = Math.max(0, Math.min(1, cooldown())), steps = Math.ceil(c * 10) / 10, n = charges(), ready = c <= 0 && n > 0, b = el.current;   // the cover drains in ten chunky steps, like pixel art
      if (!b) return;
      b.style.setProperty('--cd', String(steps)); b.setAttribute('data-ready', ready ? 'true' : 'false'); if (cnt.current) cnt.current.textContent = String(n);
      if (ready && !was) { b.setAttribute('data-shine', 'true'); clearTimeout(off); off = window.setTimeout(() => b.removeAttribute('data-shine'), 750); }   // ready again: a shine sweeps over the frame
      was = ready;
    }, 60);
    return () => { clearInterval(id); clearTimeout(off); };
  }, [cooldown]);
  return (
    <div className={cls}>
      <PixelFrame ref={el} as="button" theme="green_ornate" scale={1} className="wui-boostbtn" aria-label={label} title={label} data-ready="true" onPointerDown={e => onBoost(e.clientX)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l7-7 7 7M5 20l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" /></svg>
        <span className="wui-boostcd" /><span className="wui-boostshine" /><span ref={cnt} className="wui-boostn">0</span>
      </PixelFrame>
    </div>
  );
}

/**
 * A camera slider (zoom, tilt) on a touch screen: it shows where the camera is (the wheel, a pinch or the height move it too), read four
 * times a second into its own state, so following the camera never renders the whole screen; dragging it writes the camera at once.
 */
function PolledSlider({ cls, color, label, read, write }: { cls: string; color: 'red' | 'green'; label: string; read: () => number; write: (v: number) => void }) {
  const rd = useRef(read); rd.current = read;
  const [v, setV] = useState(() => read());
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const id = window.setInterval(() => setV(p => { const n = rd.current(); return Math.abs(n - p) > 0.004 ? n : p; }), 250);
    return () => clearInterval(id);
  }, []);
  const set = (x: number) => { const k = Math.max(0, Math.min(1, x)); setV(k); write(k); };
  const drag = (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(), pad = r.width / 2; set(1 - (e.clientY - r.top - pad) / Math.max(1, r.height - 2 * pad)); };   // (up is closer / steeper)
  return (
    <div className={cls} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}>
      <PixelSlider color={color} min={0} max={1} step={0.005} value={Math.max(0, Math.min(1, v))} label={label} onChange={set} />
    </div>
  );
}

/** The rocket stage's button: held down it burns (R on a keyboard). The bar is the fuel left. */
function RocketButton({ label, hold, fuel, autoLabel, auto, onAuto, cls = 'wui wui-rocket' }: { label: string; hold: (on: boolean) => void; fuel: () => { left: number; max: number }; autoLabel: string; auto: () => boolean; onAuto: () => void; cls?: string }) {
  const bar = useRef<HTMLSpanElement>(null), btn = useRef<HTMLButtonElement>(null), autoBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const id = setInterval(() => { const f = fuel(), k = f.max > 0 ? Math.max(0, Math.min(1, f.left / f.max)) : 0; bar.current?.style.setProperty('--fuel', String(Math.ceil(k * 10) / 10)); btn.current?.setAttribute('data-ready', k > 0 ? 'true' : 'false'); autoBtn.current?.setAttribute('aria-pressed', auto() ? 'true' : 'false'); }, 100);
    return () => { clearInterval(id); hold(false); };
  }, [fuel, hold, auto]);
  return (
    <div className={cls}>
      <button ref={btn} type="button" className="wui-rocketbtn" aria-label={label} title={`${label} (R)`} data-ready="true"
        onPointerDown={e => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); hold(true); }} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} onLostPointerCapture={() => hold(false)}>
        <span>{label}</span><span ref={bar} className="wui-rocketfuel" />
      </button>
      <button ref={autoBtn} type="button" className="wui-autobtn" aria-label={autoLabel} title={`${autoLabel} (O)`} aria-pressed="false" onPointerDown={e => { e.stopPropagation(); onAuto(); }}>{autoLabel}</button>
    </div>
  );
}

/** How many times as fast the autopilot from the moon lets the plane float down, once it is slow. */
const HOME_WARP = 15;
/** What the planner window shows of the autopilot home: whether it can start here, what it is doing, and the last thing it said. */
interface HomeState { can: boolean; phase: string | null; note: string | null }
/** The orbit readout: fuel, the orbit it is on (apoapsis and periapsis above sea level), and the heat, once there is a rocket aboard or the plane is high. */
function OrbitReadout({ inst, t, hud, onWarp, node }: { inst: MutableRefObject<Instruments>; t: TFn; hud: boolean; onWarp: (dir: 1 | -1) => void; node?: () => { t: number; dv: number; armed: boolean; burning: boolean } | null }) {
  const [nl, setNl] = useState('');   // the next node: when its burn starts, how big it is, and whether it is armed
  useEffect(() => { const id = setInterval(() => { const n = node?.(); setNl(n ? `${t('nodeHud')} T-${Math.floor(Math.max(0, n.t) / 60)}:${String(Math.floor(Math.max(0, n.t) % 60)).padStart(2, '0')} ${Math.round(n.dv)}m/s${n.burning ? ' >>' : n.armed ? ' *' : ''}` : ''); }, 250); return () => clearInterval(id); }, [node, t]);
  const [d, setD] = useState<{ show: boolean; fuel: number; apo: number; peri: number; tApo: number; tPeri: number; heat: number; orbited: boolean; burn: boolean; auto: string; warp: number }>({ show: false, fuel: 0, apo: 0, peri: 0, tApo: Infinity, tPeri: Infinity, heat: 0, orbited: false, burn: false, auto: '', warp: 1 });
  useEffect(() => {
    const id = setInterval(() => setD(p => {
      const i = inst.current, show = !i.landed && (i.fuelMax > 0 || i.altitude > 2500), n = { show, fuel: Math.round(i.fuel * 10) / 10, apo: Number.isFinite(i.apo) ? Math.round(i.apo) : Infinity, peri: Math.round(i.peri), tApo: Number.isFinite(i.tApo) ? Math.round(i.tApo) : Infinity, tPeri: Number.isFinite(i.tPeri) ? Math.round(i.tPeri) : Infinity, heat: Math.round(i.heat * 20) / 20, orbited: i.orbited, burn: i.rocketOn, auto: i.auto, warp: i.warp };
      return n.show === p.show && n.fuel === p.fuel && n.apo === p.apo && n.peri === p.peri && n.tApo === p.tApo && n.tPeri === p.tPeri && n.heat === p.heat && n.orbited === p.orbited && n.burn === p.burn && n.auto === p.auto && n.warp === p.warp ? p : n;
    }), 150);
    return () => clearInterval(id);
  }, [inst]);
  if (!d.show) return null;
  const tm = (s: number) => (s === Infinity ? '' : `T-${s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`}`);
  const km = (m: number) => (m === Infinity ? '--' : Math.abs(m) >= 10000 ? `${(m / 1000).toFixed(1)}K` : String(m));
  return (
    <>
    {d.heat > 0.05 && <div className="world-reentry" style={{ opacity: Math.min(1, d.heat * 1.1) }} aria-hidden="true" />}
    {!hud && <div className="wui wui-orbit" data-orbited={d.orbited ? 'true' : 'false'} aria-label={t('worldOrbit')}>
      {d.orbited && <b className="wui-orbitbadge">{t('worldOrbit')}</b>}
      {d.auto && <b className="wui-orbitauto">{t('worldAuto')} {t(`worldAuto${d.auto[0].toUpperCase()}${d.auto.slice(1)}` as Key)}</b>}
      <span>{t('worldFuel')} {d.fuel.toFixed(1)}{d.burn ? ' >>' : ''}</span>
      {nl && <span className="wui-orbitnode">{nl}</span>}
      <span>{t('worldApo')} {km(d.apo)} <small>{tm(d.tApo)}</small></span>
      <span>{t('worldPeri')} {km(d.peri)} <small>{tm(d.tPeri)}</small></span>
      {d.heat > 0.05 && <span className="wui-orbitheat" data-hot={d.heat > 0.6 ? 'true' : 'false'}>{t('worldPaperHeat')} {Math.round(Math.min(1, d.heat) * 100)}%</span>}
      {(d.orbited || d.show) && (   // time warp: on a quiet orbit, and a few times over on the way up (the loop drops it back to 1x the moment anything flies the plane)
        <span className="wui-orbitwarp" role="group" aria-label={t('worldWarp')}>
          <button type="button" aria-label={`${t('worldWarp')} -`} title={`${t('worldWarp')} - (,)`} disabled={d.warp <= 1} onPointerDown={e => { e.stopPropagation(); onWarp(-1); }}>-</button>
          <b>{t('worldWarp')} x{d.warp}</b>
          <button type="button" aria-label={`${t('worldWarp')} +`} title={`${t('worldWarp')} + (.)`} disabled={d.warp >= 5000} onPointerDown={e => { e.stopPropagation(); onWarp(1); }}>+</button>
        </span>
      )}
    </div>}
    </>
  );
}

/** ORBIT REACHED: a banner for a few seconds with the orbit and how many times this world has had one. */
function OrbitPopup({ pop, onDone, t }: { pop: { key: number; o: SavedOrbit; apo: number; peri: number }; onDone: () => void; t: TFn }) {
  useEffect(() => { const id = setTimeout(onDone, 5200); return () => clearTimeout(id); }, []);
  return (
    <div className="wui wui-keep wui-orbitpop" role="status" aria-live="polite">
      <b>{t('worldOrbitReached')}</b>
      <span>{t('worldApo')} {Math.round(pop.apo)} / {t('worldPeri')} {Math.round(pop.peri)}</span>
      <span>{t('worldOrbitBest')} {pop.o.bestApo} / {pop.o.bestPeri} x{pop.o.reached}</span>
      <span>+{ORBIT_BONUS}</span>
    </div>
  );
}

/** The skill shot: three sliders (up-down, left-right, diagonal) sweep through the middle at different paces and offsets; tap when all three are in the middle. They are lit while inside the zone. */
function ShotMinigame({ specs, getT, getQ, onTap, label }: { specs: SliderSpec[]; getT: () => number; getQ: () => number; onTap: () => void; label: string }) {
  const marks = useRef<(HTMLSpanElement | null)[]>([]), zone = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const R = 62, tick = () => {
      const t = getT(), tol = shotTolerance(getQ());
      if (zone.current) zone.current.style.setProperty('--tol', String(tol));
      specs.forEach((sp, i) => {
        const m = marks.current[i]; if (!m) return;
        const p = sliderPos(sp, t), dx = sp.axis === 'h' ? p : sp.axis === 'd' ? p * 0.7071 : 0, dy = sp.axis === 'v' ? p : sp.axis === 'd' ? -p * 0.7071 : 0;
        m.style.transform = `translate(${Math.round(dx * R)}px, ${Math.round(dy * R)}px)`; m.dataset.on = Math.abs(p) <= tol ? 'true' : 'false';
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [specs]);
  return (
    <div className="wui world-shot" role="button" aria-label={label} tabIndex={0} onPointerDown={e => { e.stopPropagation(); onTap(); }} onKeyDown={e => { if (e.key === 'Enter') onTap(); }}>
      <div className="world-shot-title">{label}</div>
      <div ref={zone} className="world-shot-pad">
        <i className="world-shot-track v" /><i className="world-shot-track h" /><i className="world-shot-track d" />
        <b className="world-shot-zone" />
        {specs.map((sp, i) => <span key={i} ref={el => { marks.current[i] = el; }} className={`world-shot-mark ${sp.axis}`} />)}
      </div>
    </div>
  );
}

/** One section of the settings sheet: a header that folds the body away and back (the height eases, nothing is focusable while it is folded). */
function Sec({ id, title, open, onToggle, children, nested }: { id: string; title: string; open: boolean; onToggle: (id: string) => void; children: ReactNode; nested?: boolean }) {
  const bodyId = `world-sec-${id}`;
  return (
    <div className={`${nested ? 'world-sec-nested' : 'card world-card'} world-sec${open ? ' open' : ''}`}>
      <button type="button" className="world-sec-head" aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(id)}><span className="subtitle">{title}</span><i className="world-sec-chev" aria-hidden="true" /></button>
      <div id={bodyId} className="world-sec-body" aria-hidden={!open} {...(open ? {} : ({ inert: '' } as Record<string, string>))}><div className="world-sec-in">{children}</div></div>
    </div>
  );
}

/** The pattern button: flies the selected flight pattern (X); pressing it again hands the stick back. Lit while a pattern runs (written straight to the DOM, no re-render). */
/** The PHOTO button: there only while the plane is landed, in orbit or above the air (it asks `can` a few times a second), and in the layout editor so it can be moved. */
function PhotoBtn({ can, label, tip, onClick }: { can: () => boolean; label: string; tip: string; onClick: () => void }) {
  const [on, setOn] = useState(false), ask = useRef(can); ask.current = can;
  useEffect(() => { const id = setInterval(() => setOn(ask.current()), 250); setOn(ask.current()); return () => clearInterval(id); }, []);
  if (!on) return null;
  return <PixelFrame as="button" theme="bronze" scale={1} className="wui-btn wui-lookbtn wui-photobtn" data-lay="photo" aria-label={tip} title={tip} onClick={onClick}><span>{label}</span></PixelFrame>;
}

function PatternButton({ cls, label, name, running, onPress, hint = 'X', icon, lay }: { cls: string; label: string; name: () => string; running: () => boolean; onPress: () => void; hint?: string; icon?: string; lay?: string }) {
  const el = useRef<HTMLButtonElement>(null), txt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = setInterval(() => { const b = el.current; if (!b) return; b.setAttribute('data-run', running() ? 'true' : 'false'); const n = name().slice(0, 7).toUpperCase(); if (txt.current && txt.current.textContent !== n) txt.current.textContent = n; }, 100);
    return () => clearInterval(id);
  }, [name, running]);
  return (
    <div className={cls}>
      <PixelFrame ref={el} as="button" theme="bronze" scale={1} className="wui-patbtn" data-lay={lay} style={{ '--bw': 5 } as CSSProperties} aria-label={label} title={`${label} (${hint})`} data-run="false" onPointerDown={e => { e.stopPropagation(); onPress(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon ?? 'M12 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 16v4'} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" /></svg>
        <span ref={txt} className="wui-patname" />
      </PixelFrame>
    </div>
  );
}

/** The flight pattern editor (flight menu): pick the pattern the X button flies, and chain its steps. */
function PatternEditor({ store, set, t, armed, onArm, onFire, editOpen, onToggleEdit }: { store: PatternStore; set: (f: (s: PatternStore) => PatternStore) => void; t: TFn; armed: boolean; onArm: () => void; onFire: (p: Pattern) => void; editOpen: boolean; onToggleEdit: (id: string) => void }) {
  const p = store.patterns[store.sel];
  const edit = (f: (p: Pattern) => Pattern) => set(s => ({ ...s, patterns: s.patterns.map((q, i) => (i === s.sel ? f(q) : q)) }));
  return (
    <div className="world-patterns">
      <div className="row">
        <PixelButton size="compact" scale={1} variant={armed ? 'green' : 'red'} aria-pressed={armed} title={t('worldPatternArmHint')} onClick={onArm}>ARM</PixelButton>
        {store.patterns.map((q, i) => <PixelButton key={i} size="compact" scale={1} variant={i === store.sel ? 'green' : 'red'} aria-pressed={i === store.sel} onClick={() => { set(s => ({ ...s, sel: i })); if (armed) onFire(q); }}>{q.name}</PixelButton>)}
        {store.patterns.length < 32 && <PixelButton size="compact" scale={1} variant="red" onClick={() => set(s => ({ ...s, patterns: [...s.patterns, { name: `P${s.patterns.length + 1}`, repeat: 1, steps: [defaultStep('turn')] }], sel: s.patterns.length }))}>+</PixelButton>}
      </div>
      {p && <Sec id="patedit" nested title={t('worldPatternEdit')} open={editOpen} onToggle={onToggleEdit}>
        <div className="row">
          <input className="world-patname" value={p.name} maxLength={14} aria-label={t('worldPatterns')} onChange={e => edit(q => ({ ...q, name: e.target.value }))} />
          <PixelButton size="compact" scale={1} variant="red" onClick={() => edit(q => ({ ...q, repeat: q.repeat >= 9 ? 1 : q.repeat + 1 }))}>{t('worldPatternRepeat')} x{p.repeat}</PixelButton>
          {store.patterns.length > 1 && <PixelButton size="compact" scale={1} variant="red" onClick={() => set(deleteSelected)}>{t('worldPatternDel')}</PixelButton>}
          <PixelButton size="compact" scale={1} variant="red" onClick={() => set(resetPatterns)}>{t('worldPatternReset')}</PixelButton>
        </div>
        {p.steps.map((st, i) => {
          const u = stepUnit(st.kind), signed = st.kind === 'turn' || st.kind === 'roll', max = u === 's' ? 10 : 720;
          return (
            <div className="row world-patstep" key={i}>
              <PixelButton size="compact" scale={1} variant="green" onClick={() => edit(q => ({ ...q, steps: q.steps.map((x, j) => (j === i ? defaultStep(STEP_KINDS[(STEP_KINDS.indexOf(x.kind) + 1) % STEP_KINDS.length]) : x)) }))}>{i + 1}. {st.kind}</PixelButton>
              {u ? <PixelSlider label={st.kind} valueText={`${st.amount}${u === 'deg' ? '°' : 's'}`} min={signed ? -max : 0} max={max} step={u === 's' ? 0.5 : 15} value={st.amount} onChange={v => edit(q => ({ ...q, steps: q.steps.map((x, j) => (j === i ? { ...x, amount: v } : x)) }))} /> : <span />}
              <PixelButton size="compact" scale={1} variant="red" disabled={i === 0} onClick={() => edit(q => { const a = [...q.steps]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return { ...q, steps: a }; })}>↑</PixelButton>
              <PixelButton size="compact" scale={1} variant="red" onClick={() => edit(q => ({ ...q, steps: q.steps.filter((_, j) => j !== i) }))}>×</PixelButton>
            </div>
          );
        })}
        {p.steps.length < 12 && <div className="row"><PixelButton size="compact" scale={1} variant="red" onClick={() => edit(q => ({ ...q, steps: [...q.steps, defaultStep('turn')] }))}>{t('worldPatternStep')}</PixelButton></div>}
        <div className="muted small">{t('worldPatternHelp')}</div>
      </Sec>}
    </div>
  );
}

/** The run's result: a framed pixel popup that counts the points up row by row (hoops, distance, then the landing bonus or the crash penalty, then the total). */
/** Where the three berries hang on a ripe bush: [sideways, height], in bush sizes from the middle of its foot. */
const BERRY_SPOTS: readonly (readonly [number, number])[] = [[-0.2, 0.22], [0.03, 0.4], [0.22, 0.2]];

/**
 * The interaction panel, shown on foot beside something to act on: one card per thing (a beaver, a berry bush, a dam), each with
 * its picture, its name and state, and the buttons for what can be done with it. A button shows the item it uses and how many
 * are in the bag; the one the F key presses is marked.
 */
function ActPanel({ act, sticks, stones, berries, primary, onGive, onBreak, onPick, onFeed, t }: { act: Act; sticks: number; stones: number; berries: number; primary: 'feed' | 'pick' | 'stick' | 'stone' | null; onGive: (k: Haul) => void; onBreak: () => void; onPick: () => void; onFeed: () => void; t: (k: Key, v?: Record<string, string | number>) => string }) {
  const btn = (kind: 'feed' | 'pick' | 'stick' | 'stone', label: string, item: PickItem, n: number | null, off: boolean, go: () => void) => (
    <PixelButton size="compact" scale={1} className="wui-actbtn" disabled={off} onClick={go}>
      <img className="pixel" src={rawUrl(item)} alt="" draggable={false} /><span>{label}</span>{n !== null && <b>x{n}</b>}{primary === kind && <kbd aria-hidden="true">F</kbd>}
    </PixelButton>
  );
  const bv = act.beaver;
  return (
    <div className="wui wui-keep wui-act" role="group" aria-label={t('worldActTitle')}>
      {bv && (
        <PixelFrame theme="bronze" scale={1} className="wui-actcard">
          <img className="pixel wui-actpic" src={bv.sex === 'f' ? femaleIdleUrl : maleIdleUrl} alt="" draggable={false} />
          <div className="wui-actinfo">
            <b>{t('worldActBeaver')}</b>
            <span className="wui-pips" role="img" aria-label={`${t('worldActTrust')} ${bv.trust}/${MAX_TRUST}`}>{Array.from({ length: MAX_TRUST }, (_, i) => <i key={i} data-on={i < bv.trust} />)}</span>
            <em data-full={bv.full}>{t(bv.full ? 'worldActFull' : 'worldActHungry')}</em>
          </div>
          {btn('feed', t('worldActFeed'), 'berry', berries, bv.full || berries < 1, onFeed)}
        </PixelFrame>
      )}
      {act.bush && (
        <PixelFrame theme="bronze" scale={1} className="wui-actcard">
          <img className="pixel wui-actpic" src={rawUrl('berry')} alt="" draggable={false} />
          <div className="wui-actinfo"><b>{t('worldActBush')}</b><em data-full="true">{t('worldActRipe')}</em></div>
          {btn('pick', t('worldActPick'), 'berry', null, false, onPick)}
        </PixelFrame>
      )}
      {(act.dam.stick || act.dam.stone || act.dam.brk) && (
        <PixelFrame theme="bronze" scale={1} className="wui-actcard">
          <img className="pixel wui-actpic" src={rawUrl('stick')} alt="" draggable={false} />
          <div className="wui-actinfo"><b>{t('worldActDam')}</b>{(act.dam.stick || act.dam.stone) && <em>{t('worldActBuilding')}</em>}</div>
          {act.dam.stick && btn('stick', t('worldActGive'), 'stick', sticks, sticks < 1, () => onGive('stick'))}
          {act.dam.stone && btn('stone', t('worldActGive'), 'stone', stones, stones < 1, () => onGive('stone'))}
          {act.dam.brk && <PixelButton size="compact" scale={1} className="wui-actbtn" onClick={onBreak}><img className="pixel" src={rawUrl('symbol_cross')} alt="" draggable={false} /><span>{t('worldActBreak')}</span></PixelButton>}
        </PixelFrame>
      )}
    </div>
  );
}

/** The slot that pops up when an item is picked up: it shows the old count, then ticks to the new one with a "+1" rising from it. */
function PickToast({ item, from, to, onDone }: { item: PickItem; from: number; to: number; onDone: () => void }) {
  const [n, setN] = useState(from);
  useEffect(() => { const a = setTimeout(() => setN(to), 350), b = setTimeout(onDone, 2200); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  return (
    <div className="wui wui-keep wui-pick" aria-live="polite">
      <Slot key={n} id={item} n={n} />
      {n === to && <b className="wui-pickplus" key="plus">+{to - from}</b>}
    </div>
  );
}

/** Fire got the plane: flames rise from the bottom and swallow the screen, then GAME OVER with the burned counter and a Respawn button. */
function BurnPopup({ n, onRespawn, t }: { n: number; onRespawn: () => void; t: (k: any) => string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = setTimeout(() => setShown(true), BURN_SECONDS * 1000 + 300); return () => clearTimeout(id); }, []);
  return (
    <div className="world-burn" role="alertdialog" aria-label={t('worldBurnedOver')}>
      <BurnFire />
      {shown && (
        <div className="world-burnwrap">
          <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-popbox world-burnbox">
            <div className="world-poptitle bad">{t('worldBurnedOver')}</div>
            <ul className="world-poprows"><li className="total"><span>{t('worldBurnedBy')}</span><b>{t('worldBurnedCount')} x{n}</b></li></ul>
            <div className="world-popbtns"><PixelButton size="compact" scale={1} variant="red" autoFocus style={{ touchAction: 'none' }} onClick={onRespawn}>{t('worldRespawn')}</PixelButton></div>
          </PixelFrame>
        </div>
      )}
    </div>
  );
}
/** 83 400 ms as 1:23.4 */
const lapText = (ms: number) => { const d = Math.floor(ms / 100); return `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')}.${d % 10}`; };
const ROUTE_ALT = 60;   // the throw that starts a thermal route, m above the ground
function RunPopup({ run, onClose, onShop, t }: { run: { hoops: number; metres: number; height: number; bonus: number; soft: boolean; water: boolean; saved: 'insurance' | 'float' | null; dbl: number; coins: number; trick: number; tag?: { pts: number; you: number; ai: number }; tricks: { name: string; n: number; pts: number }[] }; onClose: () => void; onShop: () => void; t: (k: Key, v?: Record<string, string | number>) => string }) {
  const [el, setEl] = useState(0);
  useEffect(() => { const t0 = performance.now(); const id = setInterval(() => setEl((performance.now() - t0) / 1000), 60); return () => clearInterval(id); }, []);
  const total = runPoints(run.hoops, run.metres, run.bonus + run.dbl, run.height);
  const rows: { label: string; v: number; tone?: 'good' | 'bad' | 'gold' }[] = [
    { label: `${t('worldHoops')} x${run.hoops}`, v: run.hoops * 100 },
    { label: t('worldRunDistance'), v: run.metres },
    { label: `${t('worldRunHeight')} ${run.height} m`, v: run.height * HEIGHT_POINTS },
    { label: run.saved === 'float' ? t('worldRunFloated') : run.saved === 'insurance' ? t('worldRunInsured') : run.soft ? t('worldRunLanding') : run.water ? t('worldRunWater') : t('worldRunCrash'), v: run.bonus - run.trick - (run.tag?.pts ?? 0), tone: run.soft || run.saved ? 'good' : 'bad' },
    ...(run.tag ? [{ label: `${t('worldDogTag')} ${run.tag.you}-${run.tag.ai}`, v: run.tag.pts, tone: 'good' as const }] : []),
    ...run.tricks.map(k => ({ label: k.n > 1 ? `${k.name} x${k.n}` : k.name, v: k.pts, tone: 'good' as const })),   // every trick flown, and what it paid
    ...(run.dbl > 0 ? [{ label: t('worldRunDouble'), v: run.dbl, tone: 'good' as const }] : []),
    { label: t('worldRunTotal'), v: total, tone: 'gold' },
  ];
  const gap = rows.length > 7 ? 0.35 : 0.7;   // (a long list of tricks goes by quicker)
  const shown = (i: number, v: number) => { const f = Math.min(1, Math.max(0, (el - 0.5 - i * gap) / 0.6)); return Math.round(v * (Math.floor(f * 10) / 10)); };   // counts up in ten chunky steps
  const done = el > 0.5 + (rows.length - 1) * gap + 0.6;
  useEffect(() => { if (!done) return; const id = setTimeout(onClose, 3500); return () => clearTimeout(id); }, [done]);   // (the score stays a few seconds, then gets out of the way: the bobr is already walking)
  return (
    <div className="world-popup" role="status">
      <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-popbox">
        <div className={`world-poptitle ${run.soft ? 'good' : 'bad'}`}>{run.soft ? t('worldRunSoft') : run.water ? t('worldRunSplash') : t('worldRunHard')}</div>
        <ul className="world-poprows">
          {rows.map((r, i) => {
            const on = el >= 0.5 + i * gap, v = shown(i, r.v);
            return <li key={i} className={`${r.tone ?? ''} ${i === rows.length - 1 ? 'total' : ''}`} style={{ visibility: on ? 'visible' : 'hidden' }}><span>{r.label}</span><b>{v > 0 && i >= 3 && i < rows.length - 1 ? '+' : ''}{v}</b>{i === rows.length - 1 && coinsFor(v) > 0 && <em className="world-popcoins">+{coinsFor(v)}<img src={rawUrl('coin')} alt="" draggable={false} /></em>}</li>;
          })}
        </ul>
        <div className="world-popbtns" style={{ visibility: done ? 'visible' : 'hidden' }}>
          <PixelButton size="compact" scale={1} variant="green" style={{ touchAction: 'none' }} onClick={onClose}>{t('worldRunOk')}</PixelButton>
          <PixelButton size="compact" scale={1} variant="red" style={{ touchAction: 'none' }} onClick={onShop}>{t('worldShop')}</PixelButton>
        </div>
      </PixelFrame>
    </div>
  );
}

/** The shop: on the ground, before the throw. Boosts, the launch and paper tiers, and the one-run extras, each for coins. */
function PreflightShop({ hud, aiming, open, onClose, coins, boosts, up, onBuyBoost, onBuy, t }: { hud: MutableRefObject<Hud>; aiming: () => boolean; open: boolean; onClose: () => void; coins: number; boosts: () => number; up: Upgrades; onBuyBoost: () => void; onBuy: (id: ShopId) => void; t: (k: Key) => string }) {
  const [state, setState] = useState({ landed: false, aiming: false, boosts: 0 });
  useEffect(() => { const id = setInterval(() => setState(p => { const n = { landed: hud.current.landed, aiming: aiming(), boosts: boosts() }; return n.landed === p.landed && n.aiming === p.aiming && n.boosts === p.boosts ? p : n; }), 150); return () => clearInterval(id); }, [hud, aiming, boosts]);
  if (!open || !state.landed || state.aiming) return null;
  type Row = { key: string; name: string; desc: string; price: number | null; can: boolean; buy: () => void };
  const tierRow = (id: 'launch' | 'paper' | 'rocket', Name: string): Row => {
    const n = up[id], max = TIERS[id].prices.length, o = shopOffer(id, up, coins);
    return { key: id, name: t(`worldShop${Name}${Math.min(n + 1, max)}` as Key), desc: t(`worldShop${Name}Desc` as Key), price: o.price, can: o.canBuy, buy: () => onBuy(id) };
  };
  const stockRow = (id: 'insurance' | 'float' | 'double' | 'heatshield', Name: string): Row => {
    const o = shopOffer(id, up, coins);
    return { key: id, name: `${t(`worldShop${Name}` as Key)} x${up[id]}`, desc: t(`worldShop${Name}Desc` as Key), price: o.price, can: o.canBuy, buy: () => onBuy(id) };
  };
  const rows: Row[] = [
    { key: 'boost', name: `${t('worldBoost')} x${state.boosts}`, desc: t('worldShopBoostDesc'), price: BOOST_PRICE, can: coins >= BOOST_PRICE && state.boosts < MAX_BOOSTS, buy: onBuyBoost },
    tierRow('launch', 'Launch'), tierRow('paper', 'Paper'), tierRow('rocket', 'Rocket'),
    stockRow('insurance', 'Insurance'), stockRow('float', 'Float'), stockRow('double', 'Double'), stockRow('heatshield', 'Heatshield'),
  ];
  return (
    <div className="wui wui-shop">
      <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="world-shopbox" aria-label={t('worldShop')}>
        <div className="world-shophead">
          <span className="world-shopcoins"><img src={rawUrl('coin')} alt="" draggable={false} />{coins}</span>
          <span className="world-shoptitle">{t('worldShop')}</span>
          <PixelButton size="compact" scale={1} variant="red" aria-label={t('worldClose')} style={{ touchAction: 'none' }} onClick={onClose}>x</PixelButton>
        </div>
        <ul className="world-shoplist">
          {rows.map(r => (
            <li key={r.key}>
              <span className="world-shopname"><b>{r.name}</b><small>{r.desc}</small></span>
              {r.price === null
                ? <span className="world-shopmax">{t('worldShopMax')}</span>
                : <PixelButton size="compact" scale={1} variant={r.can ? 'green' : 'red'} disabled={!r.can} style={{ touchAction: 'none' }} onPointerDown={e => { e.stopPropagation(); r.buy(); }}>{r.price}<img className="world-shopcoin" src={rawUrl('coin')} alt="" draggable={false} /></PixelButton>}
            </li>
          ))}
        </ul>
      </PixelFrame>
    </div>
  );
}

function ThrowButton({ hud, label, shopLabel, orbitLabel, onOrbit, looking, lead, trail, hidden, power, onPress, onShop }: { hud: MutableRefObject<Hud>; lead?: ReactNode; label: string; shopLabel: string; orbitLabel?: string; onOrbit?: () => void; looking: boolean; trail?: ReactNode; hidden: boolean; power: () => number | null; onPress: (clientX: number) => void; onShop: () => void }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => { const id = setInterval(() => setLanded(hud.current.landed), 200); return () => clearInterval(id); }, [hud]);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {   // while the throw is held, the button itself is the power meter: it fills left to right as the power swings up and down
    const id = setInterval(() => { const p = power(), w = wrap.current; if (!w) return; if (p === null) w.removeAttribute('data-aim'); else { w.setAttribute('data-aim', p < 0.7 ? 'low' : p < 0.95 ? 'mid' : 'high'); w.style.setProperty('--pw', String(p)); } }, 50);
    return () => clearInterval(id);
  }, [power, landed, hidden]);
  if (!landed || hidden) return null;
  return <div className="wui wui-throw"><div className="wui-row">{looking && lead}<div className="world-throwcol"><span ref={wrap} className="world-throwwrap"><PixelButton size="compact" scale={1} variant="green" style={{ touchAction: 'none' }} onPointerDown={e => onPress(e.clientX)}>{label}</PixelButton><span className="world-throwfill" /></span>{orbitLabel && onOrbit && <PixelButton size="compact" scale={1} variant="green" onClick={onOrbit}>{orbitLabel}</PixelButton>}<PixelButton size="compact" scale={1} variant="red" style={{ touchAction: 'none' }} onClick={onShop}>{shopLabel}</PixelButton></div>{looking && trail}</div></div>;
}

/** The second joystick, on foot: a stick for looking round (sideways turns, up and down tips the view). Its own knob, written to `stick`. */
function LookStick({ stick, label, bare }: { stick: MutableRefObject<{ dx: number; dy: number }>; label: string; bare?: boolean }) {
  const box = useRef<HTMLDivElement>(null), knob = useRef<HTMLImageElement>(null), on = useRef(false);
  const set = (dx: number, dy: number) => { stick.current = { dx, dy }; if (knob.current) knob.current.style.transform = `translate(${dx * 20}%, ${dy * 20}%)`; };
  const move = (e: RPointerEvent) => { const r = box.current!.getBoundingClientRect(), R = r.width / 2; let dx = (e.clientX - r.left - R) / (R * 0.8), dy = (e.clientY - r.top - R) / (R * 0.8); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } set(dx, dy); };
  const up = () => { on.current = false; set(0, 0); };
  useEffect(() => () => { stick.current = { dx: 0, dy: 0 }; }, [stick]);
  return (
    <div ref={box} className="world-joy world-joy-look" role="group" aria-label={label} style={bare ? { margin: 0 } : { marginRight: 0, marginLeft: 'calc(28 * var(--u))' }}
      onPointerDown={e => { on.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); move(e); }} onPointerMove={e => { if (on.current) move(e); }} onPointerUp={up} onPointerCancel={up}>
      <img className="world-joybase" src={rawUrl('joystick_base')} alt="" draggable={false} />
      <img ref={knob} className="world-knob" data-travel="20" src={rawUrl('joystick_knob')} alt="" draggable={false} />
    </div>
  );
}

/** A piece of text from the HUD numbers, re-read 4 times a second; only this tiny component re-renders when it changes. */
/** The time of day: follows the clock while it runs, and sets it when you drag. */
function TimeSlider({ hud, label, onSet }: { hud: MutableRefObject<Hud>; label: string; onSet: (hour: number) => void }) {
  const [val, setVal] = useState(() => hud.current.hour);
  const touched = useRef(0);
  useEffect(() => {
    const id = setInterval(() => { if (performance.now() - touched.current > 800) setVal(hud.current.hour); }, 250);
    return () => clearInterval(id);
  }, [hud]);
  const v = Math.max(0, Math.min(24, ((val % 24) + 24) % 24));
  return <div className="world-slider"><span>{label}</span><PixelSlider min={0} max={24} step={0.25} value={v} onChange={h => { touched.current = performance.now(); setVal(h); onSet(h >= 24 ? 0 : h); }} label={label} valueText={clockText(v)} /><b>{clockText(v)}</b></div>;
}

/** Where the plane is, in words: over a named water, or how far and which way from the nearest one. */
function placeText(x: number, y: number, t: TFn): string {
  const w = lakeWatersFrom(x, y)[0];
  if (!w) return '';
  return w.tiles < 12 && lakeWaterAt(x, y) !== LAKE_LAND ? t('worldPlaceOver' as Key, { name: w.name }) : t('worldPlaceNear' as Key, { km: tilesToKm(w.tiles).toFixed(1), dir: compass(w.dx, w.dy), name: w.name });
}
/** Every named water, nearest first, with its distance and direction from the plane. */
function WatersList({ hud, t, onClose }: { hud: MutableRefObject<Hud>; t: TFn; onClose: () => void }) {
  const [pos, setPos] = useState({ x: hud.current.x, y: hud.current.y });
  useEffect(() => { const id = setInterval(() => setPos(p => (p.x === hud.current.x && p.y === hud.current.y ? p : { x: hud.current.x, y: hud.current.y })), 500); return () => clearInterval(id); }, [hud]);
  const list = lakeWatersFrom(pos.x, pos.y);
  return (
    <PixelFrame theme="green_ornate" scale={1} className="wui-waters" onClick={onClose} style={{ position: 'absolute', top: 70, right: 8, zIndex: 30, maxHeight: '60%', overflowY: 'auto', padding: '8px 10px', maxWidth: '85%' }}>
      <div>{t('worldHere' as Key, { x: pos.x, y: pos.y })}</div>
      <div className="muted small">{t('worldWaters' as Key).toUpperCase()}</div>
      {list.map(w => <div key={w.name} className="small">{w.name} - {tilesToKm(w.tiles).toFixed(1)} km {compass(w.dx, w.dy)}</div>)}
    </PixelFrame>
  );
}
function HudText({ hud, pick }: { hud: MutableRefObject<Hud>; pick: (h: Hud) => string }) {
  const [text, setText] = useState(() => pick(hud.current));
  useEffect(() => {
    const read = () => { const n = pick(hud.current); setText(p => (p === n ? p : n)); };
    read();
    const id = setInterval(read, 250);
    return () => clearInterval(id);
  }, [hud, pick]);
  return <>{text}</>;
}

// ---- helpers ------------------------------------------------------------------------------------------------------------

/** How much of a sheet cell is empty under its art (0..1 of the cell's height): bushes and rocks do not reach the cell's bottom, so drawn at the tile's base they would hover. */
const padCache = new WeakMap<HTMLImageElement, Map<number, number>>();
/** The share of an item picture's height that is empty under the art (so a stone stands on the ground instead of floating above it). */
const itemPadCache = new WeakMap<HTMLImageElement, number>();
function itemBottomPad(img: HTMLImageElement): number {
  const hit = itemPadCache.get(img); if (hit !== undefined) return hit;
  let pad = 0;
  try {
    const w = img.naturalWidth || 64, h = img.naturalHeight || 64, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, w, h).data;
    let last = h - 1; for (; last > 0; last--) { let any = false; for (let x = 0; x < w && !any; x++) any = d[(last * w + x) * 4 + 3] > 40; if (any) break; }
    pad = (h - 1 - last) / h;
  } catch { pad = 0; }
  itemPadCache.set(img, pad); return pad;
}
function bottomPad(img: HTMLImageElement, cell: readonly [number, number]): number {
  let m = padCache.get(img); if (!m) padCache.set(img, m = new Map());
  const key = cell[1] * 64 + cell[0], hit = m.get(key); if (hit !== undefined) return hit;
  let pad = 0;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = TILE_PX;
    const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(img, cell[0] * TILE_PX, cell[1] * TILE_PX, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);
    const d = c.getImageData(0, 0, TILE_PX, TILE_PX).data;
    let last = TILE_PX - 1; for (; last > 0; last--) { let any = false; for (let x = 0; x < TILE_PX && !any; x++) any = d[(last * TILE_PX + x) * 4 + 3] > 40; if (any) break; }
    pad = (TILE_PX - 1 - last) / TILE_PX;
  } catch { pad = 0; }
  m.set(key, pad); return pad;
}

// the decorative sky: low-frequency noise picks the cloud banks, a share of the cells inside a bank hold one whole cloud picture (bigger toward the core).
// Drift shifts the noise field itself, so the sky is endless and fills in from every edge. The 3D view and the flat canvas share these numbers.

const calm0 = (wv: number) => wv < 0.02;
/** The 3D sky: three kinds of cloud, each in its own band of heights (tiles above the ground), generated inside a sphere of SKY_R tiles round the plane
 *  (so a climbing plane leaves the cumulus behind and meets the stratocumulus, then the cirrus). Each band is a drifting grid of cells: noise picks the banks,
 *  and a share of the cells in a bank hold one cloud at a jittered spot. `sprite` indexes the atlas's clouds: 0..2 cumulus, 3..5 stratocumulus, 6..7 cirrus. */
const SKY_R = 360;
const SKY_MIN_BASE = 24;   // the lowest the underside of any sky cloud may hang above the ground (tiles)   // about 2 km: a tile is some 5.5 m of height
const SKY_BANDS = [
  { cell: 34, z0: 30, z1: 60, nz: 2, w: [18, 36], keep: 0.34, alpha: 0.92, s0: 0, s1: 3, drift: 0.9, off: 0 },
  { cell: 70, z0: 70, z1: 140, nz: 2, w: [50, 100], keep: 0.34, alpha: 0.8, s0: 3, s1: 6, drift: 1.8, off: 5000 },
  { cell: 120, z0: 170, z1: 300, nz: 2, w: [120, 210], keep: 0.4, alpha: 0.58, s0: 6, s1: 8, drift: 3.2, off: 9000 },
];
function emitSkyClouds(emit: (x: number, y: number, z: number, w: number, sprite: number, alpha: number) => void, seed: number, px: number, py: number, pz: number, anim: number, off: { x: number; y: number }[]) {
  SKY_BANDS.forEach((b, bi) => {
    const dz = (b.z1 - b.z0) / b.nz;
    for (let zi = 0; zi < b.nz; zi++) {
      const u0 = Math.floor((px - SKY_R - off[bi].x) / b.cell) - 1, u1 = Math.ceil((px + SKY_R - off[bi].x) / b.cell) + 1;
      const v0 = Math.floor((py - SKY_R - off[bi].y) / b.cell) - 1, v1 = Math.ceil((py + SKY_R - off[bi].y) / b.cell) + 1;
      for (let nv = v0; nv <= v1; nv++) for (let nu = u0; nu <= u1; nu++) {
        const bank = valueNoise01((nu + b.off) * 0.2, (nv + b.off) * 0.2, seed + zi * 131);
        if (bank < 0.45 || hash01(nu, nv, seed, 60 + bi * 4 + zi) > b.keep) continue;
        const x = (nu + hash01(nu, nv, bi * 2 + zi, 11)) * b.cell + off[bi].x, y = (nv + hash01(nu, nv, bi * 2 + zi, 12)) * b.cell + off[bi].y;
        const w = (b.w[0] + hash01(nu, nv, bi * 2 + zi, 15) * (b.w[1] - b.w[0])) * (0.85 + 0.3 * Math.min(1, (bank - 0.45) / 0.3));
        const z = Math.max(SKY_MIN_BASE + w * CLOUD_ASPECT * 0.5, b.z0 + (zi + hash01(nu, nv, bi * 2 + zi, 13)) * dz + Math.sin(anim * 0.1 + hash01(nu, nv, bi, 14) * 10) * 1.5);   // (never lower than the minimum, underside included)
        const d = Math.hypot(x - px, y - py, z - pz);
        if (d > SKY_R) continue;
        const edge = 1 - sstep(d, SKY_R * 0.8, SKY_R);                    // (a cloud fades in at the rim of the sphere instead of popping)
        emit(x, y, z, w, b.s0 + Math.floor(hash01(nu, nv, bi * 2 + zi, 16) * (b.s1 - b.s0)), b.alpha * edge);
      }
    }
  });
}

/** 100x100 minimap, 2 tiles per pixel: explored land is drawn dim, the part near the plane bright, the rest stays black (Android's two-pass minimap). */
/** Is the point inside a very wide V ahead of the plane (80 degrees either side of its heading)? The arrows pick the nearest target in it, so they name the next one on the way. */
/** The launch power meter: while the throw is held it swings up and down (0.25 .. 1, a full swing in 2.4 s); where it is when you let go is the power. */
const aimPower = (t: number) => { const p = (t / 1.2) % 2; return 0.25 + 0.75 * (p < 1 ? p : 2 - p); };
/** The pixel font for every bit of text drawn on the canvas. */
const NO_SCORES: RunScore[] = [];
/** Real metres a tile covers across the ground in the world that is open, for the distance readouts: the Lake District maps' own, elsewhere a tile is a metre. Heights are not converted: every height on the screen is in the altimeter's metres (the glider's, drawn 0.18 tiles each), so they can be compared. */
const hudUnits = { across: 1 };
function setHudUnits(w: World) {
  const d = lakeData();
  if (w.kind === 'lakedistrict' && d) hudUnits.across = d.tileM;
  else if (w.realTerrain && d) hudUnits.across = d.tileM;
  else hudUnits.across = 1;
}
const realDist = (tiles: number) => Math.round(tiles * hudUnits.across);
/** A hoop's or a sky ladder rung's height as its label shows it, the way the altimeter does (metres above the sea, in km past 1000): h is in tiles above the ground, gnd the ground's height in the altimeter's metres. */
const altText = (h: number, gnd: number) => { const m = Math.round(h / 0.18 + gnd); return m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`; };
/** Trees, bushes and rocks on the Lake District maps are drawn at about real size against the 50 m tiles (about 10 to 40 m tall) instead of 1 to 4 tiles; other worlds keep the old size. */
/** The plane lengths you can choose between (m): a real paper plane first. */
const BUSH_K = 0.7, ROCK_K = 0.3;   // a bush and a rock are drawn this fraction of a tree's size (a bush is about a metre across, a stone less)
const CHASE_DEFAULT_LENGTHS = 14;   // plane lengths: the farthest the cameras sit from the plane at their usual zoom
const CHASE_MIN_LENGTHS = 2.2;   // plane lengths: how close the chase camera can be to the plane at full zoom
const CAM_EXP = 0.6;   // how fast the chase camera backs off as the plane gets bigger: 0 = one fixed distance, 1 = the plane keeps one size on screen
/** The chase camera's scale for a plane of scale `planeK`, given the scale `ref` of the smallest setting. The smallest sizes all sit at one distance (the plane is simply smaller on screen); bigger ones push the camera out a little, smoothly, so it is never inside the plane and the plane still looks bigger the bigger it is set. */
const chaseCamScale = (planeK: number, ref: number) => { const r = Math.max(CAM_MIN, ref); return Math.max(r, r * Math.pow(Math.max(planeK, 1e-6) / r, CAM_EXP)); };
const CAM_MIN = 0.1;   // the camera's distances (chase, free, flyby, nose view) follow the plane's size, down to this fraction of the usual
const LAKE_DECO_MIN = 0.25;   // ...but never below this many tiles per unit of scale, or on the 50 m map they shrink to a few pixels
const LAKE_DECO_M = 10;   // metres per unit of decoration scale (so scale 1..4 is 10..40 m): the factor is this over the map's metres per tile (1.0 on Coniston at 10 m), floored at LAKE_DECO_MIN (so 0.25 on the 50 m map, where 10 / 50 would be 0.2)
const PXF = "'Press Start 2P', ui-monospace, monospace";
const CONE = (80 * Math.PI) / 180;
const inCone = (f: Flight, x: number, y: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(-(y - f.y), x - f.x) - f.course), Math.cos(Math.atan2(-(y - f.y), x - f.x) - f.course))) <= CONE;

interface MiniMark { x: number; y: number; kind: 'hoop' | 'done' | 'heat' | 'relic' | 'ghost'; r: number }
/** The minimap's memory: each explored chunk's 16 x 16 terrain, read once (the eco marks a changed chunk and it is read again), and one image reused for every draw. */
class MiniCache {
  terr = new Map<number, Uint8Array>(); img: ImageData | null = null;
  lay = new Map<number, Int8Array>();   // a terraced world's layers per chunk tile (they never change, so they outlive the terrain copies)
  /** A chunk's terrain for the maps, with its layers on a terraced world. */
  read(world: World, cx: number, cy: number) {
    const key = tileKey(cx, cy);
    if (world.field) { const m = world.chunkMap(cx, cy); this.terr.set(key, m.t); if (!this.lay.has(key)) this.lay.set(key, m.l); return m.t; }   // (a hilly world: read tile by tile, see `chunkMap`: the full chunk was a 17 ms hitch)
    const t = world.chunkTerrain(cx, cy); this.terr.set(key, t);
    return t;
  }
}
/** A terraced map pixel (written into d at o): the band colour of its layer, lit from the north-west by the steps to its left and above it, so the map reads as contours. */
const BAND_TINT = Array.from({ length: 64 }, (_, i) => bandTint(i));
function terracePixel(d: Uint8ClampedArray, o: number, t: Terrain, l: number, left: number, up: number, k: number, scale = 1) {
  const c = MINI_RGB[t];
  let r = c[0], g = c[1], b = c[2];
  if (t === GRASS) { const bt = BAND_TINT[Math.max(0, Math.min(63, l))]; r *= bt[0]; g *= bt[1]; b *= bt[2]; }
  else if (t === SAND && (l & 1)) { r *= 0.93; g *= 0.93; b *= 0.93; }
  if (t !== WATER) {
    const rel = Math.min(2.4, 1 + 0.3 * Math.log2(Math.max(1, scale)));   // a pixel covers more ground the further out the map is, so its steps are rarer and the relief has to speak louder
    k *= left > l || up > l ? 1 - 0.28 * rel : left < l || up < l ? 1 + 0.16 * rel : 1;
    if (l > 0 && (left < l && Math.floor(left / 5) < Math.floor(l / 5) || up < l && Math.floor(up / 5) < Math.floor(l / 5))) k *= 0.62;   // every fifth layer a stronger contour line, as on a topographic map
  }
  d[o] = r * k; d[o + 1] = g * k; d[o + 2] = b * k;
}
const MINI_RGB: Record<Terrain, [number, number, number]> = { 0: [15, 107, 140], 1: [232, 200, 138], 2: [74, 107, 34] };
const TREE_RGB = [22, 62, 24];   // the full-screen map's tree green
const HUD_C = newCanon();   // (the readout shows the canonical place: on a globe the unrolled one only counts the laps)
/** The key an explored chunk is kept under: on a globe its canonical chunk's (a place seen on one lap is seen on every lap, and past a pole). */
const exKey = (cx: number, cy: number): number => { const [a, b] = canonChunk(cx, cy); return tileKey(a, b); };
/** The plane as it is saved: at its canonical place (the net coordinates of the face it is over; a point just past a cut edge is moved onto the neighbour face and the heading turned with it). */
/** The spawn point set from the Debug menu, kept in this browser for each world. */
const spawnKey = (id: string) => `scrypture:spawn:${id}`;
function loadSpawn(id: string): { x: number; y: number; heading: number } | null {
  try { const r = JSON.parse(localStorage.getItem(spawnKey(id)) ?? 'null'); return r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.heading) ? { x: r.x, y: r.y, heading: r.heading } : null; } catch { return null; }
}
function saveSpawn(id: string, p: { x: number; y: number; heading: number }) { try { localStorage.setItem(spawnKey(id), JSON.stringify(p)); } catch { /* private mode */ } }
function savedPlane(x: number, y: number, heading: number, pitch: number, landed: boolean) {
  const c = canonInto(x, y, newCanon());
  let h = heading;
  if (c.moved) { const [dx, dy] = turnVector(Math.cos(heading), -Math.sin(heading), c); h = Math.atan2(-dy, dx); }
  return { x: c.x, y: c.y, heading: h, pitch, ...(landed ? { landed: true } : {}) };
}
/** The far face meshes' step in tiles: about size/105, and one that divides the size exactly (else the last vertex stops short of the face edge and a crack opens between faces). */
function faceStepFor(size: number): number {
  const want = Math.max(1, size / 105); let best = 1;
  for (let d = 1; d <= size; d++) if (size % d === 0 && Math.abs(d - want) < Math.abs(best - want)) best = d;
  return best;
}
const ECL_SEEN = { tot: false, mw: false };   // (an eclipse seen in total this visit: the achievement is asked once, not every frame)
const MINI_CN = newCanon();
const MINI_ROW = new Int16Array(100);   // (a map pixel with no layer: unexplored; the minimap's last row of layers)
const MINI_NEW_MAX = 24;   // chunks read per draw at most (a big jump of the map fills in over a few draws, not one long frame)
const MINI_NEW_MS = 2;   // ...and for at most this long
/** Minimap zoom (tiles per pixel) from which the map opens full screen and time stops (zoom steps 3 to 5): one pixel is a quarter chunk or more, far too many chunks to read while flying. */
const BIG_MAP_SCALE = 4;
/** The full-screen map's state: filled a few rows a frame, from the plane's spot at the time it opened. */
/** Draw the minimap; true when some chunks were not read yet and it should be drawn again soon. */
function drawMinimap(cv: HTMLCanvasElement, cache: MiniCache, world: World, explored: Set<number>, f: Flight, cx0: number, cx1: number, cy0: number, cy1: number, scale: number, marks: MiniMark[] = [], noNew = false): boolean {   // noNew: fast and high (a rocket): chunks not read yet stay dark instead of being generated, so the map costs a fixed few ms
  if (world.kind === 'lakedistrict') {   // the whole map, shrunk to fit (see lakeOverview), with the plane on it
    const ov = lakeOverview(), g = cv.getContext('2d')!;
    if (ov) {
      const k = Math.min(100 / ov.width, 100 / ov.height), w = ov.width * k, h = ov.height * k, ox = (100 - w) / 2, oy = (100 - h) / 2;
      g.fillStyle = '#0a1a2a'; g.fillRect(0, 0, 100, 100); g.imageSmoothingEnabled = true; g.drawImage(ov, ox, oy, w, h);
      const px = ox + (f.x + (ov.width >> 1) + 0.5) * k, py = oy + (f.y + (ov.height >> 1) + 0.5) * k, dx = Math.cos(f.heading), dy = -Math.sin(f.heading), qx = -dy, qy = dx;
      g.beginPath(); g.moveTo(px + dx * 6, py + dy * 6); g.lineTo(px - dx * 3.5 + qx * 3.5, py - dy * 3.5 + qy * 3.5); g.lineTo(px - dx * 1.2, py - dy * 1.2); g.lineTo(px - dx * 3.5 - qx * 3.5, py - dy * 3.5 - qy * 3.5); g.closePath();
      g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineJoin = 'round'; g.stroke();
      return false;
    }
  }
  const g = cv.getContext('2d')!;
  if (!cache.img) cache.img = g.createImageData(100, 100);
  const img = cache.img, d = img.data, fx = Math.round(f.x), fy = Math.round(f.y), t0 = performance.now();
  if (cache.terr.size > 6000) { cache.terr.clear(); cache.lay.clear(); }   // (a long flight: forget it all rather than grow without end)
  const direct = scale >= CHUNK / 2;   // (zoomed far out a chunk is a pixel or two: read those tiles straight, reading whole chunks would be far more work)
  let made = 0, left = false, lastKey = NaN, seen = false, terr: Uint8Array | null | undefined = null, near = false, bx = 0, by = 0, lay: Int8Array | undefined, prevL = NO_LAYER;
  const hills = !!world.field, rowL = MINI_ROW.fill(NO_LAYER);
  const globe = isCube();
  for (let j = 0; j < 100; j++) { const y0 = Math.floor(fy + (j - 50) * scale); prevL = NO_LAYER; for (let i = 0; i < 100; i++) {
    let x = Math.floor(fx + (i - 50) * scale), y = y0;
    if (globe) { canonInto(x, y0, MINI_CN); x = Math.floor(MINI_CN.x); y = Math.floor(MINI_CN.y); }   // (a pixel in a void of the unrolled cube is the place the globe has there: the map reads as one surface over the edges)
    const cx = chunkOf(x), cy = chunkOf(y), key = tileKey(cx, cy), o = (j * 100 + i) * 4;
    if (key !== lastKey) {   // (the same chunk for many pixels in a row: looked up once)
      lastKey = key; bx = cx * CHUNK; by = cy * CHUNK; seen = explored.has(exKey(cx, cy)); terr = null;
      if (!direct) {   // (a chunk's ground is read once and kept, scanned or not: the dim picture of what has not been scanned costs one read a chunk, never a noise sample a pixel, which stalled the frame every second)
        terr = cache.terr.get(key);
        if (!terr && !noNew) {
          if (made < MINI_NEW_MAX && (made === 0 || performance.now() - t0 < MINI_NEW_MS)) { made++; terr = cache.read(world, cx, cy); }
          else left = true;
        }
      }
      near = cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1;
      lay = terr && hills ? cache.lay.get(key) : undefined;
    }
    if (!terr && !(direct && seen)) { d[o] = d[o + 1] = d[o + 2] = 10; d[o + 3] = 255; rowL[i] = prevL = NO_LAYER; continue; }   // (nothing read for it yet)
    if (!seen) {   // not scanned yet: the biome there, dark (the ground is a guess until the plane has been over it)
      const ti = (y - by) * CHUNK + (x - bx);
      if (hills) { const l = lay ? lay[ti] : 0; terracePixel(d, o, terr![ti] as Terrain, l, l, l, 0.32, scale); }
      else { const c = MINI_RGB[terr![ti] as Terrain]; d[o] = c[0] * 0.32; d[o + 1] = c[1] * 0.32; d[o + 2] = c[2] * 0.32; }
      d[o + 3] = 255; rowL[i] = prevL = NO_LAYER; continue;
    }
    const ti = (y - by) * CHUNK + (x - bx), k = near ? 1 : 0.55;
    if (hills) {
      const l = lay ? lay[ti] : world.mapLayer(x, y), tt = terr ? terr[ti] as Terrain : world.mapSample(x, y, l);
      terracePixel(d, o, tt, l, prevL === NO_LAYER ? l : prevL, rowL[i] === NO_LAYER ? l : rowL[i], k, scale); d[o + 3] = 255; rowL[i] = prevL = l; continue;
    }
    const c = MINI_RGB[terr ? terr[ti] as Terrain : world.mapSample(x, y)];
    d[o] = c[0] * k; d[o + 1] = c[1] * k; d[o + 2] = c[2] * k; d[o + 3] = 255;
  } }
  g.putImageData(img, 0, 0);
  for (const m of marks) {
    const i = (m.x - f.x) / scale + 50, j = (m.y - f.y) / scale + 50;
    if (i < -4 || i > 104 || j < -4 || j > 104) continue;
    if (m.kind === 'relic') { g.fillStyle = '#7ff0ff'; g.fillRect(Math.round(i) - 1, Math.round(j) - 1, 3, 3); g.fillStyle = '#0a3a44'; g.fillRect(Math.round(i), Math.round(j), 1, 1); }
    else if (m.kind === 'heat') { const rr = Math.max(2.5, Math.min(7, m.r / scale)); g.fillStyle = 'rgba(255,140,40,0.45)'; g.fillRect(Math.round(i - rr), Math.round(j - rr / 2), Math.round(rr * 2), Math.round(rr)); g.fillStyle = 'rgba(255,200,90,0.9)'; g.fillRect(Math.round(i) - 1, Math.round(j) - 1, 3, 3); }
    else if (m.kind === 'ghost') { g.fillStyle = '#10263a'; g.fillRect(Math.round(i) - 2, Math.round(j) - 2, 5, 5); g.fillStyle = '#9edcff'; g.fillRect(Math.round(i) - 1, Math.round(j) - 1, 3, 3); }
    else { g.fillStyle = m.kind === 'done' ? 'rgba(140,255,140,0.7)' : '#ffd54f'; g.fillRect(Math.round(i) - 2, Math.round(j) - 1, 5, 3); g.fillStyle = m.kind === 'done' ? 'rgba(20,80,20,0.9)' : '#7a4a00'; g.fillRect(Math.round(i) - 1, Math.round(j), 3, 1); }
  }
  const dx = Math.cos(f.heading), dy = -Math.sin(f.heading), px = -dy, py = dx;   // the plane: an arrow pointing the way it flies (north is up)
  g.beginPath(); g.moveTo(50 + dx * 7, 50 + dy * 7); g.lineTo(50 - dx * 4 + px * 4.5, 50 - dy * 4 + py * 4.5); g.lineTo(50 - dx * 1.5, 50 - dy * 1.5); g.lineTo(50 - dx * 4 - px * 4.5, 50 - dy * 4 - py * 4.5); g.closePath();
  g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineJoin = 'round'; g.stroke();
  return left;
}

/** Warm what a world needs (sprites, plane model, the tile sheet) so opening one from Home does not wait on them. */
export function preloadWorld() {
  loadCloudSprites().catch(() => {}); loadFireSprites().catch(() => {}); loadBeaverSprites().catch(() => {}); loadPlaneModel().catch(() => {});
  const im = new Image(); im.src = SHEET_URL;
}
