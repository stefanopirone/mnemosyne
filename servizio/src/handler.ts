import type { ConfigServizio } from "./config.js";
import { ErroreMenu, leggiMenuDaLink } from "./menu.js";
import { ErroreRichiesta, cerca, daLink, indirizzo, vicino } from "./servizi.js";
import type { FetchFn } from "./tipi.js";

/**
 * Handler HTTP standard (Request → Response): gira uguale su Cloudflare Workers, Deno, Bun e Node.
 *
 *   POST /vicino  { "lat": 44.49, "lng": 11.34, "raggio"?: 120 }   "Sono qui"
 *   POST /cerca   { "testo": "Osteria ...", "lat"?: ..., "lng"?: ... }
 *   POST /link    { "url": "https://...", "testo"?: "…" }          Maps, TripAdvisor, Booking, TheFork, sito
 *   POST /menu    { "url": "https://..." }                          voci del menu da una pagina web
 *   POST /indirizzo { "testo": "Via …", "citta"?: "Roma" }         l'indirizzo scritto a mano sulla mappa
 *   GET  /salute
 *
 * Tutte rispondono { candidati: Candidato[], note: string[] } (più "letto" per /link).
 */
export function creaHandler(config: ConfigServizio, fetchFn: FetchFn = (i, init) => fetch(i, init)) {
  const cors = {
    "access-control-allow-origin": config.origineCors ?? "*",
    "access-control-allow-methods": "POST, GET, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
  };
  const json = (dati: unknown, status = 200) =>
    new Response(JSON.stringify(dati), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });
  const deps = { fetch: fetchFn, config };

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const { pathname } = new URL(req.url);
    if (pathname === "/salute" && req.method === "GET") return json({ ok: true, google: Boolean(config.googlePlacesApiKey) });
    if (req.method !== "POST" || !["/vicino", "/cerca", "/link", "/menu", "/indirizzo"].includes(pathname)) return json({ errore: "Non trovato" }, 404);

    if (config.tokenAccesso && req.headers.get("authorization") !== `Bearer ${config.tokenAccesso}`) {
      return json({ errore: "Non autorizzato" }, 401);
    }

    let c: Record<string, unknown>;
    try {
      c = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ errore: "Corpo JSON non valido" }, 400);
    }

    try {
      if (pathname === "/vicino") return json(await vicino(c.lat, c.lng, c.raggio, deps));
      if (pathname === "/cerca") return json(await cerca(c.testo, c.lat, c.lng, deps));
      if (pathname === "/menu") return json(await leggiMenuDaLink(c.url, deps));
      if (pathname === "/indirizzo") return json(await indirizzo(c.testo, c.citta, deps));
      return json(await daLink(c.url, deps, c.testo));
    } catch (e) {
      if (e instanceof ErroreRichiesta) return json({ errore: e.message }, 400);
      if (e instanceof ErroreMenu) return json({ errore: e.message, motivo: e.motivo }, 422);
      return json({ errore: "Errore interno", dettaglio: String(e) }, 500);
    }
  };
}
