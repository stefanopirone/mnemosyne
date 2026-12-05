/** Le famiglie di posti che vivete: dove si mangia, dove si dorme, cosa si fa o si visita. */
export type Categoria = "cibo" | "dormire" | "da_fare" | "altro";

export const CATEGORIE: readonly Categoria[] = ["cibo", "dormire", "da_fare", "altro"];

/** Un posto proposto all'utente: lui sceglie quello giusto. */
export interface Candidato {
  /** placeId di Google, "osm:node/123" per OpenStreetMap, "link:..." se viene solo dal link. */
  id: string;
  nome: string;
  indirizzo?: string;
  /** Manca solo per il posto ricavato da un link che sulla mappa non si trova. */
  lat?: number;
  lng?: number;
  categoria: Categoria;
  /** Etichetta leggibile, es. "Ristorante", "Bed and breakfast". */
  tipo?: string;
  mapsUrl?: string;
  /** Distanza in metri dal punto di ricerca, quando c'è. */
  distanzaM?: number;
  telefono?: string;
  /** Il sito del locale. */
  sito?: string;
  fonte: "google" | "osm" | "link";
}

/** Quello che si ricava da un link (Maps, TripAdvisor, Booking, TheFork, sito della struttura). */
export interface Letto {
  tipoLink: TipoLink;
  url: string;
  urlFinale?: string;
  nome?: string;
  indirizzo?: string;
  citta?: string;
  lat?: number;
  lng?: number;
  categoria?: Categoria;
  /** Es. "Ristorante giapponese", dal testo condiviso insieme al link. */
  tipo?: string;
  /** Airbnb: la zona mostrata nell'annuncio e un riassunto (tipo, stanze, voto). */
  zona?: string;
  dettagli?: string;
  /** Date del soggiorno scritte nel link (Airbnb, Booking), AAAA-MM-GG. */
  arrivo?: string;
  partenza?: string;
}

export type TipoLink = "google_maps" | "google_ricerca" | "tripadvisor" | "booking" | "airbnb" | "thefork" | "web";

export interface Risposta {
  candidati: Candidato[];
  /** Solo per /link: cosa si è capito dal link. */
  letto?: Letto;
  note: string[];
}

export interface Config {
  /** Places API (New). Se assente si usa OpenStreetMap (Nominatim per i nomi, Overpass per "Sono qui"). */
  googlePlacesApiKey?: string;
  /** OpenStreetMap chiede uno User-Agent che identifichi l'app. */
  osmUserAgent?: string;
  /**
   * true quando questo codice gira dentro l'app, nel browser del telefono.
   * Niente header personalizzati (farebbero fallire le richieste ad altri siti) e niente redirect da seguire.
   */
  browser?: boolean;
  /**
   * Per le pagine che non si leggono (Airbnb) usa l'anteprima di Microlink (servizio esterno,
   * 50 richieste al giorno senza chiave): il link passa da lì.
   */
  anteprime?: boolean;
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface Dipendenze {
  fetch: FetchFn;
  config: Config;
  /** Attesa tra due richieste a Nominatim (al massimo una al secondo); nei test non aspetta. */
  pausa?: (ms: number) => Promise<void>;
}

export interface Punto {
  lat: number;
  lng: number;
}
