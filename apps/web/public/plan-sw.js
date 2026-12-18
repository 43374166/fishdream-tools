/* Story Photo Planner scoped offline shell. Only intercepts /photo-plan and /s/* navigations. */
const PLAN_CACHE = 'fishdream-photo-plan-shell-v1';
const PLAN_ROUTES = ['/photo-plan', '/s/', '/video-plan', '/vs/'];

function isPlanNavigation(url) {
  if (url.origin !== self.location.origin) return false;
  return PLAN_ROUTES.some((prefix) => url.pathname.startsWith(prefix));
}

async function cacheRequest(request, cacheKey) {
  try {
    const response = await fetch(request, { credentials: 'omit' });
    if (response && (response.ok || response.type === 'opaque')) {
      const cache = await caches.open(PLAN_CACHE);
      await cache.put(cacheKey || request, response.clone());
    }
    return response;
  } catch {
    return null;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PLAN_CACHE);
      try {
        const response = await fetch('/index.html', { cache: 'reload' });
        if (response.ok) await cache.put('/index.html', response.clone());
      } catch {
        // 首次安装时网络短暂失败不阻止 SW 注册，后续导航会再写入。
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('fishdream-photo-plan-shell-') && key !== PLAN_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return;
  const urls = Array.from(new Set(data.urls)).slice(0, 80);
  event.waitUntil(
    Promise.all(
      urls.map((url) => {
        try {
          return cacheRequest(new Request(url, { mode: url.startsWith(self.location.origin) ? 'same-origin' : 'cors' }));
        } catch {
          return Promise.resolve(null);
        }
      })
    )
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    if (!isPlanNavigation(url)) return;
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(PLAN_CACHE);
            await cache.put('/index.html', response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match('/index.html');
          if (cached) return cached;
          return new Response(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>离线</title><body style="margin:0;background:#0b0c0e;color:#f2efe8;font:14px system-ui;display:grid;place-items:center;min-height:100vh;text-align:center"><div><h1 style="font-size:22px">当前处于离线状态</h1><p style="color:#959ba5">请联网打开一次拍照策划页面，以完成离线缓存。</p></div></body>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 }
          );
        }
      })()
    );
    return;
  }

  const destination = request.destination;
  if (!['script', 'style', 'image', 'font', 'worker'].includes(destination)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(PLAN_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
