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
