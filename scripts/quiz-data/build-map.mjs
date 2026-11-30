// Build the Mind Arcade world map (build-time only).
//   node scripts/quiz-data/build-map.mjs <raw-dir>
//   raw-dir/atlas/package/countries-110m.json   (npm "world-atlas" 2.0.2: Natural Earth 110m countries as TopoJSON)
//   raw-dir/geonames/countryInfo.txt            (ISO numeric codes, to join the map to the country list)
//   raw-dir/cities/cities15000.txt              (GeoNames cities of more than 15,000 people: the coordinates of the capitals)
// Writes public/quiz/geo/map.json: country outlines on a 3600 x 1800 plate carree (tenths of a degree, as relative SVG paths), their boxes,
// and capital coordinates. Adds a "natural-earth" source and a map licence note to public/quiz/sources.json and LICENCES.txt.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const raw = process.argv[2];
if (!raw) { console.error('usage: build-map.mjs <raw-dir>'); process.exit(1); }
const OUT = 'public/quiz', S = 10;   // tenths of a degree

const topo = JSON.parse(readFileSync(`${raw}/atlas/package/countries-110m.json`, 'utf8'));
const countries = JSON.parse(readFileSync(`${OUT}/geo/countries.json`, 'utf8'));
const byId = new Map(countries.map(c => [c.id, c]));
const num2iso = new Map(readFileSync(`${raw}/geonames/countryInfo.txt`, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t')).map(r => [r[2], r[0]]));

// ---- decode the TopoJSON arcs (delta-encoded, quantised) to lon/lat
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const ring = idx => idx.flatMap((i, k) => { const a = i >= 0 ? arcs[i] : [...arcs[~i]].reverse(); return k ? a.slice(1) : a; });

const paths = {}, bbox = {}, problems = [], skipped = [];
for (const g of topo.objects.countries.geometries) {
  const iso = num2iso.get(String(g.id ?? '').padStart(3, '0'));
  if (!iso || !byId.has(iso)) { skipped.push(g.properties?.name ?? g.id); continue; }
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  let d = '', x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const poly of polys) for (const r of poly) {
    // a ring that crosses the 180th meridian jumps from +180 to -180: unwrap it (so it runs on past 180), and draw a copy on the other side too
    let prev = null, shift = 0;
    const pts = ring(r).map(([lon, lat]) => { if (prev !== null) { if (lon + shift - prev > 180) shift -= 360; else if (lon + shift - prev < -180) shift += 360; } prev = lon + shift; return [Math.round((prev + 180) * S), Math.round((90 - lat) * S)]; })
      .filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    if (pts.length < 4) continue;
    const body = 'l' + pts.slice(1).map((p, i) => `${p[0] - pts[i][0]} ${p[1] - pts[i][1]}`).join(' ') + 'z';
    const xs = pts.map(q => q[0]), lo = Math.min(...xs), hi = Math.max(...xs), W = 360 * S;
    d += `M${pts[0][0]} ${pts[0][1]}${body}`;
    if (hi > W) d += `M${pts[0][0] - W} ${pts[0][1]}${body}`;
    if (lo < 0) d += `M${pts[0][0] + W} ${pts[0][1]}${body}`;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  if (!d) { problems.push(`${iso} has no outline`); continue; }
  paths[iso] = d.replace(/ -/g, '-').replace(/l-/g, 'l-'); bbox[iso] = [x0, y0, x1, y1];
}

// ---- capital coordinates from the GeoNames cities (the city named like the capital, in that country; the one that is a capital first, then the biggest)
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const rows = readFileSync(`${raw}/cities/cities15000.txt`, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
const byCountry = new Map();
for (const r of rows) { const l = byCountry.get(r[8]) ?? []; l.push({ names: new Set([norm(r[1]), norm(r[2]), ...r[3].split(',').map(norm)]), lat: +r[4], lon: +r[5], capital: r[7] === 'PPLC', pop: +r[14] }); byCountry.set(r[8], l); }
const caps = {}, noCap = [];
for (const c of countries) {
  if (c.capAmb || !c.capital) continue;
  const want = norm(c.capital), list = (byCountry.get(c.id) ?? []).filter(x => x.names.has(want)).sort((a, b) => (b.capital - a.capital) || (b.pop - a.pop));
  if (list.length) caps[c.id] = [Math.round(list[0].lat * 100) / 100, Math.round(list[0].lon * 100) / 100]; else noCap.push(c.id);
}
// ---- the hand-written cities (src/quiz/places.ts) with coordinates: "Where in the World?" hides a city or a capital
const placesSrc = readFileSync('src/quiz/places.ts', 'utf8'), cityBlock = placesSrc.slice(placesSrc.indexOf('export const CITIES'), placesSrc.indexOf('export const LANDMARKS'));
const cities = {}, noCity = [];
for (const [, name, iso] of cityBlock.matchAll(/\['([^']+)', '([A-Z]{2})'\]/g)) {
  const want = norm(name), list = (byCountry.get(iso) ?? []).filter(x => x.names.has(want)).sort((a, b) => b.pop - a.pop);
  if (list.length) cities[`${name}|${iso}`] = [Math.round(list[0].lat * 100) / 100, Math.round(list[0].lon * 100) / 100]; else noCity.push(name);
}
writeFileSync(`${OUT}/geo/map.json`, JSON.stringify({ v: 2, s: S, paths, bbox, caps, cities }));

// ---- provenance
const sp = `${OUT}/sources.json`, sources = JSON.parse(readFileSync(sp, 'utf8')).filter(s => !['natural-earth', 'geonames-cities'].includes(s.id));
const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
sources.push({ id: 'natural-earth', publisher: 'Natural Earth (via world-atlas by Mike Bostock)', file: 'countries-110m.json', url: 'https://github.com/topojson/world-atlas', licence: 'Natural Earth: public domain; world-atlas: ISC', attribution: 'Country outlines: Natural Earth (public domain), as packaged by world-atlas 2.0.2 (ISC licence, Copyright 2013-2019 Michael Bostock). The 1:110m outlines are generalised; small countries are not drawn.', sha256: sha(`${raw}/atlas/package/countries-110m.json`) },
  { id: 'geonames-cities', publisher: 'GeoNames', file: 'cities15000.txt', url: 'https://download.geonames.org/export/dump/cities15000.zip', retrieved: new Date().toISOString().slice(0, 10), licence: 'CC BY 4.0', attribution: 'Capital coordinates: GeoNames (geonames.org), CC BY 4.0.', sha256: sha(`${raw}/cities/cities15000.txt`) });
writeFileSync(sp, JSON.stringify(sources, null, 1));
const lic = `${OUT}/LICENCES.txt`; let text = existsSync(lic) ? readFileSync(lic, 'utf8') : '';
if (!text.includes('Natural Earth')) writeFileSync(lic, text + `\n\n--- map data ---\nCountry outlines: Natural Earth (public domain), packaged by world-atlas 2.0.2.\nworld-atlas is ISC licensed, Copyright 2013-2019 Michael Bostock: ${readFileSync(`${raw}/atlas/package/LICENSE`, 'utf8').split('\n').slice(2).join(' ').replace(/\s+/g, ' ').trim()}\nCapital coordinates: GeoNames (geonames.org), CC BY 4.0.\n`);

const f = `${OUT}/geo/map.json`, buf = readFileSync(f);
console.log(`outlines for ${Object.keys(paths).length} of ${countries.length} countries; capitals located for ${Object.keys(caps).length}`);
console.log(`map.json ${(buf.length / 1000).toFixed(1)} KB, gzip ${(gzipSync(buf).length / 1000).toFixed(1)} KB`);
console.log('not on the map:', countries.filter(c => !paths[c.id]).map(c => c.id).join(' '));
console.log('no outline in the file for:', skipped.join(', '));
console.log('capital not found (not asked as a pin):', noCap.join(' '));
console.log(`cities located: ${Object.keys(cities).length}; not found: ${noCity.join(', ')}`);
if (problems.length) { console.log('PROBLEMS', problems); process.exit(2); }
