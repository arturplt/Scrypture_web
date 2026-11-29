import { int, pick, shuffle } from './rng';
import type { Question, Rng, Template } from './types';

export const isPrime = (n: number) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n: number): string { let s = ''; for (const [v, g] of ROMAN) while (n >= v) { s += g; n -= v; } return s; }

type Made = NonNullable<ReturnType<Template['make']>>;
const num = (prompt: string, value: number, explanation: string): Made => ({ prompt, answer: { kind: 'number', value, tol: 0 }, explanation });
/** A multiple choice with four distinct numbers around the right one (never the right one twice). */
function numChoice(r: Rng, prompt: string, value: number, explanation: string, near: number[]): Made | null {
  const wrong = [...new Set(near.filter(x => x !== value && Number.isFinite(x) && x >= 0))];
  if (wrong.length < 3) return null;
  const options = shuffle(r, [value, ...shuffle(r, wrong).slice(0, 3)]).map(String);
  return { prompt, answer: { kind: 'choice', options, correct: options.indexOf(String(value)) }, explanation };
}
const setQ = (prompt: string, valid: string[], explanation: string): Made | null => (valid.length >= 2 ? { prompt, answer: { kind: 'set', valid }, explanation } : null);

export const MATH: Template[] = [
  { id: 'math.add', domain: 'math', make(r, d) { const m = 10 + d * 40, a = int(r, 5, m), b = int(r, 5, m); return num(`${a} + ${b} = ?`, a + b, `${a} + ${b} = ${a + b}`); } },
  { id: 'math.sub', domain: 'math', make(r, d) { const m = 20 + d * 40, a = int(r, 10, m), b = int(r, 5, a - 1); return num(`${a} - ${b} = ?`, a - b, `${a} - ${b} = ${a - b}`); } },
  { id: 'math.mul', domain: 'math', make(r, d) { const m = 5 + d * 2, a = int(r, 2, m), b = int(r, 2, m); return num(`${a} x ${b} = ?`, a * b, `${a} x ${b} = ${a * b}`); } },
  { id: 'math.percent', domain: 'math', make(r, d) {
    // n a multiple of 20 and p a multiple of 5 keep the answer a whole number
    const p = pick(r, d < 3 ? [10, 50, 25] : [5, 10, 15, 20, 25, 30, 40, 50, 75]), n = 20 * int(r, 1, 3 + d * 2), v = (p * n) / 100;
    return num(`What is ${p}% of ${n}?`, v, `${p}% of ${n} = ${p}/100 x ${n} = ${v}`);
  } },
  { id: 'math.prime', domain: 'math', make(r, d) {
    const lo = int(r, 2, 20 + d * 10), hi = lo + 20 + d * 5, valid: string[] = [];
    for (let n = lo; n <= hi; n++) if (isPrime(n)) valid.push(String(n));
    return setQ(`Name a prime number from ${lo} to ${hi}.`, valid, `Primes from ${lo} to ${hi}: ${valid.join(', ')}.`);
  } },
  { id: 'math.square', domain: 'math', make(r, d) {
    const lo = int(r, 1, 10 + d * 8), hi = lo + 30 + d * 10, valid: string[] = [];
    for (let k = 1; k * k <= hi; k++) if (k * k >= lo) valid.push(String(k * k));
    return setQ(`Name a perfect square from ${lo} to ${hi}.`, valid, `Perfect squares from ${lo} to ${hi}: ${valid.join(', ')}.`);
  } },
  { id: 'math.divisible', domain: 'math', make(r, d) {
    const a = pick(r, [2, 3, 4, 5, 6]), b = pick(r, [3, 5, 7, 9, 11].filter(x => x !== a && gcd(a, x) === 1 || x === a + 1)), top = 60 + d * 10, valid: string[] = [];
    if (a === b) return null;
    for (let n = 1; n <= top; n++) if (n % a === 0 && n % b === 0) valid.push(String(n));
    return setQ(`Name a number from 1 to ${top} that is divisible by both ${a} and ${b}.`, valid, `Divisible by both ${a} and ${b}: ${valid.join(', ')}.`);
  } },
  { id: 'math.fibonacci', domain: 'math', make(r, d) {
    const f = [1, 1]; for (let i = 2; i < 30; i++) f.push(f[i - 1] + f[i - 2]);
    const i = int(r, 4, 7 + d * 2), shown = f.slice(i - 4, i), v = f[i];
    return numChoice(r, `The Fibonacci sequence: ${shown.join(', ')}, ... What comes next?`, v, `Each term is the sum of the two before it: ${f[i - 2]} + ${f[i - 1]} = ${v}.`, [v + 1, v - 1, v + 2, f[i - 1] * 2, v + f[i - 3], f[i - 1] + 1]);
  } },
  { id: 'math.roman', domain: 'math', make(r, d) { const n = int(r, 4, 20 + d * 60); return num(`Roman numeral ${toRoman(n)} is what number?`, n, `${toRoman(n)} = ${n}`); } },
  { id: 'math.binary', domain: 'math', make(r, d) { const bits = 3 + Math.floor(d / 2), n = int(r, 2 ** (bits - 1), 2 ** bits - 1); return num(`Binary ${n.toString(2)} is what number in decimal?`, n, `${n.toString(2)} in binary = ${n}`); } },
  { id: 'math.time', domain: 'math', make(r, d) {
    if (r() < 0.5) { const h = int(r, 2, 3 + d); return num(`How many seconds are in ${h} hours?`, h * 3600, `${h} x 60 x 60 = ${h * 3600}`); }
    const days = int(r, 2, 3 + d); return num(`How many minutes are in ${days} days?`, days * 1440, `${days} x 24 x 60 = ${days * 1440}`);
  } },
  { id: 'math.notprime', domain: 'math', make(r, d) {
    const top = 20 + d * 10, primes: number[] = [], comps: number[] = [];
    for (let n = 2; n <= top; n++) (isPrime(n) ? primes : comps).push(n);
    const odd = pick(r, comps.filter(n => n % 2 === 1 || d < 3)), others = shuffle(r, primes).slice(0, 4);
    const options = shuffle(r, [odd, ...others]).map(String);
    return { prompt: 'Which of these is NOT a prime number?', answer: { kind: 'choice', options, correct: options.indexOf(String(odd)) }, explanation: `${odd} = ${(() => { for (let i = 2; i * i <= odd; i++) if (odd % i === 0) return `${i} x ${odd / i}`; return ''; })()}, so it is not prime.` };
  } },
  { id: 'math.higherlower', domain: 'math', make(r, d) {
    const a = int(r, 3, 6 + d * 2), b = int(r, 3, 6 + d * 2), p = a * b, n = Math.max(1, p + pick(r, [-1, 1]) * int(r, 1, 3 + d)), up = p > n;
    if (n === p) return null;
    return { prompt: `Is ${a} x ${b} higher or lower than ${n}?`, answer: { kind: 'choice', options: ['Higher', 'Lower'], correct: up ? 0 : 1 }, explanation: `${a} x ${b} = ${p}, which is ${up ? 'higher' : 'lower'} than ${n}.` };
  } },
  { id: 'math.simplify', domain: 'math', make(r, d) {
    const q = int(r, 2, 6 + d), p = int(r, 1, q - 1), k = int(r, 2, 3 + Math.floor(d / 2));
    if (gcd(p, q) !== 1) return null;
    return { prompt: `Simplify the fraction ${p * k}/${q * k}.`, answer: { kind: 'set', valid: [`${p}/${q}`] }, explanation: `Divide both parts by ${k}: ${p * k}/${q * k} = ${p}/${q}.` };
  } },
];

export type { Question };
