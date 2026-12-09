/** The species a tree can be, by the id a TreeDesign carries. */
import { DEAD } from './deadParts';
import { WILLOW } from './willowParts';
import { ASH } from './ashParts';
import { SPRUCE } from './spruceParts';
import type { SpeciesName } from './design';
import { BEECH } from './beechParts';
import { BIRCH } from './birchParts';
import type { Species } from './generate';
import { OAK } from './oakParts';
import { PINE } from './pineParts';
import { POPLAR } from './poplarParts';

export const SPECIES = { oak: OAK, birch: BIRCH, pine: PINE, poplar: POPLAR, ash: ASH, beech: BEECH, spruce: SPRUCE, willow: WILLOW, dead: DEAD } as const satisfies Record<SpeciesName, Species>;
