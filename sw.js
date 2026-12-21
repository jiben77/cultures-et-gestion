// Service worker : met l'application en cache pour qu'elle s'ouvre sans réseau.
// Changer VERSION à chaque mise à jour publiée : l'ancienne version est remplacée à l'ouverture suivante.
const VERSION = "cg-1.0.0-etape1";
const FILES = [
  "./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./fonts/Lora-Variable.ttf",
  "./js/app.js", "./js/views.js", "./js/ui.js", "./js/model.js", "./js/store.js", "./js/db.js",
  "./js/backup.js", "./js/calc.js", "./js/util.js", "./js/brand.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match("./index.html"))));
});
