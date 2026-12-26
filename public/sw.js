const key = "prime-v7";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "style.css",
          "live.js",
          "ui.js",
          "features.js",
          "dm.woff2",
          "excel.js",
          "Players.xlsx",
          "sport.ttf",
          "app.js",
          "192.png",
          "512.png",
          "app.webmanifest",
        ]),
      ),
  );
self.onfetch = (e) =>
  e.respondWith(
    caches
      .open(key)
      .then((c) => c.match(e.request))
      .then((hit) => hit || fetch(e.request)),
  );
self.onactivate = (e) =>
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith("prime-") && k !== key)
              .map((k) => caches.delete(k)),
          ),
        ),
    ]),
  );
self.skipWaiting();
