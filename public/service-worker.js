// Soul and Reason — Service Worker (v3, multi-page)
// - Pages: network-first, falling back to the cached copy of the SAME page, then to the home page.
// - /api/* and /_vercel/*: never touched by the worker (Clarity Desk conversations are never cached).
// - Static assets: cache-first with background refresh.
const CACHE_NAME = "soul-and-reason-v114";
const PAGES = ["./index.html", "./subjects.html", "./daily.html", "./clarity-desk.html", "./books.html", "./institution.html", "./about.html", "./join.html", "./space.html", "./edifying-room.html", "./library.html", "./the-word.html", "./legal.html"];
const APP_SHELL = PAGES.concat(["./assets/site.css", "./assets/site.js", "./assets/crisis.js", "./assets/speak.js", "./assets/guide.js", "./assets/clarity.js", "./assets/rooms.js", "./assets/space.js", "./assets/tearing-room.js", "./assets/the-word.js", "./assets/img/brand-mark.png", "./assets/img/emblem.png", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./favicon-32.png"]);

self.addEventListener("install", (event) => {
  // Tolerate a missing file so one 404 can never block the install.
  event.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.all(APP_SHELL.map((u) => c.add(u).catch(() => null)))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && !k.startsWith("sr-meaning")).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/") || url.pathname.includes("/assets/intro/") || url.pathname.includes("/assets/meaning/") || url.pathname.endsWith("/latest.json") || /\.(mp4|webm)$/.test(url.pathname) || req.headers.has("range") || req.destination === "video") return; // bypass entirely (Safari needs real 206 range answers for video)

  const isPage = req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
  if (isPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const refresh = fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === "basic") { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)); }
        return res;
      });
      return cached || refresh.catch(() => undefined);
    })
  );
});
