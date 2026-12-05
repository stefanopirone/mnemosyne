import type { TipoLink } from "./tipi.js";

export interface LinkNormalizzato {
  tipo: TipoLink;
  url: string;
  /** Link breve: va risolto seguendo i redirect prima di leggerlo. */
  serveRedirect: boolean;
}

const RE_URL = /https?:\/\/[^\s<>"'«»]+/i;

/** Il "Condividi" spesso manda "Guarda qui https://..." : prende il primo link. */
export function estraiUrl(testo: string): string | undefined {
  const m = testo.match(RE_URL);
  return m ? m[0].replace(/[).,;:!?]+$/, "") : undefined;
}

export function sembraUrl(testo: string): boolean {
  return RE_URL.test(testo) || /^(www\.|maps\.app\.goo\.gl|share\.google)/i.test(testo.trim());
}

/** Host senza www./m./mobile. — serve solo per riconoscere il sito. */
export function hostBase(u: URL): string {
  return u.hostname.toLowerCase().replace(/^(www|m|mobile|web)\./, "");
}

const TRACCIAMENTO = /^(utm_.*|fbclid|gclid|igsh|igshid|mibextid|mc_cid|mc_eid|_hsenc|_hsmi|si|aid|label|sid)$/i;

const AIRBNB_UTILI = new Set(["check_in", "check_out", "adults", "children", "infants", "pets"]);

export function isGoogleMaps(u: URL): boolean {
  const h = hostBase(u);
  if (h === "maps.app.goo.gl") return true;
  if (h === "goo.gl" && u.pathname.startsWith("/maps")) return true;
  if (/^maps\.google\.[a-z.]+$/.test(h)) return true;
  return /^google\.[a-z.]+$/.test(h) && u.pathname.startsWith("/maps");
}

export function normalizza(input: string): LinkNormalizzato {
  const testo = input.trim();
  const u = new URL(/^https?:\/\//i.test(testo) ? testo : `https://${testo}`);
  u.hash = "";
  const h = hostBase(u);

  // Link "ponte" di Google e Facebook: si va direttamente alla destinazione.
  const ponte =
    (/^google\.[a-z.]+$/.test(h) && u.pathname === "/url" && (u.searchParams.get("q") || u.searchParams.get("url"))) ||
    ((h === "l.facebook.com" || h === "l.instagram.com") && u.searchParams.get("u"));
  if (ponte && /^https?:\/\//i.test(ponte)) return normalizza(ponte);

  if (isGoogleMaps(u)) {
    return { tipo: "google_maps", url: u.toString(), serveRedirect: h === "maps.app.goo.gl" || h === "goo.gl" };
  }
  // share.google e g.co sono i link brevi dell'app Google: portano a una ricerca o a Maps.
  if (h === "share.google" || h === "g.co") return { tipo: "google_ricerca", url: u.toString(), serveRedirect: true };
  if (/^google\.[a-z.]+$/.test(h) && u.pathname === "/search") return { tipo: "google_ricerca", url: u.toString(), serveRedirect: false };

  for (const k of [...u.searchParams.keys()]) if (TRACCIAMENTO.test(k)) u.searchParams.delete(k);
  if (/^tripadvisor\.[a-z.]+$/.test(h)) return { tipo: "tripadvisor", url: u.toString(), serveRedirect: false };
  if (h === "booking.com") return { tipo: "booking", url: u.toString(), serveRedirect: false };
  if (/^airbnb\.[a-z.]+$/.test(h) || h === "abnb.me") {
    // Dei parametri di Airbnb restano solo date e ospiti; il resto è tracciamento della condivisione.
    for (const k of [...u.searchParams.keys()]) if (!AIRBNB_UTILI.has(k)) u.searchParams.delete(k);
    return { tipo: "airbnb", url: u.toString(), serveRedirect: h === "abnb.me" || u.pathname.startsWith("/slink") };
  }
  if (/^(thefork|lafourchette)\.[a-z.]+$/.test(h)) return { tipo: "thefork", url: u.toString(), serveRedirect: false };
  return { tipo: "web", url: u.toString(), serveRedirect: false };
}
