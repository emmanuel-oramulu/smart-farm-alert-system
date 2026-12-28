const CACHE_NAME = "fieldnote-shell-v1";
const APP_SHELL = ["./", "./index.html", "./app.css", "./app.js", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("fieldnote-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("./index.html")) || Response.error()));
    return;
  }
  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch (error) {
    console.warn("Ignored a push notification with invalid JSON.", error);
    return;
  }
  if (!payload || typeof payload !== "object") {
    console.warn("Ignored a push notification with an unexpected payload.");
    return;
  }
  const title = typeof payload.title === "string" ? payload.title : "Field alert";
  const body = typeof payload.body === "string" ? payload.body : "Your farm conditions have changed.";
  let target = self.registration.scope;
  if (typeof payload.url === "string" && payload.url !== "/") {
    try {
      const url = new URL(payload.url, self.registration.scope);
      if (url.origin === self.location.origin) target = url.href;
    } catch (error) {
      console.warn("Ignored an invalid URL in a push notification.", error);
    }
  }
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "./icon.svg",
    badge: "./icon.svg",
    data: { url: target },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) return existing.focus();
      if (typeof target === "string" && target.startsWith(self.location.origin)) return self.clients.openWindow(target);
      return self.clients.openWindow(self.location.origin);
    }),
  );
});
