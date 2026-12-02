/**
 * Hand-written bars, one char per step: `x` a note starts, `-` the note is still sounding, `.` silence.
 * Quarter notes in 4/4 (4 steps a beat): `x---x---x---x---`. A half-note rest at the end: `x---x-------....`.
 */
export interface ParsedBar { steps: number; onsets: number[]; durs: number[] }

export function parseBar(bar: string): ParsedBar {
  const onsets: number[] = [], durs: number[] = [];
  for (let i = 0; i < bar.length; i++) {
    if (bar[i] === 'x') { onsets.push(i); durs.push(1); }
    else if (bar[i] === '-' && durs.length) durs[durs.length - 1]++;
  }
  return { steps: bar.length, onsets, durs };
}

/** Why a bar is not well formed (an empty string when it is): wrong length, bad characters, `-` that continues nothing. */
export function barProblem(bar: string, steps: number): string {
  if (bar.length !== steps) return `length ${bar.length}, expected ${steps}`;
  if (!/^[x.\-]+$/.test(bar)) return 'only x . - allowed';
  for (let i = 0; i < bar.length; i++) if (bar[i] === '-' && (i === 0 || bar[i - 1] === '.')) return `dangling - at ${i}`;
  return '';
}

/** Silent runs: [start, length] for each stretch of `.`. */
export function restsOf(bar: string): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < bar.length; i++) if (bar[i] === '.') { const s = i; while (bar[i + 1] === '.') i++; out.push([s, i - s + 1]); }
  return out;
}

/**
 * A bar string for notes that are only known by their starts (the random and A-F bars): each note sounds until the next one or the end of its grid slot,
 * and every unhit grid slot is a rest, so rests show everywhere. `grid` is the number of steps in a slot.
 */
export function barFromOnsets(onsets: readonly number[], steps: number, grid: number): string {
  const a = Array.from({ length: steps }, () => '.');
  const sorted = [...onsets].sort((x, y) => x - y);
  sorted.forEach((s, i) => {
    const end = Math.min(steps, s + grid, i + 1 < sorted.length ? sorted[i + 1] : steps);
    a[s] = 'x'; for (let k = s + 1; k < end; k++) a[k] = '-';
  });
  return a.join('');
}
