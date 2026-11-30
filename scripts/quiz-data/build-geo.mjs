// Build the Mind Arcade geography pack (build-time only; nothing here ships in the app bundle).
//   node scripts/quiz-data/build-geo.mjs <raw-dir>      raw-dir holds geonames/countryInfo.txt and flags/package/ (flag-icons 7.2.3)
// Writes public/quiz/geo/{countries.json,flags.json}, public/quiz/sources.json and prints a validation + byte report.
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import sharp from 'sharp';   // dev dependency already in the repo; used only to flatten the flags that carry full coats of arms

const raw = process.argv[2];
if (!raw) { console.error('usage: build-geo.mjs <raw-dir>'); process.exit(1); }
const OUT = 'public/quiz';
mkdirSync(`${OUT}/geo`, { recursive: true });

// ---- policy: 193 UN member states + the two observer states
const UN = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW'.split(' ');
const INCLUDED = [...UN, 'VA', 'PS'];
// the 44 sovereign states with no sea coast (the Caspian counts as a lake, the usual convention)
const LANDLOCKED = new Set('AF AD AM AT AZ BY BT BO BW BF BI CF TD CZ SZ ET HU KZ KG LA LS LI LU MW ML MD MN NP NE MK PY RW SM RS SK SS CH TJ TM UG UZ VA ZM ZW'.split(' '));
// capitals that are shared, disputed or have no single answer: never asked
const CAPITAL_AMBIGUOUS = new Set(['BO', 'ZA', 'NL', 'IL', 'PS', 'CI', 'MY', 'LK', 'SZ', 'NR', 'BJ', 'TV']);
// well-known other names (matched after lower-casing and dropping accents and punctuation)
const ALIASES = { US: ['USA', 'United States of America', 'America'], GB: ['UK', 'Britain', 'Great Britain'], CZ: ['Czechia'], CD: ['DR Congo', 'DRC', 'Congo-Kinshasa'], CG: ['Congo-Brazzaville', 'Republic of the Congo'], CI: ['Cote d Ivoire'], MM: ['Burma'], SZ: ['Swaziland'], MK: ['Macedonia'], TL: ['East Timor', 'Timor Leste'], CV: ['Cabo Verde'], VA: ['Vatican', 'Holy See', 'Vatican City State'], KR: ['Korea', 'ROK'], KP: ['DPRK'], AE: ['UAE'], FM: ['Micronesia'], RU: ['Russian Federation'], BA: ['Bosnia', 'Bosnia-Herzegovina'], BS: ['The Bahamas'], GM: ['The Gambia'], NL: ['Holland', 'The Netherlands'], PS: ['State of Palestine', 'Palestinian Territory'], ST: ['Sao Tome'], KN: ['St Kitts and Nevis', 'Saint Kitts'], LC: ['St Lucia'], VC: ['St Vincent', 'Saint Vincent'], TR: ['Turkiye'] };
const NAME_FIX = { 'Timor Leste': 'Timor-Leste', 'The Netherlands': 'Netherlands', 'Vatican': 'Vatican City', 'Palestinian Territory': 'Palestine' };
// borders that are only an exclave or a military base (Ceuta and Melilla, Guantanamo Bay): not a border of the state as a whole
const BORDER_EXCLUDE = [['ES', 'MA'], ['US', 'CU']];
// spans two continents, or sits on the line: never asked which continent it is in
const CONT_AMBIGUOUS = new Set(['RU', 'TR', 'KZ', 'EG', 'GE', 'AZ', 'AM', 'CY']);

// ---- GeoNames countryInfo.txt
const rows = readFileSync(`${raw}/geonames/countryInfo.txt`, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t'));
const by = Object.fromEntries(rows.map(r => [r[0], { id: r[0], name: r[4], capital: r[5], area: +r[6], pop: +r[7], cont: r[8], cur: r[10], curName: r[11], nb: r[17] ? r[17].split(',') : [] }]));
const problems = [], notes = [];
const inc = new Set(INCLUDED);
if (UN.length !== 193) problems.push(`UN list has ${UN.length} codes, expected 193`);
if (new Set(INCLUDED).size !== INCLUDED.length) problems.push('duplicate codes in the inclusion list');
for (const c of [...INCLUDED, ...LANDLOCKED]) if (!by[c]) problems.push(`code ${c} is not in countryInfo.txt`);
for (const c of LANDLOCKED) if (!inc.has(c)) problems.push(`landlocked code ${c} not included`);
if (LANDLOCKED.size !== 44) problems.push(`landlocked count ${LANDLOCKED.size}, expected 44`);

// ---- neighbours: only between included states; a border both sides do not list is reported and left out
const nb = Object.fromEntries(INCLUDED.map(c => [c, new Set((by[c]?.nb ?? []).filter(x => inc.has(x)))]));
const asym = [];
for (const a of INCLUDED) for (const b of nb[a]) if (!nb[b]?.has(a)) asym.push(`${a}->${b}`);
for (const p of asym) { const [a, b] = p.split('->'); nb[a].delete(b); }
if (asym.length) notes.push(`one-sided borders dropped: ${asym.join(' ')}`);

for (const [a, b] of BORDER_EXCLUDE) { nb[a].delete(b); nb[b].delete(a); }

// ---- flags: sanitise, then shrink (the files are 640x480 vector art; some carry full coats of arms)
const BAD = /<script|<image|<foreignObject|<style|(?:xlink:)?href\s*=\s*["'](?!#)|\son\w+\s*=|javascript:/i;
function shrink(svg) {
  return svg
    .replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>|<title>[\s\S]*?<\/title>/g, '')
    .replace(/\s(?:xmlns:[a-z]+|inkscape:[\w-]+|sodipodi:[\w-]+|id|xml:space)="[^"]*"/g, m => (/^\s(id)=/.test(m) ? m : ''))   // editor leftovers; ids kept only where something may point at them
    .replace(/\s+xmlns="[^"]*"/, '')   // inline SVG in HTML needs no namespace
    .replace(/(\d*\.\d)\d+/g, '$1')   // one decimal is plenty on a 640 x 480 flag
    .replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').replace(/\s*\/>/g, '/>').trim();
}
const RASTER_OVER = 12_000, rastered = [];
// (flag-icons is only needed to (re)draw the flags: without it the existing flags.json is kept, so the data can be refreshed from countryInfo.txt alone)
const haveFlags = existsSync(`${raw}/flags/package`);
const flags = haveFlags ? {} : JSON.parse(readFileSync(`${OUT}/geo/flags.json`, 'utf8')), flagBytes = {};
for (const c of haveFlags ? INCLUDED : []) {
  let svg;
  try { svg = readFileSync(`${raw}/flags/package/flags/4x3/${c.toLowerCase()}.svg`, 'utf8'); } catch { problems.push(`no flag file for ${c}`); continue; }
  if (BAD.test(svg)) { problems.push(`flag ${c} has scripts or external references`); continue; }
  let min = shrink(svg);
  // ids are only needed when something refers to them (url(#x), href="#x"); drop the unused ones
  min = min.replace(/\sid="([^"]+)"/g, (m, id) => (min.includes(`#${id}`) ? m : ''));
  // vector art with a detailed crest is huge: those few are drawn once to a small WebP instead (the same picture at flag size)
  if (min.length > RASTER_OVER) {
    const png = await sharp(Buffer.from(svg), { density: 96 }).resize(192, 144).webp({ quality: 82 }).toBuffer();
    min = `data:image/webp;base64,${png.toString('base64')}`; rastered.push(c);
  }
  flags[c.toLowerCase()] = min; flagBytes[c] = Buffer.byteLength(min);
}

// ---- countries.json
const countries = INCLUDED.filter(c => by[c]).map(c => {
  const r = by[c], name = NAME_FIX[r.name] ?? r.name;
  const o = { id: c, name, capital: r.capital, cont: r.cont, area: r.area, pop: r.pop, nb: [...nb[c]].sort(), landlocked: LANDLOCKED.has(c) ? 1 : 0 };
  if (/^[A-Z]{3}$/.test(r.cur)) { o.cur = r.cur; o.curName = r.curName; } else problems.push(`${c} has no currency code`);
  if (ALIASES[c]) o.alt = ALIASES[c];
  if (CONT_AMBIGUOUS.has(c)) o.contAmb = 1;
  if (CAPITAL_AMBIGUOUS.has(c) || !r.capital) o.capAmb = 1;
  if (!(r.area > 0) || !(r.pop > 0)) problems.push(`${c} has no area or population`);
  if (!/^[\x20-\x7e -ɏ' .\-]+$/.test(name + r.capital)) notes.push(`odd characters in ${c}: ${name} / ${r.capital}`);
  return o;
});
// every country with a land neighbour is a neighbour of that country, never itself
for (const c of countries) if (c.nb.includes(c.id)) problems.push(`${c.id} borders itself`);
const nameSet = new Set(); for (const c of countries) { const k = c.name.toLowerCase(); if (nameSet.has(k)) problems.push(`duplicate name ${c.name}`); nameSet.add(k); }
const landless = countries.filter(c => c.nb.length === 0).map(c => c.id);
notes.push(`flags drawn as small WebP instead of vector (${rastered.length}): ${rastered.join(' ')}`);
notes.push(`no land neighbours (islands): ${landless.length} states`);
const wrongLL = countries.filter(c => !c.landlocked && c.nb.length > 0 && false);

writeFileSync(`${OUT}/geo/countries.json`, JSON.stringify(countries));
writeFileSync(`${OUT}/geo/flags.json`, JSON.stringify(flags));
const sources = [
  { id: 'geonames', publisher: 'GeoNames', file: 'countryInfo.txt', url: 'https://download.geonames.org/export/dump/countryInfo.txt', retrieved: new Date().toISOString().slice(0, 10), licence: 'CC BY 4.0', attribution: 'Country names, capitals, areas, populations, continents and land borders: GeoNames (geonames.org), CC BY 4.0. Population and area are as published in that snapshot (no reference year), so close comparisons are never asked.', sha256: createHash('sha256').update(readFileSync(`${raw}/geonames/countryInfo.txt`)).digest('hex') },
  ...(haveFlags ? [{ id: 'flag-icons', publisher: 'Panayiotis Lipiridis (lipis)', file: 'flag-icons@7.2.3 flags/4x3', url: 'https://github.com/lipis/flag-icons', licence: 'MIT', attribution: 'Flags: flag-icons by Panayiotis Lipiridis, MIT licence. Copyright (c) 2013 Panayiotis Lipiridis.', sha256: createHash('sha256').update(readFileSync(`${raw}/flags/flag-icons-7.2.3.tgz`)).digest('hex') }] : []),
  { id: 'policy', publisher: 'Scrypture', licence: 'n/a', attribution: 'Scope: the 193 UN member states plus the Holy See and Palestine (195). Land borders as listed by GeoNames, kept only when both states list each other. Landlocked: the 44 states with no sea coast (Caspian counted as a lake). Capitals that are shared or disputed are never asked.' },
];

const before = existsSync(`${OUT}/sources.json`) ? JSON.parse(readFileSync(`${OUT}/sources.json`, 'utf8')) : [];
const prior = before.filter(s => s.id === 'scowl' || (!haveFlags && s.id === 'flag-icons'));   // (the word list's entry is written by build-words.mjs)
writeFileSync(`${OUT}/sources.json`, JSON.stringify([...sources.filter(s => !prior.some(q => q.id === s.id)), ...prior], null, 1));
if (haveFlags) writeFileSync(`${OUT}/LICENCES.txt`, `Mind Arcade data\n\n${sources.map(s => s.attribution).join('\n\n')}\n\n--- flag-icons licence ---\n${readFileSync(`${raw}/flags/package/LICENSE`, 'utf8')}`);

const kb = n => (n / 1000).toFixed(1) + ' KB', size = f => statSync(f).size, gz = f => gzipSync(readFileSync(f)).length;
console.log(`countries: ${countries.length}   flags: ${Object.keys(flags).length}`);
for (const f of ['geo/countries.json', 'geo/flags.json', 'sources.json', 'LICENCES.txt']) console.log(`${f.padEnd(22)} ${kb(size(`${OUT}/${f}`)).padStart(10)}   gzip ${kb(gz(`${OUT}/${f}`)).padStart(9)}`);
console.log('largest flags:', Object.entries(flagBytes).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${kb(v)}`).join(', '));
notes.forEach(n => console.log('note:', n));
if (problems.length) { console.log('PROBLEMS:'); problems.forEach(p => console.log(' -', p)); process.exit(2); }
console.log('validation ok');
