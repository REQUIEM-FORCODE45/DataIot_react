// Service Worker mínimo pass-through para habilitar instalación PWA en móviles
// sin cachear respuestas de API ni lecturas en vivo.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/command/") || url.pathname.startsWith("/socket.io/")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
