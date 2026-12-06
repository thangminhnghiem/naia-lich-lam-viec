// Service worker: lưu sẵn giao diện để app mở nhanh và mở được khi mạng yếu.
// Dữ liệu lịch KHÔNG lưu ở đây. Mỗi lần sửa app: tăng PHIEN_BAN để điện thoại tải bản mới.
const PHIEN_BAN = 'naia-lich-v14';
const TEP = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/store.js', 'js/config.js', 'js/holidays.js',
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
  // Lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu.
  const moi = e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request.url, { cache: 'no-cache' });
  e.respondWith(moi.then(r => { const b = r.clone(); caches.open(PHIEN_BAN).then(c => c.put(e.request, b)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
