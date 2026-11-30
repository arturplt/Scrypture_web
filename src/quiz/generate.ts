import { FALLACY_TEMPLATES } from './fallacies';
import { LORE_TEMPLATES } from './lore';
import { factTemplates } from './facts';
import { MATH, MATH_MULTI } from './math';
import { SCIENCE_MULTI, SCIENCE_TABLES } from './science';
import { int, rngFrom } from './rng';
import type { Question, Template } from './types';

export const SCIENCE: Template[] = [...SCIENCE_TABLES, ...SCIENCE_MULTI, ...factTemplates('science')];
export const GENERAL: Template[] = factTemplates('general');
export const FALLACIES_TOPIC: Template[] = FALLACY_TEMPLATES;
export const THINKING_TOPIC: Template[] = LORE_TEMPLATES;
/** Everything that needs no download. */
export const TEMPLATES: Template[] = [...MATH, ...MATH_MULTI, ...SCIENCE, ...GENERAL, ...FALLACIES_TOPIC, ...THINKING_TOPIC];

/** One question, the same every time for the same seed (templates are tried in a seeded order; one that has no fair question is skipped). */
export function generate(seed: string, difficulty: number, opts: { avoid?: readonly string[]; need?: (q: Question) => boolean; templates?: readonly Template[]; /** a kind's weight (default 1): heavier kinds are tried first more often */ weights?: Record<string, number> } = {}): Question {
  const r = rngFrom(seed), list = opts.templates ?? TEMPLATES, d = Math.max(0, Math.min(9, Math.round(difficulty)));
  // the order kinds are tried in: from a random start (even), or a weighted shuffle when some kinds should come up more (the same seed still gives the same order)
  const start = int(r, 0, list.length - 1);
  const order: Template[] = opts.weights
    ? list.map(t => ({ t, k: -Math.log(1 - r()) / (opts.weights![t.id] ?? 1) })).sort((a, b) => a.k - b.k).map(x => x.t)
    : list.map((_, i) => list[(start + i) % list.length]);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < order.length; i++) {
      const t = order[i];
      if (pass === 0 && opts.avoid?.includes(t.id)) continue;   // not the same kind twice in a row, unless nothing else fits
      for (let tries = 0; tries < 4; tries++) {
        const m = t.make(r, d);
        if (!m) continue;
        const q: Question = { ...m, id: `${t.id}:${seed}`, templateId: t.id, domain: t.domain, difficulty: d, mechanic: m.answer.kind };
        if (!opts.need || opts.need(q)) return q;
      }
    }
  }
  throw new Error('no question could be made');
}
