// Cache-first para uso sin conexión. shortcut: sube V al cambiar archivos para forzar actualización.
const V = 'nosotros-v17';
const FILES = ['./', 'index.html', 'estilos.css', 'logica.js', 'iconos.js', 'media.js', 'recuerdos.js', 'sync.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// cache:'reload' evita llenar la caché nueva con archivos viejos de la caché HTTP.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Solo borra cachés propias: en GitHub Pages el origen se comparte con otros proyectos.
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nosotros-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
