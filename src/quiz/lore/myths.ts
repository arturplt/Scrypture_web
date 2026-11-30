import { choice, easiest } from './templates';
import { pick, shuffle } from '../rng';
import type { Rng, Template } from '../types';

/**
 * Common misconceptions: what many people believe, and what is actually so. Original wording; reading material is public/quiz/misconceptions.txt.
 * `name` is a short label for lists. `lvl` is how widespread the belief is (0 = very).
 */
export interface Myth { name: string; myth: string; fact: string; lvl: number; unit: 'myth-science' | 'myth-history' | 'myth-life' }

export const MYTHS: Myth[] = [
  // the natural world and science
  { name: 'Ten percent of the brain', myth: 'We only use ten percent of our brains.', fact: 'Brain scans show activity all over the brain, and nearly all of it is used.', lvl: 0, unit: 'myth-science' },
  { name: 'Lightning twice', myth: 'Lightning never strikes the same place twice.', fact: 'It often does: tall buildings are hit many times a year.', lvl: 0, unit: 'myth-science' },
  { name: 'Great Wall from space', myth: 'The Great Wall of China can be seen from space with the naked eye.', fact: 'It is far too narrow to be picked out unaided from orbit.', lvl: 1, unit: 'myth-science' },
  { name: 'Goldfish memory', myth: 'Goldfish have a memory of only three seconds.', fact: 'They can remember things for weeks or months.', lvl: 0, unit: 'myth-science' },
  { name: 'Blind bats', myth: 'Bats are blind.', fact: 'Every bat species can see, and many also use echolocation.', lvl: 1, unit: 'myth-science' },
  { name: 'Five senses', myth: 'Humans have only five senses.', fact: 'We have more, such as balance, body position and temperature.', lvl: 2, unit: 'myth-science' },
  { name: 'Tongue map', myth: 'Different parts of the tongue taste different flavours.', fact: 'All the basic tastes can be sensed over the whole tongue.', lvl: 1, unit: 'myth-science' },
  { name: 'Chimp ancestors', myth: 'Humans evolved from chimpanzees.', fact: 'Humans and chimps share a common ancestor that lived millions of years ago.', lvl: 1, unit: 'myth-science' },
  { name: 'Flowing glass', myth: 'Old window glass is thicker at the bottom because glass slowly flows.', fact: 'Glass is a solid; old panes were uneven because of how they were made.', lvl: 3, unit: 'myth-science' },
  { name: 'Blue blood', myth: 'Blood inside your veins is blue until air touches it.', fact: 'Blood is always red; veins only look blue through the skin.', lvl: 2, unit: 'myth-science' },
  { name: 'Falling speed', myth: 'Heavier objects fall faster than lighter ones.', fact: 'Without air resistance, all objects fall at the same rate.', lvl: 1, unit: 'myth-science' },
  { name: 'Seasons and distance', myth: 'Summer happens because the Earth is closer to the Sun.', fact: 'Seasons come from the tilt of the Earth\'s axis; the Earth is nearest the Sun in January.', lvl: 1, unit: 'myth-science' },
  { name: 'Sink swirl', myth: 'Water drains in opposite directions in the two hemispheres because of the Earth\'s spin.', fact: 'The effect is far too weak for sinks; the shape of the basin decides.', lvl: 3, unit: 'myth-science' },
  { name: 'Yellow Sun', myth: 'The Sun is yellow.', fact: 'Its light is close to white; the air makes it look yellow from the ground.', lvl: 3, unit: 'myth-science' },
  { name: 'Diamonds from coal', myth: 'Diamonds are made from compressed coal.', fact: 'Most formed from carbon deep in the Earth, long before coal-making plants existed.', lvl: 3, unit: 'myth-science' },
  { name: 'Highest mountain', myth: 'Mount Everest is the tallest mountain on Earth from base to peak.', fact: 'Mauna Kea is taller from its seafloor base; Everest has the highest summit above sea level.', lvl: 4, unit: 'myth-science' },
  { name: 'Red-hating bulls', myth: 'Bulls are angered by the colour red.', fact: 'Bulls are red-green colour-blind and react to the movement of the cape.', lvl: 1, unit: 'myth-science' },
  { name: 'Ostrich head', myth: 'Ostriches bury their heads in the sand when scared.', fact: 'They do not; they lie low, and turn eggs in a shallow nest with their beaks.', lvl: 1, unit: 'myth-science' },
  { name: 'Camel humps', myth: 'Camels store water in their humps.', fact: 'The humps store fat, which is a reserve of energy.', lvl: 1, unit: 'myth-science' },
  { name: 'Leaping lemmings', myth: 'Lemmings jump off cliffs on purpose in a mass suicide.', fact: 'They do not; the famous scene in an old film was staged.', lvl: 2, unit: 'myth-science' },
  { name: 'Dogs and colour', myth: 'Dogs see only in black and white.', fact: 'Dogs see colour, mostly blues and yellows, but fewer than we do.', lvl: 2, unit: 'myth-science' },
  { name: 'Dog years', myth: 'One dog year equals seven human years.', fact: 'Dogs age fast when young and more slowly later, so there is no single rate.', lvl: 1, unit: 'myth-science' },
  { name: 'Cats on their feet', myth: 'Cats always land on their feet and are never hurt by falls.', fact: 'They often turn in mid-air, but still can be injured badly.', lvl: 2, unit: 'myth-science' },
  { name: 'Chameleon camouflage', myth: 'Chameleons change colour mainly to blend in with their surroundings.', fact: 'Colour change is mostly about signalling, mood and temperature.', lvl: 3, unit: 'myth-science' },
  { name: 'Touched baby birds', myth: 'A mother bird abandons a baby bird that a human has touched.', fact: 'Most birds have little sense of smell and will go on caring for it.', lvl: 3, unit: 'myth-science' },
  // history and people
  { name: 'Horned Vikings', myth: 'Vikings wore horned helmets.', fact: 'There is no evidence of it; the idea comes from 19th-century art and opera costumes.', lvl: 0, unit: 'myth-history' },
  { name: 'Short Napoleon', myth: 'Napoleon was unusually short.', fact: 'He was about average for his time; the myth comes from unit differences and cartoons.', lvl: 1, unit: 'myth-history' },
  { name: 'Columbus and the round Earth', myth: 'Columbus set out to prove that the Earth was round.', fact: 'Educated Europeans already knew it was round; the dispute was over how far Asia lay.', lvl: 1, unit: 'myth-history' },
  { name: 'Flat-Earth Middle Ages', myth: 'People in the Middle Ages believed the Earth was flat.', fact: 'Medieval scholars knew the Earth was a sphere.', lvl: 2, unit: 'myth-history' },
  { name: 'Einstein and maths', myth: 'Einstein failed mathematics at school.', fact: 'He excelled at maths from a young age.', lvl: 2, unit: 'myth-history' },
  { name: 'Let them eat cake', myth: 'Marie Antoinette said "Let them eat cake."', fact: 'There is no evidence she said it; the phrase was attributed to a "great princess" long before.', lvl: 1, unit: 'myth-history' },
  { name: 'Cleopatra\'s ancestry', myth: 'Cleopatra was ethnically Egyptian.', fact: 'She came from the Ptolemaic dynasty, of Macedonian Greek descent.', lvl: 4, unit: 'myth-history' },
  { name: 'Pyramid slaves', myth: 'The Egyptian pyramids were built by slaves.', fact: 'Evidence points to paid and fed workers, housed near the site.', lvl: 2, unit: 'myth-history' },
  { name: 'Burned Salem witches', myth: 'The Salem witches were burned at the stake.', fact: 'Those convicted were hanged; none was burned.', lvl: 3, unit: 'myth-history' },
  { name: 'Carrots and night vision', myth: 'Carrots give you night vision.', fact: 'The story was wartime propaganda that hid the use of radar.', lvl: 2, unit: 'myth-history' },
  { name: 'Fortune cookies', myth: 'Fortune cookies are a traditional Chinese food.', fact: 'They took shape in California, with Japanese roots, and are rare in China.', lvl: 4, unit: 'myth-history' },
  { name: 'Frankenstein\'s monster', myth: 'Frankenstein is the name of the monster.', fact: 'Frankenstein is the scientist; the creature has no name in the novel.', lvl: 2, unit: 'myth-history' },
  // body, health and everyday life
  { name: 'Knuckle cracking', myth: 'Cracking your knuckles gives you arthritis.', fact: 'Studies have found no link.', lvl: 1, unit: 'myth-life' },
  { name: 'Sugar and children', myth: 'Sugar makes children hyperactive.', fact: 'Controlled studies find no such effect.', lvl: 1, unit: 'myth-life' },
  { name: 'Shaving and hair', myth: 'Shaving makes hair grow back thicker and darker.', fact: 'It only blunts the tip, so it feels coarser; the growth is unchanged.', lvl: 1, unit: 'myth-life' },
  { name: 'Heat lost through the head', myth: 'Most of your body heat escapes through your head.', fact: 'You lose heat roughly in proportion to the skin exposed.', lvl: 1, unit: 'myth-life' },
  { name: 'Eight glasses', myth: 'Everyone must drink eight glasses of water a day.', fact: 'Needs vary, and food and other drinks count too.', lvl: 1, unit: 'myth-life' },
  { name: 'Swimming after eating', myth: 'Swimming right after eating causes cramps and drowning.', fact: 'There is no evidence that it is dangerous.', lvl: 2, unit: 'myth-life' },
  { name: 'Reading in dim light', myth: 'Reading in dim light permanently damages your eyes.', fact: 'It can tire the eyes, but it does no lasting harm.', lvl: 2, unit: 'myth-life' },
  { name: 'Growing nails after death', myth: 'Hair and nails keep growing after death.', fact: 'The skin dries and shrinks back, so they look longer.', lvl: 1, unit: 'myth-life' },
  { name: 'Swallowed gum', myth: 'Swallowed chewing gum stays in your stomach for seven years.', fact: 'It passes through the digestive system within days.', lvl: 1, unit: 'myth-life' },
  { name: 'Left-brained people', myth: 'People are either "left-brained" (logical) or "right-brained" (creative).', fact: 'Both halves work together, and there is no evidence of such types.', lvl: 1, unit: 'myth-life' },
  { name: 'Learning styles', myth: 'People learn best when taught in their preferred style, such as visual or auditory.', fact: 'Studies have not found that matching teaching to a "style" helps.', lvl: 3, unit: 'myth-life' },
  { name: 'Antibiotics and colds', myth: 'Antibiotics cure colds and flu.', fact: 'Antibiotics work on bacteria, not on the viruses behind colds and flu.', lvl: 2, unit: 'myth-life' },
  { name: 'Alcohol warms you', myth: 'A drink of alcohol warms you up in the cold.', fact: 'It widens skin blood vessels, so you feel warmer but lose heat faster.', lvl: 3, unit: 'myth-life' },
  { name: 'Sherlock\'s catchphrase', myth: 'Sherlock Holmes often said, "Elementary, my dear Watson."', fact: 'That line does not appear in the original stories.', lvl: 2, unit: 'myth-life' },
  { name: 'Snow words', myth: 'The Inuit have hundreds of words for snow.', fact: 'The claim is greatly exaggerated; those languages build words by adding parts.', lvl: 3, unit: 'myth-life' },
  { name: 'Vaccines and autism', myth: 'Vaccines cause autism.', fact: 'Large studies of millions of children have found no link.', lvl: 2, unit: 'myth-life' },
];

const why = (m: Myth) => `Myth: ${m.myth} Fact: ${m.fact}`;

/** Question kinds over a list of myths (the whole list, or one course unit). */
export function mythTemplates(list: readonly Myth[]): Template[] {
  const T = (id: string, make: Template['make']): Template => ({ id: `lore.myth.${id}`, domain: 'thinking', make });
  const known = (d: number) => easiest(list, d);
  const rest = (r: Rng, m: Myth) => shuffle(r, list.filter(x => x !== m));
  return [
    T('truth', (r, d) => {
      const m = pick(r, known(d)), a = choice(r, m.fact, rest(r, m).map(x => x.fact));
      return a && { prompt: `Many people believe: "${m.myth}" What is the truth?`, answer: a, explanation: why(m) };
    }),
    T('which', (r, d) => {
      // one myth among three plain facts
      const m = pick(r, known(d)), others = rest(r, m).map(x => x.fact).slice(0, 3);
      if (others.length < 3) return null;
      const options = shuffle(r, [m.myth, ...others]);
      return { prompt: 'Which of these is a common myth?', answer: { kind: 'choice', options, correct: options.indexOf(m.myth) }, explanation: why(m) };
    }),
    T('check', (r, d) => {
      const m = pick(r, known(d)), isMyth = r() < 0.5;
      return { prompt: `Myth or fact? "${isMyth ? m.myth : m.fact}"`, answer: { kind: 'choice', options: ['Myth', 'Fact'], correct: isMyth ? 0 : 1 }, explanation: why(m) };
    }),
    T('match', (r, d) => {
      const picks = shuffle(r, known(d)).slice(0, 4);
      if (picks.length < 4) return null;
      const right = shuffle(r, picks.map(m => m.fact));
      return { prompt: 'Match each myth to the truth.', answer: { kind: 'match', left: picks.map(m => m.myth), right, pairs: picks.map(m => right.indexOf(m.fact)) }, explanation: picks.map(m => `${m.name}: ${m.fact}`).join(' ') };
    }),
  ];
}
export const MYTH_TEMPLATES = mythTemplates(MYTHS);
