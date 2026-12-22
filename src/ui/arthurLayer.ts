import { buzz } from '../audio/haptics';
import { uiPlay } from '../audio/uiSound';
import { cancel, heightOf, HOP, jump, newParty, partyAt, perform, setDrowsy, stepParty, TICKS, together, useCrate, walkTo, type ArthurAct, type Body, type Gesture, type Move, type Steer } from '../domain/arthur';
import { BACK, MEADOW_SPAN } from '../domain/penMeadow';
import { CHUNK } from '../domain/penWorld';
import { createActors } from './arthurActors';
import { savedOutfit } from './outfit';
import { pickMark } from './penMarker';
import type { Door, PenActors, PenProjection } from './penView';

const TAU = Math.PI * 2, TURNS = 24, TILT = -.35, SCALE = .8;
const SHADOW = '#203d396b';
/** indoors: how far below the foot of the wall they can go, how deep the floor is, how near the walls */
const IN_BACK = 6, IN_SPAN = 56, IN_HALF = 150;
/** Poses kept ready: each is a small canvas, drawn once by the software renderer. */
const KEPT = 490;

export interface ArthurLayer extends PenActors {
  /** where he is, as the Pen counts it: along the valley (Pen widths) and into the meadow (0 the back, 1 the front) */ readonly pos: number; readonly depth: number;
  /** put all three down here, the crate beside them */ place(pos: number, depth: number): void;
  /** `loot`: what lies on the ground outdoors; the id of what Bóbr has just got to, else -1 */ step(dt: number, steer: Steer, maxDepth: number, stay: boolean, loot?: readonly Loot[]): number;
  /** out of sight: a game has the pen, or the binoculars are up */ suspend(on: boolean): void;
  use(): void;
  perform(move: Move): boolean;
  /** bedtime */ drowsy(on: boolean): void;
  /** which Bóbr follows (ui/arthurActors.d.ts) */ grow(stage: number): void;
  /** change Arthur's clothes (ui/arthurActors.d.ts) */ wear(outfit: string): void;
  /** he stoops for what was just picked up, once he stands still */ stoop(): void;
  /** what he could do now */ readonly state: { low: boolean; holding: boolean; crate: boolean };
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
  const g = cv.getContext('2d')!, poses = new Map<string, HTMLCanvasElement>();
  // (building a Bóbr's models takes a moment: each stage is made once, when first wanted)
  const made = new Map<number, ReturnType<typeof createActors>>();
  const actorsOf = (stage: number) => { let a = made.get(stage); if (!a) made.set(stage, a = createActors(stage)); a.wear(outfit); return a; };
  let outfit = savedOutfit();
  let stage = 3, actors: ReturnType<typeof createActors> | null = null;
  const current = () => actors ??= actorsOf(stage);
  /** the door the triangle is over (null: it is over the crate, or nowhere) */
  let door: Door | null = null;
  let out = newParty(0, 0), party = out, away = true, shown = false, rev = -1, clock = 0, view: PenProjection | null = null;
  /** the room on show ('': outdoors), and where the crate stands when it is not in his arms */
  let here = '', crateAt = { room: '', x: out.crate.x, y: out.crate.y, a: out.crate.a };

  const show = (on: boolean) => {
    if (on === shown) return;
    shown = on;
    cv.style.visibility = on ? 'visible' : 'hidden';
  };
  const pose = (kind: 'arthur' | 'bobr' | 'crate', a: number, phase: number, act: ArthurAct) => {
    const frames = act in TICKS ? Math.round(TICKS[act as Gesture] / 2) : act === 'Idle' ? 12 : act === 'Run' ? 14 : 18, rot = Math.round(a * TURNS / TAU), f = Math.round(phase * frames), key = `${kind}/${act}/${rot}/${f}`;
    let c = poses.get(key);
    if (!c) {
      c = document.createElement('canvas');
      if (kind === 'bobr') current().drawCompanion(c, 64, rot * TAU / TURNS, TILT, act, f / frames, false, true, SCALE);
      else current().drawArthur(c, 80, rot * TAU / TURNS, TILT, act, f / frames, false, true, SCALE, kind === 'crate');
      if (poses.size >= KEPT) poses.delete(poses.keys().next().value!);
      poses.set(key, c);
    }
    return { c, turn: rot * TAU / TURNS };
  };
  // In a room everybody is as light or dark as the lamps make the spot where they stand (ui/penLamps.ts).
  const toned = document.createElement('canvas'), tg = toned.getContext('2d')!;
  const put = (c: HTMLCanvasElement, x: number, y: number, footX: number, footY: number) => {
    const light = view?.light;
    if (!light) { g.drawImage(c, x, y); return; }
    if (toned.width < c.width || toned.height < c.height) { toned.width = Math.max(toned.width, c.width); toned.height = Math.max(toned.height, c.height); }
    tg.globalCompositeOperation = 'source-over';
    tg.clearRect(0, 0, toned.width, toned.height);
    tg.drawImage(c, 0, 0);
    tg.globalCompositeOperation = 'source-atop';
    tg.fillStyle = light.tint(footX, footY);
    tg.fillRect(0, 0, c.width, c.height);
    g.drawImage(toned, 0, 0, c.width, c.height, x, y, c.width, c.height);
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
  const enter = (room: string) => {
    const holding = party.holding;
    if (!holding && party.crateHere) crateAt = { room: here, x: party.crate.x, y: party.crate.y, a: party.crate.a };
    here = room;
    party = room ? newParty(-30, IN_SPAN / 2, IN_SPAN) : out;
    if (room) { party.bobr.x = 30; party.arthur.a = 0; party.pace = out.pace; }
    cancel(party);
    Object.assign(party, { holding, target: null, busy: null, burst: null, low: false, shift: 0, hop: null, landing: 0, trail: [], crateHere: holding || crateAt.room === room });
    if (!holding && party.crateHere) Object.assign(party.crate, { x: crateAt.x, y: crateAt.y, a: crateAt.a });
  };

  const hop = () => {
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
    place(pos, depth) {
      const pace = out.pace;
      out = newParty(pos * CHUNK, depth * MEADOW_SPAN, out.front);
      out.pace = pace;
      crateAt = { room: '', x: out.crate.x, y: out.crate.y, a: out.crate.a };
      if (here) Object.assign(party, { holding: false, crateHere: false }); else party = out;
    },
    step(dt, steer, maxDepth, stay, loot = []) {
      const up = party.hop !== null;
      clock += dt;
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
      return got && party.found ? got.id : -1;
    },
    suspend(on) { away = on; if (on) show(false); },
    use() { const way = shown ? door : null; door = null; if (way) way.enter(); else useCrate(party); },
    perform(move) { const ok = perform(party, move); if (ok) { uiPlay('bounce', move === 'Roll' ? .6 : .3); buzz('tap'); } return ok; },
    stoop() { party.stoop = true; },
    drowsy(on) { setDrowsy(party, on); },
    wear(name) { outfit = name; current().wear(name); poses.clear(); },
    grow(next) {
      if (next !== stage) { stage = next; actors = null; poses.clear(); }
      out.pace = party.pace = current().stride / 20;
    },
    get state() { return { low: party.low, holding: party.holding, crate: party.holding || party.crateHere }; },
    jump: hop,
    stop() { const was = !!party.target || !!party.seq.length || !!party.haul; party.target = null; cancel(party); return was; },
    draw(v) {
      if (v.room !== here) enter(v.room);
      view = v.room ? { ...v, left: -Math.floor(v.W / 2) } : v;   // (a room is measured from its middle)
      if (v.room) {
        const half = Math.min(IN_HALF, Math.floor(v.W / 2) - 20);
        party.minX = -half; party.maxX = half;
        party.front = Math.max(0, Math.min(IN_SPAN, v.H - v.floor - IN_BACK - 8));
      }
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
      const X = (x: number) => Math.round(x) - view!.left, Y = (y: number) => top() + Math.round(y);
      if (target) {
        g.fillStyle = target.kind === 'go' ? '#ffe7a1' : '#fff6c2';
        for (let k = 0; k < 24; k++) g.fillRect(X(target.mark.x) + Math.round(12 * Math.sin(k * TAU / 24)), Y(target.mark.y) + Math.round(5 * Math.cos(k * TAU / 24)), 2, 2);
      }
      // petting and hugging are drawn as one picture of the two, centred a little ahead of him
      const pair = together(arthur.act), ahead = pair ? Math.round(10 * Math.sin(arthur.a)) : 0;
      const body = (kind: 'arthur' | 'bobr', b: Body, ox: number, oy: number, up = 0) => ({ y: b.y, x: X(b.x), w: kind === 'bobr' ? 15 : 11 - Math.round(4 * up / HOP), cast: () => v.light?.cast(g, pose(kind, b.a, b.phase, b.act).c, ox - (kind === 'arthur' ? ahead : 0), oy, X(b.x), Y(b.y)), put: () => put(pose(kind, b.a, b.phase, b.act).c, X(b.x) + (kind === 'arthur' ? ahead : 0) - ox, Y(b.y) - oy - Math.round(up), X(b.x), Y(b.y)) });   // (his shadow stays on the ground, smaller the higher he is)
      const row = [body('arthur', arthur, 40, 65, heightOf(party))];
      if (!pair) row.push(body('bobr', bobr, 32, 44));
      if (loose) {
        row.push({ y: crate.y, x: X(crate.x), w: 11, cast: () => {
          const { c, turn } = pose('crate', crate.a, 0, 'Lift');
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
          const { c, turn } = pose('crate', crate.a, 0, 'Lift');   // (the crate is modelled in front of Arthur: moved back under its own spot)
          put(c, X(crate.x) - 40 - Math.round(14 * Math.sin(turn)), Y(crate.y) - 65 - Math.round(4.8 * Math.cos(turn)), X(crate.x), Y(crate.y));
        } });
      }
      // Back to front, together with what stands on the ground: whatever is nearer than one of them rubs out the part of them it covers, and the scene below shows it.
      const things = [
        ...row.map((r) => ({ foot: Y(r.y), body: r })),
        ...v.cover.map((c) => ({ foot: c.foot, body: null, cover: c })),
      ].sort((a, b) => a.foot - b.foot || (a.body ? 1 : 0) - (b.body ? 1 : 0));
      let any = false;
      for (const t of things) {
        if (t.body) {
          g.globalCompositeOperation = 'source-over';
          t.body.cast();
          shadow(t.body.x, t.foot, t.body.w);
          if (pair) shadow(X(bobr.x), Y(bobr.y), 15);
          t.body.put();
          any = true;
        } else if (any && 'cover' in t) {
          g.globalCompositeOperation = 'destination-out';
          t.cover.draw(g);
        }
      }
      g.globalCompositeOperation = 'source-over';
      // one triangle at a time, over what E would do: the door or ladder beside him, else the crate that is waiting to be fetched.
      const off = (x: number) => Math.abs(x - X(arthur.x));
      door = v.doors.reduce<Door | null>((best, d) => off(d.x) < (best ? off(best.x) : DOOR_REACH) ? d : best, null);
      if (door) pickMark(g, door.x, door.mark, clock);
      else if (loose) pickMark(g, X(crate.x), Y(crate.y) - 24, clock);
    },
    tap(x, y, taken) {
      if (!shown || !view) return false;
      const at = toGround(x, y), what = partyAt(party, at);
      if (what === 'bobr') onBobr();
      else if (what === 'crate') useCrate(party);
      else if (what === 'arthur') hop();
      else if (!what && party.holding && !taken && onGround(at)) useCrate(party, at);   // (with the crate in his arms the ground is where it goes, whatever else lives there)
      else return !!what;
      return true;
    },
    walk(x, y) {
      if (!shown || !view) return;
      const at = toGround(x, y);
      if (onGround(at)) walkTo(party, at);
    },
    head() { return view ? { x: (Math.round(party.bobr.x) - view.left) * view.unit, y: (top() + Math.round(party.bobr.y) - 34) * view.unit } : { x: 0, y: 0 }; },
    destroy() { show(false); poses.clear(); },
  };
}
