import { MATH, MATH_MULTI } from '../math';
import type { Template } from '../types';
import type { Card, ColSum, Unit } from './curriculum';

/** The Math course: how to do sums by hand, in teaching order. Plain Basic Latin only (the pixel font has no more): "x" for times. Unit ids start with `ma-` (the Thinking course's achievements do not count them). */
type Raw = [name: string, def: string, ex: string, tip: string, col?: ColSum];
const PLAN: { id: string; title: string; intro: string; ids: string[]; cards: Raw[] }[] = [
  { id: 'ma-add', title: 'Adding in columns', ids: ['math.add', 'math.addcarry'],
    intro: 'Column addition is the way to add big numbers without a calculator: line the digits up, add one column at a time from the right, and pass any extra ten to the next column.',
    cards: [
      ['Line up the digits', 'Write the numbers one under the other so that ones sit under ones, tens under tens.', '47 + 85: write 47 over 85, so 7 is above 5 and 4 is above 8.', 'Start at the right, not the left.', { a: '47', b: '85', op: '+' }],
      ['Add the ones', 'Add the right-hand column first. Write down the last digit of the sum.', '7 + 5 = 12. Write 2 under the ones column.', 'A sum of 10 or more has two digits. Only the last one goes down.'],
      ['Carry the ten', 'The first digit of a two-digit column sum is carried to the next column.', '7 + 5 = 12: write 2, carry 1 above the tens column.', 'Write the small 1 where you will see it.', { a: '47', b: '85', op: '+', step: 1 }],
      ['Add the tens', 'Add the next column, and the carried digit with it.', '4 + 8 + 1 (carried) = 13. Write 13 in front of the 2: 132.', 'The carry is part of the sum. Do not leave it out.'],
      ['Three columns and more', 'Repeat the same step for each column: add, write the last digit, carry the rest.', '368 + 475: 8+5=13 (3, carry 1); 6+7+1=14 (4, carry 1); 3+4+1=8. Answer 843.', 'The last carry becomes the first digit of the answer.', { a: '368', b: '475', op: '+' }],
      ['Check by estimating', 'Round both numbers and add them. The answer should be near that.', '368 + 475 is near 400 + 500 = 900. So 843 is sensible.', 'If it is far from the estimate, look for a missed carry.'],
    ] },
  { id: 'ma-sub', title: 'Subtracting', ids: ['math.sub'],
    intro: 'Subtraction undoes addition. You can take away column by column, borrowing when a digit is too small, or you can count up from the small number to the big one.',
    cards: [
      ['Column by column', 'Line up the digits and subtract each column from the right.', '86 - 52: 6-2=4, then 8-5=3. Answer 34.', 'The top number is always the one you take from.', { a: '86', b: '52', op: '-' }],
      ['Borrowing', 'If the top digit is too small, borrow 10 from the next column to the left.', '73 - 48: 3 is less than 8, so make it 13 and cut the 7 to 6. 13-8=5, 6-4=2. Answer 25.', 'The column you borrow from becomes one smaller.', { a: '73', b: '48', op: '-', step: 1 }],
      ['Count up', 'Count from the small number up to the big one in easy jumps. Add the jumps.', '82 - 47: 47 to 50 is 3, 50 to 80 is 30, 80 to 82 is 2. 3+30+2 = 35.', 'This works well when the numbers are close.'],
      ['Check with addition', 'Add the answer to the small number. You should get the big number back.', '82 - 47 = 35, and 35 + 47 = 82. Right.', 'Subtraction and addition check each other.'],
    ] },
  { id: 'ma-mul', title: 'Times tables and bigger products', ids: ['math.mul', 'math.mul2'],
    intro: 'Multiplying is repeated adding. Learn the small products by heart, then break big numbers into tens and ones so every step is a small one.',
    cards: [
      ['Times as repeated adding', 'a x b means b copies of a added together.', '4 x 6 = 6 + 6 + 6 + 6 = 24.', 'Order does not matter: 4 x 6 = 6 x 4.'],
      ['Build a table from a neighbour', 'If you forget a product, build it from one you know.', '7 x 8: 7 x 7 = 49, then add one more 7. 49 + 7 = 56.', 'Or double: 7 x 4 = 28, doubled is 56.'],
      ['Split into tens and ones', 'Break the big number into tens and ones, multiply each part, then add.', '14 x 6 = 10 x 6 + 4 x 6 = 60 + 24 = 84.', 'Tens are easy: just add a zero.'],
      ['Times 9 and times 5', 'Times 9: do times 10 and take the number away. Times 5: halve, then times 10.', '9 x 7 = 70 - 7 = 63. And 5 x 8 = 4 x 10 = 40.', 'The digits of a multiple of 9 add up to 9.'],
      ['Check the last digit', 'The last digit of a product depends only on the last digits of the two numbers.', '27 x 6: 7 x 6 = 42, so the answer must end in 2. (It is 162.)', 'A fast way to catch slips.'],
    ] },
  { id: 'ma-percent', title: 'Percent shortcuts', ids: ['math.percent'],
    intro: 'Percent means "out of 100". You do not need a formula: a few easy percents, such as 10% and 50%, build all the others.',
    cards: [
      ['What percent means', 'x percent is x out of 100, or x/100.', '30% of 200 = 30/100 x 200 = 60.', 'The "of" in "percent of" means times.'],
      ['10 percent', 'To find 10%, divide by 10.', '10% of 240 = 24.', 'Move the decimal point one place to the left.'],
      ['50 and 25 percent', '50% is half. 25% is half of a half.', '50% of 80 = 40, and 25% of 80 = 20.', '25% is the same as a quarter.'],
      ['5 and 15 percent', '5% is half of 10%. 15% is 10% plus 5%.', '15% of 60: 10% is 6, 5% is 3, so 9.', 'Build the percent from easy pieces.'],
      ['Other percents', 'Find 10% (or 1%) first, then multiply it.', '30% of 70: 10% is 7, times 3 is 21.', 'A multiple of 10% is the easiest.'],
    ] },
  { id: 'ma-divis', title: 'Divisibility rules', ids: ['math.divisible', 'math.multi.even'],
    intro: 'Divisibility rules let you tell whether a number divides evenly without doing the division. They are quick checks on the digits.',
    cards: [
      ['Divisible by 2', 'A number is divisible by 2 when its last digit is 0, 2, 4, 6 or 8.', '348 ends in 8, so it is even.', 'This is what "even" means.'],
      ['Divisible by 5 and 10', 'By 5: ends in 0 or 5. By 10: ends in 0.', '145 ends in 5, so 5 divides it. 145 does not end in 0, so 10 does not.', 'Look only at the last digit.'],
      ['Divisible by 3 and 9', 'Add the digits. If the sum is divisible by 3 (or 9), so is the number.', '504: 5+0+4 = 9, so 3 and 9 both divide it.', 'Add again if the sum has two digits.'],
      ['Divisible by 4', 'Look at the last two digits. If 4 divides them, it divides the number.', '3,716: 16 is 4 x 4, so 4 divides 3,716.', 'Or halve twice.'],
      ['Divisible by 6', 'Divisible by both 2 and 3.', '132 is even, and 1+3+2 = 6, so 6 divides it.', 'Combine two rules for a bigger divisor.'],
      ['Divisible by both', 'A number that both a and b divide is a multiple of both. List multiples of the bigger one.', 'Divisible by 4 and 6: multiples of 6 are 6, 12, 18, 24. Of these, 12 and 24 work.', 'The first match is the smallest.'],
    ] },
  { id: 'ma-primes', title: 'Primes and squares', ids: ['math.prime', 'math.square', 'math.multi.prime', 'math.notprime'],
    intro: 'Primes are the building blocks of all whole numbers. Squares are what you get by multiplying a number by itself. Both turn up everywhere.',
    cards: [
      ['What a prime is', 'A prime has exactly two divisors: 1 and itself.', 'The first primes: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29.', '1 is not a prime, and 2 is the only even one.'],
      ['Test a number', 'Try dividing by 2, 3, 5, 7. If none fits, a small number is prime.', '51: 5+1 = 6, so 3 divides it: 51 = 3 x 17. Not a prime.', 'You only need to try primes up to its square root.'],
      ['Composite numbers', 'A number with a divisor other than 1 and itself is composite.', '91 = 7 x 13, so it is composite, though it looks prime.', '91 is a classic trap.'],
      ['Square numbers', 'A square is a number times itself.', '1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144.', 'The gaps between squares are the odd numbers 3, 5, 7, 9 ...'],
      ['Spot the square', 'Squares end only in 0, 1, 4, 5, 6 or 9.', '2,367 ends in 7, so it cannot be a square.', 'A quick way to rule out a number.'],
    ] },
  { id: 'ma-frac', title: 'Fractions', ids: ['math.simplify', 'math.fracadd', 'math.fraccompare'],
    intro: 'A fraction is a part of a whole: the bottom says how many equal parts, the top says how many you have. Learn to simplify, add and compare them.',
    cards: [
      ['Top and bottom', 'The bottom (denominator) counts equal parts. The top (numerator) says how many are taken.', '3/4 means 3 of 4 equal parts.', 'The bigger the bottom, the smaller each part.'],
      ['Simplify', 'Divide the top and the bottom by the same number. Repeat until only 1 divides both.', '12/18: divide by 6 to get 2/3.', 'Find the biggest common factor to do it in one step.'],
      ['Add with the same bottom', 'Add the tops. Keep the bottom.', '2/9 + 4/9 = 6/9 = 2/3.', 'Never add the bottoms.'],
      ['Compare fractions', 'Give both the same bottom, or cross-multiply: for a/b and c/d, compare a x d with c x b.', '2/3 and 3/5: 2 x 5 = 10 and 3 x 3 = 9, so 2/3 is larger.', 'The bigger cross product belongs to the bigger fraction on its side.'],
      ['Fraction of a number', 'Divide by the bottom, then multiply by the top.', '3/4 of 20: 20 / 4 = 5, times 3 is 15.', 'Do the division first, it keeps the numbers small.'],
    ] },
  { id: 'ma-roman', title: 'Roman numerals', ids: ['math.roman', 'math.match.roman'],
    intro: 'The Romans wrote numbers with seven letters. You read a numeral by adding the values, except where a small letter stands in front of a bigger one.',
    cards: [
      ['The seven symbols', 'I=1, V=5, X=10, L=50, C=100, D=500, M=1000.', 'XVI = 10 + 5 + 1 = 16.', 'Remember: I Value Xylophones Like Cold Dark Milk.'],
      ['Read left to right and add', 'Symbols that get smaller (or stay equal) are added.', 'LXXIII = 50 + 10 + 10 + 1 + 1 + 1 = 73.', 'A symbol repeats at most three times in a row.'],
      ['Subtract in front', 'A smaller symbol before a bigger one is taken away from it.', 'IX = 10 - 1 = 9. XC = 100 - 10 = 90. CD = 500 - 100 = 400.', 'Only I, X and C go in front, and only before the next two bigger ones.'],
      ['Mix it', 'Work through the numeral group by group.', 'MCMXC = 1000 + (1000 - 100) + (100 - 10) = 1990.', 'Spot each pair like CM, XC, IV first.'],
      ['Write a number', 'Write the thousands, hundreds, tens and ones in turn.', '47 = 40 + 7 = XL + VII = XLVII.', 'Do the biggest part first.'],
    ] },
  { id: 'ma-binary', title: 'Binary numbers', ids: ['math.binary', 'math.match.binary', 'math.dec2bin'],
    intro: 'Computers count with only 0 and 1. Binary is just like decimal, except that each place is worth double the one on its right instead of ten times.',
    cards: [
      ['The places', 'From the right, binary places are worth 1, 2, 4, 8, 16, 32 ...', 'Each is double the last: 1, 2, 4, 8, 16, 32, 64.', 'Memorise this ladder.'],
      ['Read a binary number', 'Add the place values wherever there is a 1. Ignore the 0s.', '1101 = 8 + 4 + 1 = 13.', 'Write the place values over the digits first.'],
      ['Write a number in binary', 'Take the biggest place that fits, put a 1 there, subtract, and repeat.', '22: 16 fits (22-16=6), 8 does not, 4 fits (6-4=2), 2 fits. So 10110.', 'Places you skip are 0.'],
      ['Count in binary', 'Counting is adding 1, and 1 + 1 = 10 (carry), just like 9 + 1 in decimal.', '0, 1, 10, 11, 100, 101, 110, 111.', 'Even numbers end in 0, odd ones in 1.'],
      ['Powers of two', 'A 1 followed by n zeros is 2 to the power n.', '1000 in binary = 8. 100000 = 32.', 'The number of zeros is the number of doublings.'],
    ] },
  { id: 'ma-patterns', title: 'Patterns and estimating', ids: ['math.fibonacci', 'math.higherlower', 'math.time', 'math.order.values'],
    intro: 'Good arithmetic is also about seeing patterns and judging size. Round to see roughly how big an answer is, and look for the rule behind a sequence.',
    cards: [
      ['Fibonacci rule', 'Each term is the sum of the two terms before it.', '1, 1, 2, 3, 5, 8, 13: 5 + 8 = 13.', 'To continue a sequence, test whether the rule is adding or multiplying.'],
      ['Round to estimate', 'Round the numbers to tens or hundreds, then calculate.', '48 x 9 is near 50 x 9 = 450. The exact answer, 432, is close.', 'Round one up and one down to even out.'],
      ['Higher or lower', 'Work out the product, then compare. For a close call, split it.', '7 x 8 = 7 x 10 - 7 x 2 = 70 - 14 = 56.', 'Do not guess when it is close.'],
      ['Units of time', '1 hour = 60 minutes = 3,600 seconds. 1 day = 24 hours = 1,440 minutes.', '3 hours in minutes: 3 x 60 = 180.', 'Convert one step at a time.'],
      ['Put values in order', 'Work out every value first and write them in a list. Then sort.', '3 x 5 = 15, 12 + 4 = 16, 20 - 3 = 17. Smallest first: 15, 16, 17.', 'Never sort by the look of the expression.'],
    ] },
];

const LESSON_SIZE = 5;
const tmpl = (id: string): Template => { const t = [...MATH, ...MATH_MULTI].find(x => x.id === id); if (!t) throw new Error(`no math template ${id}`); return t; };

export const MATH_UNITS: Unit[] = PLAN.map(p => {
  const cards: Card[] = p.cards.map(([name, def, ex, tip, col]) => ({ name, def, ex, tip, col, unit: p.id, topic: 'arith' as const }));
  const n = Math.max(1, Math.ceil(cards.length / LESSON_SIZE)), lessons: Card[][] = [];
  for (let i = 0; i < n; i++) lessons.push(cards.slice(Math.floor((i * cards.length) / n), Math.floor(((i + 1) * cards.length) / n)));
  return { id: p.id, topic: 'arith' as const, course: 'math' as const, title: p.title, intro: p.intro, cards, lessons, templates: p.ids.map(tmpl) };
});
