import { canon } from './check';
import { pick, shuffle } from './rng';
import type { Answer, Rng, Template } from './types';

/** [atomic number, symbol, name]: the elements a school course meets (1-36), and a few famous later ones. */
export const ELEMENTS: [number, string, string][] = [
  [1, 'H', 'Hydrogen'], [2, 'He', 'Helium'], [3, 'Li', 'Lithium'], [4, 'Be', 'Beryllium'], [5, 'B', 'Boron'], [6, 'C', 'Carbon'], [7, 'N', 'Nitrogen'], [8, 'O', 'Oxygen'], [9, 'F', 'Fluorine'], [10, 'Ne', 'Neon'],
  [11, 'Na', 'Sodium'], [12, 'Mg', 'Magnesium'], [13, 'Al', 'Aluminium'], [14, 'Si', 'Silicon'], [15, 'P', 'Phosphorus'], [16, 'S', 'Sulfur'], [17, 'Cl', 'Chlorine'], [18, 'Ar', 'Argon'], [19, 'K', 'Potassium'], [20, 'Ca', 'Calcium'],
  [21, 'Sc', 'Scandium'], [22, 'Ti', 'Titanium'], [23, 'V', 'Vanadium'], [24, 'Cr', 'Chromium'], [25, 'Mn', 'Manganese'], [26, 'Fe', 'Iron'], [27, 'Co', 'Cobalt'], [28, 'Ni', 'Nickel'], [29, 'Cu', 'Copper'], [30, 'Zn', 'Zinc'],
  [31, 'Ga', 'Gallium'], [32, 'Ge', 'Germanium'], [33, 'As', 'Arsenic'], [34, 'Se', 'Selenium'], [35, 'Br', 'Bromine'], [36, 'Kr', 'Krypton'],
  [47, 'Ag', 'Silver'], [50, 'Sn', 'Tin'], [53, 'I', 'Iodine'], [54, 'Xe', 'Xenon'], [74, 'W', 'Tungsten'], [78, 'Pt', 'Platinum'], [79, 'Au', 'Gold'], [80, 'Hg', 'Mercury'], [82, 'Pb', 'Lead'], [86, 'Rn', 'Radon'], [92, 'U', 'Uranium'],
];
const ALT_NAME: Record<string, string[]> = { Aluminium: ['Aluminum'], Sulfur: ['Sulphur'] };
export const PLANETS = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
/** [what is measured, SI unit, other spellings] */
export const UNITS: [string, string, string[]][] = [
  ['length', 'Metre', ['meter']], ['mass', 'Kilogram', ['kg']], ['time', 'Second', []], ['electric current', 'Ampere', ['amp', 'amps', 'amperes']], ['temperature', 'Kelvin', []],
  ['amount of substance', 'Mole', []], ['luminous intensity', 'Candela', []], ['force', 'Newton', []], ['energy', 'Joule', []], ['power', 'Watt', []],
  ['pressure', 'Pascal', []], ['frequency', 'Hertz', []], ['electric potential (voltage)', 'Volt', []], ['electrical resistance', 'Ohm', []],
];
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

const text = (name: string, alts: string[] = []): Extract<Answer, { kind: 'set' }> => {
  const v = canon(name), alias: Record<string, string> = {};
  for (const a of alts) alias[canon(a)] = v;
  return { kind: 'set', valid: [v], alias, show: { [v]: name } };
};
const choice = (r: Rng, right: string, wrong: string[]): Answer | null => {
  const w = [...new Set(wrong.filter(x => x !== right))];
  if (w.length < 3) return null;
  const opts = shuffle(r, [right, ...shuffle(r, w).slice(0, 3)]);
  return { kind: 'choice', options: opts, correct: opts.indexOf(right) };
};
const T = (id: string, make: Template['make']): Template => ({ id: `sci.${id}`, domain: 'science', make });
/** Lower atomic numbers are better known: the pool grows with difficulty. */
const known = (d: number) => ELEMENTS.filter(e => e[0] <= 10 + d * 4 || (d >= 6 && e[0] > 36));

export const SCIENCE_TABLES: Template[] = [
  T('element.symbol', (r, d) => {
    const [z, sym, name] = pick(r, known(d));
    if (d >= 4) return { prompt: `What is the chemical symbol for ${name.toLowerCase()}?`, answer: text(sym), explanation: `${name} has the symbol ${sym} and atomic number ${z}.` };
    const a = choice(r, sym, ELEMENTS.map(e => e[1]));
    return a && { prompt: `What is the chemical symbol for ${name.toLowerCase()}?`, answer: a, explanation: `${name} has the symbol ${sym} and atomic number ${z}.` };
  }),
  T('element.name', (r, d) => {
    const [z, sym, name] = pick(r, known(d));
    if (d >= 5) return { prompt: `Which element has the symbol ${sym}?`, answer: text(name, ALT_NAME[name]), explanation: `${sym} is ${name} (atomic number ${z}).` };
    const a = choice(r, name, shuffle(r, ELEMENTS.map(e => e[2])).slice(0, 8));
    return a && { prompt: `Which element has the symbol ${sym}?`, answer: a, explanation: `${sym} is ${name} (atomic number ${z}).` };
  }),
  T('element.number', (r, d) => {
    const pool = ELEMENTS.filter(e => e[0] <= 18 + d * 2), [z, , name] = pick(r, pool);
    return { prompt: `Which element has atomic number ${z}?`, answer: text(name, ALT_NAME[name]), explanation: `Atomic number ${z} is ${name}.` };
  }),
  T('planet.order', (r, d) => {
    const i = pick(r, [0, 1, 2, 3, 4, 5, 6, 7]);
    if (d >= 3) return { prompt: `Which planet is ${ord(i + 1)} from the Sun?`, answer: text(PLANETS[i]), explanation: `In order from the Sun: ${PLANETS.join(', ')}.` };
    const a = choice(r, PLANETS[i], PLANETS);
    return a && { prompt: `Which planet is ${ord(i + 1)} from the Sun?`, answer: a, explanation: `In order from the Sun: ${PLANETS.join(', ')}.` };
  }),
  T('unit', (r, d) => {
    const pool = UNITS.slice(0, Math.min(UNITS.length, 7 + d * 2)), [what, unit, alts] = pick(r, pool);
    if (d >= 5) return { prompt: `What is the SI unit of ${what}?`, answer: text(unit, alts), explanation: `The SI unit of ${what} is the ${unit.toLowerCase()}.` };
    const a = choice(r, unit, UNITS.map(u => u[1]));
    return a && { prompt: `What is the SI unit of ${what}?`, answer: a, explanation: `The SI unit of ${what} is the ${unit.toLowerCase()}.` };
  }),
];
