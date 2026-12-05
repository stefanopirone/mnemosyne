import type { Categoria, Letto } from "../tipi.js";

/**
 * TripAdvisor, Booking e TheFork bloccano spesso la lettura automatica delle pagine,
 * ma il nome del posto (e su TripAdvisor anche la città) è scritto nell'URL.
 */

const PICCOLE = new Set(["di", "da", "del", "dello", "della", "dei", "degli", "delle", "dell", "al", "alla", "e", "in", "con", "sul", "sulla"]);

/** "palazzo-di-prova" → "Palazzo di Prova"; i nomi già con le maiuscole (TripAdvisor) restano come sono. */
const slugInTesto = (s: string) => {
  const t = decodeURIComponent(s).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (t !== t.toLowerCase()) return t;
  return t
    .split(" ")
    .map((w, i) => (i > 0 && PICCOLE.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
};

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
const dataIso = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined);
const dueCifre = (n: string | null) => (n ? n.padStart(2, "0") : "");

/** Es. /hotel/it/palazzo-esempio.it.html?checkin=2026-12-08&checkout=2026-12-13 */
export function leggiBooking(url: string): Omit<Letto, "tipoLink" | "url"> {
  const u = new URL(url);
  const q = u.searchParams;
  // Booking scrive le date in due modi: checkin=AAAA-MM-GG oppure checkin_year/_month/_monthday
  const data = (k: string) =>
    dataIso(q.get(k)) ?? dataIso(q.get(`${k}_year`) && `${q.get(`${k}_year`)}-${dueCifre(q.get(`${k}_month`))}-${dueCifre(q.get(`${k}_monthday`))}`);
  const date = { arrivo: data("checkin"), partenza: data("checkout") };
  const m = u.pathname.match(/\/hotel\/[a-z]{2}\/([^/.]+)/i);
  return { ...(m ? { nome: slugInTesto(m[1]!) } : {}), categoria: "dormire", ...togliVuoti(date) };
}

/**
 * Es. airbnb.it/rooms/670859292300877481?check_in=2026-12-08&check_out=2026-12-13
 * Nell'indirizzo non c'è né il nome dell'annuncio né il luogo, e la pagina dal telefono non si legge:
 * restano la categoria e le date.
 */
export function leggiAirbnb(url: string): Omit<Letto, "tipoLink" | "url"> {
  const q = new URL(url).searchParams;
  return { categoria: "dormire", tipo: "Airbnb", ...togliVuoti({ arrivo: dataIso(q.get("check_in")), partenza: dataIso(q.get("check_out")) }) };
}

const togliVuoti = <T extends Record<string, unknown>>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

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
