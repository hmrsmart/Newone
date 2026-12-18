importScripts("https://storage.googleapis.com/workbox-cdn/releases/6.2.0/workbox-sw.js");

workbox.setConfig({ debug: false });

const {
    routing: { registerRoute, setCatchHandler },
    strategies: { CacheFirst, NetworkFirst, StaleWhileRevalidate },
    cacheableResponse: { CacheableResponse, CacheableResponsePlugin },
    expiration: { ExpirationPlugin, CacheExpiration },
    precaching: { matchPrecache, precacheAndRoute },
} = workbox;

precacheAndRoute([{ url: "/offline.html", revision: null }]);

const SENSITIVE_PATH_PREFIXES = [
    "/api/",
    "/auth/",
    "/uploads/",
    "/oldfiles/",
    "/login",
    "/logout",
    "/oauth2/",
];

const isSensitiveRequest = (url) =>
    url.origin === self.location.origin &&
    SENSITIVE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));

// Always fetch sensitive/authenticated endpoints directly from the network
registerRoute(
    ({ url }) => isSensitiveRequest(url),
    new workbox.strategies.NetworkOnly()
);

// Only fall back to the offline page on failed navigations without caching user HTML
registerRoute(
    ({ request, url }) => request.mode === "navigate" && !isSensitiveRequest(url),
    new workbox.strategies.NetworkOnly()
);

// Cache Google Fonts
registerRoute(
    ({ url }) =>
        url.origin === "https://fonts.googleapis.com" ||
        url.origin === "https://fonts.gstatic.com",
    new StaleWhileRevalidate({
        cacheName: "pwa-google-fonts",
        plugins: [new ExpirationPlugin({ maxEntries: 20 })],
    })
);

// Cache public images only (exclude authenticated uploads)
registerRoute(
    ({ request, url }) => request.destination === "image" && !isSensitiveRequest(url),
    new CacheFirst({
        cacheName: "pwa-images",
        plugins: [
            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
            new ExpirationPlugin({
                maxEntries: 60,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
            }),
        ],
    })
);

// Cache public CSS, JS, Manifest, and Web Worker (exclude sensitive routes)
registerRoute(
    ({ request, url }) =>
        !isSensitiveRequest(url) &&
        (request.destination === "script" ||
            request.destination === "style" ||
            request.destination === "manifest" ||
            request.destination === "worker"),
    new StaleWhileRevalidate({
        cacheName: "pwa-static-assets",
        plugins: [
            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
            new ExpirationPlugin({
                maxEntries: 32,
                maxAgeSeconds: 24 * 60 * 60, // 24 hours
            }),
        ],
    })
);

// Catch routing errors, like if the user is offline
setCatchHandler(async ({ event }) => {
    // Return the precached offline page if a document is being requested
    if (event.request.destination === "document") {
        return matchPrecache("/offline.html");
    }

    return Response.error();
});

