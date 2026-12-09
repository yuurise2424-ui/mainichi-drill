/* 毎日ドリル Service Worker：アプリ本体は通信優先（オフライン時は保存済みで起動）、フォントとSupabaseの部品は保存済み優先 */
const VERSION = 'v1.6.1';
const APP = 'mainichi-app-' + VERSION;
const EXT = 'mainichi-ext-v1';
const SHELL = ['./', 'index.html', 'app.css', 'drill.css', 'pop.css', 'config.js', 'themes.js', 'theme-pop.js', 'core.js', 'app.js',
  'data/yougo.js', 'data/kanji.js', 'data/eigo.js', 'data/ryakugo.js', 'data/shikou.js',
  'modules/yougo.js', 'modules/kanji.js', 'modules/eigo.js', 'modules/anzan.js', 'modules/zaimu.js', 'modules/ryakugo.js', 'modules/shikou.js', 'modules/dokusho.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== APP && k !== EXT) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const ext = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdn.jsdelivr.net';
  if (ext) {
    e.respondWith(caches.open(EXT).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;   // Supabase への通信はそのまま通す
  // アプリ本体：通信できれば最新を取って保存、できなければ保存済みを使う（更新がすぐ反映される）
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(APP).then(c => c.put(key, copy)); }
    return res;
  }).catch(() => caches.match(key, { ignoreSearch: true })));
});
