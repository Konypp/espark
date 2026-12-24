/* Service worker: drzi celou aplikaci v mezipameti, aby se spustila i bez internetu.
   Verzi doplnuje build2.mjs podle obsahu souboru, sw.js v koreni repozitare rucne neupravujte. */
const VERSION = '__VERSION__';
const CACHE = 'espark-app-' + VERSION;
const FONTS = 'espark-fonts';
const FILES = ['./', 'espark.html', 'manifest.webmanifest', 'logo/espark-180.png', 'logo/espark-192.png', 'logo/espark-512.png'];

self.addEventListener('install', e => {
  // cache: 'reload' obejde HTTP mezipamet, jinak by se s novou verzi mohla ulozit stara stranka
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // na konypp.github.io muzou byt i jine weby, mazou se jen stare mezipameti ESParku
    for (const k of await caches.keys()) if (k.startsWith('espark-app-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// nova verze se zapne az na pokyn z aplikace, aby neprerusila nahravani ani praci v editoru
self.addEventListener('message', e => { if (e.data === 'aktualizovat') self.skipWaiting() });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    e.respondWith((async () => (await (await caches.open(CACHE)).match(r, { ignoreSearch: true })) || fetch(r))());
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONTS), hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res.ok || res.type === 'opaque') e.waitUntil(c.put(r, res.clone()));
      return res;
    })());
  }
  // ostatni (pocasi, cena bitcoinu) jde vzdy primo na internet
});
