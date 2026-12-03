
const CACHE_NAME = "kalooki-score-tracker-v1.01";
const APP_BASE = new URL("./", self.location).href;

const APP_FILES = [
    "./",
    "./index.html",
    "./manifest.json",
    "./css/style.css",
    "./assets/kalooki-icon-192.png",
    "./assets/kalooki-icon-512.png",
    "./js/app.js",
    "./js/backup.js",
    "./js/finances.js",
    "./js/games.js",
    "./js/helpers.js",
    "./js/players.js",
    "./js/state.js",
    "./js/statistics.js",
    "./js/storage.js",
    "./js/tournaments.js"
].map(path => new URL(path, APP_BASE).href);


// Install: cache all application files.
self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(APP_FILES);
        await self.skipWaiting();
    })());
});


// Activate: remove outdated caches.
self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames
                .filter(name =>
                    name.startsWith("kalooki-score-tracker-") &&
                    name !== CACHE_NAME
                )
                .map(name => caches.delete(name))
        );

        await self.clients.claim();
    })());
});


// Fetch: use the network when possible, cached files offline.
self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (
        request.method !== "GET" ||
        url.origin !== self.location.origin
    ) {
        return;
    }

    // Page navigation: network first, then cached app shell.
    if (request.mode === "navigate") {
        event.respondWith((async () => {
            try {
                const response = await fetch(request);

                if (response.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    cache.put(
                        new URL("./index.html", APP_BASE).href,
                        response.clone()
                    );
                }

                return response;
            } catch {
                return (
                    await caches.match(
                        new URL("./index.html", APP_BASE).href
                    )
                ) ?? Response.error();
            }
        })());

        return;
    }

    // JavaScript, CSS and other static files: cache first.
    event.respondWith((async () => {
        const cached = await caches.match(request);

        if (cached) return cached;

        try {
            const response = await fetch(request);

            if (response.ok) {
                const cache = await caches.open(CACHE_NAME);
                cache.put(request, response.clone());
            }

            return response;
        } catch {
            return Response.error();
        }
    })());
});
