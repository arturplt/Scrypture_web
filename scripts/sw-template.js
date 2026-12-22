/* Scrypture service worker (generated at build time: __VERSION__). Offline-first app shell. */
const CACHE = 'scrypture-__VERSION__';
const PRECACHE = __PRECACHE__;

const ART = 'scrypture-art';   // what is kept when first used (a game's art, the quiz packs): it outlives the versions, or every update would lose it

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('scrypture-') && k !== CACHE && k !== ART).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/** Fetch and keep. Only whole answers: a part of a sound (206) cannot be stored. A file that is gone from the site goes from here too. */
async function fetchArt(req) {
  const r = await fetch(req);
  if (r.status === 200) { const copy = r.clone(); caches.open(ART).then(c => c.put(req, copy)).catch(() => { /* no room: it works online */ }); }
  else if (r.status === 404) caches.open(ART).then(c => c.delete(req)).catch(() => {});
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // network first so updates arrive, cached shell when offline (only the app's own page is kept as the shell, not a tool page such as /Ground_06.html)
    const shell = new URL(req.url).pathname === '/';
    e.respondWith(fetch(req).then(r => { if (shell && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('/', copy)).catch(() => {}); } return r; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith((async () => {
    const core = await (await caches.open(CACHE)).match(req);
    if (core) return core;
    const kept = await (await caches.open(ART)).match(req);
    if (!kept) return fetchArt(req);
    e.waitUntil(fetchArt(req).catch(() => { /* offline */ }));   // (shown at once, and refreshed for next time: these names carry no version)
    return kept;
  })());
});
// a tapped planner reminder brings the app forward (or opens it) on the Planner
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c);
    if (open) { Promise.resolve(open.navigate?.('/#/plan')).catch(() => {}); return open.focus(); }
    return self.clients.openWindow('/#/plan');
  }));
});
