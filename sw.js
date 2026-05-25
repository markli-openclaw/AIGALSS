const CACHE_VERSION = "aigalss-pwa-v5";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./pwa.css",
  "./pwa.js",
  "./app.js",
  "./analyzer.html",
  "./analyzer.css",
  "./analyzer.js",
  "./capture.html",
  "./capture.css",
  "./capture.js",
  "./manager.html",
  "./manager.css",
  "./manager.js",
  "./labeler.html",
  "./labeler.css",
  "./labeler.js",
  "./inspector.html",
  "./inspector.css",
  "./inspector.js",
  "./sources.html",
  "./sources.css",
  "./sources.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./emotion_sources.json",
  "./database_v2_schema.json",
  "./database_v2_example.json",
  "./affectnet_mapping.json",
  "./ferplus_mapping.json",
  "./ckplus_mapping.json",
  "./dfew_mapping.json",
  "./mafw_mapping.json",
  "./ravdess_mapping.json",
  "./cremad_mapping.json",
  "./ferv39k_mapping.json",
  "./casme2_mapping.json",
  "./samm_long_mapping.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  const cache = await caches.open(CACHE_VERSION);
  cache.put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw error;
  }
}
