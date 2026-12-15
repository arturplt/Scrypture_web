/** The wild plants that stand in Bóbr's pen until they are changed in Floralite: one design for each spot. Pure, so saved data can be checked. */
import { sanitizePlant, type PlantDesign, type PlantName, type Stage, type Variant } from './generate';

/** What each of the pen's plant spots grows at first (the order is the spots'). Water plants are left out: there is no water near the pen. */
export const PEN_PLANT_SPECIES: readonly PlantName[] = [
  'yellow_flag_iris', 'soft_rush', 'harts_tongue', 'male_fern', 'bluebell', 'wood_sorrel', 'oxeye_daisy',
  'red_clover', 'ribwort', 'meadow_buttercup', 'heather', 'bilberry', 'cotton_grass', 'bracken',
];
/** The picture every pen plant is painted on, in plant pixels: the biggest stand any species can grow (about 266 by 97), so a plant of any design fits any spot. It stands on the bottom edge, in the middle. */
export const PLANT_BOX: readonly [w: number, h: number] = [270, 100];

/** a steady scatter of numbers 0..1 by index */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export const DEFAULT_PLANTS: readonly PlantDesign[] = PEN_PLANT_SPECIES.map((species, k): PlantDesign => ({
  species, seed: 1 + Math.floor(rnd(k, 41) * 9000), stage: (rnd(k, 42) < 0.2 ? 0 : rnd(k, 42) < 0.8 ? 1 : 2) as Stage, count: 2 + Math.floor(rnd(k, 43) * 4), variant: Math.floor(rnd(k, 44) * 3) as Variant,
}));

/** Valid designs for every spot from anything saved (a missing or wrong one takes the spot's own). */
export const sanitizePlants = (raw: unknown): PlantDesign[] => DEFAULT_PLANTS.map((d, i) => (Array.isArray(raw) && raw[i] && typeof raw[i] === 'object' ? sanitizePlant(raw[i]) : d));
