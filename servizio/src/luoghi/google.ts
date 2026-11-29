import { chiama, jsonSicuro } from "../http.js";
import type { Candidato, Dipendenze, Punto } from "../tipi.js";
import { categoriaDaTipoGoogle, distanzaM } from "./categorie.js";

const BASE = "https://places.googleapis.com/v1/places";

/** Solo i campi che servono: la field mask decide anche quanto costa ogni chiamata. */
const CAMPI = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.googleMapsUri",
].join(",");

/** Tipi cercati da "Sono qui": dove si mangia, si dorme o si visita. */
export const TIPI_VICINO = [
  "restaurant", "cafe", "bar", "bakery", "meal_takeaway", "coffee_shop", "ice_cream_shop", "pub", "wine_bar",
  "lodging", "tourist_attraction", "museum", "park", "art_gallery", "amusement_park", "campground", "zoo", "aquarium",
];

interface PlaceGoogle {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  primaryType?: string;
  primaryTypeDisplayName?: { text?: string };
  googleMapsUri?: string;
}

export class ErroreGoogle extends Error {
  constructor(public status: number, messaggio: string) {
    super(messaggio);
  }
}

function inCandidati(places: PlaceGoogle[] | undefined, da?: Punto): Candidato[] {
  return (places ?? []).flatMap((p) => {
    const lat = p.location?.latitude;
    const lng = p.location?.longitude;
    const nome = p.displayName?.text;
    if (lat === undefined || lng === undefined || !nome) return [];
    return [{
      id: p.id ?? `google:${lat},${lng}`,
      nome,
      indirizzo: p.formattedAddress,
      lat,
      lng,
      categoria: categoriaDaTipoGoogle(p.primaryType),
      tipo: p.primaryTypeDisplayName?.text,
      mapsUrl: p.googleMapsUri,
      distanzaM: da ? distanzaM(da, { lat, lng }) : undefined,
      fonte: "google" as const,
    }];
  });
}

async function chiamaPlaces(metodo: "searchText" | "searchNearby", corpo: unknown, chiave: string, deps: Dipendenze) {
  const r = await chiama(deps.fetch, `${BASE}:${metodo}`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Goog-Api-Key": chiave, "X-Goog-FieldMask": CAMPI },
    body: JSON.stringify(corpo),
  });
  const j = await jsonSicuro<{ places?: PlaceGoogle[]; error?: { message?: string } }>(r);
  if (!r.ok) throw new ErroreGoogle(r.status, `Google Places ${metodo}: HTTP ${r.status} ${j?.error?.message ?? ""}`.trim());
  return j?.places;
}

/** Ricerca per nome, eventualmente vicino a un punto (es. le coordinate lette da un link). */
export async function cercaGoogle(testo: string, chiave: string, deps: Dipendenze, vicinoA?: Punto, raggioM = 5000): Promise<Candidato[]> {
  const corpo: Record<string, unknown> = { textQuery: testo, languageCode: "it", maxResultCount: 5 };
  if (vicinoA) {
    corpo.locationBias = { circle: { center: { latitude: vicinoA.lat, longitude: vicinoA.lng }, radius: raggioM } };
  }
  return inCandidati(await chiamaPlaces("searchText", corpo, chiave, deps), vicinoA);
}

/** "Sono qui": i posti più vicini, ordinati per distanza. */
export async function vicinoGoogle(p: Punto, raggioM: number, chiave: string, deps: Dipendenze, note: string[]): Promise<Candidato[]> {
  const base = {
    languageCode: "it",
    maxResultCount: 10,
    rankPreference: "DISTANCE",
    locationRestriction: { circle: { center: { latitude: p.lat, longitude: p.lng }, radius: raggioM } },
  };
  try {
    return inCandidati(await chiamaPlaces("searchNearby", { ...base, includedTypes: TIPI_VICINO }, chiave, deps), p);
  } catch (e) {
    // Se Google rifiuta un tipo della lista, meglio tutti i posti che nessuno.
    if (e instanceof ErroreGoogle && e.status === 400) {
      note.push(`${e.message} — riprovo senza filtro sui tipi`);
      return inCandidati(await chiamaPlaces("searchNearby", base, chiave, deps), p);
    }
    throw e;
  }
}
