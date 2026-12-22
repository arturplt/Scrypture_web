# Floralite: sprites still needed (checklist)

> **Archived 2026-12-22, no longer kept up to date.** Replaced by nothing: all 39 sprites it asks for are in public/assets/trees. The optional ones at its end are in ../../BACKLOG.md (Art).

Checked against `~/Downloads/Trees/` on 2026-12-10: **none of the 39 sprites below are in it.** The packs there are the ones already in the app (plus unused extras, listed at the end).

## Rules for every sprite
- Same canvas size (w×h) as the original it replaces, so the catalogue numbers stay valid.
- The wood must sit on the **same pixels** as the original: the `base` pixel (where it hangs from its parent) and every `tip`/`mid` pixel (where children hang) must still be on opaque wood. Easiest: paint over a copy of the original, delete only the leaves/needles, and fill any wood they hid.
- Native pixel size, nearest-neighbour, binary alpha (no half-transparent pixels), same palette family as the original wood.
- File name = the original's name + `_bare` (`leafy_sprig_01.png` -> `leafy_sprig_01_bare.png`), put in the species' `wood/` folder of the pack.
- Light from the upper left, like the rest of the pack.

## A. Birch: hanging sprigs (6)

These are the birch's twigs. They are leafy now, so a bare tree still has leaves on its twigs.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `leafy_sprig_01_bare.png` | 26×61 | (23,1) | (10,58) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |
| [ ] | `leafy_sprig_02_bare.png` | 20×61 | (13,1) | (10,58) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |
| [ ] | `leafy_sprig_03_bare.png` | 18×61 | (14,1) | (9,58) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |
| [ ] | `leafy_sprig_04_bare.png` | 15×54 | (8,1) | (7,50) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |
| [ ] | `leafy_sprig_05_bare.png` | 11×36 | (5,1) | (5,33) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |
| [ ] | `leafy_sprig_06_bare.png` | 15×33 | (7,1) | (7,30) | leaf-free hanging twig: the thin stem plus its fine side twigs, drooping |

## B. Poplar: twigs (4)

Same problem: the twigs are leafy.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `twig_01_foliage_bare.png` | 19×41 | (10,40) | (9,2) | leaf-free upright twig: stem with a few fine side twigs |
| [ ] | `twig_02_foliage_bare.png` | 19×34 | (9,33) | (9,2) | leaf-free upright twig: stem with a few fine side twigs |
| [ ] | `twig_03_foliage_bare.png` | 18×37 | (9,36) | (9,2) | leaf-free upright twig: stem with a few fine side twigs |
| [ ] | `twig_04_foliage_bare.png` | 22×39 | (10,38) | (10,2) | leaf-free upright twig: stem with a few fine side twigs |

## C. Ash: twig shoots (4)

Same problem.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `twig_shoot_01_bare.png` | 27×34 | (2,33) | (22,2) | leaf-free shoot: stem and fine opposite side twigs (ash grows in pairs), no leaflets |
| [ ] | `twig_shoot_02_bare.png` | 24×36 | (9,35) | (13,2) | leaf-free shoot: stem and fine opposite side twigs (ash grows in pairs), no leaflets |
| [ ] | `twig_shoot_03_bare.png` | 23×39 | (8,38) | (13,2) | leaf-free shoot: stem and fine opposite side twigs (ash grows in pairs), no leaflets |
| [ ] | `twig_shoot_04_bare.png` | 25×43 | (1,42) | (16,2) | leaf-free shoot: stem and fine opposite side twigs (ash grows in pairs), no leaflets |

## D. Beech: twig shoots (4)

Same problem.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `twig_shoot_01_bare.png` | 28×39 | (3,37) | (24,1) | leaf-free zig-zag shoot with a few pointed buds, no leaves |
| [ ] | `twig_shoot_02_bare.png` | 29×39 | (10,38) | (14,2) | leaf-free zig-zag shoot with a few pointed buds, no leaves |
| [ ] | `twig_shoot_03_bare.png` | 27×42 | (4,41) | (22,2) | leaf-free zig-zag shoot with a few pointed buds, no leaves |
| [ ] | `twig_shoot_04_bare.png` | 27×43 | (2,42) | (24,2) | leaf-free zig-zag shoot with a few pointed buds, no leaves |

## E. Scots pine: the 2 branches with a needle pad (2)

All other pine branches are already bare. These two have the needle pad painted in. (A pine keeps its needles in winter, so this only matters for a bare view.)

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `branch_main_01_foliage_bare.png` | 66×48 | (2,41) | (14,14), (50,25), (62,15) | the same branch with the needle pad removed: bare reddish bark, the short stubby side twigs the other pine branches have |
| [ ] | `branch_main_04_foliage_bare.png` | 65×31 | (2,26) | (8,2), (50,4), (62,8), (46,23) | the same branch with the needle pad removed: bare reddish bark, the short stubby side twigs the other pine branches have |

## F. Willow: main boughs (4)

Every willow bough has hanging leaves painted on.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `branch_main_leafy_01_bare.png` | 92×60 | (89,37) | (36,3), (60,2), (82,3), (5,40), (40,48) | the bough alone: brown arching wood and its bare side twigs, no hanging leaves |
| [ ] | `branch_main_leafy_02_bare.png` | 75×63 | (3,50) | (72,6), (50,8), (72,50), (60,60), (29,60) | the bough alone: brown arching wood and its bare side twigs, no hanging leaves |
| [ ] | `branch_main_leafy_03_bare.png` | 79×60 | (77,38) | (2,18), (10,50), (40,55), (30,5), (55,6) | the bough alone: brown arching wood and its bare side twigs, no hanging leaves |
| [ ] | `branch_main_leafy_04_bare.png` | 77×68 | (3,48) | (70,8), (60,5), (74,40), (56,62), (38,10) | the bough alone: brown arching wood and its bare side twigs, no hanging leaves |

## G. Willow: secondary boughs (5)



| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `branch_secondary_leafy_01_bare.png` | 55×32 | (2,12) | (30,2), (50,3), (54,22) | the bough alone, no hanging leaves |
| [ ] | `branch_secondary_leafy_02_bare.png` | 61×38 | (2,14) | (40,2), (58,12), (56,36) | the bough alone, no hanging leaves |
| [ ] | `branch_secondary_leafy_03_bare.png` | 45×29 | (2,17) | (30,2), (42,8), (40,26) | the bough alone, no hanging leaves |
| [ ] | `branch_secondary_leafy_04_bare.png` | 47×33 | (10,7) | (46,10), (30,6), (6,30) | the bough alone, no hanging leaves |
| [ ] | `branch_secondary_leafy_05_bare.png` | 42×32 | (2,23) | (35,2), (40,10), (30,30) | the bough alone, no hanging leaves |

## H. Willow: long strands and sprigs (10)

The strands and sprigs are pure foliage; the bare version is the whip they hang from.

| Done | File to make | Size w×h | `base` (x,y) | `tip` points | Needs |
|---|---|---|---|---|---|
| [ ] | `foliage_strand_long_01_bare.png` | 36×106 | (18,1) | (18,103) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_strand_long_02_bare.png` | 33×92 | (17,1) | (17,89) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_strand_long_03_bare.png` | 25×88 | (13,1) | (13,85) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_strand_long_04_bare.png` | 32×75 | (16,1) | (16,72) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_strand_long_05_bare.png` | 26×69 | (13,1) | (13,66) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_strand_long_06_bare.png` | 16×70 | (8,1) | (8,67) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_sprig_01_bare.png` | 12×45 | (6,1) | (6,42) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_sprig_02_bare.png` | 14×37 | (7,1) | (7,34) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_sprig_03_bare.png` | 13×35 | (7,1) | (7,32) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |
| [ ] | `foliage_sprig_04_bare.png` | 12×31 | (6,1) | (6,28) | a thin bare whip hanging straight down from `base` to `tip` (1-2 px wide, a few tiny side twigs), a yellowish-brown, no leaves |

**Total: 39 sprites.** Order of use: A-D first (bare birch, poplar, ash, beech are the clearest wins), then F-H (willow), then E.

## Optional
- [ ] Spruce: `branch_main_01`-`04`, `branch_secondary_01`-`05` (9) bare-wood versions. Needles are painted in. A real spruce keeps them, so only for a diagnostic view; skip unless you want it.

## Found in `~/Downloads/Trees/` but not used by the app yet
Not part of the 39, but useful:
- **Dead tree:** `broken_top_01`-`03` (31×35, 27×40, 30×41), `cavity_01`-`03`, `fungi_01`-`04`, `moss_lichen_01`-`04`, `bark_detail_01`-`03`, `roots_01`-`03`. The snapped-top and cavity pieces are what a real *broken* form and a hollow snag need.
- **Poplar, ash, beech:** `branch_main_01`-`04_foliage` and `branch_secondary_01`-`05_foliage`: leafy versions of the bare branches (probably the matching foliage overlay).
- **Birch:** `catkin_cluster_01`-`03`; **ash:** `samara_01`-`04`; **beech:** `beechnut_01`-`04`; **spruce:** `spruce_cone_01`-`04`; single `leaf_*` pictures for each species.

## Later, for the new tree forms
- [ ] Y-fork connector: one trunk splitting in two, for a true forked tree.
- [ ] Pollard head: swollen top with cut stubs.
- [ ] Spruce upright juvenile leader: a first shoot that points up (the sapling reuses a drooping bough now).
