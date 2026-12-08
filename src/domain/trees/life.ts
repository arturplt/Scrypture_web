/**
 * A tree's life, over and over: a shoot, a sapling whose stem thickens into a trunk (sapling.ts), the grown shape a little small and then full,
 * leaf fall, and gone. It only says which parts the tree has at an age and how big it is drawn.
 */
import type { Tree } from './generate';

export const LIFE_SECONDS = 60;
/** After the sapling stages, the sizes the grown shape goes through. Each stage and size is held for the same time until `grown`. */
export const SCALES = [0.72, 0.86] as const;
/** When each stage starts, in seconds. */
export const LIFE = { grown: 28, fall: 47, bare: 55, gone: 58 } as const;

export interface Aged { tree: Tree; /** its size, 0 (not there) to 1 */ scale: number }

/** The tree `age` seconds into its life (any number: the life repeats); `young`: its sapling stages. Parents still come before their children. */
export function treeAtAge(tree: Tree, age: number, young: readonly Tree[]): Aged {
  const a = ((age % LIFE_SECONDS) + LIFE_SECONDS) % LIFE_SECONDS;
  if (a >= LIFE.gone) return { tree: { ...tree, parts: [] }, scale: 0 };
  if (a < LIFE.grown) {
    const stage = Math.floor((a / LIFE.grown) * (young.length + SCALES.length));
    return stage < young.length ? { tree: young[stage], scale: 1 } : { tree, scale: SCALES[stage - young.length] };
  }
  if (a < LIFE.fall) return { tree, scale: 1 };
  // the leaves fall in a scattered order (nothing hangs from a leaf clump, so only the parent numbers need moving up)
  const leaves = tree.parts.map((_, i) => i).filter(i => tree.parts[i].kind === 'leaves').sort((i, j) => ((i * 7919) % 101) - ((j * 7919) % 101) || i - j);
  const left = Math.max(0, 1 - (a - LIFE.fall) / (LIFE.bare - LIFE.fall));
  const gone = new Set(leaves.slice(Math.round(left * leaves.length)));
  const at = new Map<number, number>(), parts: Tree['parts'] = [];
  tree.parts.forEach((p, i) => {
    if (gone.has(i)) return;
    at.set(i, parts.length);
    parts.push({ ...p, parent: at.get(p.parent) ?? -1 });
  });
  return { tree: { ...tree, parts }, scale: 1 };
}
