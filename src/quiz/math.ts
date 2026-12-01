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
const setQ = (prompt: string, valid: string[], explanation: string): Made | null => (valid.length >= 2 ? { prompt, answer: { kind: 'set', valid, closed: true }, explanation } : null);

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
  { id: 'math.addcarry', domain: 'math', make(r, d) {
    // a sum whose ones column carries (the thing column addition is about)
    const hi = d < 5 ? 999 : 9999;
    let a = 0, b = 0;
    for (let i = 0; i < 30; i++) { a = int(r, 100, hi); b = int(r, 100, hi); if ((a % 10) + (b % 10) >= 10) break; }
    return num(`${a} + ${b} = ?`, a + b, `${a} + ${b} = ${a + b}`);
  } },
  { id: 'math.mul2', domain: 'math', make(r, d) { const a = int(r, 11, 49 + d * 5), b = int(r, 3, 9); return num(`${a} x ${b} = ?`, a * b, `${a} x ${b} = ${Math.floor(a / 10) * 10} x ${b} + ${a % 10} x ${b} = ${a * b}`); } },
  { id: 'math.dec2bin', domain: 'math', make(r, d) { const bits = 3 + Math.floor(d / 2), n = int(r, 2 ** (bits - 1), 2 ** bits - 1), b = n.toString(2); return { prompt: `Write ${n} in binary.`, answer: { kind: 'set', valid: [b] }, explanation: `${n} in binary = ${b}` }; } },
  { id: 'math.fraccompare', domain: 'math', make(r, d) {
    const q1 = int(r, 2, 6 + d), q2 = int(r, 2, 6 + d), p1 = int(r, 1, q1 - 1), p2 = int(r, 1, q2 - 1);
    if (p1 * q2 === p2 * q1) return null;
    const options = [`${p1}/${q1}`, `${p2}/${q2}`], big = p1 * q2 > p2 * q1 ? 0 : 1;
    return { prompt: 'Which fraction is larger?', answer: { kind: 'choice', options, correct: big }, explanation: `${options[0]} = ${(p1 / q1).toFixed(2)} and ${options[1]} = ${(p2 / q2).toFixed(2)}, so ${options[big]} is larger.` };
  } },
  { id: 'math.fracadd', domain: 'math', make(r, d) {
    const q = int(r, 4, 8 + d), a = int(r, 1, q - 2), b = int(r, 1, q - 1 - a), s = a + b, g = gcd(s, q);
    return { prompt: `${a}/${q} + ${b}/${q} = ? Give it in simplest form.`, answer: { kind: 'set', valid: [`${s / g}/${q / g}`] }, explanation: `${a}/${q} + ${b}/${q} = ${s}/${q} = ${s / g}/${q / g}.` };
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


/** Number tiles: `k` distinct numbers in a range. */
const distinct = (r: Rng, k: number, lo: number, hi: number) => { const s = new Set<number>(); while (s.size < k && s.size < hi - lo + 1) s.add(int(r, lo, hi)); return [...s]; };
const sorted = <T,>(items: T[], key: (x: T) => number) => items.map((_, i) => i).sort((a, b) => key(items[a]) - key(items[b]));

export const MATH_MULTI: Template[] = [
  { id: 'math.multi.prime', domain: 'math', make(r, d) {
    const nums = distinct(r, 6 + (d > 5 ? 2 : 0), 2, 30 + d * 6), primes = nums.filter(isPrime);
    if (primes.length < 2 || primes.length > nums.length - 2) return null;
    const options = nums.map(String);
    return { prompt: 'Select all the prime numbers.', answer: { kind: 'multi', options, correct: nums.map((n, i) => (isPrime(n) ? i : -1)).filter(i => i >= 0) }, explanation: `Prime: ${primes.join(', ')}. The others have a divisor besides 1 and themselves.` };
  } },
  { id: 'math.multi.even', domain: 'math', make(r, d) {
    const nums = distinct(r, 6, 10, 40 + d * 20), ev = nums.filter(n => n % 4 === 0);
    if (ev.length < 1 || ev.length > 4) return null;
    return { prompt: 'Select all the numbers that are divisible by 4.', answer: { kind: 'multi', options: nums.map(String), correct: nums.map((n, i) => (n % 4 === 0 ? i : -1)).filter(i => i >= 0) }, explanation: `Divisible by 4: ${ev.join(', ')}.` };
  } },
  { id: 'math.order.values', domain: 'math', make(r, d) {
    // four sums and products with different values, to put in order
    const items: { text: string; v: number }[] = [];
    for (let tries = 0; tries < 40 && items.length < 4; tries++) {
      const a = int(r, 2, 6 + d * 2), b = int(r, 2, 6 + d), kind = int(r, 0, 2);
      const x = kind === 0 ? { text: `${a} x ${b}`, v: a * b } : kind === 1 ? { text: `${a * b} + ${a}`, v: a * b + a } : { text: `${a * b + b} - ${a}`, v: a * b + b - a };
      if (!items.some(i => i.v === x.v)) items.push(x);
    }
    if (items.length < 4) return null;
    const asc = r() < 0.5, order = sorted(items, i => (asc ? i.v : -i.v));
    return { prompt: `Tap these in order of value, ${asc ? 'smallest' : 'largest'} first.`, answer: { kind: 'order', items: items.map(i => i.text), correct: order }, explanation: order.map(i => `${items[i].text} = ${items[i].v}`).join(', ') + '.' };
  } },
  { id: 'math.match.roman', domain: 'math', make(r, d) {
    const nums = distinct(r, 4, 4, 30 + d * 40);
    const right = shuffle(r, nums.map(n => String(n)));
    return { prompt: 'Match each Roman numeral to its number.', answer: { kind: 'match', left: nums.map(toRoman), right, pairs: nums.map(n => right.indexOf(String(n))) }, explanation: nums.map(n => `${toRoman(n)} = ${n}`).join(', ') + '.' };
  } },
  { id: 'math.match.binary', domain: 'math', make(r, d) {
    if (d < 2) return null;
    const nums = distinct(r, 4, 3, 15 + d * 6), right = shuffle(r, nums.map(String));
    return { prompt: 'Match each binary number to its value in decimal.', answer: { kind: 'match', left: nums.map(n => n.toString(2)), right, pairs: nums.map(n => right.indexOf(String(n))) }, explanation: nums.map(n => `${n.toString(2)} = ${n}`).join(', ') + '.' };
  } },
];
export type { Question };
