// How big an animal reads next to the others. Every wildlife sprite is drawn on a similar-sized sheet,
// so a squirrel would stand as tall as a boar: small ones are drawn smaller, and the big ones keep
// to a lane further back (higher up, drawn first) so the little ones pass in front of them.
const TINY = /mouse|vole|shrew|dormouse|brown rat|frog|toad|newt/i;
const SMALL = /squirrel|rabbit|hedgehog|stoat|weasel|mink|polecat|marten/i;
const BIG = /deer|boar/i;

export function bodyScale(name: string) {
  return TINY.test(name) ? .5 : SMALL.test(name) ? .75 : 1;
}
/** pixels further back a big animal walks; 0 for everyone else */
export function lane(name: string) {
  return /red deer|sika/i.test(name) ? 14 : BIG.test(name) ? 10 : 0;
}

/** How far back from the front edge an animal stands, in pixels: its own lane, a wander in depth as it walks, and the big animals' lane behind that. Never less than 0 and never more than the grass is deep. */
export function depth(name: string, slot: number, x: number) {
  let h = 2166136261 ^ slot;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  const own = (h >>> 0) % 17, wander = Math.round(4 * Math.sin(x / 38 + slot * 1.7));
  return Math.max(0, Math.min(32, own + wander + lane(name)));
}
