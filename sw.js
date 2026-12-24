// Rede primeiro, para pegar versões novas; cache quando o estúdio não tem sinal.
const CACHE = 'tom-de-ensaio', FILES = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(4000) });
      if (r.ok) await cache.put(e.request, r.clone());
      return r;
    } catch { return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error(); }
  })());
});
