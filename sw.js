/* Life Ledger service worker: offline app shell.
   Bump CACHE_VERSION on every deploy: all files are then re-downloaded together, so the app can never run half old / half new. */
const CACHE_VERSION = 'v92';
const SHELL_CACHE = 'life-ledger-shell-' + CACHE_VERSION;
const FONT_CACHE  = 'life-ledger-fonts';          // not versioned: fonts never change, so an app update does not re-download them
const AI_CACHE = 'llai-runtime';                  // AI engine files from jsDelivr: not versioned either
/* Multi-thread AI needs "cross-origin isolation". These two headers turn it on for this app only.
   If anything ever misbehaves, set ENABLE_ISOLATION = false and bump CACHE_VERSION. */
const ENABLE_ISOLATION = true;
const iso = r => { if (!ENABLE_ISOLATION || !r || r.type === 'opaque' || r.type === 'opaqueredirect' || r.type === 'error' || !r.status) return r;
  const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };

/* REQUIRED: if one of these cannot be downloaded the install fails and is retried later (no half-installed app).
   OPTIONAL: nice to have, never blocks the install. Upload ALL of these files next to index.html. */
const REQUIRED = ['./index.html', './llai-engine.js', './manifest.webmanifest'];
const OPTIONAL = ['./icon-192.png', './icon-512.png', './icon-maskable-512.png', './icon-192-light.png', './life-ledger.ico'];
const INDEX = new URL('./index.html', self.registration.scope).href;   // './' and './index.html' share ONE cache entry

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    await c.addAll(REQUIRED.map(u => new Request(u, { cache: 'reload' })));          // bypass the browser HTTP cache: always the newest files
    await Promise.all(OPTIONAL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const hadOld = keys.some(k => k.startsWith('life-ledger-shell-') && k !== SHELL_CACHE);
    await Promise.all(keys.filter(k => k.startsWith('life-ledger-') && k !== SHELL_CACHE && k !== FONT_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    if (hadOld) (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage({ type: 'sw-updated' }));   // page shows "New version installed. Tap to reload"
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;   // never touch Sheet sync POSTs or partial-content requests
  const url = new URL(req.url);
  if (url.hostname.endsWith('google.com') || url.hostname.endsWith('googleusercontent.com')) return;   // Apps Script sync: always live network

  // Google Fonts: cache as they are used, serve from cache offline
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // AI engine scripts (jsDelivr). Exact versions never change, so serve from cache without asking the network again.
  if (url.hostname === 'cdn.jsdelivr.net') {
    const pinned = /@\d+\.\d+\.\d+/.test(url.pathname);
    e.respondWith(caches.open(AI_CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit && pinned) return hit;
      const net = fetch(req).then(r => { if (r && r.status === 200) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
      return hit || net;
    }));
    return;
  }

  // The app itself (same origin): open instantly from cache, check for a newer copy in the background (a cheap "not modified" answer when nothing changed)
  if (url.origin === self.location.origin) {
    const nav = req.mode === 'navigate';
    const key = nav ? INDEX : req;
    e.respondWith(caches.open(SHELL_CACHE).then(async c => {
      const hit = await c.match(key, { ignoreSearch: true });
      const net = fetch(nav ? INDEX : req.url, { cache: 'no-cache' }).then(r => { if (r && r.status === 200 && r.type === 'basic') c.put(nav ? INDEX : req.url, r.clone()); return r; }).catch(() => null);
      if (hit) { e.waitUntil(net); return iso(hit); }
      return iso((await net) || (nav ? await c.match(INDEX) : null) || Response.error());
    }));
  }
});
