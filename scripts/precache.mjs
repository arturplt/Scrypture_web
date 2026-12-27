// What the offline service worker downloads when the app is installed, worked out from the files that are really in the build.
// Everything else is kept the first time it is used (see sw-template.js), so a game's art is there offline once the game has been opened.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The most the first download may weigh. Over it the build fails: put the new art in ON_DEMAND, or raise this on purpose. */
export const PRECACHE_LIMIT = 25e6;

/** Art that only one game, book or tool needs, or that is only read by the build scripts. */
const ON_DEMAND = [
  /^\/assets\/biomes\/.*\.png$/, // Only the biome pages in reach of the Pen.
  /^\/assets\/birds\/l[012]\//, // Faunarite loads the chosen species and only the maps it uses.
  /^\/assets\/birds\/walk\//,   // (Faunarite's close-up only: the Pen's birds are in birds/pen)
  /^\/assets\/(maluch|Fireworks|lakedistrict|wildlife-book|fishing-book|life-stages)\//,
  /^\/assets\/catalog\/(?!vale).*\.png$/,                          // (the Build shelves' pictures; Bóbr's valley itself is drawn from the vale pages)
  /^\/assets\/terrain\/(?!living0[67]\/lod1-(albedo|normal|height)\.png$)/,   // (the pen's soil and burrows are the two packs kept)
  /^\/quiz\//,
];
/** Not part of the app: dev-only folders, the 9-slice sources, the standalone tool pages, and what the host itself reads. */
const NOT_APP = [/^\/assets\/(atlas|sprites)\//, /\.9\.png$/, /\.html$/, /^\/(sw\.js|CNAME)$/];

export const isPrecached = url => !ON_DEMAND.some(r => r.test(url)) && !NOT_APP.some(r => r.test(url));

const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? walk(join(dir, f.name)) : [join(dir, f.name)]));

/** The list for the build in `dir`, its weight, and a version that changes whenever any listed file's content does. */
export function precacheOf(dir) {
  const urls = walk(dir).map(p => '/' + p.slice(dir.length).replaceAll('\\', '/').replace(/^\//, '')).filter(isPrecached).sort();
  const hash = createHash('sha1');
  let bytes = 0;
  for (const [url, file] of [['/', join(dir, 'index.html')], ...urls.map(u => [u, join(dir, u)])]) {
    bytes += statSync(file).size;
    hash.update(url).update(readFileSync(file));
  }
  return { urls: ['/', ...urls], bytes, version: hash.digest('hex').slice(0, 10) };
}

/** The service worker's source for the build in `dir`. */
export function serviceWorker(dir, limit = PRECACHE_LIMIT) {
  const { urls, bytes, version } = precacheOf(dir);
  if (bytes > limit) throw new Error(`The offline download is ${(bytes / 1e6).toFixed(1)} MB, over the ${(limit / 1e6).toFixed(0)} MB limit (scripts/precache.mjs)`);
  const src = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8').replaceAll('__VERSION__', version).replace('__PRECACHE__', () => JSON.stringify(urls));
  return { src, urls, bytes, version };
}
