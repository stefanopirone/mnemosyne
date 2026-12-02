import type { Categoria, Letto } from "../tipi.js";

/**
 * TripAdvisor, Booking e TheFork bloccano spesso la lettura automatica delle pagine,
 * ma il nome del posto (e su TripAdvisor anche la città) è scritto nell'URL.
 */

const slugInTesto = (s: string) => decodeURIComponent(s).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

const TIPI_TRIPADVISOR: Record<string, Categoria> = {
  Restaurant_Review: "cibo",
  Hotel_Review: "dormire",
  VacationRentalReview: "dormire",
  Attraction_Review: "da_fare",
  AttractionProductReview: "da_fare",
};

/** Le regioni che TripAdvisor accoda al nome della città ("Rome_Lazio", "Florence_Tuscany"). */
const REGIONE_IN_CODA =
  /\s+(Lazio|Lombardy|Lombardia|Tuscany|Toscana|Veneto|Piedmont|Piemonte|Emilia Romagna|Campania|Sicily|Sicilia|Sardinia|Sardegna|Liguria|Apulia|Puglia|Calabria|Basilicata|Abruzzo|Molise|Marche|Umbria|Trentino Alto Adige|Friuli Venezia Giulia|Valle d Aosta|Aosta Valley)$/i;

/** Es. /Restaurant_Review-g187801-d1234567-Reviews-Osteria_dell_Esempio-Bologna_Province_of_Bologna_Emilia_Romagna.html */
export function leggiTripAdvisor(url: string): Omit<Letto, "tipoLink" | "url"> {
  const p = new URL(url).pathname;
  const m = p.match(/\/([A-Za-z_]+?)-g\d+-d\d+-Reviews-(?:or\d+-)?([^-/]+)-([^/.]+)\.html/);
  if (!m) return {};
  const [, tipo, nome, luogo] = m;
  const regione = slugInTesto(luogo!);
  // "Bologna Province of Bologna Emilia Romagna" → "Bologna"
  // "Rome Lazio" → "Rome"
  const citta = regione.split(/ Province of | Provincia di | Region of | Metropolitan City of /i)[0]?.replace(REGIONE_IN_CODA, "").trim();
  return { nome: slugInTesto(nome!), citta: citta || regione, categoria: TIPI_TRIPADVISOR[tipo!] };
}

/** Es. /hotel/it/hotel-esempio-bologna.it.html */
export function leggiBooking(url: string): Omit<Letto, "tipoLink" | "url"> {
  const m = new URL(url).pathname.match(/\/hotel\/[a-z]{2}\/([^/.]+)/i);
  return m ? { nome: slugInTesto(m[1]!), categoria: "dormire" } : {};
}

/** Es. /ristorante/osteria-dell-esempio-r123456 */
export function leggiTheFork(url: string): Omit<Letto, "tipoLink" | "url"> {
  const m = new URL(url).pathname.match(/\/(?:ristorante|restaurant|restaurante)\/([^/]+?)-r\d+/i);
  return m ? { nome: slugInTesto(m[1]!), categoria: "cibo" } : {};
}

/** Es. google.com/search?q=Osteria+dell'Esempio+Bologna */
export function leggiRicercaGoogle(url: string): Omit<Letto, "tipoLink" | "url"> {
  const q = new URL(url).searchParams.get("q")?.trim();
  return q ? { nome: q } : {};
}
