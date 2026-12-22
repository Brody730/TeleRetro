// Guarda la página para que abra sin internet; con internet siempre usa la versión más nueva.
const CAJA = 'teleretro';
const ARCHIVOS = ['./', 'catalogo.js', 'canales.js', 'sonido.js', 'acceso-google.js', 'google.js', 'tele.js', 'menu.js', 'recorrido.js', 'qr.js', 'celular.js', 'vidrio.js', 'web.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];

addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CAJA).then(c => Promise.all(ARCHIVOS.map(a => c.add(a).catch(() => {}))))); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /\.apk$|\/descarga|\/control/.test(e.request.url)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CAJA).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
