import type { Template } from './types';

/**
 * The topic a template belongs to for the Daily Challenge: the domain (math, geography, science ...), with the whole "Thinking" library as one topic.
 * The same for every device, so everybody still gets the same ten questions.
 */
export const dailyTopic = (t: Template): string => t.domain;

/**
 * Weights for the Daily Challenge: every topic is equally likely, however many kinds of question it has, so the ten questions of the day sweep the
 * whole library (a big topic such as Thinking does not crowd out the rest).
 */
export function dailyWeights(templates: readonly Template[]): Record<string, number> {
  const size = new Map<string, number>();
  for (const t of templates) size.set(dailyTopic(t), (size.get(dailyTopic(t)) ?? 0) + 1);
  return Object.fromEntries(templates.map(t => [t.id, 1 / (size.get(dailyTopic(t)) ?? 1)]));
}
