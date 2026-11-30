import { canon } from './check';
import { pick, shuffle } from './rng';
import type { Answer, Domain, Rng, Template } from './types';

/**
 * Curated trivia: short, stable, uncontested facts written by hand for this app (no scraped question bank, nothing that changes with the news,
 * nothing with a disputed "first" or "best"). `lvl` is how well known it is (0 = everyone, 9 = a specialist). Numbers are answered by typing a
 * number; text answers list the other spellings people use. A fact with a `set` has several right answers and is asked as "name one".
 */
export interface Fact { s: Extract<Domain, 'science' | 'general'>; q: string; a: string; alt?: string[]; wrong?: string[]; why: string; lvl: number }
export interface SetFact { s: Extract<Domain, 'science' | 'general'>; q: string; /** every right answer is listed (so it can be asked as "name them all") */ closed?: boolean; valid: string[]; alt?: Record<string, string>; why: string; lvl: number }

export const FACTS: Fact[] = [
  // science
  { s: 'science', q: 'What is the largest organ of the human body?', a: 'Skin', wrong: ['Liver', 'Heart', 'Lungs'], why: 'The skin is the largest organ.', lvl: 1 },
  { s: 'science', q: 'Which gas do plants take in from the air for photosynthesis?', a: 'Carbon dioxide', alt: ['CO2'], wrong: ['Oxygen', 'Nitrogen', 'Hydrogen'], why: 'Plants use carbon dioxide and light to make sugar and give out oxygen.', lvl: 1 },
  { s: 'science', q: 'Which planet is known as the Red Planet?', a: 'Mars', wrong: ['Venus', 'Mercury', 'Jupiter'], why: 'Iron oxide on its surface gives Mars its red colour.', lvl: 0 },
  { s: 'science', q: 'What force pulls objects towards the Earth?', a: 'Gravity', wrong: ['Magnetism', 'Friction', 'Inertia'], why: 'Gravity pulls every object towards the centre of the Earth.', lvl: 0 },
  { s: 'science', q: 'What is the powerhouse of the cell?', a: 'Mitochondria', alt: ['Mitochondrion'], wrong: ['Nucleus', 'Ribosome', 'Chloroplast'], why: 'Mitochondria release the energy a cell uses.', lvl: 3 },
  { s: 'science', q: 'How many bones does an adult human body usually have?', a: '206', wrong: ['186', '212', '256', '306'], why: 'A typical adult has 206 bones.', lvl: 4 },
  { s: 'science', q: 'Which blood cells carry oxygen around the body?', a: 'Red blood cells', alt: ['Red blood cell', 'Erythrocytes'], wrong: ['White blood cells', 'Platelets', 'Plasma'], why: 'Red blood cells carry oxygen with the help of haemoglobin.', lvl: 3 },
  { s: 'science', q: 'At what temperature, in degrees Celsius, does pure water boil at sea level?', a: '100', wrong: ['90', '80', '110', '120'], why: 'Water boils at 100 degrees Celsius at standard pressure.', lvl: 1 },
  { s: 'science', q: 'What is the chemical formula of water?', a: 'H2O', wrong: ['HO2', 'H2O2', 'CO2', 'OH'], why: 'Two hydrogen atoms and one oxygen atom: H2O.', lvl: 1 },
  { s: 'science', q: 'What is the chemical formula of table salt?', a: 'NaCl', alt: ['Sodium chloride'], wrong: ['KCl', 'NaOH', 'CaCl2', 'HCl'], why: 'Table salt is sodium chloride, NaCl.', lvl: 3 },
  { s: 'science', q: 'What is the chemical formula of carbon dioxide?', a: 'CO2', wrong: ['CO', 'C2O', 'O2C2', 'CH4'], why: 'One carbon atom and two oxygen atoms: CO2.', lvl: 2 },
  { s: 'science', q: 'What do we call an animal that eats only plants?', a: 'Herbivore', wrong: ['Carnivore', 'Omnivore', 'Insectivore'], why: 'Herbivores eat only plants.', lvl: 1 },
  { s: 'science', q: 'What is the closest star to the Earth?', a: 'The Sun', alt: ['Sun'], wrong: ['Sirius', 'Proxima Centauri', 'Polaris'], why: 'The Sun is a star, about 150 million kilometres away.', lvl: 0 },
  { s: 'science', q: 'What is the largest planet in the Solar System?', a: 'Jupiter', wrong: ['Saturn', 'Neptune', 'Earth'], why: 'Jupiter is by far the largest planet.', lvl: 0 },
  { s: 'science', q: 'What is the smallest planet in the Solar System?', a: 'Mercury', wrong: ['Mars', 'Venus', 'Neptune'], why: 'Mercury is the smallest planet.', lvl: 2 },
  { s: 'science', q: 'What is the hardest natural substance on the Mohs scale?', a: 'Diamond', wrong: ['Quartz', 'Topaz', 'Granite'], why: 'Diamond is 10 on the Mohs scale.', lvl: 2 },
  { s: 'science', q: 'What instrument measures atmospheric pressure?', a: 'Barometer', wrong: ['Thermometer', 'Hygrometer', 'Anemometer'], why: 'A barometer measures air pressure.', lvl: 4 },
  { s: 'science', q: 'What is the name of the process by which a liquid turns into a gas?', a: 'Evaporation', alt: ['Vaporisation', 'Vaporization'], wrong: ['Condensation', 'Sublimation', 'Freezing'], why: 'Evaporation is a liquid becoming a gas.', lvl: 2 },
  { s: 'science', q: 'How many chromosomes does a typical human cell have?', a: '46', wrong: ['23', '44', '48', '92'], why: 'A human body cell usually has 46 chromosomes, in 23 pairs.', lvl: 5 },
  { s: 'science', q: 'Which part of the Earth lies between the crust and the core?', a: 'Mantle', wrong: ['Magma', 'Lithosphere', 'Atmosphere'], why: 'The mantle lies between the crust and the core.', lvl: 4 },
  { s: 'science', q: 'What is the chemical symbol for gold?', a: 'Au', wrong: ['Ag', 'Go', 'Gd', 'Fe'], why: 'Au comes from the Latin name aurum.', lvl: 2 },
  { s: 'science', q: 'How many planets are there in the Solar System?', a: '8', wrong: ['7', '9', '10', '12'], why: 'There are eight planets, from Mercury to Neptune.', lvl: 1 },
  // general knowledge, history, culture
  { s: 'general', q: 'Who wrote "The Hobbit"?', a: 'J. R. R. Tolkien', alt: ['Tolkien'], wrong: ['C. S. Lewis', 'Roald Dahl', 'George Orwell'], why: 'The Hobbit was published in 1937 by J. R. R. Tolkien.', lvl: 2 },
  { s: 'general', q: 'Who painted "The Starry Night"?', a: 'Vincent van Gogh', alt: ['Van Gogh'], wrong: ['Claude Monet', 'Pablo Picasso', 'Edvard Munch'], why: 'Van Gogh painted The Starry Night in 1889.', lvl: 2 },
  { s: 'general', q: 'Who painted the "Mona Lisa"?', a: 'Leonardo da Vinci', alt: ['Da Vinci', 'Leonardo'], wrong: ['Michelangelo', 'Raphael', 'Rembrandt'], why: 'Leonardo da Vinci painted it in the early 1500s.', lvl: 1 },
  { s: 'general', q: 'Who is the Norse god of thunder?', a: 'Thor', wrong: ['Odin', 'Loki', 'Freyr'], why: 'Thor carries the hammer Mjolnir.', lvl: 1 },
  { s: 'general', q: 'In which year did the Second World War end?', a: '1945', wrong: ['1939', '1944', '1948', '1950'], why: 'The war ended in 1945.', lvl: 2 },
  { s: 'general', q: 'In which year did the Berlin Wall fall?', a: '1989', wrong: ['1961', '1979', '1991', '1985'], why: 'The Berlin Wall fell on 9 November 1989.', lvl: 3 },
  { s: 'general', q: 'Who was the first emperor of Rome?', a: 'Augustus', wrong: ['Julius Caesar', 'Nero', 'Caligula'], why: 'Augustus became the first Roman emperor in 27 BC.', lvl: 3 },
  { s: 'general', q: 'Which civilisation built Machu Picchu?', a: 'Inca', alt: ['Incas', 'The Inca'], wrong: ['Aztec', 'Maya', 'Olmec'], why: 'Machu Picchu was built by the Inca in the 15th century.', lvl: 2 },
  { s: 'general', q: 'Who was the first person to walk on the Moon?', a: 'Neil Armstrong', alt: ['Armstrong'], wrong: ['Buzz Aldrin', 'Yuri Gagarin', 'John Glenn'], why: 'Neil Armstrong stepped onto the Moon on 20 July 1969.', lvl: 1 },
  { s: 'general', q: 'Which philosopher taught Alexander the Great?', a: 'Aristotle', wrong: ['Plato', 'Socrates', 'Epicurus'], why: 'Aristotle was Alexander\'s tutor.', lvl: 4 },
  { s: 'general', q: 'Who wrote "Romeo and Juliet"?', a: 'William Shakespeare', alt: ['Shakespeare'], wrong: ['Charles Dickens', 'Christopher Marlowe', 'Jane Austen'], why: 'Shakespeare wrote it in the 1590s.', lvl: 0 },
  { s: 'general', q: 'Which composer wrote the "Moonlight Sonata"?', a: 'Ludwig van Beethoven', alt: ['Beethoven'], wrong: ['Wolfgang Amadeus Mozart', 'Frederic Chopin', 'Johann Sebastian Bach'], why: 'Beethoven composed it around 1801.', lvl: 3 },
  { s: 'general', q: 'Who composed "The Four Seasons"?', a: 'Antonio Vivaldi', alt: ['Vivaldi'], wrong: ['Claudio Monteverdi', 'George Frideric Handel', 'Joseph Haydn'], why: 'Vivaldi composed The Four Seasons around 1720.', lvl: 4 },
  { s: 'general', q: 'Who created the World Wide Web?', a: 'Tim Berners-Lee', alt: ['Berners-Lee'], wrong: ['Bill Gates', 'Steve Jobs', 'Linus Torvalds'], why: 'Tim Berners-Lee proposed the web in 1989 while working at CERN.', lvl: 3 },
  { s: 'general', q: 'What does CPU stand for?', a: 'Central Processing Unit', wrong: ['Central Program Unit', 'Computer Processing Utility', 'Core Processing Update'], why: 'The CPU is the central processing unit of a computer.', lvl: 1 },
  { s: 'general', q: 'What does GDP stand for?', a: 'Gross Domestic Product', wrong: ['General Domestic Price', 'Gross Digital Profit', 'Global Development Plan'], why: 'GDP is the value of goods and services a country produces.', lvl: 2 },
  { s: 'general', q: 'What is the base of the hexadecimal number system?', a: '16', wrong: ['8', '10', '12', '32'], why: 'Hexadecimal uses sixteen digits: 0 to 9 and A to F.', lvl: 2 },
  { s: 'general', q: 'How many millimetres are in a metre?', a: '1000', wrong: ['10', '100', '10000'], why: 'A metre is 1000 millimetres.', lvl: 0 },
  { s: 'general', q: 'How many players of one team are on the pitch in a football (soccer) match?', a: '11', wrong: ['9', '10', '12', '15'], why: 'Each team has eleven players on the pitch.', lvl: 1 },
  { s: 'general', q: 'How many rings are on the Olympic flag?', a: '5', wrong: ['4', '6', '7', '3'], why: 'Five interlocking rings stand for the five inhabited continents.', lvl: 1 },
  { s: 'general', q: 'How many strings does a standard violin have?', a: '4', wrong: ['3', '5', '6', '8'], why: 'A violin has four strings: G, D, A and E.', lvl: 2 },
  { s: 'general', q: 'How many sides does a hexagon have?', a: '6', wrong: ['5', '7', '8', '12'], why: 'A hexagon has six sides.', lvl: 0 },
  { s: 'general', q: 'How many faces does a regular dodecahedron have?', a: '12', wrong: ['8', '10', '20', '6'], why: 'Dodeca means twelve: it has twelve pentagonal faces.', lvl: 5 },
  { s: 'general', q: 'How many days are there in a leap year?', a: '366', wrong: ['365', '364', '367'], why: 'A leap year has 366 days.', lvl: 0 },
];

export const SET_FACTS: SetFact[] = [
  { s: 'science', q: 'Name a planet of the Solar System.', closed: true, valid: ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'], why: 'The planets are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune.', lvl: 0 },
  { s: 'science', q: 'Name a noble gas.', closed: true, valid: ['Helium', 'Neon', 'Argon', 'Krypton', 'Xenon', 'Radon'], why: 'The noble gases are helium, neon, argon, krypton, xenon and radon.', lvl: 4 },
  { s: 'science', q: 'Name a mammal that lays eggs.', closed: true, valid: ['Platypus', 'Echidna'], alt: { 'duck-billed platypus': 'Platypus', 'spiny anteater': 'Echidna' }, why: 'The only egg-laying mammals are the platypus and the echidnas.', lvl: 5 },
  { s: 'science', q: 'Name a bone in the human arm.', closed: true, valid: ['Humerus', 'Radius', 'Ulna'], why: 'The arm bones are the humerus, radius and ulna.', lvl: 4 },
  { s: 'science', q: 'Name a gas giant planet.', closed: true, valid: ['Jupiter', 'Saturn'], why: 'Jupiter and Saturn are the gas giants (Uranus and Neptune are ice giants).', lvl: 3 },
  { s: 'science', q: 'Name a sedimentary rock.', valid: ['Limestone', 'Sandstone', 'Shale', 'Mudstone', 'Conglomerate'], why: 'Sedimentary rocks include limestone, sandstone, shale, mudstone and conglomerate.', lvl: 5 },
  { s: 'science', q: 'Name one of the three states of matter that you meet every day.', closed: true, valid: ['Solid', 'Liquid', 'Gas'], why: 'Solid, liquid and gas.', lvl: 0 },
  { s: 'general', q: 'Name a cereal grain.', valid: ['Wheat', 'Rice', 'Maize', 'Barley', 'Oats', 'Rye', 'Millet', 'Sorghum'], alt: { corn: 'Maize' }, why: 'Cereal grains include wheat, rice, maize, barley, oats, rye, millet and sorghum.', lvl: 1 },
  { s: 'general', q: 'Name a sport played with a racket.', valid: ['Tennis', 'Badminton', 'Squash', 'Racquetball'], alt: { racquet: 'Tennis' }, why: 'Tennis, badminton, squash and racquetball are played with rackets.', lvl: 1 },
  { s: 'general', q: 'Name an instrument with strings.', valid: ['Violin', 'Guitar', 'Cello', 'Harp', 'Viola', 'Double bass', 'Banjo', 'Mandolin'], alt: { bass: 'Double bass', contrabass: 'Double bass' }, why: 'String instruments include the violin, guitar, cello, harp, viola, double bass, banjo and mandolin.', lvl: 1 },
  { s: 'general', q: 'Name one of the three classical Greek architectural orders.', closed: true, valid: ['Doric', 'Ionic', 'Corinthian'], why: 'The orders are Doric, Ionic and Corinthian.', lvl: 5 },
  { s: 'general', q: 'Name a programming language that starts with P.', valid: ['Python', 'Perl', 'PHP', 'Pascal', 'Prolog'], why: 'Python, Perl, PHP, Pascal and Prolog all start with P.', lvl: 3 },
  { s: 'general', q: 'Name a primary colour of paint (red, yellow, blue).', closed: true, valid: ['Red', 'Yellow', 'Blue'], why: 'The traditional painter\'s primary colours are red, yellow and blue.', lvl: 0 },
];

const showAns = (valid: string[], alt: Record<string, string> = {}, closed = false): Extract<Answer, { kind: 'set' }> => {
  const v = valid.map(canon), show: Record<string, string> = {}, alias: Record<string, string> = {};
  valid.forEach((d, i) => { show[v[i]] = d; });
  for (const [k, d] of Object.entries(alt)) alias[canon(k)] = canon(d);
  return { kind: 'set', valid: v, show, alias, ...(closed ? { closed: true } : {}) };
};
const isNum = (s: string) => /^\d+$/.test(s);

/** Trivia templates for one domain: multiple choice for the well-known, typed recall for the harder, "name one" for the sets. */
export function factTemplates(domain: 'science' | 'general'): Template[] {
  const facts = FACTS.filter(f => f.s === domain), sets = SET_FACTS.filter(f => f.s === domain);
  const near = (d: number, lvl: number) => lvl <= d + 3;
  const T = (id: string, make: Template['make']): Template => ({ id: `fact.${domain}.${id}`, domain, make });
  const choice = (r: Rng, f: Fact): Answer | null => {
    const wrong = [...new Set((f.wrong ?? []).filter(w => w !== f.a))];
    if (wrong.length < 3) return null;
    const opts = shuffle(r, [f.a, ...shuffle(r, wrong).slice(0, 3)]);
    return { kind: 'choice', options: opts, correct: opts.indexOf(f.a) };
  };
  return [
    T('choice', (r, d) => {
      const pool = facts.filter(f => near(d, f.lvl) && (f.wrong?.length ?? 0) >= 3);
      if (!pool.length) return null;
      const f = pick(r, pool), a = choice(r, f);
      return a && { prompt: f.q, answer: a, explanation: f.why };
    }),
    T('recall', (r, d) => {
      if (d < 3) return null;   // typing an answer from memory is for later; the first questions are multiple choice
      const pool = facts.filter(f => near(d, f.lvl) && f.lvl >= d - 4);
      if (!pool.length) return null;
      const f = pick(r, pool);
      return { prompt: f.q, answer: isNum(f.a) ? { kind: 'number', value: Number(f.a), tol: 0 } : showAns([f.a], Object.fromEntries((f.alt ?? []).map(x => [x, f.a]))), explanation: f.why };
    }),
    T('set', (r, d) => {
      const pool = sets.filter(f => near(d, f.lvl));
      if (!pool.length) return null;
      const f = pick(r, pool);
      return { prompt: f.q, answer: showAns(f.valid, f.alt, f.closed), explanation: f.why };
    }),
  ];
}
