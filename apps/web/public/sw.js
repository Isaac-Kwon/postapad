// SPDX-License-Identifier: MIT
const CACHE_PREFIX = "postapad-";
const CACHE_NAME = "postapad-assets";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isManualPath(pathname) {
  return pathname === "/manual" || pathname.startsWith("/manual/");
}

async function handleNavigation(request, url) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const exactMatch = await cache.match(request);
    if (exactMatch) {
      return exactMatch;
    }
    // Never fall back to SPA index.html for static /manual/ paths.
    if (!isManualPath(url.pathname)) {
      const scopeUrl = new URL("./", self.registration.scope).href;
      const indexUrl = new URL("./index.html", self.registration.scope).href;
      const shellMatch =
        (await cache.match(indexUrl)) || (await cache.match(scopeUrl));
      if (shellMatch) {
        return shellMatch;
      }
    }
    return new Response("Offline", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function handleStaticOrManual(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "Gateway Timeout" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
    return;
  }

  if (isManualPath(url.pathname)) {
    event.respondWith(handleStaticOrManual(request));
    return;
  }

  event.respondWith(handleStaticOrManual(request));
});
