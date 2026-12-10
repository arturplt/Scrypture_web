/**
 * Parts whose pictures have leaves or needles painted into the wood (a birch's leafy sprigs, a willow's leafy boughs...) and the picture of the same wood
 * alone, `_bare` after the name: same size, same joints, so the one is swapped for the other where the tree has lost those leaves.
 */
const WITH: Record<string, RegExp> = {
  birch: /^wood\/leafy_sprig_0[1-6]\.png$/,
  poplar: /^wood\/twig_0[1-4]_foliage\.png$/,
  ash: /^wood\/twig_shoot_0[1-4]\.png$/,
  beech: /^wood\/twig_shoot_0[1-4]\.png$/,
  pine: /^wood\/branch_main_0[14]_foliage\.png$/,
  willow: /^wood\/(branch_(main|secondary)_leafy_0\d|foliage_(strand_long|sprig)_0\d)\.png$/,
};

/** The bare picture of a part of this species, if its own picture has foliage in it. */
export const bareFile = (species: string, file: string): string | undefined => (WITH[species]?.test(file) ? file.replace(/\.png$/, '_bare.png') : undefined);
