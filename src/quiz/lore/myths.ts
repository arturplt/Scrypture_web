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
  { name: 'Tutankhamun\'s curse', myth: 'Tutankhamun\'s tomb carries a curse on anyone who disturbs it.', fact: 'No such curse is inscribed there; tabloid journalists of the 1900s invented it.', lvl: 2, unit: 'myth-history' },
  { name: 'Caesar\'s birth', myth: 'Julius Caesar was born by caesarean section.', fact: 'The operation would have killed his mother, who was still alive when he was 45.', lvl: 3, unit: 'myth-history' },
  { name: 'Et tu, Brute?', myth: 'Caesar\'s last words were "Et tu, Brute?"', fact: 'There is no proof he said it; he may have said nothing at all.', lvl: 2, unit: 'myth-history' },
  { name: 'Roman vomitorium', myth: 'Rich Romans used a vomitorium to be sick so they could go on eating.', fact: 'A vomitorium was a passage that let crowds in and out of an amphitheatre.', lvl: 2, unit: 'myth-history' },
  { name: 'Salted Carthage', myth: 'The Romans sowed salt in the fields of Carthage.', fact: 'There is no ancient evidence that Scipio did this.', lvl: 3, unit: 'myth-history' },
  { name: 'The Dark Ages', myth: 'The Middle Ages were a dark age of ignorance and superstition.', fact: 'Historians reject the term; the period saw learning, building and invention.', lvl: 2, unit: 'myth-history' },
  { name: 'Iron maiden', myth: 'Iron maidens were used to torture people in the Middle Ages.', fact: 'There is no evidence of that; they were assembled from museum pieces in the 18th century.', lvl: 3, unit: 'myth-history' },
  { name: 'Here be dragons', myth: 'Old maps often said "here be dragons" at the edge of the known world.', fact: 'Only two old globes carry the phrase.', lvl: 3, unit: 'myth-history' },
  { name: 'Skull cups', myth: 'Vikings drank from the skulls of their enemies.', fact: 'It came from a mistranslation of a poem about drinking horns.', lvl: 3, unit: 'myth-history' },
  { name: 'Newton\'s apple', myth: 'An apple falling on Newton\'s head gave him the idea of gravity.', fact: 'Almost certainly a tale; he said only that the idea came as he watched an apple fall.', lvl: 2, unit: 'myth-history' },
  { name: 'Washington\'s teeth', myth: 'George Washington had wooden teeth.', fact: 'His false teeth were made of ivory, metal and animal or human teeth, not wood.', lvl: 2, unit: 'myth-history' },
  { name: 'The cherry tree', myth: 'George Washington said "I cannot tell a lie" about chopping down a cherry tree.', fact: 'The tree and the words were made up by an early biographer.', lvl: 2, unit: 'myth-history' },
  { name: 'Fourth of July signing', myth: 'The US Declaration of Independence was signed on 4 July 1776.', fact: 'Congress voted for independence on 2 July; the signing came later.', lvl: 3, unit: 'myth-history' },
  { name: 'Betsy Ross flag', myth: 'Betsy Ross designed and made the first US flag.', fact: 'The claim was first made by her grandson a century later.', lvl: 3, unit: 'myth-history' },
  { name: 'O\'Leary\'s cow', myth: 'Mrs O\'Leary\'s cow started the Great Chicago Fire by kicking over a lantern.', fact: 'A reporter later admitted that he made up the story.', lvl: 3, unit: 'myth-history' },
  { name: 'Prohibition', myth: 'Prohibition made drinking alcohol illegal in the United States.', fact: 'It banned making, selling and moving drink, but not drinking it.', lvl: 3, unit: 'myth-history' },
  { name: 'Gettysburg envelope', myth: 'Lincoln wrote the Gettysburg Address on an envelope on the train.', fact: 'The speech was largely finished before he left Washington.', lvl: 2, unit: 'myth-history' },
  { name: 'Emancipation Proclamation', myth: 'The Emancipation Proclamation freed every slave in the United States.', fact: 'It covered only the states in rebellion, not the loyal border states.', lvl: 3, unit: 'myth-history' },
  { name: 'Ellis Island names', myth: 'Officials at Ellis Island changed immigrants\' surnames.', fact: 'They kept no such records; names were taken from the ship\'s lists.', lvl: 3, unit: 'myth-history' },
  { name: 'War of the Worlds panic', myth: 'Orson Welles\'s 1938 radio play caused mass panic.', fact: 'Only a very small share of listeners heard it, and little panic is on record.', lvl: 3, unit: 'myth-history' },
  { name: 'Mussolini\'s trains', myth: 'Mussolini made the trains run on time.', fact: 'Much of the repair work had been done before he took power.', lvl: 3, unit: 'myth-history' },
  { name: 'The Sphinx\'s nose', myth: 'Napoleon\'s soldiers shot off the nose of the Sphinx.', fact: 'It has been missing since at least the tenth century.', lvl: 3, unit: 'myth-history' },
  { name: 'Chained galley slaves', myth: 'Ancient galleys were rowed by chained slaves.', fact: 'Rowers were mostly paid workers or soldiers.', lvl: 3, unit: 'myth-history' },
  { name: 'Roman salute', myth: 'The Roman salute with an outstretched arm was used in ancient Rome.', fact: 'It was first linked to Rome much later, in art and in the theatre.', lvl: 4, unit: 'myth-history' },
  { name: 'Dodo intelligence', myth: 'The dodo was a stupid bird.', fact: 'It was a member of the pigeon family and no less clever than other birds.', lvl: 3, unit: 'myth-science' },
  { name: 'Black holes suck', myth: 'Black holes suck in everything around them like a vacuum cleaner.', fact: 'At a distance they pull just like any object of the same mass.', lvl: 2, unit: 'myth-science' },
  { name: 'Egg balancing', myth: 'You can balance an egg on its end only at the equinox.', fact: 'An egg can be balanced on any day of the year.', lvl: 3, unit: 'myth-science' },
  { name: 'Howling at the Moon', myth: 'Wolves howl at the Moon.', fact: 'Moon phases do not affect their howls; they howl to gather the pack.', lvl: 2, unit: 'myth-science' },
  { name: 'Quill shooting', myth: 'Porcupines shoot their quills.', fact: 'They cannot; the quills detach on contact when the animal backs into an attacker.', lvl: 2, unit: 'myth-science' },
  { name: 'Skunk and tomato juice', myth: 'Tomato juice removes the smell of a skunk.', fact: 'It only dulls your nose for a while.', lvl: 3, unit: 'myth-science' },
  { name: 'Elephant graveyard', myth: 'Elephants go to a secret graveyard to die.', fact: 'There is no evidence of such a place.', lvl: 2, unit: 'myth-science' },
  { name: 'Eagle\'s cry', myth: 'The bold cry heard in films for the bald eagle is its own.', fact: 'It is usually the call of a red-tailed hawk.', lvl: 4, unit: 'myth-science' },
  { name: 'Unhinged snake jaws', myth: 'Snakes dislocate their jaws to swallow big prey.', fact: 'The jaws do not unhinge; flexible bones let them stretch very wide.', lvl: 3, unit: 'myth-science' },
  { name: 'Sleeping spiders', myth: 'You swallow several spiders a year in your sleep.', fact: 'A sleeping person makes noises and vibrations that warn spiders away.', lvl: 2, unit: 'myth-science' },
  { name: 'Jumping ticks', myth: 'Ticks jump or fall from trees onto people.', fact: 'They climb onto a passing host from the ground or from low plants.', lvl: 4, unit: 'myth-science' },
  { name: 'Jellyfish and urine', myth: 'Urine eases a jellyfish sting.', fact: 'It does not and may make the pain worse; rinse with vinegar or seawater.', lvl: 2, unit: 'myth-science' },
  { name: 'Fungi are plants', myth: 'Mushrooms are plants.', fact: 'Fungi form a kingdom of their own, closer to animals than to plants.', lvl: 3, unit: 'myth-science' },
  { name: 'Sunflowers and the Sun', myth: 'Sunflowers always turn to face the Sun.', fact: 'Flowering sunflowers face a fixed direction, often east.', lvl: 3, unit: 'myth-science' },
  { name: '"Just a theory"', myth: 'Evolution is "only a theory", so it is just a guess.', fact: 'In science a theory is a well-tested explanation, far stronger than a guess.', lvl: 2, unit: 'myth-science' },
  { name: 'Evolution as progress', myth: 'Evolution always moves from simple to better and more complex forms.', fact: 'It has no goal and does not always lead to more complexity.', lvl: 3, unit: 'myth-science' },
  { name: 'Men and dinosaurs', myth: 'Humans and (non-bird) dinosaurs lived at the same time.', fact: 'The last of them died about 66 million years ago.', lvl: 2, unit: 'myth-science' },
  { name: 'Himalayan salt', myth: 'Himalayan salt has less sodium than table salt.', fact: 'It has about the same amount of sodium.', lvl: 4, unit: 'myth-science' },
  { name: 'The Amazon\'s oxygen', myth: 'The Amazon rainforest makes a fifth of the world\'s oxygen.', fact: 'It is a misreading: the forest uses up about as much oxygen as it makes.', lvl: 4, unit: 'myth-science' },
  { name: 'Overdue supervolcano', myth: 'Yellowstone is overdue for a supervolcano eruption.', fact: 'Eruptions do not run on a timetable, and none looks due soon.', lvl: 4, unit: 'myth-science' },
  { name: 'Lactic acid soreness', myth: 'Sore muscles after exercise come from lactic acid.', fact: 'Lactic acid levels return to normal within about an hour.', lvl: 3, unit: 'myth-life' },
  { name: 'Sterile urine', myth: 'Urine is sterile.', fact: 'Even in the bladder it can hold bacteria.', lvl: 4, unit: 'myth-life' },
  { name: 'Rib count', myth: 'Women have one more rib than men.', fact: 'Men and women both have 24 ribs.', lvl: 3, unit: 'myth-life' },
  { name: 'Colds and cold weather', myth: 'Being cold gives you a cold.', fact: 'Colds are caused by viruses, not by low temperatures.', lvl: 1, unit: 'myth-life' },
  { name: 'Vitamin C and colds', myth: 'Vitamin C prevents or cures a cold.', fact: 'It does not, though it may slightly shorten one when taken every day.', lvl: 2, unit: 'myth-life' },
  { name: 'Echinacea', myth: 'Echinacea prevents colds.', fact: 'A review of many trials found it did not prevent or reduce them.', lvl: 4, unit: 'myth-life' },
  { name: 'Swallowing the tongue', myth: 'A person in a seizure can swallow their tongue.', fact: 'They cannot; putting anything in their mouth is dangerous.', lvl: 3, unit: 'myth-life' },
  { name: 'Natural means safe', myth: 'Herbal medicines are always safe and free of side effects.', fact: 'They can have harmful effects, and may clash with other drugs.', lvl: 3, unit: 'myth-life' },
  { name: 'Ten to one microbes', myth: 'Microbes in your body outnumber your cells ten to one.', fact: 'The ratio was a 1972 guess; current estimates are about 3 to 1 or even 1.3 to 1.', lvl: 4, unit: 'myth-life' },
  { name: 'Mac immunity', myth: 'Macs and Linux computers cannot get viruses.', fact: 'They can be attacked by malware, though it is less common.', lvl: 3, unit: 'myth-life' },
  { name: 'Incognito mode', myth: 'Private browsing stops websites and your provider from tracking you.', fact: 'It only stops your own device keeping a history.', lvl: 3, unit: 'myth-life' },
  { name: 'Warming and the ozone hole', myth: 'Global warming is caused by the hole in the ozone layer.', fact: 'They are separate problems; ozone loss is caused by chemicals called CFCs.', lvl: 3, unit: 'myth-life' },
  { name: 'Cooling-tower smoke', myth: 'The clouds from power-station cooling towers are smoke.', fact: 'It is water vapour.', lvl: 3, unit: 'myth-life' },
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
