/**
 * The young oak, before it is a tree: a shoot with a few leaves, then a stick with side branches, then a thin trunk that thickens every stage.
 * Built from the same sprites at their own pixel size; only stems and roots are stretched, to be thinner or longer than drawn.
 */
import { formStems, type FormName } from './forms';
import { rng, type PartKind, type Species, type Sprite, type Tree, type TreePart, type WoodPart } from './generate';

type P = readonly [number, number];

/**
 * stem: how thick (a part of the species' own trunk width) and tall the trunk is (0 thick: a twig, stretched to that height); roots: their size (0: none yet); twigs and arms: branches
 * up the stem and on top; limbs: great boughs (in pairs, each pair lower); leaf: the size of the leaf clumps (a shoot's are tiny, so the stick shows).
 */
const STAGES: readonly { stem: P; roots: number; twigs: number; arms: number; limbs: number; leaf: number }[] = [
  { stem: [0, 18], roots: 0, twigs: 0, arms: 0, limbs: 0, leaf: 0.4 },
  { stem: [0, 32], roots: 0, twigs: 2, arms: 0, limbs: 0, leaf: 0.45 },
  { stem: [0.18, 40], roots: 0, twigs: 2, arms: 2, limbs: 0, leaf: 0.55 },
  { stem: [0.28, 46], roots: 0.35, twigs: 2, arms: 3, limbs: 0, leaf: 0.8 },
  { stem: [0.38, 54], roots: 0.55, twigs: 2, arms: 3, limbs: 2, leaf: 0.85 },
  { stem: [0.48, 62], roots: 0.75, twigs: 2, arms: 6, limbs: 4, leaf: 1 },
];
export const SAPLING_STAGES = STAGES.length;

export function sapling(sp: Species, seed: number, stage: number, form: FormName = 'upright'): Tree {
  const s = STAGES[Number.isFinite(stage) ? Math.max(0, Math.min(STAGES.length - 1, Math.floor(stage))) : 0], parts: TreePart[] = [], ends: { at: P; part: number }[] = [];
  const pick = <T,>(a: readonly T[], i: number) => a[(i + Math.floor(seed)) % a.length];

  /** place a part, `w` by `h` on the canvas; returns where its own pixels end up */
  const put = (kind: PartKind, p: WoodPart, joint: P, parent: number, flip: boolean, z: number, w = p.w, h = p.h) => {
    const map = (q: P): P => [Math.round((flip ? p.w - 1 - q[0] : q[0]) * w / p.w), Math.round(q[1] * h / p.h)];
    const [bx, by] = map(p.base), x = joint[0] - bx, y = joint[1] - by;
    parts.push({ file: p.file, kind, x, y, w, h, ...(w !== p.w || h !== p.h ? { sw: p.w, sh: p.h } : {}), flip, parent, joint, z, sway: kind === 'roots' || kind === 'trunk' ? 0 : 1 });
    const i = parts.length - 1;
    return { i, at: (q: P): P => { const [dx, dy] = map(q); return [x + dx, y + dy]; } };
  };
  const clump = (f: Sprite, c: P, parent: number, z: number) => {
    const w = Math.round(f.w * s.leaf), h = Math.round(f.h * s.leaf);
    parts.push({ file: f.file, kind: 'leaves', x: Math.round(c[0] - w / 2), y: Math.round(c[1] - h / 2), w, h, ...(s.leaf < 1 ? { sw: f.w, sh: f.h } : {}), flip: false, parent, joint: c, z, sway: 1 });
  };

  // a forked or many-stemmed tree starts as that many thin stems, each on its own little roots, which grow into the grown tree's stems
  const stems = form === 'forked' || form === 'multi' ? formStems(form, rng(seed ^ 0x5bd1e995)).map(q => ({ dx: q.dx, front: q.front ? 100 : 0, size: q.size })) : [{ dx: 0, front: 0, size: 1 }];
  const each = (n: number) => Math.ceil(n / stems.length);
  // the straightest twig is the first shoot; a trunk length, squeezed, is every stem after it
  const stick = sp.shoot ?? sp.twig[2], trunk = sp.middle[0];
  /** how thick the stem is, as a part of the species' own trunk (a narrow trunk stays narrow) */
  for (const { dx, front, size } of stems) {
    const thick = Math.round(s.stem[0] * trunk.w * size), tall = Math.round(s.stem[1] * (0.6 + 0.4 * size));
    const ground: P = [sp.ground[0] + dx, sp.ground[1]];
    const roots = s.roots ? put('roots', sp.roots, ground, -1, false, 400 + front, Math.round(sp.roots.w * s.roots), Math.round(sp.roots.h * s.roots)) : null;
    const foot = roots ? roots.at(sp.roots.sockets.trunk[0]) : ground;
    const stem = thick
      ? put('trunk', trunk, foot, roots?.i ?? -1, false, 500 + front, thick, tall)
      : put('trunk', stick, foot, -1, false, 500 + front, stick.w, tall);
    const top = stem.at(thick ? trunk.sockets.fork[0] : stick.sockets.tip[0]);
    ends.push({ at: top, part: stem.i });

    const branch = (kind: 'primary' | 'secondary' | 'twig', list: Species['twig'], n: number, joint: P, side: 1 | -1) => {
      const b = pick(list, n), q = put(kind, b, joint, stem.i, b.dir !== side, kind === 'primary' ? 300 : kind === 'secondary' ? 200 : 100);
      for (const t of [...b.sockets.tip, ...(b.sockets.mid ?? [])]) ends.push({ at: q.at(t), part: q.i });
    };
    // side shoots up the stem, left and right in turn
    for (let i = 0; i < (stems.length > 1 ? Math.min(s.twigs, 1) : s.twigs); i++) branch('twig', sp.twig, i, [foot[0], Math.round(foot[1] + (top[1] - foot[1]) * (0.55 + 0.22 * i))], i % 2 ? 1 : -1);
    for (let i = 0; i < each(s.limbs); i++) branch('primary', sp.primary, i, [top[0], top[1] + (i < 2 ? 6 : 18)], i % 2 ? 1 : -1);
    for (let i = 0; i < each(s.arms); i++) branch('secondary', sp.secondary, i, [top[0], top[1] + (i < 2 ? 4 : 0)], i % 2 ? 1 : -1);
  }

  // leaves: only on the ends of the wood
  let n = 0;
  for (const e of sp.foliage.small.length ? [...ends].sort((a, b) => a.at[1] - b.at[1]) : [])
    if (!parts.some(q => q.kind === 'leaves' && Math.hypot(q.joint[0] - e.at[0], q.joint[1] - e.at[1]) < 12 * s.leaf)) clump(pick(sp.foliage.small, n++), e.at, e.part, 750 + n);

  return { species: sp.id, seed, parts };
}

export const saplings = (sp: Species, seed: number, form: FormName = 'upright') => STAGES.map((_, i) => sapling(sp, seed, i, form));
