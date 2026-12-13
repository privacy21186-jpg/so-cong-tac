// Service worker: lưu sẵn toàn bộ ứng dụng để chạy NGOẠI TUYẾN.
// Dữ liệu người dùng nằm trong IndexedDB, KHÔNG nằm trong bộ nhớ đệm này.
const VERSION = 'sct-v1.1.2';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/db.js', 'js/crypto.js', 'js/util.js', 'js/schema.js', 'js/ui.js', 'js/backup.js', 'js/export.js', 'js/sample.js', 'js/version.js',
  'js/views/common.js', 'js/views/home.js', 'js/views/projects.js', 'js/views/meetings.js', 'js/views/records.js', 'js/views/journal.js', 'js/views/search.js', 'js/views/ai.js', 'js/views/settings.js', 'js/views/calendar.js', 'js/views/google.js',
  'js/google/auth.js', 'js/google/sheets.js', 'js/google/drive.js', 'js/google/calendar.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  // cache: 'reload' – luôn lấy tệp mới từ máy chủ, không dùng bản cũ trong bộ nhớ đệm HTTP của trình duyệt
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});
// Ưu tiên bộ nhớ đệm (nhanh, chạy offline); chỉ phục vụ tệp cùng nguồn
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(e.request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(e.request, copy));
            }
            return res;
          })
          .catch(() => (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))
    )
  );
});
