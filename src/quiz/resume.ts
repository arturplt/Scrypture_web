import { next, type Session } from './session';
import type { Template } from './types';

/** A game in progress, kept so that a page that is reloaded (a phone that dropped the tab, a switch to another app and back) carries on where it was. */
export interface Run {
  v: 1;
  /** the topic the question list was built from, and (for a course unit quiz) the unit */
  tp: string; unit: { id: string; counts: boolean } | null;
  /** the session as it was when its current question was dealt (so the answer not given yet is not counted) */
  s: Omit<Session, 'templates' | 'q'>;
  /** how much of a timed game's clock was used up */
  elapsed: number;
  savedAt: number;
}
const KEY = 'quizRun';
export const RUN_MAX_AGE = 12 * 60 * 60_000;

export function snapshot(s: Session, tp: string, unit: Run['unit'], elapsed: number, now = Date.now()): Run {
  const { templates, q, ...rest } = s; void templates; void q;
  return { v: 1, tp, unit, s: rest, elapsed: Math.max(0, Math.round(elapsed)), savedAt: now };
}
/** The session again: the question that was on screen is dealt again (it is a pure function of the seed and where the game was). */
export function restore(run: Run, templates: readonly Template[]): Session {
  const r = run.s;
  return next({ ...r, templates, q: null, index: Math.max(0, r.index - 1), recent: r.recent.slice(0, -1), seen: r.seen.slice(0, -1), subjects: r.mode === 'daily' ? [] : (r.subjects ?? []).slice(0, -1) });
}

export function saveRun(run: Run) { try { localStorage.setItem(KEY, JSON.stringify(run)); } catch { /* private mode, or full */ } }
export function clearRun() { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } }
/** The saved game, if there is one that is recent enough (the Daily Challenge only on its own UTC day). */
export function loadRun(utcDay: string, now = Date.now()): Run | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Run | null;
    if (!v || v.v !== 1 || !v.s || typeof v.tp !== 'string' || now - v.savedAt > RUN_MAX_AGE || v.s.over || v.s.index < 1) return null;
    if (v.s.mode === 'daily' && v.s.seed !== `daily-${utcDay}`) return null;
    return v;
  } catch { return null; }
}
