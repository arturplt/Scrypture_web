import type { Cut } from './torchRelief';
import { buzz } from '../audio/haptics';
import { uiPlay } from '../audio/uiSound';
import { cancel, createSkyTorch, edgeAt, freeSpot, goFishing, goThrough, passing, setBlocks, heightOf, HOP, jump, newParty, partyAt, perform, setDrowsy, shownAct, stepParty, TICKS, together, useCrate, walkTo, type ArthurAct, type Body, type Gesture, type Move, type Steer, type TorchAct } from '../domain/arthur';
import { actions, store } from '../data/hooks';
import { backAt, castFrom, newFishing, useRod, type FishEvent, type Fishing } from '../domain/fishing';
import { effectiveLang, makeT, type Key } from '../i18n';
import { drawFishing, drawRings, FLOAT, fishingPanel, words, type FishingView, type Ring } from './penFishing';
import { BACK, MEADOW_SPAN } from '../domain/penMeadow';
import { CHUNK } from '../domain/penWorld';
import { arriving, BEFORE, frontWay, INTO, leaving, stepPass } from '../domain/penPassage';
import { roomLevel } from '../domain/valley';
import { lightOutdoors, type Flame, type Relief } from './actorLight';
import { createActors } from './arthurActors';
import { savedOutfit } from './outfit';
import { createPoseMaker, poseKey, standsIn } from './poseMaker';
import { pickMark } from './penMarker';
import { penFlag } from './penPerf';
import { HATCH, HOLE } from './penRooms';
import { penView, type Door, type Doorway, type PenActors, type PenProjection } from './penView';

const TAU = Math.PI * 2, TURNS = 24, TILT = -.35;
const SHADOW = '#203d396b';
/** indoors: how far below the foot of the wall they can go, how deep the floor is, how near the walls */
export const IN_BACK = 6;
const IN_SPAN = 56, IN_HALF = 150;
/** Poses kept ready: each is a small canvas with the way its pixels face, drawn once by the software renderer. */
const KEPT = 490;
/** how long (seconds) somebody is shown in the pose before while the worker draws the next; then the page draws it itself */
const WAIT = .12;
type Kind = 'arthur' | 'bobr' | 'crate';
interface Pose extends Relief { canvas: HTMLCanvasElement; /** the ground under him, in the picture */ foot: readonly number[]; /** the torch's flame: x, y, how near, and its flicker in percent */ lamp: readonly number[] | null; /** the end of his rod */ tip: readonly number[] | null }

export interface ArthurLayer extends PenActors {
  /** where he is, as the Pen counts it: along the valley (Pen widths) and into the meadow (0 the back, 1 the front) */ readonly pos: number; readonly depth: number;
  /** put all three down here, the crate beside them */ place(pos: number, depth: number): void;
  /** `loot`: what lies on the ground outdoors; the id of what Bóbr has just got to, else -1 */ step(dt: number, steer: Steer, maxDepth: number, stay: boolean, loot?: readonly Loot[]): number;
  /** where something can lie on the meadow and be reached: the free place nearest to it (Pen widths, and 0..1 into the meadow) */ free(at: { x: number; depth: number }): { x: number; depth: number };
  /** out of sight: a game has the pen, or the binoculars are up */ suspend(on: boolean): void;
  use(): void;
  /** what he is at with the rod */ readonly fishing: Fishing | null;
  perform(move: Move): boolean;
  /** bedtime */ drowsy(on: boolean): void;
  /** which Bóbr follows (ui/arthurActors.d.ts) */ grow(stage: number): void;
  /** change Arthur's clothes (ui/arthurActors.d.ts) */ wear(outfit: string): void;
  /** he stoops for what was just picked up, once he stands still */ stoop(): void;
  /** what he could do now */ readonly state: { low: boolean; holding: boolean; crate: boolean; torch: boolean };
  /** he jumps; with the crate in his arms he sets it down instead */ jump(): void;
  /** forget where he was going; false if he was not going anywhere */ stop(): boolean;
  destroy(): void;
}

/** something lying on the ground: `x` along the valley and `depth` into the meadow, as BobrPen keeps them */
export interface Loot { id: number; x: number; depth: number }

/** how far to the side of a door he can be and still go through it with E (native pixels) */
const DOOR_REACH = 56;

/**
 * Arthur, Bóbr following him and the crate, drawn on their own canvas at the Pen's own pixel grid. BobrPen moves them (`step`) and NativePen draws them (`draw`),
 * in the same frame as the ground, so nothing slides. (Bóbr's own picture is hidden by `.pen[data-company]`, app.css.)
 */
export function mountArthur(cv: HTMLCanvasElement, onBobr: () => void): ArthurLayer {
  const g = cv.getContext('2d')!, poses = new Map<string, Pose>();
  // (building a Bóbr's models takes a moment: each stage is made once, when first wanted)
  const made = new Map<number, ReturnType<typeof createActors>>();
  const actorsOf = (stage: number) => { let a = made.get(stage); if (!a) made.set(stage, a = createActors(stage)); a.wear(outfit); return a; };
  let outfit = savedOutfit();
  let stage = 3, actors: ReturnType<typeof createActors> | null = null;
  const current = () => actors ??= actorsOf(stage);
  /** the door the triangle is over (null: it is over the crate, or nowhere) */
  let door: Door | null = null;
  const skyTorch = createSkyTorch();
  let out = newParty(0, 0), party = out, away = true, shown = false, rev = -1, clock = 0, carriedAt = 0, lidWas = -1, view: PenProjection | null = null;
  /** the room on show ('': outdoors), and where the crate stands when it is not in his arms */
  let here = '', crateAt = { room: '', x: out.crate.x, y: out.crate.y, a: out.crate.a };

  /** what is being gone through, what to do on the other side, the door they went in by, and whether they are just coming through */
  let way: Doorway | null = null, onward: (() => void) | null = null, wentIn: Doorway | null = null, through = false;

  /** rings and splashes on the water, and what is being said about the fishing */
  const rings: Ring[] = [];
  let word: { text: string; until: number; good: boolean } | null = null, atWater = false;
  const wording = (key: Key) => { const s = store.getState(); return makeT(effectiveLang(s.settings.language, s.stats.totalTasksCompleted))(key); };
  const tell = (key: Key, last = 1.6, good = false) => { word = { text: wording(key), until: clock + last, good }; };
  /** Off to the water with the rod: to `aim` (along the valley), or just ahead of him. False: there is no open water, or he has no hand free. */
  const angle = (aim?: number) => {
    const { water } = view ?? {};
    if (!water || here) return false;
    const from = castFrom(party.arthur.x, Math.sin(party.arthur.a), (x) => water.open(x), aim);
    if (!from || !goFishing(party, newFishing(from, (x) => water.lure(x)))) return false;
    word = null;
    return true;
  };
  /** the one thing he does with the rod in his hand; false: he is not fishing */
  const rod = () => {
    const f = party.fishing;
    if (!f) return false;
    if (f.stage === 'walk') return true;
    useRod(f);
    if (f.stage === 'fight') { uiPlay('bounce', .2 + .5 * f.strain); buzz('tap'); }
    return true;
  };
  /** what he holds up is written in the book as he lets it go: a trophy would cover it */
  let landed: { id: string; cm: number } | null = null;
  const book = () => { if (landed) { const { id, cm } = landed; landed = null; actions.caughtFish(id, cm); } };
  const fished = (e: FishEvent, f: Fishing) => {
    const x = f.spot;
    if (e === 'plop') { uiPlay('splash', .15); rings.push({ x, at: clock, id: 'WFX-02' }); }
    else if (e === 'nibble') { uiPlay('bounce', 0); rings.push({ x, at: clock, id: 'WFX-02' }); }
    else if (e === 'bite') { uiPlay('blip'); buzz('hit'); rings.push({ x, at: clock, id: 'WFX-03' }); word = null; }
    else if (e === 'run') { word = null; uiPlay('splash', .15); rings.push({ x: f.fish?.x ?? x, at: clock, id: 'WFX-03' }); }
    else if (e === 'early') tell('fishEarly');
    else if (e === 'missed') tell('fishMissed');
    else if (e === 'snapped') { uiPlay('snap'); buzz('fail'); tell('fishSnapped', 2); }
    else if (e === 'slipped') tell('fishMissed');
    else if (e === 'landed') { uiPlay('splash', .4); rings.push({ x: f.fish?.x ?? x, at: clock, id: 'WFX-03' }); word = null; }
    else if (e === 'caught' && f.fish) {
      const { id, name, cm } = f.fish, old = store.getState().fish?.[id];
      landed = { id, cm };
      uiPlay('hoop'); buzz('level');
      tell(!old ? 'fishNew' : cm > old.cm ? 'fishBest' : 'fishCaught', 2.7, true);
      caught = `${name} ${cm} cm`;
    } else if (e === 'home') { uiPlay('splash', .3); rings.push({ x: backAt(f) - f.side * 5, at: clock, id: 'WFX-03' }); }
  };
  let caught = '', fishingWas: typeof party.fishing = null;

  const show = (on: boolean) => {
    if (on === shown) return;
    shown = on;
    cv.style.visibility = on ? 'visible' : 'hidden';
  };
  /** the pose each of them was last shown in, and when the worker was last in time for him */
  const last = new Map<Kind, { pose: Pose; act: string; at: number }>();
  const keep = (key: string, p: Pose) => { if (poses.size >= KEPT) poses.delete(poses.keys().next().value!); poses.set(key, p); };
  const maker = penFlag('onpage') ? null : createPoseMaker(TAU / TURNS, TILT, () => ({ stage, outfit }), (key) => poses.has(key), ({ key, n, colour, normal, foot, lamp, tip }, wanted) => {
    const canvas = document.createElement('canvas'), img = new ImageData(new Uint8ClampedArray(colour.buffer as ArrayBuffer), n, n);
    canvas.width = canvas.height = n;
    canvas.getContext('2d')!.putImageData(img, 0, 0);
    const pose: Pose = { canvas, colour, normal, foot, lamp, tip }, [kind, act] = key.split('/');
    keep(key, pose);
    if (wanted) last.set(kind as Kind, { pose, act, at: clock });
  });
  const forget = () => { poses.clear(); last.clear(); maker?.forget(); };
  const pose = (kind: Kind, a: number, phase: number, act: ArthurAct | TorchAct): Pose => {
    const frames = framesOf(act), rot = Math.round(a * TURNS / TAU), f = Math.round(phase * frames), key = poseKey(kind, act, rot, f);
    let c = poses.get(key);
    if (c) { poses.delete(key); poses.set(key, c); }   // (the ones unused for longest go first)
    const had = last.get(kind);
    if (kind !== 'crate' && maker?.live) {
      maker.ask({ kind, act, rot, f, frames }, !c);
      if (!c && had && standsIn(had.act, act) && clock - had.at < WAIT) return had.pose;
    }
    if (!c) keep(key, c = current().scan(kind, rot * TAU / TURNS, TILT, act, f / frames));
    if (had?.pose !== c || had.act !== act) last.set(kind, { pose: c, act, at: clock }); else had.at = clock;
    return c;
  };
  const framesOf = (act: string) => act in TICKS ? Math.round(TICKS[act as Gesture] / 2) : act === 'Idle' ? 12 : act === 'Hold torch' || act === 'Torch crouch' ? 24 : act === 'Run' || act === 'Torch run' ? 14 : 18;
  // Each of them is lit where it stands, by the way its pixels face: by the lamps in a room, by the sun or the moon outdoors, and by the torch.
  /** the torch: where its flame is in the picture of the ground, how near, how high; `power` rises and sinks as it is taken out and put away */
  const torch = { x: 0, y: 0, high: 40, foot: 0, out: 12, power: 0, flicker: 1 };
  const lit = new Map<Kind, { c: HTMLCanvasElement; g: CanvasRenderingContext2D; img: ImageData; to: Uint32Array; of: HTMLCanvasElement | null; key: string }>();
  /** Somebody in a doorway: only what the opening leaves to be seen, darker the further in, his head going under the lintel as he crosses the step. */
  let inn: HTMLCanvasElement | null = null, stencil: HTMLCanvasElement | null = null;
  const blit = (c: HTMLCanvasElement, x: number, y: number, deep: number) => {
    const look = way?.look;
    if (!(deep > 0) || !look) { g.drawImage(c, x, y); return; }
    const n = c.width;
    inn ??= document.createElement('canvas'); stencil ??= document.createElement('canvas');
    inn.width = inn.height = stencil.width = stencil.height = n;
    const s = stencil.getContext('2d')!, i = inn.getContext('2d')!, mx = Math.round(look.x) - view!.left - x, my = top() + look.y - y;
    s.drawImage(look.mask, mx, my);
    const over = Math.round(24 * Math.max(0, 1 - deep * 2.6));
    if (over) s.fillRect(mx + look.x0, my + look.lintel - over, look.x1 - look.x0 + 1, over + 12);
    i.drawImage(c, 0, 0);
    i.globalCompositeOperation = 'source-atop';
    i.fillStyle = `rgba(10,7,19,${(Math.round(deep * 5) / 5 * .85).toFixed(2)})`;
    i.fillRect(0, 0, n, n);
    i.globalCompositeOperation = 'destination-in';
    i.drawImage(stencil, 0, 0);
    g.drawImage(inn, x, y);
  };
  /** how far into the doorway somebody is, 0..1 */
  const depthIn = (b: Body) => way?.look && passing(party) ? Math.max(0, Math.min(1, (way.y - b.y) / INTO)) : 0;
  /** What the edge of a hatch or a hole hides of whoever is on the ladder in it. */
  const clipTo = (high: number) => {
    if (!way || way.kind === 'door' || !passing(party)) return false;
    const x = Math.round(way.x) - view!.left, y = Y(way.y);
    if (way.kind === 'down' && high >= 0) return false;
    g.save(); g.beginPath();
    if (way.kind === 'down') { const back = y - HOLE.mid + HOLE.back; g.rect(0, 0, view!.W, back); g.rect(x - HOLE.half, back, HOLE.half * 2, HOLE.front - HOLE.back + 1); }
    else { const hatch = y - (way.top ?? 0); g.rect(0, hatch + HATCH, view!.W, view!.H); g.rect(x - 13, hatch, 26, HATCH); }
    g.clip();
    return true;
  };
  const Y = (y: number) => top() + Math.round(y);
  const put = (kind: Kind, p: Pose, footX: number, footY: number, up = 0, deep = 0) => {
    const n = p.canvas.width, ox = Math.round(p.foot[0]), oy = Math.round(p.foot[1]), x = footX - ox, y = footY - oy - Math.round(up);
    let s = lit.get(kind);
    if (!s) {
      const c = document.createElement('canvas'), cg = c.getContext('2d')!, img = cg.createImageData(n, n);
      c.width = c.height = n;
      lit.set(kind, s = { c, g: cg, img, to: new Uint32Array(img.data.buffer), of: null, key: '' });
    }
    const light = view!.light, night = view!.night, near = torch.power > .02 && (torch.x - footX) ** 2 + (torch.foot - footY) ** 2 < 12000;
    if (light) { light.dress(p, n, s.to, ox, oy, footX, footY, Math.max(0, Math.round(up))); s.key = ''; }
    else {
      // (by day the torch pales beside the sun)
      const flame: Flame | null = near ? { x: torch.x - x, y: torch.y - y, z: torch.out + (torch.foot - footY) * 2, power: Math.round(torch.power * torch.flicker * (.35 + .65 * night) * 20) / 20 } : null;
      const key = [...penView.light, night.toFixed(2), flame && [flame.x, flame.y, flame.z, flame.power]].join();
      if (s.of === p.canvas && s.key === key) { blit(s.c, x, y, deep); return; }
      s.of = p.canvas; s.key = key;
      lightOutdoors(p, n, s.to, penView.light, night, flame, kind === 'arthur' ? .4 : .95);   // (only he is close enough for the light to come round him)
    }
    s.g.putImageData(s.img, 0, 0);
    blit(s.c, x, y, deep);
  };
  /** the outline of a pose, for its shadow on the meadow */
  const outlines = new WeakMap<Pose, Cut>();
  const turned = (a: number) => Math.round(a * TURNS / TAU) * TAU / TURNS;
  /** where the torch is now, and how bright: told to the room, or to the meadow (NativePen lights the ground by it) */
  const carry = (p: Pose, x: number, y: number, up: number) => {
    const l = p.lamp, { act, phase } = party.arthur, aim = !l ? 0 : act === 'Raise torch' ? phase : act === 'Lower torch' ? 1 - phase : 1;
    torch.power += (aim - torch.power) * Math.min(1, (clock - carriedAt) * 9);
    carriedAt = clock;
    if (l) {
      torch.x = x + l[0] - Math.round(p.foot[0]); torch.y = y + l[1] - Math.round(p.foot[1]) - up;
      torch.out = l[2]; torch.high = y - torch.y; torch.foot = y; torch.flicker = l[3] / 100;
    }
    const on = torch.power > .02;
    if (view!.light) { penView.torch = null; view!.light.carry(on ? { x: torch.x, high: torch.high, y: torch.foot, out: torch.out, power: torch.power * torch.flicker * .95 } : null); }
    else penView.torch = on ? { x: torch.x + view!.left, y: torch.y - view!.floor, foot: torch.foot - view!.floor, power: torch.power * torch.flicker, casts: [] } : null;
  };
  const shadow = (x: number, y: number, w: number) => {
    g.fillStyle = SHADOW;
    for (let j = -3; j <= 3; j++) { const d = Math.round(w * Math.sqrt(1 - j * j / 9)); g.fillRect(x - d, y + j, d * 2 + 1, 1); }
  };
  /** a point of the picture, on the ground (native world pixels) */
  const toGround = (x: number, y: number) => ({ x: x + view!.left, y: y - top() });
  /** the screen line of the back of the ground */
  const top = () => view!.floor + (here ? IN_BACK : -BACK);
  /** through a door, up the ladder or out again: outdoors they are where they were, in a room they stand just inside it. The crate comes only if it is in his arms. */
  const enter = ({ room, portals }: PenProjection) => {
    const was = party, holding = was.holding, from = here, came = through;
    through = false; way = null; onward = null; was.pass = null;
    if (!holding && party.crateHere) crateAt = { room: here, x: party.crate.x, y: party.crate.y, a: party.crate.a };
    here = room;
    party = room ? newParty(-30, IN_SPAN / 2, IN_SPAN) : out;
    if (room) { party.bobr.x = 30; party.arthur.a = 0; party.pace = out.pace; }
    cancel(party);
    Object.assign(party, { holding, torch: was.torch, target: null, busy: null, burst: null, low: false, shift: 0, hop: null, landing: 0, trail: [], crateHere: holding || crateAt.room === room });
    if (!holding && party.crateHere) Object.assign(party.crate, { x: crateAt.x, y: crateAt.y, a: crateAt.a });
    // They are seen to come in: by the door they left by, up or down the ladder, or by the front of the room.
    const levelOf = (r: string) => roomLevel(+r.slice(r.lastIndexOf(':') + 1));
    if (!room) { way = wentIn; wentIn = null; }
    else if (from) way = portals.find((q) => q.key === 'go' + levelOf(from)) ?? null;
    if (!came) { if (!room && way) party.arthur.y = way.y + BEFORE; way = null; return; }
    if (!way && !(room && !from)) return;
    party.pass = way ? arriving(way, holding) : frontWay(true, party.front, holding);
    if (way?.shut && way.kind === 'door') uiPlay('blip');
    stepPass(party.pass, party.arthur, party.bobr, 0, party.pace);
  };

  const hop = () => {
    if (rod()) return;
    if (party.holding) useCrate(party);
    else if (jump(party)) { uiPlay('bounce', .6); buzz('tap'); }
  };
  /** not the sky (or the wall), not the soil */
  const onGround = (at: { y: number }) => at.y >= -8 && at.y <= party.front + 6;

  return {
    get pos() { return out.arthur.x / CHUNK; },   // (his place in the valley, which a visit indoors does not change)
    get depth() { return out.arthur.y / MEADOW_SPAN; },
    get indoors() { return !!here; },
    get live() { return shown; },
    get fishing() { return party.fishing; },
    get angling() { return !!party.fishing; },
    get wet() { return !!party.fishing && !['lift', 'show', 'back'].includes(party.fishing.stage); },
    get opening() { return party.pass && way ? { key: way.key, open: party.pass.open } : null; },
    go(to, done) {
      if (!shown) return false;
      const finish = () => { const next = onward ?? done; onward = null; through = true; party.pass = null; if (!here) wentIn = way; next(); };
      if (passing(party)) { if (onward) finish(); return true; }   // (asked again: no more waiting. On his way in, let him come)
      const p = to === 'front' ? frontWay(false, party.front, party.holding) : leaving(to, party.holding, party.torch);
      if (!goThrough(party, p)) return false;
      way = to === 'front' ? null : to; onward = done;
      buzz('tap');
      return true;
    },
    place(pos, depth) {
      const { pace, torch, blocks } = out;
      out = newParty(pos * CHUNK, depth * MEADOW_SPAN, out.front);
      setBlocks(out, blocks);   // (out of the sign or a tree here and now: moved only as he is drawn, he would be put back every frame, and never get to where he is sent)
      out.pace = pace; out.torch = torch;
      crateAt = { room: '', x: out.crate.x, y: out.crate.y, a: out.crate.a };
      if (here) Object.assign(party, { holding: false, crateHere: false }); else party = out;
    },
    step(dt, steer, maxDepth, stay, loot = []) {
      const up = party.hop !== null;
      clock += dt;
      if (view) skyTorch(party, view.night, !!(steer.dx || steer.dz));
      // Bóbr fetches what lies within a pen's width of Arthur, nearest first: not from a room, nor at bedtime.
      let got: Loot | null = null, near = Infinity;
      if (!here && !party.drowsy) for (const it of loot) {
        const x = it.x * CHUNK, d = Math.abs(x - party.bobr.x);
        if (Math.abs(x - party.arthur.x) <= CHUNK && d < near) { near = d; got = it; }
      }
      party.loot = got ? { x: got.x * CHUNK, y: got.depth * MEADOW_SPAN } : null;
      party.found = false;
      stepParty(party, dt, steer, here ? party.front : maxDepth * MEADOW_SPAN, stay);
      if (up && party.hop === null) uiPlay('bounce', 0);
      const f = party.fishing ?? fishingWas;
      if (f) for (const e of f.events.splice(0)) fished(e, f);
      if (!fishingWas !== !party.fishing) cv.closest('.pen-card')?.toggleAttribute('data-fishing', !!party.fishing);   // (a tap anywhere is for the rod: app.css)
      if (!party.fishing) book();
      fishingWas = party.fishing;
      const { pass } = party;
      if (!pass) { onward = null; way = null; }
      else if (pass.over && onward) { const next = onward; onward = null; through = true; party.pass = null; if (!here) wentIn = way; next(); }
      else if (pass.open !== lidWas && (lidWas === 0 || pass.open === 0)) uiPlay('knock');   // (a creak, and a thud)
      lidWas = pass?.open ?? -1;
      return got && party.found ? got.id : -1;
    },
    free(at) {
      const { x, y } = freeSpot(out, { x: at.x * CHUNK, y: at.depth * MEADOW_SPAN });
      return { x: x / CHUNK, depth: y / MEADOW_SPAN };
    },
    suspend(on) { away = on; if (on) show(false); },
    use() { if (rod()) return; if (shown && atWater && !door && angle()) return; if (passing(party) && onward) { this.go('front', onward); return; } const to = shown ? door : null; door = null; if (to) to.enter(); else useCrate(party); },
    perform(move) { if (move === 'Fish' && (rod() || angle())) return true; const ok = perform(party, move); if (ok) { uiPlay('bounce', move === 'Roll' ? .6 : .3); buzz('tap'); } return ok; },
    stoop() { party.stoop = true; },
    drowsy(on) { setDrowsy(party, on); },
    wear(name) { outfit = name; current().wear(name); forget(); },
    grow(next) {
      if (next !== stage) { stage = next; actors = null; forget(); }
      out.pace = party.pace = current().stride / 20;
    },
    get state() { return { low: party.low, holding: party.holding, crate: party.holding || party.crateHere, torch: party.torch }; },
    jump: hop,
    stop() { const was = !!party.target || !!party.seq.length || !!party.haul || !!party.fishing; party.target = null; cancel(party); return was; },
    draw(v) {
      if (v.room !== here) enter(v);
      view = v.room ? { ...v, left: -Math.floor(v.W / 2) } : v;   // (a room is measured from its middle)
      if (v.room) {
        const half = Math.min(IN_HALF, Math.floor(v.W / 2) - 20);
        party.minX = -half; party.maxX = half;
        party.front = Math.max(0, Math.min(IN_SPAN, v.H - v.floor - IN_BACK - 8));
      }
      setBlocks(party, v.blocks);
      show(!away);
      if (!shown) return;
      if (rev !== v.rev) {   // (the Pen was measured again: lie exactly over its canvas)
        rev = v.rev;
        cv.width = v.W; cv.height = v.H;
        cv.style.width = v.W * v.unit + 'px'; cv.style.height = v.H * v.unit + 'px';
        const at = v.canvas.getBoundingClientRect(), box = cv.offsetParent?.getBoundingClientRect();
        cv.style.left = at.left - (box?.left ?? 0) + 'px'; cv.style.top = at.top - (box?.top ?? 0) + 'px';
      }
      g.clearRect(0, 0, v.W, v.H);
      const { arthur, bobr, crate, target } = party, loose = !party.holding && !party.busy && party.crateHere;
      const X = (x: number) => Math.round(x) - view!.left, pass = party.pass, busy = passing(party);
      if (target) {
        g.fillStyle = target.kind === 'go' ? '#ffe7a1' : '#fff6c2';
        for (let k = 0; k < 24; k++) g.fillRect(X(target.mark.x) + Math.round(12 * Math.sin(k * TAU / 24)), Y(target.mark.y) + Math.round(5 * Math.cos(k * TAU / 24)), 2, 2);
      }
      // petting and hugging are drawn as one picture of the two, centred a little ahead of him
      const pair = together(arthur.act), him = pose('arthur', arthur.a, arthur.phase, shownAct(party));
      const high = { arthur: busy ? pass!.h.arthur : heightOf(party), bobr: busy ? pass!.h.bobr : 0 };
      carry(him, X(arthur.x), Y(depthIn(arthur) ? way!.y + 1 : arthur.y), Math.round(high.arthur));
      const body = (kind: 'arthur' | 'bobr', b: Body, p: Pose, up = 0) => ({ y: b.y, x: X(b.x), angler: kind === 'arthur' && !!party.fishing && party.fishing.stage !== 'walk', w: busy && (Math.abs(up) > 3 || depthIn(b)) ? 0 : kind === 'bobr' ? 15 : 11 - Math.round(4 * Math.min(up, HOP) / HOP), foot: depthIn(b) ? Y(way!.y) + .5 : Y(b.y), cast: () => v.light && !(busy && up) && v.light.cast(g, p.canvas, Math.round(p.foot[0]), Math.round(p.foot[1]), X(b.x), Y(b.y), kind === 'arthur'), put: () => {
        const cut = clipTo(up);
        put(kind, p, X(b.x), Y(b.y), up, depthIn(b));
        if (kind === 'arthur' && busy && party.holding && !['Hold', 'Carry'].includes(b.act)) {   // (on a ladder the crate goes on his back)
          const c = pose('crate', Math.PI, 0, 'Lift');
          put('crate', { ...c, foot: [40, 60] }, X(b.x), Y(b.y), up + 15);
        }
        if (cut) g.restore();
      } });   // (his shadow stays on the ground, smaller the higher he is)
      const row = busy && pass!.hidden.arthur ? [] : [body('arthur', arthur, him, high.arthur)];
      if (!pair && !(busy && pass!.hidden.bobr)) row.push(body('bobr', bobr, pose('bobr', bobr.a, bobr.phase, bobr.act), high.bobr));
      if (loose) {
        row.push({ y: crate.y, x: X(crate.x), angler: false, w: 11, foot: Y(crate.y), cast: () => {
          const { canvas: c } = pose('crate', crate.a, 0, 'Lift'), turn = turned(crate.a);
          v.light?.cast(g, c, 40 + Math.round(14 * Math.sin(turn)), 65 + Math.round(4.8 * Math.cos(turn)), X(crate.x), Y(crate.y));
        }, put: () => {
          if (party.haul?.ready) {   // the tether he drags it by, or the handle he pushes and pulls
            const x = X(crate.x), y = Y(crate.y), s = party.haul.side;
            if (party.haul.kind === 'Drag') {
              for (let i = 4; i < 26; i++) { g.fillStyle = '#5e322c'; g.fillRect(x - i * s, y - 9 - Math.round(i * .2), 1, 3); g.fillStyle = '#ffc565'; g.fillRect(x - i * s, y - 9 - Math.round(i * .2), 1, 1); }
            } else {
              for (const [c, d] of [['#452635', 3], ['#dda259', 1]] as const) { const u = x - 6 * s; g.fillStyle = c; g.fillRect(u - Math.round(d / 2), y - 20, d, 13); g.fillRect(Math.min(u, u - 4 * s), y - 20, 5, d); }
            }
          }
          const p = pose('crate', crate.a, 0, 'Lift'), turn = turned(crate.a);   // (the crate is modelled in front of Arthur: moved back under its own spot)
          put('crate', { ...p, foot: [40 + Math.round(14 * Math.sin(turn)), 65 + Math.round(4.8 * Math.cos(turn))] }, X(crate.x), Y(crate.y));
        } });
      }
      // Bóbr and the crate throw shadows by the torch too (Arthur does not: he holds it)
      if (penView.torch) {
        const casts = penView.torch.casts, cast = (p: Pose, fx: number, fy: number, x: number, y: number) => {
          const foot = Y(y) - v.floor, n = p.canvas.width;
          let cut = outlines.get(p);
          if (!cut) { const solid = Uint8Array.from(p.colour, (c) => c ? 1 : 0); outlines.set(p, cut = { w: n, h: p.colour.length / n, left: solid, right: solid }); }
          casts.push({ foot, cut, x: Math.round(x) - fx, y: foot - fy });
        };
        if (!pair && !busy) { const p = pose('bobr', bobr.a, bobr.phase, bobr.act); cast(p, Math.round(p.foot[0]), Math.round(p.foot[1]), bobr.x, bobr.y); }
        if (loose) { const p = pose('crate', crate.a, 0, 'Lift'), turn = turned(crate.a); cast(p, 40 + Math.round(14 * Math.sin(turn)), 65 + Math.round(4.8 * Math.cos(turn)), crate.x, crate.y); }
      }
      // Back to front, together with what stands on the ground: whatever is nearer than one of them rubs out the part of them it covers, and the scene below shows it.
      const near = [...row.map((r) => r.x), ...(target ? [X(target.mark.x)] : [])];
      const things = [
        ...row.map((r) => ({ foot: r.foot + (r.angler ? 14 : 0), body: r })),   // (the birds along the edge sit behind the angler: his rod and his fish are what there is to see)
        ...v.cover.filter(({ span }) => !span || near.some((x) => x > span[0] - 110 && x < span[1] + 110)).map((c) => ({ foot: c.foot, body: null, cover: c })),
      ].sort((a, b) => a.foot - b.foot || (a.body ? 1 : 0) - (b.body ? 1 : 0));
      let any = false;
      for (const t of things) {
        if (t.body) {
          g.globalCompositeOperation = 'source-over';
          t.body.cast();
          if (t.body.w) shadow(t.body.x, Math.floor(t.body.foot), t.body.w);
          if (pair) shadow(X(bobr.x), Y(bobr.y), 15);
          t.body.put();
          any = true;
        } else if (any && 'cover' in t) {
          g.globalCompositeOperation = 'destination-out';
          t.cover.draw(g);
        }
      }
      g.globalCompositeOperation = 'source-over';
      const f = party.fishing, w = v.water;
      atWater = false;
      if (w && (f || rings.length)) {
        const tip = him.tip, look: FishingView = { X, surface: v.floor, feet: Y(arthur.y), clock, W: v.W, night: v.night, image: w.image, tip: tip ? { x: X(arthur.x) + tip[0] - Math.round(him.foot[0]), y: Y(arthur.y) + tip[1] - Math.round(him.foot[1]) } : null };
        drawRings(g, look, rings);
        if (f) {
          drawFishing(g, f, look);
          const say = f.stage === 'wait' || f.stage === 'come' || f.stage === 'nibble' ? 'fishWait' : f.stage === 'bite' ? 'fishBite' : f.stage === 'fight' ? f.running || f.strain > .7 ? 'fishRun' : 'fishPull' : null;
          if (say && !word) fishingPanel(g, f, look, say, wording(say), X(arthur.x), Y(arthur.y) - 86);
        }
      }
      if (word && (word.until < clock || !f)) word = null;
      if (word && f) {
        const y = Y(arthur.y) - 82;
        words(g, word.text, X(arthur.x), y, v.W, word.good ? '#bff3a0' : undefined);
        if (word.good) words(g, caught, X(arthur.x), y + 13, v.W);
      }
      if (penFlag('blocks')) {   // (?pen=blocks: shows what is solid)
        g.strokeStyle = '#ff3b6b';
        for (const b of party.blocks) g.strokeRect(b.x0 - view.left + .5, top() + b.y0 + .5, b.x1 - b.x0, b.y1 - b.y0);
      }
      // one triangle at a time, over what E would do: the door or ladder beside him, else the crate that is waiting to be fetched.
      const off = (x: number) => Math.abs(x - X(arthur.x));
      door = pass ? null : v.doors.reduce<Door | null>((best, d) => off(d.x) < (best ? off(best.x) : DOOR_REACH) ? d : best, null);
      // (at the very edge of the water, with the crate not at hand, it is the water)
      const cast = !door && !pass && !f && w && !party.holding && !party.busy && edgeAt(party, arthur.x) - arthur.y < 7 && !(loose && Math.abs(crate.x - arthur.x) < 34 && Math.abs(crate.y - arthur.y) < 20) ? castFrom(arthur.x, Math.sin(arthur.a), w.open) : null;
      atWater = !!cast;
      if (f) { /* (his hands are full) */ }
      else if (door) pickMark(g, door.x, door.mark, clock);
      else if (cast) pickMark(g, X(cast.spot), v.floor + FLOAT - 14, clock);
      else if (loose && !pass) pickMark(g, X(crate.x), Y(crate.y) - 24, clock);
      if (busy && pass!.veil > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, pass!.veil).toFixed(2)})`; g.fillRect(0, 0, v.W, v.H); }
    },
    tap(x, y, taken) {
      if (!shown || !view) return false;
      if (passing(party)) { if (onward) this.go('front', onward); return true; }
      if (party.fishing) return rod();   // (wherever the finger is: the float is what he looks at)
      const at = toGround(x, y), what = partyAt(party, at);
      if (what === 'bobr') onBobr();
      else if (what === 'crate') useCrate(party);
      else if (what === 'arthur') hop();
      else if (!what && party.holding && !taken && onGround(at)) useCrate(party, at);   // (with the crate in his arms the ground is where it goes, whatever else lives there)
      else return !!what;
      return true;
    },
    fish(x, y) {
      if (!shown || !view || y < view.floor || y > view.floor + 100) return false;
      return angle(x + view.left);
    },
    walk(x, y) {
      if (!shown || !view) return;
      const at = toGround(x, y);
      if (onGround(at)) walkTo(party, at);
    },
    head() { return view ? { x: (Math.round(party.bobr.x) - view.left) * view.unit, y: (top() + Math.round(party.bobr.y - (passing(party) ? party.pass!.h.bobr : 0)) - 34) * view.unit } : { x: 0, y: 0 }; },
    destroy() { book(); show(false); cv.closest('.pen-card')?.removeAttribute('data-fishing'); penView.torch = null; forget(); maker?.stop(); },
  };
}
