/* Service worker mínimo: permite instalar la app y abrir la pantalla aunque haya mala cobertura.
 * Los datos NUNCA se guardan aquí: las peticiones a Supabase no pasan por la caché. */
const CACHE = "doggy-v41-botones-resumen-historial";
const BASICOS = ["./", "index.html", "historial.js", "atras.js", "taller.js", "manifest.json", "manifest-taller.json", "icon-192-v2.png", "icon-512-v2.png", "favicon-v2.png", "logo-gestion.png", "logo-registro.png", "logo-facturas.png", "logo-taller.png", "icon-taller-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
/* Librería de Supabase (viene de internet): se guarda en la caché la primera vez y después se usa desde ahí,
   así la app no se queda esperando si ese servidor va lento o falla. La dirección lleva la versión fija. */
const LIBRERIA = (u) => /\/@supabase\/supabase-js@/.test(u.pathname) && (u.hostname === "cdn.jsdelivr.net" || u.hostname === "unpkg.com");
const ESPERA_RED_MS = 6000;
self.addEventListener("fetch", (e) => {
  const peticion = e.request;
  if (peticion.method !== "GET") return;
  const url = new URL(peticion.url);
  if (LIBRERIA(url)) {
    e.respondWith(
      caches.match(peticion).then((guardada) => {
        if (guardada) return guardada;
        return fetch(peticion).then((respuesta) => {
          if (respuesta.ok || respuesta.type === "opaque") { const copia = respuesta.clone(); caches.open(CACHE).then((c) => c.put(peticion, copia)); }
          return respuesta;
        });
      })
    );
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Primero la red (para que los cambios se vean al momento); si tarda más de unos segundos o no hay conexión, la caché.
  const red = fetch(peticion).then((respuesta) => {
    if (respuesta.ok) {
      const copia = respuesta.clone();
      caches.open(CACHE).then((c) => c.put(peticion, copia));
    }
    return respuesta;
  });
  const cache = () => caches.match(peticion).then((r) => r || caches.match("index.html"));
  const limite = new Promise((resolver) => setTimeout(() => resolver(caches.match(peticion)), ESPERA_RED_MS));
  e.respondWith(
    Promise.race([red, limite]).then((r) => r || red).catch(() => cache())
  );
});
