/** The species a tree can be, by the id a TreeDesign carries. */
import type { SpeciesName } from './design';
import { BIRCH } from './birchParts';
import type { Species } from './generate';
import { OAK } from './oakParts';
import { PINE } from './pineParts';
import { POPLAR } from './poplarParts';

export const SPECIES = { oak: OAK, birch: BIRCH, pine: PINE, poplar: POPLAR } as const satisfies Record<SpeciesName, Species>;
