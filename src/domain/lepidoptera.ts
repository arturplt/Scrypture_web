/**
 * The 24 butterflies and moths of the Lepidoptera pack (public/assets/lepidoptera, built by scripts/build-lepidoptera.py): the 12 butterflies
 * fly over Bóbr's pen by day, the 12 moths by night (ui/penLife.ts), and Faunarite shows them all. Their order is the atlas's.
 * The facts are kept as data, like the birds' (birdFacts.ts), so a quiz can ask about them later. Written by hand from general knowledge of
 * British species: worth a read by someone who knows them. Wingspan in mm (typical, not the range); season: when the adults fly.
 */
export type LepGroup = 'butterflies' | 'moths';

export interface LepSpecies { id: string; name: string; latin: string; group: LepGroup }
export interface LepFacts { wingspanMm: number; season: string; /** what the caterpillar eats */ caterpillar: string; fact: string }

const sp = (id: string, name: string, latin: string): LepSpecies => ({ id, name, latin, group: id[0] === 'B' ? 'butterflies' : 'moths' });

export const LEPIDOPTERA: readonly LepSpecies[] = [
  sp('B01', 'Peacock', 'Aglais io'),
  sp('B02', 'Red admiral', 'Vanessa atalanta'),
  sp('B03', 'Small tortoiseshell', 'Aglais urticae'),
  sp('B04', 'Orange-tip', 'Anthocharis cardamines'),
  sp('B05', 'Brimstone', 'Gonepteryx rhamni'),
  sp('B06', 'Comma', 'Polygonia c-album'),
  sp('B07', 'Painted lady', 'Vanessa cardui'),
  sp('B08', 'Speckled wood', 'Pararge aegeria'),
  sp('B09', 'Meadow brown', 'Maniola jurtina'),
  sp('B10', 'Ringlet', 'Aphantopus hyperantus'),
  sp('B11', 'Common blue', 'Polyommatus icarus'),
  sp('B12', 'Holly blue', 'Celastrina argiolus'),
  sp('M01', 'Emperor moth', 'Saturnia pavonia'),
  sp('M02', 'Poplar hawk-moth', 'Laothoe populi'),
  sp('M03', 'Elephant hawk-moth', 'Deilephila elpenor'),
  sp('M04', 'Garden tiger', 'Arctia caja'),
  sp('M05', 'Oak eggar', 'Lasiocampa quercus'),
  sp('M06', 'Peppered moth', 'Biston betularia'),
  sp('M07', 'Angle shades', 'Phlogophora meticulosa'),
  sp('M08', 'Silver Y', 'Autographa gamma'),
  sp('M09', 'Light emerald', 'Campaea margaritaria'),
  sp('M10', 'Ruby tiger', 'Phragmatobia fuliginosa'),
  sp('M11', 'Six-spot burnet', 'Zygaena filipendulae'),
  sp('M12', 'Cinnabar', 'Tyria jacobaeae'),
];

const f = (wingspanMm: number, season: string, caterpillar: string, fact: string): LepFacts => ({ wingspanMm, season, caterpillar, fact });

export const LEP_FACTS: Record<string, LepFacts> = {
  B01: f(68, 'Mar-Sep', 'nettles', 'Its four big eyespots startle birds, and it can hiss by rubbing its wings together.'),
  B02: f(67, 'May-Oct', 'nettles', 'Most fly in from southern Europe each spring, though more now spend the winter in Britain.'),
  B03: f(50, 'Mar-Oct', 'nettles', 'One of the first butterflies of spring: it sleeps the winter away in sheds and houses.'),
  B04: f(45, 'Apr-Jun', 'cuckooflower and garlic mustard', 'Only the male has the orange tips; both have mossy green marbling underneath.'),
  B05: f(60, 'Feb-Nov', 'buckthorn', 'Its butter-yellow colour may have given the butterfly its name, and an adult can live for a year.'),
  B06: f(55, 'Mar-Oct', 'nettles and hop', 'Its ragged wings hide it as a dead leaf, and a small white comma marks the underside.'),
  B07: f(60, 'Apr-Oct', 'thistles', 'It migrates from North Africa to Britain and back, a journey that takes several generations.'),
  B08: f(47, 'Mar-Oct', 'grasses', 'Males guard a patch of sunlight on the woodland floor and spiral up to chase off rivals.'),
  B09: f(50, 'Jun-Sep', 'grasses', 'One of the commonest butterflies in Britain, it keeps flying even on dull days.'),
  B10: f(45, 'Jun-Aug', 'grasses', 'It is one of the few butterflies that will fly in light rain.'),
  B11: f(33, 'May-Sep', "bird's-foot trefoil", 'The male is bright blue, the female mostly brown; ants look after its caterpillars.'),
  B12: f(30, 'Apr-Sep', 'holly in spring, ivy in summer', 'It flies high around hedges and trees, where other blues stay low in the grass.'),
  M01: f(70, 'Apr-May', 'heather and bramble', 'The male flies by day and can smell a female from more than a kilometre away.'),
  M02: f(80, 'May-Aug', 'poplar and willow', 'At rest it holds its hindwings forward of its forewings, like a bunch of dead leaves.'),
  M03: f(65, 'May-Jul', 'rosebay willowherb and bedstraw', "Its caterpillar looks like an elephant's trunk and puffs up big eyespots when scared."),
  M04: f(60, 'Jul-Aug', 'many low plants', 'Its hairy caterpillar is the woolly bear, and its bright hindwings warn that it tastes bad.'),
  M05: f(65, 'Jun-Aug', 'heather and bramble', 'Named for its egg-shaped cocoon, its males zigzag over moors by day.'),
  M06: f(50, 'May-Aug', 'birch and willow', 'A dark form spread in sooty industrial towns: a classic example of natural selection.'),
  M07: f(45, 'May-Oct', 'many plants', 'At rest its wings fold and crumple so it looks just like a withered leaf.'),
  M08: f(40, 'May-Oct', 'many plants', 'A migrant that flies by day and night; a silver Y shines on each forewing.'),
  M09: f(45, 'May-Sep', 'oak, birch and hawthorn', 'Its soft green fades to white as it gets older.'),
  M10: f(32, 'Apr-Sep', 'docks and plantains', 'Its furry caterpillar is often seen crossing paths in autumn.'),
  M11: f(33, 'Jun-Aug', "bird's-foot trefoil", 'It flies by day, and its red spots warn birds that it carries cyanide.'),
  M12: f(40, 'May-Jul', 'ragwort', 'Its yellow-and-black caterpillars keep the poison of the ragwort they eat.'),
};

/** The atlas (lepidoptera.png): 18-pixel cells, 14 to a row; cell (lod * 24 + species) * 2 + pose, the sprite centred in it. */
export const LEP_CELL = 18, LEP_COLS = 14;
export const LEP_SIZES = [16, 8, 4] as const;
export type LepPose = 0 | 1;   // spread, raised

/** Where one picture is in the atlas: [x, y, size]. */
export function lepCell(lod: 0 | 1 | 2, index: number, pose: LepPose): [number, number, number] {
  const c = (lod * LEPIDOPTERA.length + index) * 2 + pose, px = LEP_SIZES[lod], off = (LEP_CELL - px) / 2;
  return [(c % LEP_COLS) * LEP_CELL + off, Math.floor(c / LEP_COLS) * LEP_CELL + off, px];
}

export const LEP_ATLAS_URL = '/assets/lepidoptera/lepidoptera.png';
