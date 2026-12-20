/* Service worker de Turbo City Rush : jeu jouable hors ligne (solo). Le multijoueur (WebSocket) n'est jamais intercepté.
   À CHAQUE nouvelle version du jeu, change le numéro ci-dessous pour forcer la mise à jour du cache. */
const V = 'tcr-v1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
const EXT = ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
             'https://fonts.googleapis.com/css2?family=Orbitron:wght@600;800&display=swap'];
const HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await c.addAll(CORE);
    await Promise.all(EXT.map(u => c.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || !/^https?:$/.test(url.protocol)) return;
  const mine = url.origin === self.location.origin;
  if (!mine && !HOSTS.includes(url.hostname)) return;            // le serveur Render et le reste passent tels quels
  if (req.mode === 'navigate') {                                  // page : réseau d'abord (mises à jour), cache si hors ligne
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) (await caches.open(V)).put('index.html', r.clone());
        return r;
      } catch (err) {
        return (await caches.match('index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(req);
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { if (mine) e.waitUntil(net); return hit; }          // cache d'abord (Three.js, polices), revalidation pour nos fichiers
    return (await net) || Response.error();
  })());
});
