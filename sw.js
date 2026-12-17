/* Cache offline de Cuentas Consigna.
   Subí la versión de CACHE cada vez que cambies index.html para forzar la actualización.
   FB_VER tiene que ser la misma versión de Firebase que usa index.html. */
const CACHE = 'cuentas-consigna-v3';
const FB_VER = '13.5.1';
const FB = ['app', 'auth', 'firestore'].map(m => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`);
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(ASSETS);
    // Firebase se guarda para poder abrir la app sin señal. Si falla (sin red), se guarda la próxima vez que se use.
    await Promise.all(FB.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('cuentas-consigna-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // Librería de Firebase (versión fija, no cambia): primero la copia guardada.
  if (req.url.startsWith('https://www.gstatic.com/firebasejs/')) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req.url).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req.url, res.clone());
      return res;
    }))));
    return;
  }
  if (new URL(req.url).origin !== self.location.origin) return;

  // Páginas: primero la red (para tomar actualizaciones), si no hay conexión usa la copia guardada.
  // 'no-cache' obliga a preguntarle a GitHub si hay versión nueva (si no, el navegador usa su copia hasta 10 min).
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Resto (íconos, manifest): responde al instante con la copia guardada y la actualiza en segundo plano.
  e.respondWith(
    caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    }))
  );
});
