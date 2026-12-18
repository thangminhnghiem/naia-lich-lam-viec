// Service worker: lưu sẵn giao diện trong máy để app mở ngay, kể cả khi mạng yếu (ưu tiên bản đã lưu).
// Dữ liệu lịch KHÔNG lưu ở đây. Mỗi lần sửa app: tăng PHIEN_BAN để điện thoại tải bản mới.
const PHIEN_BAN = 'naia-lich-v54';
const TEP = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/store.js', 'js/config.js', 'js/holidays.js', 'js/apple.js', 'css/apple.css', 'css/glass.css',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PHIEN_BAN).then(c => c.addAll(TEP.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== PHIEN_BAN).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // Firebase, font: để trình duyệt tự xử lý
  // Mở app: lấy ngay bản đã lưu trong máy (không chờ mạng) -> mở gần như tức thì.
  // Bản mới đến khi PHIEN_BAN đổi: trình duyệt tự tải sw.js mới, cài lại, rồi app tự tải lại.
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.match(key, { ignoreSearch: true }).then(c => c || fetch(e.request).then(r => {
    if (r.ok) { const b = r.clone(); caches.open(PHIEN_BAN).then(x => x.put(e.request, b)); }
    return r;
  })));
});
