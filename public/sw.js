const key = "prime-v24";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "404.html",
          "style.css",
          "match.css",
          "live.js",
          "connect.js",
          "alerts.js",
          "weather.js",
          "kit.js",
          "admin.js",
          "plan.js",
          "ui.js",
          "features.js",
          "dm.woff2",
          "regulars.js",
          "sport.ttf",
          "app.js",
          "192.png",
          "512.png",
          "app.webmanifest",
        ]),
      ),
  );
self.onfetch = (e) =>
  e.request.method === "GET" &&
  new URL(e.request.url).origin === self.location.origin &&
  !/^\/(signin-with-chatgpt|signout-with-chatgpt|callback|api)(\/|$)/.test(
    new URL(e.request.url).pathname,
  ) &&
  e.respondWith(
    caches
      .open(key)
      .then((c) => c.match(e.request))
      .then(async (hit) => {
        if (hit) return hit;
        try {
          const response = await fetch(e.request);
          if (new URL(e.request.url).pathname === "/excel.js" && response.ok) {
            const copy = response.clone();
            caches
              .open(key)
              .then((cache) => cache.put(e.request, copy))
              .catch(() => {});
          }
          if (response.status === 404 && e.request.mode === "navigate") {
            const missing = await caches.match("./404.html");
            return new Response(missing.body, {
              status: 404,
              headers: missing.headers,
            });
          }
          return response;
        } catch {
          if (e.request.mode !== "navigate") return Response.error();
          const path = new URL(e.request.url).pathname;
          if (path === "/" || path === "/index.html") return caches.match("./");
          const missing = await caches.match("./404.html");
          return new Response(missing.body, {
            status: 404,
            headers: missing.headers,
          });
        }
      }),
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
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = e.notification.data?.id;
  if (/^[a-f0-9-]{36}$/.test(id))
    e.waitUntil(self.clients.openWindow("/#watch=" + id));
});
