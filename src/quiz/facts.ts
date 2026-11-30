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
  // science, more
  { s: 'science', q: 'Which organ pumps blood around the body?', a: 'Heart', wrong: ['Liver', 'Lungs', 'Kidney'], why: 'The heart pumps blood around the body.', lvl: 0 },
  { s: 'science', q: 'How many hearts does an octopus have?', a: '3', wrong: ['1', '2', '4', '8'], why: 'An octopus has three hearts.', lvl: 5 },
  { s: 'science', q: 'What is the process by which plants make food from sunlight called?', a: 'Photosynthesis', wrong: ['Respiration', 'Digestion', 'Fermentation'], why: 'Plants use light, water and carbon dioxide to make sugar: photosynthesis.', lvl: 1 },
  { s: 'science', q: 'Which vitamin does the skin make when it is in sunlight?', a: 'Vitamin D', wrong: ['Vitamin A', 'Vitamin C', 'Vitamin K'], why: 'Sunlight lets the skin make vitamin D.', lvl: 3 },
  { s: 'science', q: 'What is the study of birds called?', a: 'Ornithology', wrong: ['Entomology', 'Ichthyology', 'Herpetology'], why: 'Ornithology is the study of birds.', lvl: 5 },
  { s: 'science', q: 'Which gas makes up most of the Earth\'s atmosphere?', a: 'Nitrogen', wrong: ['Oxygen', 'Carbon dioxide', 'Argon'], why: 'About 78 percent of the air is nitrogen.', lvl: 2 },
  { s: 'science', q: 'At what temperature, in degrees Fahrenheit, does pure water boil at sea level?', a: '212', wrong: ['200', '180', '220', '100'], why: 'Water boils at 212 degrees Fahrenheit (100 Celsius).', lvl: 3 },
  { s: 'science', q: 'About how many minutes does sunlight take to reach the Earth?', a: '8', wrong: ['3', '12', '20', '60'], why: 'Sunlight takes a little over 8 minutes.', lvl: 5 },
  { s: 'science', q: 'What is the largest bone in the human body?', a: 'Femur', alt: ['Thigh bone'], wrong: ['Tibia', 'Humerus', 'Pelvis'], why: 'The femur, in the thigh, is the longest and largest bone.', lvl: 3 },
  { s: 'science', q: 'How many teeth does an adult human normally have, wisdom teeth included?', a: '32', wrong: ['28', '30', '36', '24'], why: 'A full adult set is 32 teeth.', lvl: 3 },
  { s: 'science', q: 'What type of animal is a dolphin?', a: 'Mammal', wrong: ['Fish', 'Reptile', 'Amphibian'], why: 'Dolphins breathe air and feed their young milk: they are mammals.', lvl: 1 },
  { s: 'science', q: 'Which planet has the most striking rings?', a: 'Saturn', wrong: ['Jupiter', 'Uranus', 'Neptune'], why: 'Saturn\'s rings are the largest and brightest.', lvl: 1 },
  { s: 'science', q: 'Which metal is liquid at room temperature?', a: 'Mercury', wrong: ['Lead', 'Tin', 'Silver'], why: 'Mercury is the metal that is liquid at room temperature.', lvl: 3 },
  { s: 'science', q: 'Who formulated the laws of motion and universal gravitation?', a: 'Isaac Newton', alt: ['Newton'], wrong: ['Albert Einstein', 'Galileo Galilei', 'Johannes Kepler'], why: 'Isaac Newton published them in 1687.', lvl: 1 },
  { s: 'science', q: 'Who proposed the theory of general relativity?', a: 'Albert Einstein', alt: ['Einstein'], wrong: ['Isaac Newton', 'Niels Bohr', 'Max Planck'], why: 'Einstein published general relativity in 1915.', lvl: 1 },
  { s: 'science', q: 'Who discovered penicillin?', a: 'Alexander Fleming', alt: ['Fleming'], wrong: ['Louis Pasteur', 'Marie Curie', 'Joseph Lister'], why: 'Alexander Fleming noticed it in 1928.', lvl: 3 },
  { s: 'science', q: 'Who developed the theory of evolution by natural selection?', a: 'Charles Darwin', alt: ['Darwin'], wrong: ['Gregor Mendel', 'Thomas Huxley', 'Jean-Baptiste Lamarck'], why: 'Darwin published On the Origin of Species in 1859 (Alfred Russel Wallace reached the idea independently).', lvl: 1 },
  { s: 'science', q: 'Who won Nobel Prizes in both Physics and Chemistry?', a: 'Marie Curie', alt: ['Curie'], wrong: ['Albert Einstein', 'Niels Bohr', 'Max Planck'], why: 'Marie Curie won the Physics prize in 1903 and the Chemistry prize in 1911.', lvl: 4 },
  // geography: physical features
  { s: 'general', q: 'Which is the highest mountain in Africa?', a: 'Mount Kilimanjaro', alt: ['Kilimanjaro'], wrong: ['Mount Kenya', 'Mount Stanley', 'Toubkal'], why: 'Kilimanjaro, in Tanzania, is 5,895 m high.', lvl: 3 },
  { s: 'general', q: 'Which is the highest mountain in South America?', a: 'Aconcagua', wrong: ['Chimborazo', 'Huascaran', 'Cotopaxi'], why: 'Aconcagua, in Argentina, is about 6,960 m high.', lvl: 4 },
  { s: 'general', q: 'Which is the highest mountain in North America?', a: 'Denali', alt: ['Mount McKinley', 'McKinley'], wrong: ['Mount Logan', 'Mount Whitney', 'Pico de Orizaba'], why: 'Denali, in Alaska, is about 6,190 m high.', lvl: 4 },
  { s: 'general', q: 'What is the largest hot desert in the world?', a: 'Sahara', alt: ['The Sahara', 'Sahara Desert'], wrong: ['Gobi', 'Kalahari', 'Arabian Desert'], why: 'The Sahara covers much of northern Africa.', lvl: 1 },
  { s: 'general', q: 'Which is the deepest lake in the world?', a: 'Lake Baikal', alt: ['Baikal'], wrong: ['Lake Superior', 'Lake Tanganyika', 'Lake Victoria'], why: 'Lake Baikal, in Russia, is more than 1,600 m deep.', lvl: 3 },
  { s: 'general', q: 'Which is the largest lake in Africa?', a: 'Lake Victoria', alt: ['Victoria'], wrong: ['Lake Tanganyika', 'Lake Malawi', 'Lake Chad'], why: 'Lake Victoria is the largest African lake by area.', lvl: 3 },
  { s: 'general', q: 'Which is the longest river in Europe?', a: 'Volga', alt: ['The Volga'], wrong: ['Danube', 'Rhine', 'Dnieper'], why: 'The Volga, in Russia, is about 3,500 km long.', lvl: 4 },
  { s: 'general', q: 'Which river flows through the most countries?', a: 'Danube', alt: ['The Danube'], wrong: ['Rhine', 'Nile', 'Volga'], why: 'The Danube flows through ten countries.', lvl: 5 },
  { s: 'general', q: 'Which is the longest river in Asia?', a: 'Yangtze', alt: ['Yangtze River', 'Chang Jiang'], wrong: ['Yellow River', 'Mekong', 'Ganges'], why: 'The Yangtze, in China, is about 6,300 km long.', lvl: 4 },
  { s: 'general', q: 'In which ocean is the Mariana Trench?', a: 'Pacific', alt: ['Pacific Ocean', 'The Pacific'], wrong: ['Atlantic', 'Indian', 'Arctic'], why: 'The Mariana Trench is in the western Pacific Ocean.', lvl: 2 },
  { s: 'general', q: 'Which is the largest ocean?', a: 'Pacific', alt: ['Pacific Ocean', 'The Pacific'], wrong: ['Atlantic', 'Indian', 'Arctic'], why: 'The Pacific is the largest and deepest ocean.', lvl: 0 },
  { s: 'general', q: 'Which is the smallest ocean?', a: 'Arctic', alt: ['Arctic Ocean', 'The Arctic'], wrong: ['Southern', 'Indian', 'Atlantic'], why: 'The Arctic Ocean is the smallest of the oceans.', lvl: 3 },
  { s: 'general', q: 'Which waterfall has the greatest uninterrupted drop in the world?', a: 'Angel Falls', alt: ['Salto Angel'], wrong: ['Niagara Falls', 'Victoria Falls', 'Iguazu Falls'], why: 'Angel Falls, in Venezuela, drops about 807 m.', lvl: 4 },
  { s: 'general', q: 'Victoria Falls is on the border of Zambia and which other country?', a: 'Zimbabwe', wrong: ['Botswana', 'Tanzania', 'Mozambique'], why: 'Victoria Falls lies on the Zambezi between Zambia and Zimbabwe.', lvl: 5 },
  { s: 'general', q: 'Which strait separates Spain from Morocco?', a: 'Strait of Gibraltar', alt: ['Gibraltar'], wrong: ['Bosphorus', 'Strait of Hormuz', 'Bering Strait'], why: 'The Strait of Gibraltar joins the Atlantic Ocean and the Mediterranean Sea.', lvl: 3 },
  { s: 'general', q: 'Which very salty sea lies between Israel and Jordan?', a: 'Dead Sea', alt: ['The Dead Sea'], wrong: ['Red Sea', 'Black Sea', 'Caspian Sea'], why: 'The Dead Sea is the saltiest large body of water there.', lvl: 2 },
  { s: 'general', q: 'Which is the longest mountain range on land?', a: 'Andes', alt: ['The Andes'], wrong: ['Himalayas', 'Rocky Mountains', 'Alps'], why: 'The Andes run about 7,000 km along South America.', lvl: 3 },
  { s: 'general', q: 'Which mountain range is the usual border between Europe and Asia in Russia?', a: 'Ural Mountains', alt: ['Urals', 'The Urals', 'Ural'], wrong: ['Alps', 'Carpathians', 'Caucasus'], why: 'The Ural Mountains are the usual dividing line.', lvl: 4 },
  { s: 'general', q: 'Which is the largest island in the world (not counting continents)?', a: 'Greenland', wrong: ['Borneo', 'Madagascar', 'New Guinea'], why: 'Greenland is the largest island.', lvl: 2 },
  { s: 'general', q: 'Which is the largest country in the world by area?', a: 'Russia', wrong: ['Canada', 'China', 'United States'], why: 'Russia is the largest country by area.', lvl: 0 },
  { s: 'general', q: 'Which is the smallest country in the world by area?', a: 'Vatican City', alt: ['Vatican', 'The Vatican'], wrong: ['Monaco', 'San Marino', 'Liechtenstein'], why: 'Vatican City covers about 0.44 square kilometres.', lvl: 2 },
  { s: 'general', q: 'Near which Italian city is Mount Vesuvius?', a: 'Naples', wrong: ['Rome', 'Venice', 'Florence'], why: 'Vesuvius overlooks the Bay of Naples.', lvl: 3 },
  // history, culture, everyday
  { s: 'general', q: 'In which year did the Titanic sink?', a: '1912', wrong: ['1905', '1915', '1921', '1898'], why: 'The Titanic sank on 15 April 1912.', lvl: 2 },
  { s: 'general', q: 'In which year did humans first land on the Moon?', a: '1969', wrong: ['1965', '1972', '1961', '1958'], why: 'Apollo 11 landed on 20 July 1969.', lvl: 1 },
  { s: 'general', q: 'In which year did the French Revolution begin?', a: '1789', wrong: ['1776', '1804', '1815', '1750'], why: 'The French Revolution began in 1789.', lvl: 3 },
  { s: 'general', q: 'In which year did Columbus first reach the Americas?', a: '1492', wrong: ['1453', '1519', '1607', '1388'], why: 'Columbus landed in the Bahamas in 1492.', lvl: 2 },
  { s: 'general', q: 'In which year did the Soviet Union dissolve?', a: '1991', wrong: ['1989', '1985', '1993', '1979'], why: 'The Soviet Union was dissolved in December 1991.', lvl: 3 },
  { s: 'general', q: 'Who was the first President of the United States?', a: 'George Washington', alt: ['Washington'], wrong: ['Thomas Jefferson', 'John Adams', 'Abraham Lincoln'], why: 'George Washington served from 1789 to 1797.', lvl: 0 },
  { s: 'general', q: 'Who led the Indian independence movement with non-violent resistance?', a: 'Mahatma Gandhi', alt: ['Gandhi'], wrong: ['Jawaharlal Nehru', 'Subhas Chandra Bose', 'Muhammad Ali Jinnah'], why: 'Mahatma Gandhi led the movement of non-violent resistance.', lvl: 2 },
  { s: 'general', q: 'Which of the Seven Wonders of the Ancient World stood in Alexandria?', a: 'The Lighthouse of Alexandria', alt: ['Lighthouse of Alexandria', 'Pharos', 'Pharos of Alexandria'], wrong: ['The Colossus of Rhodes', 'The Hanging Gardens of Babylon', 'The Temple of Artemis'], why: 'The Pharos, a great lighthouse, stood at Alexandria.', lvl: 5 },
  { s: 'general', q: 'Who painted the ceiling of the Sistine Chapel?', a: 'Michelangelo', wrong: ['Leonardo da Vinci', 'Raphael', 'Donatello'], why: 'Michelangelo painted it between 1508 and 1512.', lvl: 2 },
  { s: 'general', q: 'Who wrote "Pride and Prejudice"?', a: 'Jane Austen', alt: ['Austen'], wrong: ['Charlotte Bronte', 'Emily Bronte', 'Mary Shelley'], why: 'Jane Austen published it in 1813.', lvl: 2 },
  { s: 'general', q: 'Who wrote "1984"?', a: 'George Orwell', alt: ['Orwell'], wrong: ['Aldous Huxley', 'Ray Bradbury', 'H. G. Wells'], why: 'George Orwell published it in 1949.', lvl: 2 },
  { s: 'general', q: 'Who wrote "War and Peace"?', a: 'Leo Tolstoy', alt: ['Tolstoy', 'Lev Tolstoy'], wrong: ['Fyodor Dostoevsky', 'Anton Chekhov', 'Ivan Turgenev'], why: 'Leo Tolstoy published it between 1865 and 1869.', lvl: 3 },
  { s: 'general', q: 'Who wrote the "Divine Comedy"?', a: 'Dante Alighieri', alt: ['Dante'], wrong: ['Petrarch', 'Giovanni Boccaccio', 'Virgil'], why: 'Dante wrote it in the early 1300s.', lvl: 4 },
  { s: 'general', q: 'Who painted "Guernica"?', a: 'Pablo Picasso', alt: ['Picasso'], wrong: ['Salvador Dali', 'Joan Miro', 'Francisco Goya'], why: 'Picasso painted Guernica in 1937.', lvl: 3 },
  { s: 'general', q: 'Which Greek god was the king of the gods?', a: 'Zeus', wrong: ['Poseidon', 'Apollo', 'Hades'], why: 'Zeus ruled the gods on Mount Olympus.', lvl: 1 },
  { s: 'general', q: 'Which Roman god matches the Greek god Zeus?', a: 'Jupiter', alt: ['Jove'], wrong: ['Mars', 'Neptune', 'Apollo'], why: 'Jupiter was the Roman king of the gods.', lvl: 3 },
  { s: 'general', q: 'What does HTML stand for?', a: 'HyperText Markup Language', alt: ['Hypertext Markup Language'], wrong: ['High Text Machine Language', 'Hyperlink and Text Management Language', 'Home Tool Markup Language'], why: 'HTML is the markup language of web pages.', lvl: 3 },
  { s: 'general', q: 'What does RAM stand for?', a: 'Random Access Memory', wrong: ['Read Access Memory', 'Rapid Action Memory', 'Run All Memory'], why: 'RAM is the working memory of a computer.', lvl: 2 },
  { s: 'general', q: 'What does USB stand for?', a: 'Universal Serial Bus', wrong: ['Universal System Bus', 'United Serial Board', 'Unified Storage Bus'], why: 'USB is the Universal Serial Bus.', lvl: 3 },
  { s: 'general', q: 'How many players of one team are on court in basketball?', a: '5', wrong: ['6', '7', '11', '4'], why: 'Each basketball team has five players on court.', lvl: 2 },
  { s: 'general', q: 'How many sides does an octagon have?', a: '8', wrong: ['6', '7', '9', '10'], why: 'An octagon has eight sides.', lvl: 1 },
  { s: 'general', q: 'By the usual count, how many continents are there?', a: '7', wrong: ['5', '6', '8', '9'], why: 'The usual count is seven: Africa, Antarctica, Asia, Australia/Oceania, Europe, North America and South America.', lvl: 1 },
  { s: 'general', q: 'How many hours are there in a week?', a: '168', wrong: ['148', '156', '172', '144'], why: '7 x 24 = 168.', lvl: 3 },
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
