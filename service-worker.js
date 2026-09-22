/* Service Worker — Đảo Tiếng Trung
   - Cache "app shell" (trang chính + icon) để mở lại được cả khi mất mạng.
   - Dữ liệu nét chữ tải từ CDN (cho phần "Tập viết") dùng chiến lược
     stale-while-revalidate: có mạng thì luôn lấy bản mới nhất, mất mạng thì
     dùng lại chữ đã từng tải trước đó nếu có.
*/
const SHELL_CACHE = 'dao-tieng-trung-shell-v2';
const CDN_CACHE = 'dao-tieng-trung-cdn-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== SHELL_CACHE && k !== CDN_CACHE; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    // App shell: cache-first, cập nhật ngầm khi có mạng.
    event.respondWith(
      caches.match(req).then(function (cached) {
        const network = fetch(req).then(function (resp) {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then(function (c) { c.put(req, copy); });
          }
          return resp;
        }).catch(function () { return cached; });
        return cached || network;
      })
    );
    return;
  }

  // Tài nguyên bên ngoài (vd. dữ liệu nét chữ, thư viện Hanzi Writer):
  // stale-while-revalidate — trả bản cũ ngay nếu có, đồng thời tải bản mới.
  event.respondWith(
    caches.open(CDN_CACHE).then(function (cache) {
      return cache.match(req).then(function (cached) {
        const network = fetch(req).then(function (resp) {
          if (resp && resp.ok) cache.put(req, resp.clone());
          return resp;
        }).catch(function () { return cached; });
        return cached || network;
      });
    })
  );
});
