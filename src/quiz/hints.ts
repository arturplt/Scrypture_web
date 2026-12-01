import type { Question } from './types';

/** Method hints for the [i] button: how to go about a question, never the answer. They are free (nothing in the score depends on them). Plain Basic Latin, since the pixel font has no more. */
const BY_TEMPLATE: Record<string, string> = {
  'math.add': 'Line the numbers up in columns. Add the ones first, write the last digit and carry the 1 to the tens. Then do the tens, then the hundreds.',
  'math.addcarry': 'Line the numbers up in columns. Add the ones first: if the sum is 10 or more, write the last digit and carry 1 to the next column. Do not forget the carry.',
  'math.sub': 'Go column by column from the right. If the top digit is too small, borrow 10 from the next column. Or count up from the small number to the big one.',
  'math.mul': 'Use your tables. Or split one number: 6 x 7 = 6 x 5 + 6 x 2 = 30 + 12.',
  'math.mul2': 'Split the big number into tens and ones: 14 x 6 = 10 x 6 + 4 x 6. Do each part, then add them.',
  'math.percent': '10% is a tenth (divide by 10). 50% is half, 25% is half of a half, 5% is half of 10%. Build the other percents from these.',
  'math.prime': 'A prime has only two divisors: 1 and itself. Try 2, 3, 5 and 7: if one divides the number, it is not prime. 1 is not a prime.',
  'math.multi.prime': 'A prime has only two divisors: 1 and itself. Try 2, 3, 5 and 7 on each number. 1 is not a prime.',
  'math.notprime': 'Look for the one that something divides: try 2, 3, 5 and 7. A number with a divisor besides 1 and itself is not prime.',
  'math.square': 'A square is a number times itself: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144. See which of them fall in the range.',
  'math.divisible': 'It must be a multiple of both. List the multiples of the bigger number and test each against the other.',
  'math.multi.even': 'Look at the last two digits: if 4 divides them, it divides the whole number. Or halve the number twice.',
  'math.fibonacci': 'Each term is the sum of the two terms before it. Add the last two numbers shown.',
  'math.roman': 'I=1 V=5 X=10 L=50 C=100 D=500 M=1000. Read left to right and add. A smaller symbol before a bigger one is taken away: IX = 10 - 1.',
  'math.match.roman': 'I=1 V=5 X=10 L=50 C=100 D=500 M=1000. Add as you read. A smaller symbol before a bigger one is taken away: IX = 10 - 1.',
  'math.binary': 'The places from the right are 1, 2, 4, 8, 16, 32. Add the places that hold a 1 and skip the 0s. Example: 10110 = 16 + 4 + 2 = 22.',
  'math.match.binary': 'The places from the right are 1, 2, 4, 8, 16, 32. Add the places that hold a 1 and skip the 0s. Example: 10110 = 16 + 4 + 2 = 22.',
  'math.dec2bin': 'Find the biggest of 1, 2, 4, 8, 16, 32 that fits, write a 1 for it and subtract. Repeat with what is left. The places you skip are 0.',
  'math.time': '1 hour = 60 minutes = 3600 seconds. 1 day = 24 hours = 1440 minutes. Go one step at a time.',
  'math.higherlower': 'Work out the product first, then compare. For a close one, split it: 7 x 8 = 7 x 10 - 7 x 2.',
  'math.simplify': 'Find a number that divides both the top and the bottom, and divide both by it. Repeat until only 1 divides both.',
  'math.fraccompare': 'Give both fractions the same bottom, or compare a x d with c x b for a/b and c/d. Or turn each into a decimal.',
  'math.fracadd': 'With the same bottom, add the tops and keep the bottom. Then divide top and bottom by a common factor.',
  'math.order.values': 'Work out every value first and write them down. Then put them in order.',
};

const BY_PREFIX: [string, string][] = [
  ['word.', 'Say it slowly, letter by letter, and check each letter against what the question asks.'],
  ['fal.', 'Ask: do the reasons really support the conclusion? Look for the trick that makes it only sound convincing.'],
  ['lore.', 'Think about what the idea means in everyday life. Rule out the options that sound like something else.'],
  ['geo.', 'Picture the map: the region, the neighbours, the sea. Narrow it down from there.'],
  ['sci.', 'Think of the pattern: order, size or family. Rule out what you know is wrong.'],
];

const BY_KIND: Partial<Record<Question['answer']['kind'], string>> = {
  choice: 'Rule out the options you are sure are wrong first. Then think about the rest.',
  order: 'Work out each value on its own first, then compare them two at a time.',
  match: 'Start with the pair you are surest of. Each one you settle makes the rest easier.',
  multi: 'Check the options one by one. There is more than one right one, but not all of them.',
  number: 'Break it into smaller steps and do them one at a time.',
};

/** The hint for a question, or null when there is nothing useful to say. */
export function hintFor(q: Question): string | null {
  const own = BY_TEMPLATE[q.templateId];
  if (own) return own;
  for (const [p, h] of BY_PREFIX) if (q.templateId.startsWith(p)) return h;
  return BY_KIND[q.answer.kind] ?? null;
}
