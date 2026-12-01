/**
 * DRAIIVE.ID Service Worker
 * Security rule: NEVER cache authenticated pages, booking data, owner data,
 * payment endpoints or Supabase responses. Only static public assets are cached.
 */
const STATIC_CACHE = "draiive-static-v1";
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(["/manifest.webmanifest", "/icons/icon.svg"])).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Strictly allowlist immutable static assets only — never cache sensitive routes.
  const isStatic = STATIC_PREFIXES.some((p) => url.pathname.startsWith(p));
  if (!isStatic) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
