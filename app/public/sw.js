// Fa aprire l'app anche senza campo: tiene in cache i file dell'app (non le tile della mappa, non OpenStreetMap).
const CACHE = "cassetto-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((chiavi) => Promise.all(chiavi.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Pagina: prima la rete (così arrivano gli aggiornamenti), senza rete la copia salvata.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put("./", copia));
          return r;
        })
        .catch(() => caches.match("./")),
    );
    return;
  }

  // File con nome versionato (JS, CSS, font, icone): dalla cache, aggiornati in background.
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const salvato = await c.match(req);
      const dallaRete = fetch(req)
        .then((r) => {
          if (r.ok) c.put(req, r.clone());
          return r;
        })
        .catch(() => salvato);
      return salvato ?? dallaRete;
    }),
  );
});
