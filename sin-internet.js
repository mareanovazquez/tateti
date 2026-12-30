"use strict";

// Guarda una copia del juego en el dispositivo. Con internet se usa siempre la versión
// publicada (y se actualiza la copia); sin internet, la copia.
const COPIA = "tateti";
const ARCHIVOS = [
  "./",
  "index.html",
  "estilos.css",
  "juego.js",
  "manifest.webmanifest",
  "fuentes/atkinson-hyperlegible-latin-400-normal.woff2",
  "fuentes/atkinson-hyperlegible-latin-700-normal.woff2",
  "iconos/icono.svg",
  "iconos/icono-180.png",
  "iconos/icono-192.png",
  "iconos/icono-512.png",
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(COPIA).then((copia) => copia.addAll(ARCHIVOS)));
});

self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(responder(e));
});

async function responder(e) {
  const copia = await caches.open(COPIA);
  try {
    const respuesta = await fetch(e.request);
    if (respuesta.ok) e.waitUntil(copia.put(e.request, respuesta.clone()));
    return respuesta;
  } catch (error) {
    const guardada = await copia.match(e.request, { ignoreSearch: true });
    if (guardada) return guardada;
    throw error;
  }
}
