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

/** One thing to learn, as the lesson reader and the glossary show it. */
export interface Card { name: string; def: string; ex?: string; tip?: string; alt?: string[]; unit: string; topic: TopicId }
export type TopicId = 'fallacies' | 'bias' | 'dist' | 'diss' | 'para' | 'math' | 'pers' | 'myth';

export interface Unit { id: string; topic: TopicId; title: string; intro: string; cards: Card[]; lessons: Card[][]; templates: Template[] }

const TOPIC: Record<Exclude<TopicId, 'myth'>, { prefix: string; domain: 'fallacies' | 'thinking'; noun: string; entries: Entry[]; label: string }> = {
  fallacies: { prefix: 'fal', domain: 'fallacies', noun: 'fallacy', entries: FALLACIES, label: 'Fallacies' },
  bias: { prefix: 'lore.bias', domain: 'thinking', noun: 'bias', entries: BIASES, label: 'Biases' },
  dist: { prefix: 'lore.dist', domain: 'thinking', noun: 'thinking trap', entries: DISTORTIONS, label: 'Thinking traps' },
  diss: { prefix: 'lore.diss', domain: 'thinking', noun: 'idea', entries: DISSONANCE, label: 'Dissonance' },
  para: { prefix: 'lore.para', domain: 'thinking', noun: 'paradox', entries: PARADOXES, label: 'Paradoxes' },
  math: { prefix: 'lore.math', domain: 'thinking', noun: 'flaw', entries: MATH_FALLACIES, label: 'Fake proofs' },
  pers: { prefix: 'lore.pers', domain: 'thinking', noun: 'technique', entries: PERSUASION, label: 'Persuasion' },
};
export const TOPIC_LABEL: Record<TopicId, string> = { ...Object.fromEntries(Object.entries(TOPIC).map(([k, v]) => [k, v.label])) as Record<Exclude<TopicId, 'myth'>, string>, myth: 'Myths' };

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
  { id: 'distortions', topic: 'dist', title: 'Thinking traps in self-talk', intro: 'In cognitive behavioural therapy, a cognitive distortion is a habit of thought that bends reality, usually towards the negative. Spotting the trap is the first step to a fairer view of yourself.' },
  { id: 'dissonance', topic: 'diss', title: 'Cognitive dissonance', intro: 'Leon Festinger proposed in 1957 that we feel tension when our beliefs and acts clash, and that we ease it, often by bending a belief rather than changing what we do. Its experiments are classics.' },
  { id: 'paradox-logic', topic: 'para', title: 'Paradoxes of logic and language', intro: 'A paradox is a puzzle in which sound-looking reasoning leads somewhere absurd. Some are only tricks; others pointed to real problems that changed logic and mathematics.' },
  { id: 'paradox-numbers', topic: 'para', title: 'Paradoxes of numbers, choice and the world', intro: 'Chance, infinity, economics and physics are full of results that feel wrong but are true. Most are resolved by counting carefully or noticing a hidden assumption.' },
  { id: 'mathfallacy', topic: 'math', title: 'Fake proofs', intro: 'A mathematical fallacy is a "proof" of something absurd, such as 2 = 1, with a flaw hidden in one step. Finding the flaw trains you to check every step instead of trusting the conclusion.' },
  { id: 'persuasion', topic: 'pers', title: 'Persuasion and propaganda', intro: 'Public relations and propaganda shape what people believe by the words, pictures and stories they choose. You need not be cynical: just learn to notice the technique.' },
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
  else items = TOPIC[p.topic].entries.filter(e => e.unit === p.id).sort((a, b) => a.lvl - b.lvl).map(e => ({ entry: e, card: unit => cardOf(p.topic, e, unit) }));   // the best known first
  const parts = Math.max(1, Math.ceil(items.length / MAX_UNIT));
  return Array.from({ length: parts }, (_, k) => {
    const mine = items.slice(Math.floor((k * items.length) / parts), Math.floor(((k + 1) * items.length) / parts));
    const id = k === 0 ? p.id : `${p.id}-${k + 1}`, cards = mine.map(x => x.card(id));
    const templates = p.topic === 'myth' ? mythTemplates(mine.map(x => x.myth!)) : (() => { const t = TOPIC[p.topic as Exclude<TopicId, 'myth'>]; return entryTemplates({ prefix: t.prefix, domain: t.domain, noun: t.noun, entries: mine.map(x => x.entry!) }); })();
    const lessons: Card[][] = [], n = Math.max(1, Math.ceil(cards.length / LESSON_SIZE));
    for (let i = 0; i < n; i++) lessons.push(cards.slice(Math.floor((i * cards.length) / n), Math.floor(((i + 1) * cards.length) / n)));
    return { ...p, id, title: parts > 1 ? `${p.title} (${k + 1}/${parts})` : p.title, cards, lessons, templates };
  });
}

export const UNITS: Unit[] = PLAN.flatMap(build);
export const unitById = (id: string): Unit | undefined => UNITS.find(u => u.id === id);

/** Everything there is to look up: the glossary. */
export const GLOSSARY: Card[] = UNITS.flatMap(u => u.cards);

/** Pass mark for a unit quiz, as a percentage. */
export const PASS_PCT = 70;
/** Progress per unit: [lessons finished, best quiz result in percent]. */
export type Course = Record<string, [number, number]>;
export const lessonsDone = (c: Course, id: string) => c[id]?.[0] ?? 0;
export const unitPassed = (c: Course, id: string) => (c[id]?.[1] ?? 0) >= PASS_PCT;
/** A unit is open when it is one of the first two, or the unit two places before it has been passed: you can always work one unit ahead. */
export const unitOpen = (c: Course, i: number) => i <= 1 || unitPassed(c, UNITS[i - 2].id);
/** Its quiz opens once all the lessons are read. */
export const quizOpen = (c: Course, u: Unit) => lessonsDone(c, u.id) >= u.lessons.length;
