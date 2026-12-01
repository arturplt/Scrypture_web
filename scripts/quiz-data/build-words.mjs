// Build the Mind Arcade English word list (build-time only).
//   node scripts/quiz-data/build-words.mjs <raw-dir> [full-file]   raw-dir/scowl/ holds full35.txt (the common words, questions are built from them) and the accepted-words list
//   (default full70.txt, about 96,000 usable words; full50.txt gave 50,000), all made with the SCOWL (ESDB) custom list tool:
//   http://app.aspell.net/create?max_size=<35|50|60|70>&spelling=US&max_variant=1&diacritic=strip&download=wordlist&encoding=utf-8&format=inline
// Writes public/quiz/words/words.txt (common words, a blank line, then the rest), words/LICENCE.txt, and adds a "scowl" entry to public/quiz/sources.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const raw = process.argv[2], FULL = process.argv[3] ?? 'full70.txt';
if (!raw) { console.error('usage: build-words.mjs <raw-dir>'); process.exit(1); }
const OUT = 'public/quiz';
mkdirSync(`${OUT}/words`, { recursive: true });

// A general-audience quiz: swear words, slurs and sexual terms are dropped (with their usual endings). Reviewed by hand; add to it freely.
const BLOCK = `ass asses asshole bastard bitch bollocks boob boobs bugger bullshit clit cock cocks crap cum cunt damn dick dildo dyke fag faggot fuck fucker fucking hell hooker horny jerk jizz kike knob lesbo molest nazi negro nigger nigga orgasm penis piss porn prick pussy queer rape raped rapist retard screw semen sex sexy shag shit slut smut spic tit tits turd twat vagina wank whore wog`.split(/\s+/);
const ENDINGS = ['', 's', 'es', 'ed', 'ing', 'er', 'ers', 'y', 'ies'];
const blocked = new Set(BLOCK.flatMap(w => ENDINGS.map(e => w + e)));

const read = f => readFileSync(`${raw}/scowl/${f}`, 'utf8').split('\n');
// The larger list (size 70) brings in many more vulgar words, slurs and their derivatives: these are dropped by word and by pattern (reviewed against the words the bigger list adds).
const EXTRA = new Set(`dago dagos dagoes darkie darkies kraut krauts mick micks yid yids wop wops tranny trannies sambo sambos golliwog golliwogs negroid homo homos spaz spazzes spazzed
  fuckhead fuckheads gobshite gobshites enshittify pissoir pissoirs pisspot pisspots bastardly bulldike bulldikes bulldyke bulldykes raper rapers cockup cockups twattle twattled twattles twattling`.split(/\s+/));
const blockedRe = /^(nigg|shit|whore|slut|twat|bitch|fuck|sodom)|(shit|shits|shite|shites|shitty)$/;
// ordinary words the patterns would catch that the earlier, smaller list already accepted (kept, so nothing that was accepted before is rejected now)
const KEEP = new Set('niggard niggards niggardly niggle niggled niggles niggling sodomy sodomite sodomites'.split(' '));
const isBlocked = l => !KEEP.has(l) && (blocked.has(l) || EXTRA.has(l) || blockedRe.test(l));
const good = l => /^[a-z]{3,10}$/.test(l) && !isBlocked(l);
const common = [...new Set(read('full35.txt').filter(good))].sort();
const full = [...new Set(read(FULL).filter(good))].sort();
const cset = new Set(common);
const all = [...new Set([...full, ...common])].sort();
const rest = all.filter(w => !cset.has(w));
writeFileSync(`${OUT}/words/words.txt`, `${common.join('\n')}\n\n${rest.join('\n')}\n`);

// the licence notice that must travel with the list: the header of the downloaded file, up to the separator line
const head = read(FULL); head.length = head.indexOf('---');
writeFileSync(`${OUT}/words/LICENCE.txt`, `${head.join('\n').trim()}\n`);

const sp = `${OUT}/sources.json`, sources = existsSync(sp) ? JSON.parse(readFileSync(sp, 'utf8')).filter(s => s.id !== 'scowl') : [];
sources.push({ id: 'scowl', publisher: 'Kevin Atkinson (SCOWL / ESDB)', file: `custom word lists, sizes 35 and ${FULL.replace(/\D/g, '')}`, url: 'https://wordlist.aspell.net', retrieved: new Date().toISOString().slice(0, 10), licence: 'ESDB licence (see words/LICENCE.txt)', attribution: 'English word list: the English Speller Database (SCOWL), Copyright 2000-2026 Kevin Atkinson, used under its licence; US spelling, lower-case words of 3 to 10 letters, offensive words removed.', sha256: createHash('sha256').update(readFileSync(`${raw}/scowl/full50.txt`)).digest('hex') });
writeFileSync(sp, JSON.stringify(sources, null, 1));

const buf = readFileSync(`${OUT}/words/words.txt`);
console.log(`common ${common.length}, other ${rest.length}, total ${all.length}`);
console.log(`words.txt ${(buf.length / 1000).toFixed(1)} KB, gzip ${(gzipSync(buf).length / 1000).toFixed(1)} KB`);
const bad = all.filter(isBlocked); if (bad.length) { console.log('PROBLEMS: blocked words present', bad); process.exit(2); }
console.log('ok');
