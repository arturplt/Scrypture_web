/** The species a tree can be, by the id a TreeDesign carries. */
import { ASH } from './ashParts';
import type { SpeciesName } from './design';
import { BIRCH } from './birchParts';
import type { Species } from './generate';
import { OAK } from './oakParts';
import { PINE } from './pineParts';
import { POPLAR } from './poplarParts';

export const SPECIES = { oak: OAK, birch: BIRCH, pine: PINE, poplar: POPLAR, ash: ASH } as const satisfies Record<SpeciesName, Species>;
