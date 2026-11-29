import { factTemplates } from './facts';
import { MATH } from './math';
import { SCIENCE_TABLES } from './science';
import { int, rngFrom } from './rng';
import type { Question, Template } from './types';

export const SCIENCE: Template[] = [...SCIENCE_TABLES, ...factTemplates('science')];
export const GENERAL: Template[] = factTemplates('general');
/** Everything that needs no download. */
export const TEMPLATES: Template[] = [...MATH, ...SCIENCE, ...GENERAL];

/** One question, the same every time for the same seed (templates are tried in a seeded order; one that has no fair question is skipped). */
export function generate(seed: string, difficulty: number, opts: { avoid?: readonly string[]; need?: (q: Question) => boolean; templates?: readonly Template[] } = {}): Question {
  const r = rngFrom(seed), list = opts.templates ?? TEMPLATES, d = Math.max(0, Math.min(9, Math.round(difficulty)));
  const start = int(r, 0, list.length - 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < list.length; i++) {
      const t = list[(start + i) % list.length];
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
