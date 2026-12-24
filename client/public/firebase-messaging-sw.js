/* Service worker for Global.
   - background push notifications (FCM)
   - offline app shell (network-first navigation, cache-first assets)
   It intentionally does not import the Firebase SDK. */

const CACHE = "global-shell-v1";
const SHELL = ["/index.html", "/manifest.json", "/assets/images/logo.png", "/assets/images/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache auth/API helpers or machine-readable metadata.
  if (url.pathname.startsWith("/__/") || url.pathname.startsWith("/.well-known/")) {
    return;
  }

  // Pages: always try the network first so a deploy is picked up, and fall
  // back to the cached shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put("/index.html", copy));
          return response;
        })
        .catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Hashed build assets, fonts and images: cache-first is safe.
  if (
    url.pathname.startsWith("/static/") ||
    /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|css|js)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});

// Only ever open a page of this app: never an external/phishing URL.
const safeUrl = (raw) => {
  try {
    const parsed = new URL(raw || "/notifications", self.location.origin);
    if (parsed.origin !== self.location.origin) return "/notifications";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch (e) {
    return "/notifications";
  }
};

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }
  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || "Global";
  const body = notif.body || data.body || "";
  const url = safeUrl(data.url);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/assets/images/icon-192.png",
      badge: "/assets/images/icon-192.png",
      data: { url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(
    (event.notification.data && event.notification.data.url) || "/"
  );
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(url);
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      })
  );
});
