/**
 * A tree in the wind. Parts are shifted sideways by whole pixels, never rotated (rotated pixel art shimmers). Each part moves at most one pixel
 * beyond its parent and carries its children along, so joints stay closed while the ends of the branches travel furthest.
 */
import type { Tree } from './generate';

/** The most a part can end up from rest, in pixels (a chain is at most: limb, secondary, twig, leaves). */
export const MAX_SWAY = 4;

/** The sideways offset of every part, in the tree's own order. `push`: the wind's steady lean (-1..1); `turb`: how much it ripples (0..1); `wave`: where the ripple is (radians). */
export function treePose(tree: Tree, push: number, turb: number, wave: number): number[] {
  const out: number[] = [];
  for (const p of tree.parts) {   // (a parent always comes before its children)
    // (a part is never more than a pixel from its parent: a hanging strand's `sway` grows down the chain, which used to carry it to 2)
    const own = p.sway ? Math.max(-1, Math.min(1, Math.round(p.sway * (push * 0.6 + turb * 0.5 * Math.sin(wave + p.joint[0] * 0.05 + p.joint[1] * 0.03))))) : 0;
    const x = (p.parent >= 0 ? out[p.parent] : 0) + own;
    out.push(Math.max(-MAX_SWAY, Math.min(MAX_SWAY, x)) || 0);
  }
  return out;
}
