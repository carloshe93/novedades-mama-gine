// Cambia VERSION al modificar la app (no hace falta al publicar artículos nuevos).
const VERSION = "mamaygine-2";
const APP = ["./", "app.css", "app.js", "manifest.webmanifest", "icono-180.png", "icono-192.png", "icono-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION)
  .then(c => c.addAll([...APP, "novedades.json"].map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("mamaygine-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const copia = async (c, req) => {
  const r = await c.match(req, { ignoreSearch: true });
  if (!r) return Response.error();
  const h = new Headers(r.headers); h.set("X-Copia", "1");
  return new Response(await r.blob(), { status: r.status, headers: h });
};
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    if (u.pathname.endsWith("/novedades.json")) {
      // Primero la red (8 s como máximo); si falla, la última copia válida.
      try {
        const r = await fetch(e.request, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(r.status);
        await r.clone().json();
        await c.put("novedades.json", r.clone());
        return r;
      } catch { return copia(c, "novedades.json"); }
    }
    return (await c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});
