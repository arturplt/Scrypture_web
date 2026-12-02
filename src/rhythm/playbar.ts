import type { DrumAudio } from '../audio/drums';
import { parseBar } from './bars';
import type { Groove } from './patterns';

/** Sound one bar once (the notes, with the groove's backing beat unless `backing` is false, and an optional ghost part). Returns how long it lasts, in seconds. */
export function playBar(a: DrumAudio, g: Groove, bar: string, bpm: number, o: { backing?: boolean; ghost?: string; /** audio time to start at (default: now) */ at?: number } = {}): number {
  const stepDur = 60 / bpm / g.ppulse, t0 = o.at ?? a.now() + 0.15;
  if (o.backing !== false) for (let s = 0; s < Math.min(g.steps, bar.length); s++) {
    if (g.kick[s] === 'x') a.voice('kick', t0 + s * stepDur, 0.45);
    if (g.snare[s] === 'x') a.voice('snare', t0 + s * stepDur, 0.35);
    if (g.hat[s] === 'x') a.voice('hat', t0 + s * stepDur, 0.25);
  }
  for (const s of parseBar(bar).onsets) a.voice('note', t0 + s * stepDur, 1);
  if (o.ghost) for (let s = 0; s < o.ghost.length; s++) if (o.ghost[s] === 'x') a.voice('ghost', t0 + s * stepDur, 0.9);
  return bar.length * stepDur + 0.15;
}
