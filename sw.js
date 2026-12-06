// Kibitz Chess service worker: keeps the app and its icons so it opens offline.
// The page itself is fetched from the network first (so updates arrive) and falls back to the saved copy.
// Live-game traffic (the relay) and anything else on other sites is never touched.
const V = 'kibitz-v1';
const SHELL = ['./kibitz-chess.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function page(req) {
  const cache = await caches.open(V);
  const saved = await cache.match(req, { ignoreSearch: true }) || await cache.match('./kibitz-chess.html');
  const ctl = new AbortController(); const timer = saved ? setTimeout(() => ctl.abort(), 4000) : 0;   // a slow network falls back to the saved page
  try {
    const res = await fetch(req, { signal: ctl.signal }); clearTimeout(timer);
    if (res.ok) { cache.put(req.url.split('#')[0], res.clone()).catch(() => {}); return res; }
    return saved || res;
  } catch (err) { clearTimeout(timer); if (saved) return saved; throw err; }
}
async function stale(req, hostCached) {
  const cache = await caches.open(V), hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {}); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url; try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate' || url.pathname.endsWith('.html')) e.respondWith(page(req));
    else if (!url.pathname.endsWith('/sw.js')) e.respondWith(stale(req));
  } else if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(stale(req));
  }
});
