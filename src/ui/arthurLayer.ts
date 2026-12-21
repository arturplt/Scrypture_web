import { buzz } from '../audio/haptics';
import { uiPlay } from '../audio/uiSound';
import { heightOf, HOP, jump, newParty, partyAt, stepParty, useCrate, walkTo, type Body, type Steer } from '../domain/arthur';
import { BACK, MEADOW_SPAN } from '../domain/penMeadow';
import { CHUNK } from '../domain/penWorld';
import { drawArthur, drawCompanion } from './arthurActors';
import type { PenActors, PenProjection } from './penView';

const TAU = Math.PI * 2, TURNS = 24, TILT = -.35, SCALE = .8;
const SHADOW = '#203d396b';
/** Poses kept ready: each is a small canvas, drawn once by the software renderer. */
const KEPT = 490;

export interface ArthurLayer extends PenActors {
  /** where he is, as the Pen counts it: along the valley (Pen widths) and into the meadow (0 the back, 1 the front) */ readonly pos: number; readonly depth: number;
  /** put all three down here, the crate beside them */ place(pos: number, depth: number): void;
  step(dt: number, steer: Steer, maxDepth: number, stay: boolean): void;
  /** put away (Bóbr's own picture stands in): his menu, his sleep, a game, the binoculars */ suspend(on: boolean): void;
  use(): void;
  /** he jumps; with the crate in his arms he sets it down instead */ jump(): void;
  /** forget where he was going; false if he was not going anywhere */ stop(): boolean;
  destroy(): void;
}

/**
 * Arthur, Bóbr following him and the crate, drawn on their own canvas at the Pen's own pixel grid. BobrPen moves them (`step`) and NativePen draws them (`draw`),
 * in the same frame as the ground, so nothing slides. `root` is Bóbr's `.pen`: while they are up it carries `data-arthur-live`, which hides his own picture.
 */
export function mountArthur(cv: HTMLCanvasElement, root: HTMLElement, onBobr: () => void): ArthurLayer {
  const g = cv.getContext('2d')!, poses = new Map<string, HTMLCanvasElement>();
  let party = newParty(0, 0), away = true, shown = false, rev = -1, clock = 0, view: PenProjection | null = null;

  const show = (on: boolean) => {
    if (on === shown) return;
    shown = on;
    cv.style.visibility = on ? 'visible' : 'hidden';
    root.toggleAttribute('data-arthur-live', on);
  };
  const pose = (kind: 'arthur' | 'bobr' | 'crate', a: number, phase: number, act: string) => {
    const frames = act === 'Idle' ? 12 : act === 'Run' ? 14 : 18, rot = Math.round(a * TURNS / TAU), f = Math.round(phase * frames), key = `${kind}/${act}/${rot}/${f}`;
    let c = poses.get(key);
    if (!c) {
      c = document.createElement('canvas');
      if (kind === 'bobr') drawCompanion(c, 64, rot * TAU / TURNS, TILT, act, f / frames, true, true, SCALE);
      else drawArthur(c, 80, rot * TAU / TURNS, TILT, act, f / frames, true, true, SCALE, kind === 'crate');
      if (poses.size >= KEPT) poses.delete(poses.keys().next().value!);
      poses.set(key, c);
    }
    return { c, turn: rot * TAU / TURNS };
  };
  const shadow = (x: number, y: number, w: number) => {
    g.fillStyle = SHADOW;
    for (let j = -3; j <= 3; j++) { const d = Math.round(w * Math.sqrt(1 - j * j / 9)); g.fillRect(x - d, y + j, d * 2 + 1, 1); }
  };
  /** a point of the picture, on the ground (native world pixels) */
  const toGround = (x: number, y: number) => ({ x: x + view!.left, y: y - view!.floor + BACK });

  const hop = () => {
    if (party.holding) useCrate(party);
    else if (jump(party)) { uiPlay('bounce', .6); buzz('tap'); }
  };
  /** not the sky, not the soil */
  const onGrass = (at: { y: number }) => at.y >= -8 && at.y <= party.front + 6;

  return {
    get pos() { return party.arthur.x / CHUNK; },
    get depth() { return party.arthur.y / MEADOW_SPAN; },
    get live() { return shown; },
    place(pos, depth) { party = newParty(pos * CHUNK, depth * MEADOW_SPAN, party.front); },
    step(dt, steer, maxDepth, stay) {
      const up = party.hop !== null;
      clock += dt; stepParty(party, dt, steer, maxDepth * MEADOW_SPAN, stay);
      if (up && party.hop === null) uiPlay('bounce', 0);
    },
    suspend(on) { away = on; if (on) show(false); },
    use() { useCrate(party); },
    jump: hop,
    stop() { const was = !!party.target; party.target = null; return was; },
    draw(v) {
      view = v;
      show(!away && !v.indoors);
      if (!shown) return;
      if (rev !== v.rev) {   // (the Pen was measured again: lie exactly over its canvas)
        rev = v.rev;
        cv.width = v.W; cv.height = v.H;
        cv.style.width = v.W * v.unit + 'px'; cv.style.height = v.H * v.unit + 'px';
        const at = v.canvas.getBoundingClientRect(), box = cv.offsetParent?.getBoundingClientRect();
        cv.style.left = at.left - (box?.left ?? 0) + 'px'; cv.style.top = at.top - (box?.top ?? 0) + 'px';
      }
      g.clearRect(0, 0, v.W, v.H);
      const { arthur, bobr, crate, target } = party, loose = !party.holding && !party.busy;
      const X = (x: number) => Math.round(x) - v.left, Y = (y: number) => v.floor - BACK + Math.round(y);
      if (target) {
        g.fillStyle = target.kind === 'go' ? '#ffe7a1' : '#fff6c2';
        for (let k = 0; k < 24; k++) g.fillRect(X(target.mark.x) + Math.round(12 * Math.sin(k * TAU / 24)), Y(target.mark.y) + Math.round(5 * Math.cos(k * TAU / 24)), 2, 2);
      }
      if (loose) {   // the arrow over the crate
        const x = X(crate.x), y = Y(crate.y) - 24 + Math.round(2 * Math.sin(clock * 4));
        for (let i = 0; i < 4; i++) { g.fillStyle = '#66352d'; g.fillRect(x - 4 + i, y + i, 9 - i * 2, 3); g.fillStyle = '#fff4a2'; g.fillRect(x - 4 + i, y + i, 9 - i * 2, 1); }
      }
      const body = (kind: 'arthur' | 'bobr', b: Body, ox: number, oy: number, up = 0) => ({ y: b.y, x: X(b.x), w: kind === 'bobr' ? 15 : 11 - Math.round(4 * up / HOP), put: () => g.drawImage(pose(kind, b.a, b.phase, b.act).c, X(b.x) - ox, Y(b.y) - oy - Math.round(up)) });   // (his shadow stays on the ground, smaller the higher he is)
      const row = [body('arthur', arthur, 40, 65, heightOf(party)), body('bobr', bobr, 32, 44)];
      if (loose) {
        row.push({ y: crate.y, x: X(crate.x), w: 11, put: () => {
          const { c, turn } = pose('crate', crate.a, 0, 'Lift');   // (the crate is modelled in front of Arthur: moved back under its own spot)
          g.drawImage(c, X(crate.x) - 40 - Math.round(14 * Math.sin(turn)), Y(crate.y) - 65 - Math.round(4.8 * Math.cos(turn)));
        } });
      }
      for (const r of row) shadow(r.x, Y(r.y), r.w);
      for (const r of row.sort((a, b) => a.y - b.y)) r.put();
    },
    tap(x, y) {
      if (!shown || !view) return false;
      const at = toGround(x, y), what = partyAt(party, at);
      if (what === 'bobr') onBobr();
      else if (what === 'crate') useCrate(party);
      else if (what === 'arthur') hop();
      else if (!what && party.holding && onGrass(at)) useCrate(party, at);   // (with the crate in his arms the grass is where it goes, whatever else lives there)
      else return !!what;
      return true;
    },
    walk(x, y) {
      if (!shown || !view) return;
      const at = toGround(x, y);
      if (onGrass(at)) walkTo(party, at);
    },
    head() { return view ? { x: (Math.round(party.bobr.x) - view.left) * view.unit, y: (view.floor - BACK + Math.round(party.bobr.y) - 34) * view.unit } : { x: 0, y: 0 }; },
    destroy() { show(false); poses.clear(); },
  };
}
