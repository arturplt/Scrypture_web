/**
 * Which entries of the reading material (Wikipedia lists kept outside the app) are not in the Thinking library yet.
 *   npx vite-node scripts/quiz-coverage.mts [folder with the txt files]   (default ~/Documents/fallacies)
 * A source entry counts as covered when its name, or a name in its "also known as", matches a library name or alias.
 * Myths have no names in the source (they are sentences), so they are counted per section instead.
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BIASES } from '../src/quiz/lore/biases';
import { DISSONANCE } from '../src/quiz/lore/dissonance';
import { DISTORTIONS } from '../src/quiz/lore/distortions';
import { MATH_FALLACIES } from '../src/quiz/lore/mathfallacies';
import { MYTHS } from '../src/quiz/lore/myths';
import { PARADOXES } from '../src/quiz/lore/paradoxes';
import { PERSUASION } from '../src/quiz/lore/persuasion';
import { FALLACIES } from '../src/quiz/fallacies';

const dir = process.argv[2] ?? join(homedir(), 'Documents', 'fallacies');
const read = (f: string) => readFileSync(join(dir, f), 'utf8').split('\n');
/** letters and digits only, lower case, accents gone, without a leading "the" */
const canon = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^the/, '');
const strip = (s: string) => canon(s).replace(/(paradox|fallacy|effect|bias|problem|principle|theory)$/, '').replace(/^(fallacyof|paradoxof|biasof)/, '');
const keys = (names: string[]) => new Set(names.flatMap(n => [canon(n), strip(n)]));
const covered = (have: Set<string>, names: string[]) => names.some(n => have.has(canon(n)) || have.has(strip(n)));

interface Src { file: string; label: string; have: string[]; names: (l: string) => string[] | null }
const bullet = (l: string) => (/^\s{4,}\S/.test(l) && !/^\s*(Article|Talk|Read|Edit|View history|Small|Standard|Large|Wide|Automatic|Light|Dark)$/.test(l) ? l.trim() : null);
const splitAka = (head: string): string[] => {
  const m = head.match(/^(.*?)\s*\((.*)\)\s*$/), base = m ? m[1] : head;
  return [...base.split(/ or | also known as /i).map(x => x.trim()), ...(m ? m[2].replace(/^(also known as|aka|also)\s*/i, '').split(/,|;| or /).map(x => x.trim()) : [])].filter(Boolean);
};
const ALL = () => [...FALLACIES, ...BIASES, ...DISSONANCE, ...DISTORTIONS, ...PARADOXES, ...MATH_FALLACIES, ...PERSUASION].flatMap(e => [e.name, ...(e.alt ?? [])]);
const SRC: Src[] = [
  { file: 'fallacies.txt', label: 'fallacies', have: ALL(), names: l => { const b = bullet(l); if (!b) return null; const [h] = b.split(/ – | - /); return h && h.length < 90 ? splitAka(h.replace(/\[\d+\]/g, '')) : null; } },
  { file: 'public relations.txt', label: 'persuasion (PR outline)', have: ALL(), names: l => { const b = bullet(l); if (!b) return null; const [h] = b.split(/: /); return h.length < 60 ? splitAka(h.replace(/\[.*\]/g, '')) : null; } },
  { file: 'cognitive biases.txt', label: 'biases', have: ALL(), names: l => { const b = bullet(l); if (!b) return null; const h = b.replace(/^The /, '').split(/,\s|:\s| is | occurs | are | happens /)[0]; return h && h.length < 70 && !/^(See|cf)/.test(h) ? splitAka(h) : null; } },
  { file: 'paradoxes.txt', label: 'paradoxes', have: ALL(), names: l => { const b = bullet(l); if (!b) return null; const m = b.match(/^([^:]{3,70}):/); return m ? splitAka(m[1].replace(/\[\d+\]/g, '')) : null; } },
];

let missingAll = 0;
for (const s of SRC) {
  const have = keys(s.have), seen = new Set<string>(), miss: string[] = [];
  let total = 0;
  for (const l of read(s.file)) {
    const ns = s.names(l);
    if (!ns || !ns[0]) continue;
    const k = canon(ns[0]);
    if (!k || seen.has(k)) continue;
    seen.add(k); total++;
    if (!covered(have, ns)) miss.push(ns[0]);
  }
  missingAll += miss.length;
  console.log(`\n## ${s.label}: ${total - miss.length} of ${total} covered, ${miss.length} missing`);
  if (miss.length) console.log(miss.map(m => `  - ${m}`).join('\n'));
}

// myths: bullets per section of the misconceptions file against the myths written per unit
const lines = read('misconceptions.txt');
let section = '', counts: Record<string, number> = {};
for (const l of lines) {
  if (/^[A-Z][A-Za-z ,&'/-]{2,50}$/.test(l)) section = l.trim();
  else if (/^ {4}\S/.test(l) && section && !/^ {4}(?:[A-Z][a-z]+ [a-z]+ (?:of|in|by))/.test(l) && l.length > 60) counts[section] = (counts[section] ?? 0) + 1;
}
console.log(`\n## myths: ${MYTHS.length} written; sentences in the source by section:`);
console.log(Object.entries(counts).filter(([, n]) => n >= 3).map(([k, n]) => `  ${k}: ${n}`).join('\n'));
console.log(`\ntotal missing by name: ${missingAll}`);
void DISTORTIONS;
