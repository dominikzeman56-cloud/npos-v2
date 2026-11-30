// Service worker: offline čtení vaultu na telefonu. __BUILD__ se nahrazuje při exportu (nová verze = nová cache).
const BUILD = '__BUILD__';
const CACHE = 'vault-' + BUILD;
const SHELL = ['/', '/style.css', '/skin-samurai.css', '/app.js', '/search-core.js', '/topbar.js', '/advisor.js',
  '/presets.html', '/presets.js', '/dal.html', '/dal.js', '/dashboard.html', '/dashboard.js',
  '/trenazer.html', '/trenazer.js', '/trainer-core.js', '/trainer-dsp.js', '/trainer-worklet.js',
  '/vendor/markdown-it.min.js', '/vendor/d3.min.js', '/data/vault.json', '/data/presets.json', '/data/similar.json', '/data/next-step.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // jednotlivě a tolerantně: chybějící soubor nesmí shodit instalaci
    await Promise.all(SHELL.map(async (u) => { try { const r = await fetch(u, { credentials: 'same-origin' }); if (r.status === 200 && !r.headers.get('X-Vault-Login')) await c.put(u, r); } catch { /* offline při instalaci */ } }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vault-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
const stash = async (req, res) => { if (res.status === 200 && res.type === 'basic' && !res.headers.get('X-Vault-Login')) { const c = await caches.open(CACHE); await c.put(req, res.clone()); } return res; };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname === '/__login') return;

  const cacheFirst = /^\/(fonts|files|vendor)\//.test(url.pathname) || /^\/icon-/.test(url.pathname);
  e.respondWith((async () => {
    if (cacheFirst) {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      return stash(req, res);
    }
    // ostatní: síť s 4s limitem (na cestách špatný signál), jinak cache
    try {
      const res = await Promise.race([fetch(req), timeout(4000)]);
      return await stash(req, res);
    } catch {
      const hit = (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await caches.match('/') : undefined);
      if (hit) return hit;
      return new Response('Offline a tahle stránka není v cache.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
