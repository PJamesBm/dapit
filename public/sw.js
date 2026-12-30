// Runs quietly beside the website. Its only job: when there is no internet, show a friendly page and not the browser's error.
// Dapit itself is never kept, so nobody gets stuck with an old version.
const page = "/offline.html";
self.addEventListener("install", (e) => { e.waitUntil(caches.open("offline-1").then((c) => c.addAll([page, "/logo/dapit-mark.svg"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== "offline-1").map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(page)));
  else if (new URL(e.request.url).pathname === "/logo/dapit-mark.svg") e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
