// عامل الخدمة: تثبيت الموقع على الجوال، وفتح سريع، وعرض الصفحات التي زارها العضو دون إنترنت
// الصفحات تُجلب من الشبكة أولاً (تبقى محدّثة دائماً)، والصور والملفات الثابتة من الذاكرة مع تحديثها في الخلفية
const V = 'ctcb-v1', PAGES = V + '-pages', STATIC = V + '-static';
const SHELL = ['/', '/assets/logo-h.png', '/assets/favicon.png', '/assets/icon-192.png', '/data/details.js', '/data/delivered.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(PAGES).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim(name, max) { const c = await caches.open(name), ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); }
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/admin') || (u.pathname.startsWith('/api/') && u.pathname !== '/api/content' && u.pathname !== '/api/courses') || u.pathname.startsWith('/c/')) return;
  if (r.mode === 'navigate' || u.pathname === '/api/content' || u.pathname === '/api/courses') {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(PAGES).then((c) => c.put(r.mode === 'navigate' ? u.pathname : r, cp)).then(() => trim(PAGES, 60)); } return res; })
      .catch(async () => (await caches.match(r.mode === 'navigate' ? u.pathname : r)) || (await caches.match('/')) || new Response('غير متصل بالإنترنت', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })));
    return;
  }
  if (/^\/(assets|data|blog)\//.test(u.pathname) || /\.(png|jpe?g|webp|svg|js|css|woff2?)$/.test(u.pathname)) {
    if (/pdf\.worker|pdf\.min|pdf-lib/.test(u.pathname)) return;
    e.respondWith(caches.open(STATIC).then(async (c) => {
      const hit = await c.match(r);
      const net = fetch(r).then((res) => { if (res.ok) { c.put(r, res.clone()); trim(STATIC, 200); } return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
