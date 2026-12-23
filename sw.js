// Service worker : met l'application en cache pour qu'elle s'ouvre sans réseau.
// Changer VERSION à chaque mise à jour publiée : l'application propose alors « Mettre à jour ».
const VERSION = "cg-1.1.0-pwa";
const FILES = [
  "./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./fonts/Lora-Variable.ttf",
  "./js/app.js", "./js/views.js", "./js/ui.js", "./js/model.js", "./js/store.js", "./js/db.js",
  "./js/backup.js", "./js/calc.js", "./js/util.js", "./js/brand.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
];

// « reload » contourne le cache HTTP (GitHub Pages garde les fichiers 10 min) : la nouvelle version est complète.
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});

// La nouvelle version attend que l'utilisateur accepte la mise à jour (ou que l'application soit fermée).
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // Ouverture de l'application (écran d'accueil, lien) : toujours la page en cache, même sans réseau.
  if (req.mode === "navigate") {
    e.respondWith(caches.match("./index.html").then(hit => hit || fetch(req)).catch(() => caches.match("./")));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});
