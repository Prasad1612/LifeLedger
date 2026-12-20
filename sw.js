/* Life Ledger service worker: offline app shell.
   Bump CACHE_VERSION whenever you want every device to refresh its cached copy. */
const CACHE_VERSION = 'v79';
const SHELL_CACHE = 'life-ledger-shell-' + CACHE_VERSION;
const FONT_CACHE  = 'life-ledger-fonts-' + CACHE_VERSION;
const AI_CACHE = 'llai-runtime';   // AI engine files: NOT versioned, so app updates never re-download them
/* Multi-thread AI needs "cross-origin isolation". These two headers turn it on for this app only.
   If anything ever misbehaves, set ENABLE_ISOLATION = false and bump CACHE_VERSION. */
const ENABLE_ISOLATION = true;
const iso = r => { if (!ENABLE_ISOLATION || !r || r.type === 'opaque' || r.type === 'opaqueredirect' || r.type === 'error' || !r.status) return r;
  const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
const SHELL = ['./', './index.html', './manifest.webmanifest', './llai-engine.js', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));   // one missing file (e.g. an icon) must not break the whole install
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('life-ledger-') && k !== SHELL_CACHE && k !== FONT_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // never touch Sheet sync POSTs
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
      const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
      return hit || net;
    }));
    return;
  }

  // The app itself (same origin): open instantly from cache, refresh in background for next time
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(SHELL_CACHE).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
      const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
      return iso(hit || (await net) || (req.mode === 'navigate' ? await c.match('./index.html') : Response.error()));
    }));
  }
});
