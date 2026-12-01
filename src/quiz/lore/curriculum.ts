import { FALLACIES } from '../fallacies';
import { entryTemplates, type Entry } from './templates';
import { BIASES } from './biases';
import { DISSONANCE } from './dissonance';
import { DISTORTIONS } from './distortions';
import { MATH_FALLACIES } from './mathfallacies';
import { mythTemplates, MYTHS, type Myth } from './myths';
import { PARADOXES } from './paradoxes';
import { PERSUASION } from './persuasion';
import type { Template } from '../types';
import { MATH_UNITS } from './mathcourse';

/** One thing to learn, as the lesson reader and the glossary show it. */
/** A sum worked in columns, step by step in the lesson (+ and - only): `step` is how many columns are already done when the card opens. */
export interface ColSum { a: string; b: string; op: '+' | '-'; step?: number }
export interface Card { name: string; def: string; ex?: string; col?: ColSum; tip?: string; alt?: string[]; unit: string; topic: TopicId }
export type TopicId = 'fallacies' | 'bias' | 'dist' | 'diss' | 'para' | 'math' | 'pers' | 'myth' | 'arith';
/** The topics of the Thinking course that come from entry lists. */
type ListTopic = Exclude<TopicId, 'myth' | 'arith'>;

export interface Unit { id: string; /** which course it belongs to (the Thinking course when left out) */ course?: 'math'; /** the part number (2, 3 ...) of a unit that is taught in parts; parts are taken in order */ part?: number; topic: TopicId; title: string; intro: string; cards: Card[]; lessons: Card[][]; templates: Template[] }

const TOPIC: Record<ListTopic, { prefix: string; domain: 'fallacies' | 'thinking'; noun: string; entries: Entry[]; label: string }> = {
  fallacies: { prefix: 'fal', domain: 'fallacies', noun: 'fallacy', entries: FALLACIES, label: 'Fallacies' },
  bias: { prefix: 'lore.bias', domain: 'thinking', noun: 'bias', entries: BIASES, label: 'Biases' },
  dist: { prefix: 'lore.dist', domain: 'thinking', noun: 'thinking trap', entries: DISTORTIONS, label: 'Thinking traps' },
  diss: { prefix: 'lore.diss', domain: 'thinking', noun: 'idea', entries: DISSONANCE, label: 'Dissonance' },
  para: { prefix: 'lore.para', domain: 'thinking', noun: 'paradox', entries: PARADOXES, label: 'Paradoxes' },
  math: { prefix: 'lore.math', domain: 'thinking', noun: 'flaw', entries: MATH_FALLACIES, label: 'Fake proofs' },
  pers: { prefix: 'lore.pers', domain: 'thinking', noun: 'technique', entries: PERSUASION, label: 'Persuasion' },
};
export const TOPIC_LABEL: Record<TopicId, string> = { ...Object.fromEntries(Object.entries(TOPIC).map(([k, v]) => [k, v.label])) as Record<ListTopic, string>, myth: 'Myths', arith: 'Arithmetic' };

/** The units in the order they are taught: easy and everyday first. */
const PLAN: { id: string; topic: TopicId; title: string; intro: string }[] = [
  { id: 'fal-basics', topic: 'fallacies', title: 'Everyday fallacies', intro: 'A fallacy is a flaw in an argument: the reasons do not really support the conclusion. A fallacious argument can still have a true conclusion, which is why they are slippery. Start with the ones you meet every day.' },
  { id: 'fal-numbers', topic: 'fallacies', title: 'Chance, cause and evidence', intro: 'Many mistakes come from misreading numbers and causes. Two things that move together need not cause each other, and a few stories are not data. Learn to ask: how many? compared with what?' },
  { id: 'fal-more', topic: 'fallacies', title: 'Sneakier fallacies', intro: 'These are the moves that make an argument sound solid while dodging the point: attacking the source, calling on fear, or borrowing weight from the crowd. Naming them makes them much harder to fall for.' },
  { id: 'formal', topic: 'fallacies', title: 'Formal slips and classic tricks', intro: 'Aristotle listed the first fallacies over two thousand years ago, and Robert Thouless later catalogued the tricks of "crooked thinking". Some break the form of logic itself; others bend language or shift the goalposts.' },
  { id: 'aristotle', topic: 'fallacies', title: 'Aristotle\'s thirteen fallacies', intro: 'In Sophistical Refutations, Aristotle listed the tricks sophists used to seem to win an argument. Six play on language (the word, the grammar, the stress); seven work outside language. This is the oldest list of fallacies there is.' },
  { id: 'thouless', topic: 'fallacies', title: 'Thouless: crooked thinking', intro: 'In Straight and Crooked Thinking (1930), Robert Thouless set out the dishonest tricks used in everyday argument, as a practical manual rather than a theory. Some are fallacies; others are moves in the game, such as provoking or softening up an opponent.' },
  { id: 'bias-judge', topic: 'bias', title: 'Biases: judging and estimating', intro: 'A cognitive bias is a systematic slip in judgement, a mental shortcut that usually works but sometimes fails in a predictable way. These first ones skew how we estimate, predict and rate ourselves.' },
  { id: 'bias-choice', topic: 'bias', title: 'Biases: choosing', intro: 'The way options are framed, ordered and priced tilts our decisions in ways we rarely notice. Knowing these helps you pick on purpose, not by default.' },
  { id: 'bias-people', topic: 'bias', title: 'Biases: memory and other people', intro: 'We remember selectively, explain others by their character and ourselves by our situation, and love stories that confirm what we think. These biases shape how we see the world and each other.' },
  { id: 'bias-attribution', topic: 'bias', title: 'Biases: causes, beliefs and selves', intro: 'How we explain events, weigh evidence, judge ourselves and judge groups: the biases of attribution and belief, from the fundamental attribution error to the bias blind spot.' },
  { id: 'bias-memory', topic: 'bias', title: 'Biases: memory and recall', intro: 'Memory is not a recording: it is rebuilt each time. These effects show what helps us remember, what warps recall, and why a vivid memory can still be wrong.' },
  { id: 'distortions', topic: 'dist', title: 'Thinking traps in self-talk', intro: 'In cognitive behavioural therapy, a cognitive distortion is a habit of thought that bends reality, usually towards the negative. Spotting the trap is the first step to a fairer view of yourself.' },
  { id: 'dissonance', topic: 'diss', title: 'Cognitive dissonance', intro: 'Leon Festinger proposed in 1957 that we feel tension when our beliefs and acts clash, and that we ease it, often by bending a belief rather than changing what we do. Its experiments are classics.' },
  { id: 'paradox-logic', topic: 'para', title: 'Paradoxes of logic and language', intro: 'A paradox is a puzzle in which sound-looking reasoning leads somewhere absurd. Some are only tricks; others pointed to real problems that changed logic and mathematics.' },
  { id: 'paradox-numbers', topic: 'para', title: 'Paradoxes of numbers, choice and the world', intro: 'Chance, infinity, economics and physics are full of results that feel wrong but are true. Most are resolved by counting carefully or noticing a hidden assumption.' },
  { id: 'paradox-science', topic: 'para', title: 'Paradoxes of physics and space', intro: 'Mechanics, fluids, electricity, quantum theory, relativity and the stars have their own puzzles, many of them thought experiments that forced physicists to sharpen their ideas.' },
  { id: 'paradox-nature', topic: 'para', title: 'Paradoxes of living things and health', intro: 'Biology and medicine are full of results that seem to defy common sense, from huge animals that rarely get cancer to protein chains that fold in a flash.' },
  { id: 'paradox-society', topic: 'para', title: 'Paradoxes of money, minds and society', intro: 'Economics, politics and psychology have their own paradoxes: cases where what is best for each is bad for all, or where trying harder gets worse results.' },
  { id: 'mathfallacy', topic: 'math', title: 'Fake proofs', intro: 'A mathematical fallacy is a "proof" of something absurd, such as 2 = 1, with a flaw hidden in one step. Finding the flaw trains you to check every step instead of trusting the conclusion.' },
  { id: 'persuasion', topic: 'pers', title: 'Persuasion and propaganda', intro: 'Public relations and propaganda shape what people believe by the words, pictures and stories they choose. You need not be cynical: just learn to notice the technique.' },
  { id: 'myth-food', topic: 'myth', title: 'Myths of food and cooking', intro: 'Kitchen wisdom is full of tidy rules: seared meat, stale bread, safe dates, famous inventors. Many of them are not what they seem.' },
  { id: 'myth-culture', topic: 'myth', title: 'Myths of business, arts and entertainment', intro: 'Brand legends, film trivia, music and sport stories, and religious claims: how popular tales about culture got started, and what the record shows.' },
  { id: 'myth-language', topic: 'myth', title: 'Myths of words and language', intro: 'Where words come from and what grammar "rules" really are: false etymologies, invented rules and tall tales about speech.' },
  { id: 'myth-animals', topic: 'myth', title: 'Myths of animals and plants', intro: 'From lemmings to ostriches, many "facts" about animals and plants come from old tales, films or misread studies.' },
  { id: 'myth-earth', topic: 'myth', title: 'Myths of space, Earth and money', intro: 'Stars, seasons, weather, rocks and economics: common beliefs about the sky, the planet and the way markets work.' },
  { id: 'myth-body', topic: 'myth', title: 'Myths of the body and medicine', intro: 'Health lore is passed down in families and the media. Here is what the evidence says about diets, illness, the brain and the senses.' },
  { id: 'myth-tech', topic: 'myth', title: 'Myths of technology, mind and machines', intro: 'Computers, inventions, physics, psychology, transport and weapons: popular beliefs about how things work, and how they came about.' },
  { id: 'myth-law', topic: 'myth', title: 'Myths of law, crime and war', intro: 'Courtroom drama, police shows and army stories shape what we think the law says. Here is what the rules and the records actually show.' },
  { id: 'myth-religion', topic: 'myth', title: 'Myths of religion', intro: 'Popular beliefs about the Bible, the Quran and other faiths often differ from what the texts and the traditions say.' },
  { id: 'myth-theories', topic: 'myth', title: 'Old theories that science dropped', intro: 'Science corrects itself. These were serious theories in their day, from phlogiston to the four humours, and each was replaced when better evidence arrived.' },
  { id: 'myth-science', topic: 'myth', title: 'Myths of nature and science', intro: 'Many things "everyone knows" about animals, the body and the sky are not so. Each is worth a check, and most are fixed by looking up the original evidence.' },
  { id: 'myth-history', topic: 'myth', title: 'Myths of history', intro: 'History is full of tidy stories that grew with retelling. Learn who really said and did what, and how such stories spread.' },
  { id: 'myth-life', topic: 'myth', title: 'Myths of body and daily life', intro: 'Health tips, school lore and sayings repeated for generations: some are wrong, and some are harmful. Here is what the evidence says.' },
];

const LESSON_SIZE = 5;
const cardOf = (topic: TopicId, e: Entry, unit: string): Card => ({ name: e.name, def: e.def, ex: e.ex, tip: e.tip, alt: e.alt, unit, topic });

/** A unit with more cards than this is taught in parts (easiest first), each with a quiz of its own. */
const MAX_UNIT = 18;

function build(p: typeof PLAN[number]): Unit[] {
  type Item = { card: (unit: string) => Card; entry?: Entry; myth?: Myth };
  let items: Item[];
  if (p.topic === 'myth') items = MYTHS.filter(m => m.unit === p.id).map(m => ({ myth: m, card: unit => ({ name: m.name, def: `Myth: ${m.myth}`, tip: `Fact: ${m.fact}`, unit, topic: 'myth' as const }) }));
  else items = TOPIC[p.topic as ListTopic].entries.filter(e => e.unit === p.id).sort((a, b) => a.lvl - b.lvl).map(e => ({ entry: e, card: unit => cardOf(p.topic, e, unit) }));   // the best known first
  const parts = Math.max(1, Math.ceil(items.length / MAX_UNIT));
  return Array.from({ length: parts }, (_, k) => {
    const mine = items.slice(Math.floor((k * items.length) / parts), Math.floor(((k + 1) * items.length) / parts));
    const id = k === 0 ? p.id : `${p.id}-${k + 1}`, cards = mine.map(x => x.card(id));
    const templates = p.topic === 'myth' ? mythTemplates(mine.map(x => x.myth!)) : (() => { const t = TOPIC[p.topic as ListTopic]; return entryTemplates({ prefix: t.prefix, domain: t.domain, noun: t.noun, entries: mine.map(x => x.entry!) }); })();
    const lessons: Card[][] = [], n = Math.max(1, Math.ceil(cards.length / LESSON_SIZE));
    for (let i = 0; i < n; i++) lessons.push(cards.slice(Math.floor((i * cards.length) / n), Math.floor(((i + 1) * cards.length) / n)));
    return { ...p, id, part: k > 0 ? k + 1 : undefined, title: parts > 1 ? `${p.title} (${k + 1}/${parts})` : p.title, cards, lessons, templates };
  });
}

/** The Thinking course. */
export const UNITS: Unit[] = PLAN.flatMap(build);
/** The Math course (a separate section of Learn). */
export { MATH_UNITS };
/** Ids are unique across both courses. */
export const unitById = (id: string): Unit | undefined => UNITS.find(u => u.id === id) ?? MATH_UNITS.find(u => u.id === id);

/** Everything there is to look up: the glossary. */
export const GLOSSARY: Card[] = UNITS.flatMap(u => u.cards);

/** Pass mark for a unit quiz, as a percentage. */
export const PASS_PCT = 70;
/** Progress per unit: [lessons finished, best quiz result in percent]. */
export type Course = Record<string, [number, number]>;
export const lessonsDone = (c: Course, id: string) => c[id]?.[0] ?? 0;
export const unitPassed = (c: Course, id: string) => (c[id]?.[1] ?? 0) >= PASS_PCT;
/** Any unit can be taken at any time. The one exception: a unit taught in parts ("(2/3)") starts from part 1, and each part opens when the part before it has been passed. */
export const unitOpen = (c: Course, i: number, list: Unit[] = UNITS) => !list[i]?.part || unitPassed(c, list[i - 1].id);
/** Its quiz opens once all the lessons are read. */
export const quizOpen = (c: Course, u: Unit) => lessonsDone(c, u.id) >= u.lessons.length;
