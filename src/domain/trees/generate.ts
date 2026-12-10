/**
 * Trees from modular sprites. A species is a catalog of parts with their joints (oakParts.ts); a seed picks the parts and where they go. Pure and
 * deterministic: the same species and seed always give the same tree.
 */
import type { TreeShape } from './design';
import { bareFile } from './bare';
import { formStems } from './forms';

type P = readonly [number, number];
export interface Sprite { file: string; w: number; h: number }
export interface WoodPart extends Sprite { /** the pixel that sits on the parent's socket */ base: P; /** (a narrowing trunk) how wide its top is, of its foot */ top?: number; sockets: Record<string, readonly P[]> }
export type Branch = WoodPart & { /** the way it grows as drawn */ dir: 1 | -1 };
export interface Species {
  id: string; dir: string; canvas: P; /** where the tree stands on its canvas */ ground: P;
  roots: WoodPart; collar: WoodPart; /** trunk lengths, used in turn */ middle: readonly WoodPart[]; /** the fewest and most lengths a tree has */ lengths: P; fork: WoodPart;
  /** the outline the leaves fill, in pixels from where the crown joins the trunk: how far it reaches above and below, half its width, how high up its widest part is (0 bottom, 1 top), and how far it stays off the ground */
  crown: { above: number; below: number; half: number; widest: number; clear: number };
  /** the first shoot of a sapling, drawn stretched (a branch that stands up from its base; the oak uses its straightest twig) */ shoot?: WoodPart;
  /** how the fork's foot is cut, see FOOT (default); a species whose pieces overlap little cuts it straight */ foot?: readonly number[];
  /** a weeping crown: from the ends of the branches hang strands of the twig sprites, chained end to end (the twig list's first `long` ones start a strand), `chance` per end, up to `depth` long */ curtain?: { chance: number; depth: number; long: number };
  /** the closest two leaf clumps hang, in pixels (default LEAF_GAP: pads of needles are bigger than the oak's clumps) */ leafGap?: number;
  /** a trunk that narrows to a point in place of the fork's picture (a V of two arms): `height` pixels tall, ending `top` (0..1) as wide as it starts, limbs leaving it along the way */ leader?: { height: number; top: number; /** how fast it narrows (below 1: quickly at first, a slimmer spire; default 0.85) */ curve?: number; /** pixels of bare spike left above the first tier of a `tiers` crown (default 12) */ spike?: number };
  /** a conical crown: pairs of boughs on the trunk this many pixels apart, small at the top and long below, in place of the grown limbs */ tiers?: number;
  /** fewer grown branches than the other species (1: as many; a dead tree's crown is sparse) */ sparse?: number;
  /** how far the leaf clumps hang below the branch ends they grow from, in pixels (a weeping crown) */ droop?: number;
  primary: readonly Branch[]; secondary: readonly Branch[]; twig: readonly Branch[];
  foliage: { small: readonly Sprite[]; medium: readonly Sprite[]; large: readonly Sprite[] };
}

export type PartKind = 'roots' | 'trunk' | 'fork' | 'primary' | 'secondary' | 'twig' | 'leaves';
/** One sprite of a finished tree. `x`, `y`: its top-left on the tree's canvas. `parent`: index in the tree (-1: none). `joint`: the canvas pixel it hangs from. */
export interface TreePart { file: string; kind: PartKind; x: number; y: number; w: number; h: number; flip: boolean; parent: number; joint: P; /** drawn low to high */ z: number; /** how much the wind moves it beyond its parent */ sway: number; /** drawn row by row (see Row) */ rows?: readonly Row[]; /** 0 lit, 1 half shade, 2 shade */ shade?: number; /** the sprite's own size, when it is drawn stretched to `w` by `h` */ sw?: number; sh?: number }
/** One row of a part drawn row by row (a trunk bent along a curve, a trunk narrowing to a point): the source row, where the row starts and how wide it is drawn (from the part's left), and how far the curve moved it sideways. */
export interface Row { sy: number; x: number; w: number; b: number }
export interface Tree { species: string; seed: number; parts: TreePart[] }

/** How many rows short each column of the fork's foot stops (repeating), so it ends in streaks of bark and not in a line across the trunk. */
export const FOOT = [0, 4, 2, 6, 1, 5, 3, 7, 2] as const;

/** mulberry32: a small seeded random number in 0..1. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The closest two leaf clumps hang, in pixels. */
const LEAF_GAP = 10;
const SWAY: Record<PartKind, number> = { roots: 0, trunk: 0, fork: 0, primary: 1, secondary: 1, twig: 1, leaves: 1 };
const Z = { backLeaves: 0, twig: 100, secondary: 200, primary: 300, roots: 400, trunk: 500, fork: 600, leaves: 700 };

/** The picture-less fork of a species with a `leader`: its trunk narrowing upwards, with sockets along its edges for limbs (low pair first), the arms at the top and the boughs lower down. */
function spine(sp: Species, scale = 1, blunt = false): WoodPart {
  // (a broken top ends bluntly, where the trunk snapped, and a smaller tree has a shorter one)
  const h = Math.max(24, Math.round(sp.leader!.height * scale)), top = blunt ? 0.6 : sp.leader!.top, src = sp.middle[0], w = src.w, c = src.base[0];
  /** a point just inside the edge of the trunk, `frac` of the way down from its top */
  const edge = (side: 1 | -1, frac: number): P => {
    const y = Math.round(frac * (h - 1)), u = (h - 1 - y) / (h - 1), half = (w * (1 - (1 - top) * Math.pow(u, sp.leader?.curve ?? 0.85))) / 2;
    return [Math.round(c + side * Math.max(0, half - 2)), y];
  };
  const both = (...f: number[]) => f.flatMap(v => [edge(-1, v), edge(1, v)]);
  return {
    file: src.file, w, h, base: [c, h - 1], top,
    sockets: { limb: both(0.5, 0.3), leader: both(0.11), low: both(0.78), crown: both(0.05, 0.19, 0.4), trunk: [[c, 2]], fork: [[c, 2]] },
  };
}

export function generateTree(sp: Species, seed: number, shape: TreeShape = {}): Tree {
  const r = rng(seed), parts: TreePart[] = [];
  const int = (n: number) => Math.floor(r() * n);
  const shuffle = <T,>(a: readonly T[]) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = int(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  /** hands out the items in a random order and starts again only when all have been used, so repeats are as rare as they can be */
  const deck = <T,>(a: readonly T[]) => { let left: T[] = []; return () => { if (!left.length) left = shuffle(a); return left.pop()!; }; };

  /** where a point of a placed part is on the canvas */
  const at = (i: number, p: P): P => {
    const q = parts[i], b = q.rows ? q.rows[Math.max(0, Math.min(q.rows.length - 1, Math.round(p[1])))].b : 0;
    // (a part drawn smaller than its picture has its points moved in with it)
    const k = q.sw ? q.w / q.sw : 1, px = k === 1 ? p[0] : Math.round(p[0] * k), py = k === 1 ? p[1] : Math.round(p[1] * k);
    return [q.x + (q.flip ? q.w - 1 - px : px) + b, q.y + py];
  };
  const wood = (kind: PartKind, s: WoodPart, joint: P, parent: number, flip: boolean, z: number) => {
    const bx = flip ? s.w - 1 - s.base[0] : s.base[0];
    parts.push({ file: s.file, kind, x: joint[0] - bx, y: joint[1] - s.base[1], w: s.w, h: s.h, flip, parent, joint, z, sway: SWAY[kind] });
    return parts.length - 1;
  };

  const form = shape.form ?? 'upright', stems = formStems(form, rng(seed ^ 0x5bd1e995));
  const [W, H] = sp.canvas;
  stems.forEach(plan => {
  const start = parts.length, share = plan.share * (sp.sparse ?? 1), front = plan.front ? 100 : 0;
  // (the seed's own choices are always drawn, so asking for what it would have done changes nothing)
  const drawn = sp.lengths[0] + int(sp.lengths[1] - sp.lengths[0] + 1), lengths = Math.max(0, (shape.lengths ?? drawn) - plan.lengths);
  /** the picture the crown grows from: the species' fork, or a trunk that tapers to a point */
  const fk = sp.leader ? spine(sp, sp.tiers ? plan.leader : Math.max(0.85, plan.leader), plan.blunt) : sp.fork;
  // each stem stands on its own roots
  const roots = wood('roots', sp.roots, [sp.ground[0] + plan.dx, sp.ground[1]], -1, false, Z.roots + front);
  const trunkAt = parts.length;
  // the trunk bends along a curve (a bezier through the offsets of `plan.curve`, from the ground to the crown), drawn a row at a time; it may not lean
  // further than the widest limb still has room
  const socketOut = Math.max(0, ...Object.values(fk.sockets).flat().map(q => Math.abs(q[0] - fk.base[0])));
  const reachOut = socketOut + Math.max(...[...sp.primary, ...sp.secondary].map(q => q.w)) + 6, room = Math.max(10, Math.min(sp.ground[0], sp.canvas[0] - sp.ground[0]) - reachOut);
  const curve = (t: number) => { const [c1, c2, c3] = plan.curve, u = 1 - t; return 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * c3; };
  const peak = Math.max(...Array.from({ length: 21 }, (_, i) => Math.abs(curve(i / 20)))), squeeze = peak > room ? room / peak : 1;
  let bend = (_y: number) => 0;
  const build = () => {
    parts.length = trunkAt;
    /** a part's rows when it bends: each row as far from the part's own base as the curve is from it */
    const bendRows = (i: number, base: P) => {
      if (!peak) return;
      const q = parts[i], b0 = bend(q.y + base[1]);
      q.rows = Array.from({ length: q.h }, (_, r) => { const b = bend(q.y + r) - b0; return { sy: r, x: b, w: q.w, b }; });
    };
    const bole = wood('trunk', sp.collar, at(roots, sp.roots.sockets.trunk[0]), roots, false, Z.trunk + front);
    bendRows(bole, sp.collar.base);
    let trunk = bole, under = sp.collar;
    /** the trunk's pieces under the fork, from the ground up: lower limbs hang on these */
    const pieces = [{ i: bole, s: sp.collar }];
    for (let i = 0; i < lengths; i++) {
      const s = sp.middle[i % sp.middle.length];
      trunk = wood('trunk', s, at(trunk, under.sockets.trunk[0]), trunk, false, Z.trunk + i + 1 + front);
      bendRows(trunk, s.base);
      under = s;
      pieces.push({ i: trunk, s });
    }
    const fork = wood('fork', fk, at(trunk, under.sockets.fork[0]), trunk, false, Z.fork + front);
    if (sp.leader) {
      // the trunk goes on up, narrowing: each row of the picture is drawn narrower than the one under it (nearest pixels, so it stays crisp)
      const q = parts[fork], src = sp.middle[0], b0 = bend(q.y + fk.base[1]);
      /** the picture is repeated the way the trunk lengths stack: each one starts where the one under it reaches its joint, so no row is drawn twice or left out */
      const hi = src.base[1] - 8, period = Math.max(1, hi - src.sockets.fork[0][1] + 1);   // (not the moss at the foot of each length: it would make a neck at every repeat)
      q.rows = Array.from({ length: q.h }, (_, r) => {
        const u = (q.h - 1 - r) / Math.max(1, q.h - 1), w = Math.max(2, Math.round(q.w * (1 - (1 - (fk.top ?? sp.leader!.top)) * Math.pow(u, sp.leader?.curve ?? 0.85)))), b = peak ? bend(q.y + r) - b0 : 0;
        return { sy: hi - ((q.h - 1 - r) % period), x: Math.round((q.w - w) / 2) + b, w, b };
      });
    }
    return { bole, fork, pieces };
  };
  let built = build();
  if (peak) {
    // (the curve's length is the trunk and the narrowing top: found by building it straight first)
    const height = sp.ground[1] - at(built.fork, fk.base)[1] + (sp.leader ? fk.h : 0);
    bend = (y: number) => Math.round(curve(Math.max(0, Math.min(1, (sp.ground[1] - y) / height))) * squeeze);
    built = build();
  }
  const { fork, pieces } = built;
  const cx = at(fork, fk.base)[0];
  /** the middle of the trunk's top at a canvas row (it leans with the curve) */
  const middleAt = (y: number) => { const q = parts[fork]; return q.rows ? q.x + fk.base[0] + q.rows[Math.max(0, Math.min(q.rows.length - 1, y - q.y))].b : cx; };

  const nextPrimary = deck(sp.primary), nextSecondary = deck(sp.secondary), nextTwig = deck(sp.twig);
  const branch = (kind: 'primary' | 'secondary' | 'twig', s: Branch, joint: P, parent: number, side: 1 | -1, z: number = Z[kind]) =>
    wood(kind, s, joint, parent, s.dir !== side, z + int(50));
  /** the branch if it stays on the canvas where it hangs, else the longest of its kind that does (null: none does) */
  const fitted = (kind: 'primary' | 'secondary' | 'twig', s: Branch, joint: P, side: 1 | -1): Branch | null => {
    const ok = (b: Branch) => { const bx = b.dir !== side ? b.w - 1 - b.base[0] : b.base[0], x = joint[0] - bx, y = joint[1] - b.base[1]; return x >= 0 && y >= 0 && x + b.w <= W && y + b.h <= H; };
    return ok(s) ? s : sp[kind].filter(ok).sort((a, c) => c.w - a.w)[0] ?? null;
  };
  const sideOf = (x: number, y: number): 1 | -1 => { const m = middleAt(y); return x === m ? (r() < 0.5 ? 1 : -1) : x > m ? 1 : -1; };

  if (!sp.tiers) {
  // limbs: always one each side low down, then one or two higher
  const limbs = fk.sockets.limb.map(p => at(fork, p));
  const higher = shuffle(limbs.slice(2)), extra = 1 + int(2);
  const used = [limbs[0], limbs[1], ...higher.slice(0, shape.limbs ?? extra)];
  const primaries = used.flatMap(j => { const side = sideOf(j[0], j[1]), s = fitted('primary', nextPrimary(), j, side); return s ? [{ i: 0, s, side, j }] : []; });
  for (const p of primaries) p.i = branch('primary', p.s, p.j, fork, p.side);

  const twigAt = (j: P, parent: number, side: 1 | -1) => {
    const t = fitted('twig', nextTwig(), j, side);
    if (t) branch('twig', t, j, parent, side);
  };
  const secondaryAt = (j: P, parent: number, side: 1 | -1) => {
    const s = fitted('secondary', nextSecondary(), j, side);
    if (!s) return;
    const i = branch('secondary', s, j, parent, side);
    const ends = shuffle(s.sockets.tip);
    ends.forEach((e, k) => { if (k < 1 && r() < 0.7) twigAt(at(i, e), i, side); });
  };
  // a second tier of limbs from the middle arms carries the wood up into the dome
  const high = fk.sockets.leader.map(p => at(fork, p));
  high.forEach((j, k) => {
    const side = k ? 1 : -1, s = fitted('primary', nextPrimary(), j, side);
    if (!s) return;
    const i = branch('primary', s, j, fork, side);
    shuffle(s.sockets.tip).forEach((e, n) => { if (n < 2) twigAt(at(i, e), i, side); });
  });
  // boughs where the bole widens into the fork, one each side
  (fk.sockets.low ?? []).forEach((e, k) => {
    const side = k ? 1 : -1, j = at(fork, e), s = fitted('primary', nextPrimary(), j, side);
    if (!s) return;
    const i = branch('primary', s, j, fork, side);
    shuffle(s.sockets.tip).forEach((t, n) => { if (n < 2) twigAt(at(i, t), i, side); });
  });
  // lower limbs: on the trunk under the fork, the highest places first, left and right in turn
  pieces.slice().reverse().flatMap(p => (p.s.sockets.low ?? []).map(e => ({ i: p.i, e }))).slice(0, shape.low ?? 2)
    .forEach(({ i, e }, k) => {
      const side = k % 2 ? 1 : -1, j = at(i, e), b = fitted('primary', nextPrimary(), j, side);
      if (!b) return;
      const limb = branch('primary', b, j, i, side);
      shuffle(b.sockets.tip).forEach((t, n) => { if (n < 2) twigAt(at(limb, t), limb, side); });
    });
  // the arms on top of the fork
  const crown = shuffle(fk.sockets.crown), arms = 3 + int(2);
  for (const p of crown.slice(0, shape.arms ?? arms)) { const j = at(fork, p); secondaryAt(j, fork, sideOf(j[0], j[1])); }
  for (const p of primaries) {
    const mids = p.s.sockets.mid;
    secondaryAt(at(p.i, mids[int(mids.length)]), p.i, p.side);
    shuffle(p.s.sockets.tip).forEach((e, k) => { if (k < 2) twigAt(at(p.i, e), p.i, p.side); });
  }
  }
  // ---- tiers (a spruce): a pair of boughs on the trunk every `tiers` pixels, small at the top and longer lower down, the ends of the boughs making a cone
  if (sp.tiers) {
    const boughs = [...sp.primary.map(b => ({ b, kind: 'primary' as const })), ...sp.secondary.map(b => ({ b, kind: 'secondary' as const }))].sort((a, c) => a.b.w - c.b.w);
    const trunkParts = [...pieces.map(q => q.i), fork];
    const botY = sp.ground[1] - sp.crown.clear, cone = botY - at(fork, [0, 3])[1], topY = sp.leader ? at(fork, [0, 3])[1] + (plan.blunt ? 4 : sp.leader.spike ?? 12) : botY - cone * Math.min(1, plan.above);   // (a tapering leader stands bare above the first tier)
    /** a bough drawn `k` of its size (the same pixels, nearest, so it stays crisp), still hanging from its joint */
    const smaller = (i: number, b: Branch, joint: P, k: number) => {
      const q = parts[i], w = Math.max(4, Math.round(b.w * k)), h = Math.max(4, Math.round(b.h * k)), bx = Math.round(b.base[0] * w / b.w), by = Math.round(b.base[1] * h / b.h);
      parts[i] = { ...q, sw: b.w, sh: b.h, w, h, x: joint[0] - (q.flip ? w - 1 - bx : bx), y: joint[1] - by };
    };
    // small boughs, one at a time on alternate sides, up the narrow top of the trunk where the tiers have not started: the smaller the nearer the tip
    if (sp.leader) {
      const little = sp.secondary.slice().sort((x, z) => x.w - z.w)[0], tip = parts[fork].y, reach = Math.max(1, topY - tip);
      let side: 1 | -1 = 1;
      for (let y = tip + 6; y < topY - 2; y += 6 + int(3), side = side > 0 ? -1 : 1) {
        const mid = at(fork, [Math.floor(parts[fork].w / 2), y - tip])[0], j: P = [mid + side, y], i = branch('secondary', little, j, fork, side, Z.fork + 50);
        smaller(i, little, j, 0.35 + 0.5 * ((y - tip) / reach));
      }
    }
    for (let y = topY; y < botY; y += sp.tiers + int(5) - 2) {
      const t = (y - topY) / (botY - topY), host = trunkParts.find(i => y >= parts[i].y + 3 && y < parts[i].y + parts[i].h);
      if (host === undefined) continue;
      for (const side of [-1, 1] as const) {
        const pick = boughs[Math.max(0, Math.min(boughs.length - 1, Math.round(t * (boughs.length - 1)) + int(3) - 1))];
        // (from the middle of the trunk where it is, which a bent trunk has moved)
        const mid = at(host, [Math.floor(parts[host].w / 2), y - parts[host].y])[0];
        const j: P = [mid + side * (int(3) - 2), y + (side > 0 ? 3 : 0)], b = fitted(pick.kind, pick.b, j, side);   // (the lowest tiers hang near the bottom: a bough that would run off the canvas is swapped for one that fits)
        if (!b) continue;
        const i = branch(pick.kind, b, j, host, side, Z.fork + 50);
        // (the top tiers are smaller, so the cone comes to a point)
        if (t < 0.3) smaller(i, b, j, 0.55 + 1.5 * t);   // (in front of the trunk: boughs hide it)
      }
    }
  }

  // ---- the crown: the species' outline, which the wood grows out to
  const forkAt = at(fork, fk.base);
  // (a form cuts the outline; it never reaches past the canvas)
  const kept = (half: number, room: number) => (form === 'upright' ? half : Math.max(8, Math.min(half, room - 3)));
  const halfL = kept(sp.crown.half * plan.left, forkAt[0]), halfR = kept(sp.crown.half * plan.right, W - forkAt[0]);
  const cr = { ...sp.crown, above: sp.crown.above * plan.above, below: sp.crown.below * plan.below, half: (halfL + halfR) / 2 };
  const top = forkAt[1] - cr.above, bottom = Math.min(forkAt[1] + cr.below, sp.ground[1] - cr.clear);
  const middle = bottom - (bottom - top) * cr.widest, wobble = [r() * 6.3, r() * 6.3];
  /** the point `k` of the way (0 centre, 1 edge) out to the outline at angle `a` (0 right, -PI/2 up) */
  const inCrown = (a: number, k: number): P => {
    const ragged = 1 + 0.05 * Math.sin(3 * a + wobble[0]) + 0.035 * Math.sin(7 * a + wobble[1]), s = Math.sin(a);
    return [forkAt[0] + Math.cos(a) * (Math.cos(a) < 0 ? halfL : halfR) * k * ragged, middle + s * (s < 0 ? middle - top : bottom - middle) * k * ragged];
  };
  const leaves = (s: Sprite, c: P, parent: number, z: number) => {
    const wx = Math.round(c[0] - s.w / 2), wy = Math.round(c[1] - s.h / 2);
    // (a clump that would hang well off the canvas is left out, not pushed in: that piled the leaves into a flat wall along the edge)
    if (wx < -3 || wx > W - s.w + 3 || wy < -3) return;
    const x = Math.max(0, Math.min(W - s.w, wx)), y = Math.max(0, Math.min(H - s.h, wy));
    // light comes from the upper left: clumps low in the crown and to the right are in shade
    const lit = (c[1] - top) / (bottom - top) + 0.25 * ((c[0] - forkAt[0]) / cr.half) + (r() - 0.5) * 0.3;
    parts.push({ file: s.file, kind: 'leaves', x, y, w: s.w, h: s.h, flip: r() < 0.5, parent, joint: [Math.round(c[0]), Math.round(c[1])], z, sway: SWAY.leaves, shade: z < Z.twig ? 2 : lit > 0.78 ? 2 : lit > 0.45 ? 1 : 0 });
  };
  // ---- the wood grows out to the outline, so the bare tree has the dome's shape too: for one aim after another, the branch (and the joint it
  // hangs from) whose end comes closest is added
  interface Joint { at: P; part: number; /** on the stout part of a limb: only there can another limb hang, or its thick foot would hang in the air */ stout: boolean }
  const joints: Joint[] = [];
  const offer = (i: number) => {
    const q = parts[i], s = [...sp.primary, ...sp.secondary].find(b => b.file === q.file);
    if (!s) return;
    const mids = s.sockets.mid ?? [];
    for (const m of [...mids, ...s.sockets.tip]) { const j = at(i, m); joints.push({ at: j, part: i, stout: mids.includes(m) }); }
  };
  parts.forEach((q, i) => { if (i >= start && (q.kind === 'primary' || q.kind === 'secondary')) offer(i); });
  const reach = (s: Branch, j: Joint, side: 1 | -1) => {
    const flip = s.dir !== side, fx = (x: number) => (flip ? s.w - 1 - x : x);
    const x = j.at[0] - fx(s.base[0]), y = j.at[1] - s.base[1];
    return { fits: x >= 0 && y >= 0 && x + s.w <= W && y + s.h <= H && y + s.h <= sp.ground[1] - cr.clear, ends: s.sockets.tip.map(t => [x + fx(t[0]), y + t[1]] as P) };
  };
  const grow = (aim: P, kind: 'primary' | 'secondary') => {
    let best: { d: number; j: number; s: Branch; side: 1 | -1 } | undefined;
    const from = Math.hypot(aim[0] - forkAt[0], aim[1] - forkAt[1]);
    for (let j = 0; j < joints.length; j++) {
      if (kind === 'primary' && !joints[j].stout) continue;
      // only joints on the way there
      if (Math.hypot(joints[j].at[0] - forkAt[0], joints[j].at[1] - forkAt[1]) > from) continue;
      // (either way round: a limb may lean back towards the middle, which is how the top gets filled)
      for (const s of sp[kind]) for (const side of [-1, 1] as const) {
        const e = reach(s, joints[j], side);
        if (!e.fits) continue;
        const d = Math.min(...e.ends.map(t => Math.hypot(t[0] - aim[0], t[1] - aim[1]))) + r() * 6;
        if (!best || d < best.d) best = { d, j, s, side };
      }
    }
    if (!best) return;
    const j = joints.splice(best.j, 1)[0], i = branch(kind, best.s, j.at, j.part, best.side);
    offer(i);
  };
  if (!sp.tiers) {
  const AIMS = 11;
  // the middle first, straight up to the top, so the dome has no hole
  for (const k of [0.3, 0.5, 0.68, 0.86].slice(0, plan.top)) for (const lean of [-0.22, 0.22]) grow(inCrown(-Math.PI / 2 + lean, k), 'secondary');
  for (const [k, kind, n] of [[0.6, 'primary', 5], [0.9, 'secondary', AIMS], [0.72, 'secondary', 10], [0.92, 'secondary', AIMS]] as const) {
    // from low on one side, over the top, to low on the other
    { const m = Math.max(2, Math.round(n * share)); for (const i of shuffle([...Array(m).keys()])) grow(inCrown(-Math.PI * 1.08 + (i / (m - 1)) * Math.PI * 1.16, k), kind); }
  }
  // fine twigs at the ends
  for (const j of shuffle(joints).slice(0, Math.round(40 * share))) { const s = nextTwig(), side = j.at[0] >= forkAt[0] ? 1 : -1; if (reach(s, j, side).fits) branch('twig', s, j.at, j.part, side); }
  }

  // ---- weeping: strands of leafy sprigs hang from the branch ends, each hanging from the end of the one above (but belonging to the branch, so
  // they sway with it and fall with the leaves)
  if (sp.curtain) {
    const { chance, depth, long } = sp.curtain, limit = sp.ground[1] - 14;
    parts.slice().forEach((q, bi) => {
      if (bi < start) return;
      const b = [...sp.primary, ...sp.secondary].find(x => x.file === q.file);
      if (!b || q.kind === 'leaves') return;
      for (const e of [...b.sockets.tip, ...(b.sockets.mid ?? [])]) {
        if (r() > chance) continue;
        let j = at(bi, e), above = bi;   // (each strand hangs from the one above it, so a chain moves as a chain)
        for (let k = 0, n = 1 + int(depth); k < n; k++) {
          const s = k === 0 ? sp.twig[int(long)] : sp.twig[int(sp.twig.length)];
          const flip = r() < 0.5, x = j[0] - (flip ? s.w - 1 - s.base[0] : s.base[0]), y = j[1] - s.base[1];
          if (x < 0 || x + s.w > W || y + s.h > limit) break;
          parts.push({ file: s.file, kind: 'leaves', x, y, w: s.w, h: s.h, flip, parent: above, joint: j, z: Z.leaves + y + 1000 * k, sway: SWAY.leaves + k * 0.3, shade: r() < 0.35 ? 1 : 0 });
          above = parts.length - 1;
          const tip = s.sockets.tip[0];
          j = [x + (flip ? s.w - 1 - tip[0] : tip[0]), y + tip[1]];
        }
      }
    });
  }

  // ---- leaves grow on the branches and nowhere else: a small clump on every end and fork of the wood that has none close by
  const nextClump = deck(sp.foliage.small);
  const spots: { at: P; part: number }[] = [];
  parts.forEach((q, i) => {
    if (i < start) return;
    const s = [...sp.primary, ...sp.secondary, ...sp.twig].find(b => b.file === q.file);
    if (s) for (const e of [...s.sockets.tip, ...(s.sockets.mid ?? [])]) spots.push({ at: at(i, e), part: i });
  });
  const placed: P[] = [];
  for (const { at: c, part } of sp.foliage.small.length ? shuffle(spots) : []) {
    if (placed.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < (sp.leafGap ?? LEAF_GAP))) continue;
    placed.push(c);
    // (some hang behind the wood, in shade, so the branches show among them)
    leaves(nextClump(), [c[0], c[1] + (sp.droop ?? 0)], part, r() < 0.3 ? Z.twig - 1 : Z.leaves + c[1]);
  }

  });

  // fewer leaves: clumps are taken out evenly (they are all placed after the wood, and nothing hangs from them)
  const density = shape.leaves ?? 1;
  let n = 0;
  if (density >= 1) return { species: sp.id, seed, parts };
  // (with several stems the leaves of the first come before the wood of the next, so the parents are numbered again)
  const now: number[] = [], kept: TreePart[] = [];
  // (a hanging strand goes with the ones below it: nothing is left hanging from a part that is not there)
  // (a part with foliage painted in it is not taken out but drawn bare, the same share of them as of the clumps: a bare willow still hangs its whips)
  let m = 0;
  parts.forEach((p, i) => {
    const bare = bareFile(sp.id, p.file);
    if (bare) { now[i] = kept.length; kept.push((++m * 0.618034) % 1 < density ? p : { ...p, file: bare }); return; }
    if (p.kind !== 'leaves' || (p.parent < 0 || now[p.parent] !== undefined) && (++n * 0.618034) % 1 < density) { now[i] = kept.length; kept.push(p); }
  });
  return { species: sp.id, seed, parts: kept.map(p => ({ ...p, parent: p.parent >= 0 ? now[p.parent] : -1 })) };
}
