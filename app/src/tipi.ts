export type Categoria = "cibo" | "dormire" | "da_fare" | "altro";

export const CATEGORIE: { id: Categoria; nome: string }[] = [
  { id: "cibo", nome: "Mangiare" },
  { id: "dormire", nome: "Dormire" },
  { id: "da_fare", nome: "Fare e vedere" },
  { id: "altro", nome: "Altro" },
];

export const nomeCategoria = (c: Categoria) => CATEGORIE.find((x) => x.id === c)?.nome ?? "Altro";

/** Un posto che avete vissuto. */
export interface Posto {
  id: string;
  nome: string;
  indirizzo?: string;
  /** Senza coordinate il posto resta in lista ma non compare sulla mappa. */
  lat?: number;
  lng?: number;
  categoria: Categoria;
  tipo?: string;
  placeId?: string;
  mapsUrl?: string;
  /** Il link da cui è stato aggiunto (sito della struttura, TripAdvisor...). */
  link?: string;
  commento: string;
  /** 1-5, facoltativo. */
  voto?: number;
  /**
   * Date del soggiorno, AAAA-MM-GG (dai link Airbnb e Booking, o scritte a mano).
   * Per i posti vissuti l'arrivo è visitatoIl; qui conta la partenza.
   */
  soggiorno?: { arrivo?: string; partenza?: string };
  /** Dai dati della mappa (OpenStreetMap), quando ci sono. */
  telefono?: string;
  sito?: string;
  /** Il cuore: i posti da ritrovare per primi. */
  preferito?: boolean;
  /** Data della visita, AAAA-MM-GG. */
  visitatoIl?: string;
  /** Id delle foto, in ordine. */
  foto: string[];
  /** Il menu salvato: le voci restano anche se il menu online cambia. */
  menu?: Menu;
  /** "desiderato" = ancora da provare. Assente = ci siete stati. */
  stato?: "desiderato";
  /** Perché ci volete andare. */
  nota?: string;
  /** Dove l'avete visto: link al post o all'articolo, oppure testo ("consigliato da…"). */
  fonte?: string;
  creatoIl: string;
  aggiornatoIl: string;
}

export interface VoceMenu {
  id: string;
  nome: string;
  prezzo?: string;
  descrizione?: string;
  sezione?: string;
  /** Porzioni ordinate: 0 o assente = non ordinata. */
  quantita?: number;
  /** Versioni precedenti: spunta sì/no, letta come una porzione. */
  preso?: boolean;
}

export interface Menu {
  voci: VoceMenu[];
  /** Id delle foto del menu (stesso archivio delle foto del posto). */
  foto: string[];
  link?: string;
  /** Quando sono state lette le voci, AAAA-MM-GG. */
  lettoIl?: string;
}

export interface Foto {
  id: string;
  postoId: string;
  /** Lato lungo massimo 1600 px, JPEG. */
  immagine: Blob;
  /** Lato lungo massimo 360 px, per liste e griglie. */
  miniatura: Blob;
  larghezza: number;
  altezza: number;
  creatoIl: string;
}

/** Proposta del servizio: l'utente sceglie quella giusta. */
export interface Candidato {
  id: string;
  nome: string;
  indirizzo?: string;
  /** Manca solo per il posto ricavato da un link che sulla mappa non si trova. */
  lat?: number;
  lng?: number;
  categoria: Categoria;
  tipo?: string;
  mapsUrl?: string;
  distanzaM?: number;
  telefono?: string;
  sito?: string;
  fonte: "google" | "osm" | "link";
}

export interface Punto {
  lat: number;
  lng: number;
}
