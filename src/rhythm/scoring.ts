/** Matching taps to notes and scoring them. Times are audio seconds (what the player heard); errors are in ms, negative = early. */
import { GREAT_MS, PERFECT_MS } from './levels';

export type Rating = 'perfect' | 'great' | 'good' | 'extra';
export const rateError = (errMs: number, windowMs: number): Rating => { const a = Math.abs(errMs); return a <= PERFECT_MS ? 'perfect' : a <= GREAT_MS ? 'great' : a <= windowMs ? 'good' : 'extra'; };

/** The notes of one bar and who hit them. A tap is matched to the nearest note not yet hit whose window it falls in. */
export class Matcher {
  hit: boolean[]; missed: boolean[];
  constructor(readonly times: readonly number[], readonly windowMs: number) { this.hit = times.map(() => false); this.missed = times.map(() => false); }
  /** The nearest free note for a tap, or -1 when none is inside its window. */
  nearest(heard: number): number {
    let best = -1, bd = Infinity;
    this.times.forEach((t, i) => { if (this.hit[i] || this.missed[i]) return; const d = Math.abs(heard - t) * 1000; if (d <= this.windowMs && d < bd) { bd = d; best = i; } });
    return best;
  }
  /** Take the note `idx` for a tap; returns its rating and error. */
  take(idx: number, heard: number): { rating: Rating; errMs: number } {
    this.hit[idx] = true;
    const errMs = (heard - this.times[idx]) * 1000;
    return { rating: rateError(errMs, this.windowMs), errMs };
  }
  /** Notes whose window has passed (heard time > note + window) with no tap: marks and returns them. */
  newlyMissed(heard: number, slackSec = 0.03): number[] {
    const out: number[] = [];
    this.times.forEach((t, i) => { if (!this.hit[i] && !this.missed[i] && heard > t + this.windowMs / 1000 + slackSec) { this.missed[i] = true; out.push(i); } });
    return out;
  }
  get decided() { return this.times.every((_, i) => this.hit[i] || this.missed[i]); }
}

export interface Counts { perfect: number; great: number; good: number; extra: number }
export const emptyCounts = (): Counts => ({ perfect: 0, great: 0, good: 0, extra: 0 });
/** Round score as a fraction (0..1): (Perfect + 0.8 Great + 0.5 Good - 0.25 Extra) / notes, never below 0. */
export const roundScore = (c: Counts, notes: number): number => (notes > 0 ? Math.max(0, (c.perfect + 0.8 * c.great + 0.5 * c.good - 0.25 * c.extra) / notes) : 0);
export const mean = (a: readonly number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
/** Auto-calibrate: the new offset after the average bias of the last 40 taps is cancelled. */
export const calibrate = (offsetMs: number, errsMs: readonly number[]): number => Math.max(-200, Math.min(200, Math.round(offsetMs + mean(errsMs.slice(-40)))));
