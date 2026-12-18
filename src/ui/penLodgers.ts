import { type Activity, roster, type Species } from '../domain/penWorld';
import { statusOf } from '../domain/penSeason';

// Who lives in a house besides the family: mice that come out from under the skirting, an owl in the rafters,
// swallows that nest under the roof. Pure in the chunk and the clock, nothing to save: it all just happens.
export interface Lodger {
  species: Species;
  /** from the room's middle, and from the floor line (up is negative) */
  x: number;
  y: number;
  dir: number;
  state: Activity;
  phase: number;
  /** a nest to draw beneath it */
  nest?: string;
}
const find = (re: RegExp) => roster.find((s) => re.test(s.name));

/** Where a house's mouse-hole is, from the room's middle. */
export const mouseHole = (chunk: number) => (chunk % 2 ? -1 : 1) * (62 + (chunk * 13) % 40);

export function lodgers(chunk: number, level: number, kind: string, t: number, night: number, month: number): Lodger[] {
  const out: Lodger[] = [];
  const mouse = find(/^wood mouse/i), owl = find(/^barn owl/i), swallow = find(/^barn swallow/i);
  if (mouse && level !== 1 && statusOf(mouse, month) === 'active') {
    // A 16 s round: out of the hole, along the floor to a crumb, a nibble, and home.
    const cycle = 16 + chunk % 5, u = (t + chunk * 3.7) % cycle, hole = mouseHole(chunk), crumb = hole + (chunk % 3 === 0 ? 46 : -46) * (hole > 0 ? -1 : 1);
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    if (u >= 5 && u < 8) out.push({ species: mouse, x: lerp(hole, crumb, (u - 5) / 3), y: lerp(6, 34, (u - 5) / 3), dir: Math.sign(crumb - hole) || 1, state: 'roam', phase: u * 1.4 });
    else if (u >= 8 && u < 11) out.push({ species: mouse, x: crumb, y: 34, dir: Math.sign(crumb - hole) || 1, state: u % 1 < .5 ? 'feed' : 'rest', phase: 0 });
    else if (u >= 11 && u < 14) out.push({ species: mouse, x: lerp(crumb, hole, (u - 11) / 3), y: lerp(34, 6, (u - 11) / 3), dir: Math.sign(hole - crumb) || 1, state: 'roam', phase: u * 1.4 });
  }
  if (owl && level === 1 && chunk % 3 !== 1 && statusOf(owl, month) === 'active') {
    const x = (chunk % 2 ? 1 : -1) * (40 + (chunk * 7) % 60);
    out.push({ species: owl, x, y: -96, dir: chunk % 2 ? -1 : 1, state: night > .5 ? 'rest' : 'sleep', phase: 0 });
  }
  if (swallow && kind === 'barn' && level === 1 && statusOf(swallow, month) === 'active') {
    for (const side of [-1, 1]) {
      const x = side * (76 + (chunk * 5) % 30);
      out.push({ species: swallow, x, y: -112, dir: -side, state: night > .5 ? 'sleep' : 'rest', phase: 0, nest: 'w-HAB-063' });
    }
  }
  return out;
}

/** The swallows' nests under a building's eaves outside, and whether the birds are home. */
export function eaves(chunk: number, month: number) {
  const swallow = find(/^barn swallow/i);
  return { species: swallow, home: !!swallow && statusOf(swallow, month) === 'active', side: chunk % 2 ? -1 : 1 };
}
