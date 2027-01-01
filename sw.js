// עבודה בלי אינטרנט: קודם רשת, ואם אין – מהמטמון. להעלות את המספר בכל עדכון.
const CACHE = 'chessprove-v39';
const FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'icon.svg', 'img/icon-192.png', 'fonts/heebo-hebrew.woff2', 'fonts/heebo-latin.woff2', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm',
  ...['i18n', 'config', 'legal', 'account', 'stats', 'chess', 'engine', 'brilliant', 'classify', 'chesscom', 'analysis', 'sound', 'looks', 'board', 'training', 'motifs', 'themes', 'openings', 'sync', 'app', 'logic-worker'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('chessprove-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  // קובצי המנוע גדולים ולא משתנים – ישר מהמטמון
  if (u.pathname.includes('/engine/')) { e.respondWith(caches.match(r, { ignoreSearch: true }).then((x) => x || fetch(r))); return; }
  e.respondWith(fetch(r.url, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const c = res.clone(); caches.open(CACHE).then((k) => k.put(r, c)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true })));
});
