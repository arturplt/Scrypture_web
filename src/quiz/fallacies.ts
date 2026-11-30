import { entryTemplates, type Entry } from './lore/templates';

/**
 * Logical fallacies: the name, a one-line definition, an original example, other names it goes by, and how well known it is (`lvl`, 0 = very).
 * Written for this app from the standard textbook definitions. An example never contains the name of its fallacy.
 */
export type Fallacy = Entry;

export const FALLACIES: Fallacy[] = [
  { name: 'Ad hominem', alt: ['Argumentum ad hominem', 'Personal attack'], def: 'Attacking the person instead of the argument.', ex: 'You cannot trust her climate report: she once failed her driving test.', lvl: 0 },
  { name: 'Straw man', def: 'Distorting someone\'s argument so it is easier to knock down.', ex: 'He wants cleaner rivers, so he must want to shut down every factory in the country.', lvl: 0 },
  { name: 'Slippery slope', def: 'Claiming one small step will lead to extreme consequences, without showing why.', ex: 'If we allow one late homework, soon nobody will hand in anything and the school will collapse.', lvl: 0 },
  { name: 'False dilemma', alt: ['False dichotomy', 'Either-or fallacy', 'Black-and-white thinking'], def: 'Offering only two options when more exist.', ex: 'Either we ban all cars from the city or we accept that everyone will choke on smog.', lvl: 1 },
  { name: 'Appeal to authority', alt: ['Argument from authority', 'Argumentum ad verecundiam'], def: 'Saying it is true because an authority said so, when they are not an expert on the matter.', ex: 'A famous actor says this diet cures everything, so it must work.', lvl: 1 },
  { name: 'Appeal to popularity', alt: ['Bandwagon', 'Bandwagon fallacy', 'Ad populum', 'Appeal to the majority'], def: 'Saying it is true or good because many people believe it or do it.', ex: 'Millions of people use this app, so it must be the best one.', lvl: 1 },
  { name: 'Circular reasoning', alt: ['Begging the question', 'Petitio principii'], def: 'Using the conclusion as one of the reasons for it.', ex: 'This book is completely true, because it says on the cover that everything inside is true.', lvl: 1 },
  { name: 'Hasty generalization', alt: ['Hasty generalisation', 'Overgeneralization', 'Faulty generalization'], def: 'Drawing a broad conclusion from too few examples.', ex: 'Two of my neighbours were rude, so everyone in that town must be rude.', lvl: 1 },
  { name: 'Post hoc', alt: ['False cause', 'Post hoc ergo propter hoc', 'Post hoc fallacy'], def: 'Assuming that because one thing followed another, it was caused by it.', ex: 'I wore my lucky socks and we won the match, so the socks won it for us.', lvl: 2 },
  { name: 'Red herring', def: 'Bringing in an irrelevant topic to draw attention away from the issue.', ex: 'Why worry about my late report? Think of all the people with real problems in the world.', lvl: 2 },
  { name: 'Tu quoque', alt: ['Appeal to hypocrisy', 'Whataboutism', 'You too fallacy'], def: 'Rejecting a criticism by pointing out that the critic does the same.', ex: 'You tell me to stop biting my nails, but you used to bite yours.', lvl: 3 },
  { name: 'Appeal to emotion', alt: ['Appeal to pity', 'Argument from emotion'], def: 'Using feelings, not evidence, to win an argument.', ex: 'Please give me full marks: I will be heartbroken if you do not.', lvl: 2 },
  { name: 'Appeal to nature', alt: ['Naturalistic fallacy'], def: 'Saying something is good or safe because it is natural.', ex: 'This remedy is made from plants, so it must be harmless.', lvl: 2 },
  { name: 'Appeal to tradition', alt: ['Argument from tradition', 'Appeal to antiquity'], def: 'Saying something is right because it has always been done.', ex: 'We have always held the meeting on Fridays, so Friday is the right day.', lvl: 2 },
  { name: 'Appeal to ignorance', alt: ['Argument from ignorance', 'Argumentum ad ignorantiam'], def: 'Saying a claim is true because it has not been proven false.', ex: 'Nobody has ever proved that ghosts do not exist, so they must exist.', lvl: 3 },
  { name: 'No true Scotsman', alt: ['No true Scotsman fallacy'], def: 'Rescuing a claim by redefining the group to exclude a counterexample.', ex: '"No real fan leaves early." "My friend always does." "Then he is not a real fan."', lvl: 4 },
  { name: 'Equivocation', def: 'Using a word in two different senses within one argument.', ex: 'A feather is light; what is light cannot be dark; so a feather cannot be dark.', lvl: 4 },
  { name: 'Loaded question', alt: ['Complex question'], def: 'A question that hides an unproven assumption.', ex: 'Have you finally stopped cheating on your tests?', lvl: 3 },
  { name: 'Genetic fallacy', def: 'Judging an idea by where it came from rather than by its merits.', ex: 'That proposal came from a big company, so it has to be a bad one.', lvl: 5 },
  { name: 'Burden of proof', alt: ['Shifting the burden of proof'], def: 'Demanding that others disprove a claim instead of supporting it.', ex: 'There is an invisible dragon in my garage; prove that there is not.', lvl: 4 },
  { name: 'Fallacy of composition', alt: ['Composition', 'Composition fallacy'], def: 'Assuming what is true of the parts is true of the whole.', ex: 'Every player in the team is excellent, so the team must be excellent.', lvl: 5 },
  { name: 'Fallacy of division', alt: ['Division', 'Division fallacy'], def: 'Assuming what is true of the whole is true of each part.', ex: 'The company is very rich, so every one of its employees must be rich.', lvl: 5 },
  { name: 'Middle ground', alt: ['Argument to moderation', 'Golden mean fallacy', 'Appeal to moderation'], def: 'Assuming the truth must lie between two extremes.', ex: 'One says two plus two is four, the other says it is ten, so it must be seven.', lvl: 5 },
  { name: 'Texas sharpshooter', alt: ['Texas sharpshooter fallacy'], def: 'Picking the pattern after the fact and then treating it as a prediction.', ex: 'He fires at a barn wall, then paints a target around the tightest cluster of holes.', lvl: 7 },
  { name: 'Cherry picking', alt: ['Selective evidence'], def: 'Using only the evidence that supports your side.', ex: 'She showed only the rainy days to prove that the whole summer was terrible.', lvl: 3 },
  { name: 'Gambler\'s fallacy', alt: ['Monte Carlo fallacy'], def: 'Believing past random events change the odds of the next one.', ex: 'The coin came up heads five times, so tails is due on the next toss.', lvl: 3 },
  { name: 'Sunk cost', alt: ['Sunk cost fallacy', 'Sunk costs'], def: 'Carrying on with something because of what is already spent on it.', ex: 'I have already watched two hours of this awful film, so I have to see the rest.', lvl: 3 },
  { name: 'Anecdotal evidence', alt: ['Anecdotal fallacy', 'Anecdote'], def: 'Using a personal story in place of real data.', ex: 'My uncle smoked all his life and lived to ninety-five, so smoking is not harmful.', lvl: 4 },
  { name: 'False equivalence', alt: ['False analogy'], def: 'Treating two different things as equal because they share one feature.', ex: 'A parking ticket and a bank robbery are both breaking the law, so they are equally bad.', lvl: 5 },
  // formal slips and the classical tricks (Aristotle's list, Thouless's "crooked thinking")
  { name: 'Affirming the consequent', alt: ['Converse error'], def: 'Reasoning "if A then B; B is true; so A is true".', ex: 'If it rained, the street is wet. The street is wet, so it rained.', lvl: 4, unit: 'formal' },
  { name: 'Denying the antecedent', alt: ['Inverse error'], def: 'Reasoning "if A then B; A is false; so B is false".', ex: 'If you study you will pass. You did not study, so you will fail.', lvl: 5, unit: 'formal' },
  { name: 'Undistributed middle', alt: ['Fallacy of the undistributed middle'], def: 'Treating two groups as one because both fit inside a third.', ex: 'All dogs are mammals and all cats are mammals, so all dogs are cats.', lvl: 6, unit: 'formal' },
  { name: 'Fallacy fallacy', alt: ['Argument from fallacy'], def: 'Deciding a conclusion is false because the argument for it was bad.', ex: 'Your reason is silly, so the Earth cannot really orbit the Sun.', lvl: 5, unit: 'formal' },
  { name: 'Amphiboly', alt: ['Amphibology'], def: 'Exploiting a sentence whose grammar allows two readings.', ex: 'The oracle said a great empire would fall; the king attacked and it was his own.', lvl: 7, unit: 'formal' },
  { name: 'Accent', alt: ['Fallacy of accent'], def: 'Changing the meaning of a sentence by stressing a different word.', ex: '"We should not speak ill of our friends" is read as permission to speak ill of strangers.', lvl: 7, unit: 'formal' },
  { name: 'Accident', alt: ['Fallacy of accident', 'Dicto simpliciter'], def: 'Applying a general rule to a case where an exception clearly applies.', ex: 'Everyone should drink water, so the choking patient must be handed a glass at once.', lvl: 7, unit: 'formal' },
  { name: 'Ignoratio elenchi', alt: ['Irrelevant conclusion', 'Missing the point'], def: 'Proving something, but not the point that is really in dispute.', ex: 'Asked if the bridge is safe, the engineer proved that it is beautifully designed.', lvl: 6, unit: 'formal' },
  { name: 'Argument from repetition', alt: ['Ad nauseam', 'Argumentum ad nauseam', 'Proof by assertion'], def: 'Repeating a claim until people stop objecting.', ex: 'He said it ten times in the meeting, so by now it must be accepted.', lvl: 4, unit: 'formal' },
  { name: 'Special pleading', def: 'Exempting your own case from a rule without a good reason.', ex: 'Parking rules apply to everyone, but my car is special, so I may leave it here.', lvl: 4, unit: 'formal' },
  { name: 'Appeal to consequences', alt: ['Argumentum ad consequentiam'], def: 'Calling a claim false because its truth would be unpleasant.', ex: 'That cannot be true, because we would all have to change how we live.', lvl: 5, unit: 'formal' },
  { name: 'Appeal to motive', alt: ['Circumstantial ad hominem'], def: 'Rejecting a claim by suspecting the motives of whoever makes it.', ex: 'She says the road is unsafe only because she wants her own street repaired.', lvl: 5, unit: 'formal' },
  { name: 'Thought-terminating cliché', def: 'A stock phrase used to shut a discussion down instead of answering.', ex: '"It is what it is," he said, when asked why the plan had failed twice.', lvl: 6, unit: 'formal' },
  { name: 'Style over substance', alt: ['Rhyme as reason'], def: 'Letting polished or rhyming language stand in for a good argument.', ex: '"If the glove does not fit, you must acquit!" sounded so neat that nobody checked the facts.', lvl: 5, unit: 'formal' },
  { name: 'Moving the goalposts', alt: ['Raising the bar'], def: 'Demanding new, harder proof each time the last demand is met.', ex: 'Shown one study, he wanted a hundred; shown a hundred, he asked for a thousand.', lvl: 3, unit: 'formal' },
  { name: 'Nirvana fallacy', alt: ['Perfect solution fallacy'], def: 'Rejecting a good solution because it is not perfect.', ex: 'Helmets do not save every cyclist, so there is no point in wearing one.', lvl: 4, unit: 'formal' },
  { name: 'Motte and bailey', alt: ['Motte-and-bailey fallacy'], def: 'Defending a bold claim by retreating to a modest one when challenged.', ex: '"Nobody should ever lie!" ... "Well, I only meant that lying to friends is unkind."', lvl: 7, unit: 'formal' },
  { name: 'Appeal to the stone', alt: ['Argumentum ad lapidem'], def: 'Dismissing a claim as absurd without showing why.', ex: 'That idea is ridiculous, and I will not waste a minute discussing it.', lvl: 7, unit: 'formal' },
  { name: 'Argument from incredulity', alt: ['Personal incredulity'], def: 'Deciding something is false because you cannot imagine it being true.', ex: 'I cannot see how a plane that heavy could fly, so it must be a trick.', lvl: 4, unit: 'formal' },
  { name: 'Argument from silence', alt: ['Argumentum ex silentio'], def: 'Treating a source\'s silence as proof that something did not happen.', ex: 'The old diary never mentions the fire, so there cannot have been a fire.', lvl: 6, unit: 'formal' },
  { name: 'Kettle logic', alt: ['Inconsistent defences'], def: 'Defending a position with several arguments that cannot all be true.', ex: 'I never borrowed your pot, it was already cracked when I got it, and I returned it whole.', lvl: 7, unit: 'formal' },
  // chance, cause and evidence
  { name: 'Cum hoc', alt: ['Cum hoc ergo propter hoc', 'Spurious correlation', 'Confusing correlation with causation'], def: 'Assuming that two things which rise together must cause each other.', ex: 'Ice cream sales and drownings rise together, so ice cream must cause drowning.', lvl: 3, unit: 'fal-numbers' },
  { name: 'Single cause', alt: ['Causal oversimplification', 'Fallacy of the single cause'], def: 'Naming one simple cause for something that had many.', ex: 'The shop closed because of one bad advert, nothing else.', lvl: 4, unit: 'fal-numbers' },
  { name: 'Base rate neglect', alt: ['Base rate fallacy'], def: 'Ignoring how common something is when judging a test result.', ex: 'The test is 95% accurate and I tested positive, so I surely have the very rare illness.', lvl: 5, unit: 'fal-numbers' },
  { name: 'Prosecutor\'s fallacy', def: 'Confusing the chance of the evidence with the chance of innocence.', ex: 'Only one in a million would match this print, so there is a one in a million chance he is innocent.', lvl: 7, unit: 'fal-numbers' },
  { name: 'Regression fallacy', alt: ['Regression to the mean fallacy'], def: 'Crediting a fix for a return to normal that would have happened anyway.', ex: 'I wore a charm after my worst game and played better next time, so the charm works.', lvl: 6, unit: 'fal-numbers' },
  { name: 'Conjunction fallacy', alt: ['Linda problem'], def: 'Judging two things together as likelier than one of them alone.', ex: 'Tom is quiet and loves puzzles, so he is likelier a chess-playing librarian than a librarian.', lvl: 6, unit: 'fal-numbers' },
  { name: 'Continuum fallacy', alt: ['Sorites fallacy', 'Line-drawing fallacy', 'Fallacy of the beard', 'Beard fallacy'], def: 'Rejecting a difference because no sharp line can be drawn.', ex: 'No single hair makes a man bald, so nobody is ever bald.', lvl: 6, unit: 'fal-numbers' },
  // more everyday ones
  { name: 'Appeal to fear', alt: ['Scare tactic', 'Argumentum ad metum'], def: 'Pushing a conclusion by scaring people with an awful outcome.', ex: 'Vote for my plan, or you will lose everything you own.', lvl: 2, unit: 'fal-more' },
  { name: 'Poisoning the well', def: 'Discrediting a source in advance so nothing it says will be believed.', ex: 'Do not listen to anything he says: he has been wrong before.', lvl: 4, unit: 'fal-more' },
  { name: 'Guilt by association', alt: ['Association fallacy'], def: 'Judging an idea by the company it keeps.', ex: 'That charity shares a name with a disgraced firm, so it must be corrupt too.', lvl: 3, unit: 'fal-more' },
  { name: 'Wishful thinking', def: 'Believing something is true because you want it to be.', ex: 'I really want the trip to be cheap, so it will be.', lvl: 3, unit: 'fal-more' },
  { name: 'Appeal to novelty', alt: ['Argumentum ad novitatem'], def: 'Calling something better just because it is new.', ex: 'This phone just launched, so it has to be better than the old one.', lvl: 3, unit: 'fal-more' },
  { name: 'Relative privation', alt: ['Not as bad as', 'Appeal to worse problems'], def: 'Dismissing a problem because worse ones exist.', ex: 'Why complain about a sore knee when people elsewhere have no hospitals?', lvl: 5, unit: 'fal-more' },
  { name: 'Moralistic fallacy', def: 'Assuming that because something would be good, it must be true.', ex: 'A war now would be terrible, so it cannot possibly happen.', lvl: 6, unit: 'fal-more' },
];

/** The course unit of a fallacy: stated, or worked out for the first thirty. */
const NUMBERS = new Set(['Gambler\'s fallacy', 'Sunk cost', 'Anecdotal evidence', 'Cherry picking', 'Texas sharpshooter']);
export const fallacyUnit = (f: Fallacy): string => f.unit ?? (NUMBERS.has(f.name) ? 'fal-numbers' : f.lvl <= 2 ? 'fal-basics' : 'fal-more');
for (const f of FALLACIES) f.unit = fallacyUnit(f);

export const FALLACY_TEMPLATES = entryTemplates({ prefix: 'fal', domain: 'fallacies', noun: 'fallacy', entries: FALLACIES });
