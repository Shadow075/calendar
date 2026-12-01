// Offline shell for the phone calendar. Event data lives in localStorage; GitHub API calls are never cached here.
const V = "cal-v2";
const FONTS = "cal-fonts";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== V && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.hostname === "api.github.com") return;

  if (u.origin === self.location.origin) {
    if (req.mode === "navigate") {
      // fresh page when online (so updates arrive), cached page when offline or on a slow network
      e.respondWith(timeout(fetch(req), 3500)
        .then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put("./index.html", c)); } return r; })
        .catch(() => caches.match("./index.html").then(r => r || caches.match("./"))));
      return;
    }
    e.respondWith(caches.match(req).then(r => r || fetch(req)));
    return;
  }

  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); c.put(req, r.clone()); return r; }
      catch (err) { return new Response("", { status: 503 }); }
    }));
  }
});
