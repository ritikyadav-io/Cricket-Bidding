const key = "prime-v52";
const art = "https://prime-duel-cricket-726.lustrousbegonia8.chatgpt.site/rivals.webp";
self.addEventListener("install", event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(key);
    const response=await fetch(art,{mode:"no-cors",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(6000)});
    if(response.ok||response.type==="opaque")await cache.put(art,response);
  })().catch(()=>{}));
});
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
          "voice.js",
          "alerts.js",
          "services.js",
          "weather.js",
          "kit.js",
          "admin.js",
          "plan.js",
          "ui.js",
          "motion.js",
          "features.js",
          "cup.js",
          "runner.html",
          "intro.mp3",
          "dm.woff2",
          "regulars.js",
          "sport.ttf",
          "app.js",
          "192.png", "prime-192.png",
          "512.png", "prime-512.png",
          "app.webmanifest",
        ]),
      ),
  );
// Returning false from an onfetch property cancels the request. Only handle
// static app files. API calls, sign-in and form submissions go to the network.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method==="GET" && url.href===art) {
    e.respondWith(caches.open(key).then(async cache=>{
      const hit=await cache.match(e.request);
      if(hit)return hit;
      const response=await fetch(e.request);
      if(response.ok||response.type==="opaque")await cache.put(e.request,response.clone()).catch(()=>{});
      return response;
    }));
    return;
  }
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if(url.pathname==="/api/regulars"){
    // Previously loaded names are stored in the local draft.
    e.respondWith(fetch(e.request).catch(()=>caches.match("./regulars.js")));
    return;
  }
  if (/^\/(?:api\/|signin-with-chatgpt|signout-with-chatgpt|match-page|match-sync|push\/)/.test(url.pathname)) return;
  if (
    e.request.mode !== "navigate" &&
    !/^\/(?:|index\.html|404\.html|[a-z0-9-]+\.(?:js|css|ttf|woff2|png|webp|webmanifest))$/i.test(
      url.pathname,
    )
  )
    return;
  if (["/sw.js","/push-worker.js"].includes(url.pathname)) return;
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
});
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
