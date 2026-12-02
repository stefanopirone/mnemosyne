import { chiama, jsonSicuro } from "../http.js";
import type { Candidato, Dipendenze, Punto } from "../tipi.js";
import { formattaIndirizzo } from "../indirizzo.js";
import { categoriaDaTagOsm, contattiOsm, distanzaM, etichettaOsm } from "./categorie.js";

/**
 * Ripiego gratuito su OpenStreetMap quando manca la chiave Google.
 * Nominatim per cercare per nome, Overpass per "Sono qui". Meno preciso sui nomi dei locali, ma senza costi.
 */

/** Lato server ci si presenta con uno User-Agent; nel browser lo mette il browser stesso, insieme al Referer. */
const intestazioni = (deps: Dipendenze): Record<string, string> =>
  deps.config.browser ? {} : { "user-agent": deps.config.osmUserAgent ?? "Cassetto/0.1 (app personale)" };

interface RisultatoNominatim {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  osm_type?: string;
  osm_id?: number;
  address?: Record<string, string | undefined>;
  /** Con extratags=1: cuisine, phone, website… */
  extratags?: Record<string, string | undefined> | null;
}

/** Indirizzo nella forma "Via Irnerio 39a, 40126 Bologna" dai dettagli di Nominatim. */
function indirizzoNominatim(x: RisultatoNominatim): string | undefined {
  const a = x.address;
  if (!a) return x.display_name;
  return (
    formattaIndirizzo({
      via: a.road ?? a.pedestrian ?? a.square ?? a.footway,
      civico: a.house_number,
      cap: a.postcode,
      citta: a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet,
      paese: a.country_code && a.country_code !== "it" ? a.country : undefined,
    }) ?? x.display_name
  );
}

export async function cercaOsm(testo: string, deps: Dipendenze, vicinoA?: Punto): Promise<Candidato[]> {
  const q = new URLSearchParams({ q: testo, format: "jsonv2", limit: "5", addressdetails: "1", extratags: "1", "accept-language": "it" });
  if (vicinoA) {
    const d = 0.2;
    q.set("viewbox", `${vicinoA.lng - d},${vicinoA.lat + d},${vicinoA.lng + d},${vicinoA.lat - d}`);
  }
  const r = await chiama(deps.fetch, `https://nominatim.openstreetmap.org/search?${q}`, { headers: intestazioni(deps) });
  if (!r.ok) throw new Error(`Nominatim: HTTP ${r.status}`);
  const j = (await jsonSicuro<RisultatoNominatim[]>(r)) ?? [];
  return j.flatMap((x) => {
    const lat = Number(x.lat);
    const lng = Number(x.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    const tag = { ...(x.extratags ?? {}), ...(x.category && x.type ? { [x.category]: x.type } : {}) };
    return [{
      id: `osm:${x.osm_type ?? "x"}/${x.osm_id ?? `${lat},${lng}`}`,
      nome: x.name || x.display_name?.split(",")[0] || testo,
      indirizzo: indirizzoNominatim(x),
      lat,
      lng,
      categoria: categoriaDaTagOsm(tag),
      tipo: etichettaOsm(tag),
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      distanzaM: vicinoA ? distanzaM(vicinoA, { lat, lng }) : undefined,
      ...contattiOsm(tag),
      fonte: "osm" as const,
    }];
  });
}

interface ElementoOverpass {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export function queryOverpass(p: Punto, raggioM: number): string {
  const intorno = `(around:${Math.round(raggioM)},${p.lat},${p.lng})`;
  return `[out:json][timeout:10];(
nwr${intorno}["amenity"~"^(restaurant|cafe|bar|pub|fast_food|ice_cream|biergarten|food_court)$"]["name"];
nwr${intorno}["shop"~"^(bakery|pastry|confectionery|wine|deli|ice_cream|chocolate)$"]["name"];
nwr${intorno}["tourism"~"^(hotel|guest_house|hostel|motel|apartment|chalet|camp_site|alpine_hut|attraction|museum|gallery|viewpoint|zoo|theme_park|aquarium)$"]["name"];
);out center tags 40;`;
}

function indirizzoOsm(t: Record<string, string>): string | undefined {
  return formattaIndirizzo({ via: t["addr:street"], civico: t["addr:housenumber"], cap: t["addr:postcode"], citta: t["addr:city"] });
}

export async function vicinoOsm(p: Punto, raggioM: number, deps: Dipendenze): Promise<Candidato[]> {
  const r = await chiama(
    deps.fetch,
    "https://overpass-api.de/api/interpreter",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...intestazioni(deps) },
      body: `data=${encodeURIComponent(queryOverpass(p, raggioM))}`,
    },
    12_000,
  );
  if (!r.ok) throw new Error(`Overpass: HTTP ${r.status}`);
  const j = await jsonSicuro<{ elements?: ElementoOverpass[] }>(r);
  return (j?.elements ?? [])
    .flatMap((e) => {
      const lat = e.lat ?? e.center?.lat;
      const lng = e.lon ?? e.center?.lon;
      const t = e.tags ?? {};
      if (lat === undefined || lng === undefined || !t.name) return [];
      return [{
        id: `osm:${e.type}/${e.id}`,
        nome: t.name,
        indirizzo: indirizzoOsm(t),
        lat,
        lng,
        categoria: categoriaDaTagOsm(t),
        tipo: etichettaOsm(t),
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        distanzaM: distanzaM(p, { lat, lng }),
        ...contattiOsm(t),
        fonte: "osm" as const,
      }];
    })
    .sort((a, b) => (a.distanzaM ?? 0) - (b.distanzaM ?? 0))
    .slice(0, 10);
}

export interface Zona {
  nome: string;
  centro: Punto;
  /** sud, ovest, nord, est */
  box: [number, number, number, number];
}

/** Dove sta una città, con i suoi confini: per cercare i locali solo lì dentro. */
export async function trovaCitta(nome: string, deps: Dipendenze): Promise<Zona | undefined> {
  const q = new URLSearchParams({ q: nome, format: "jsonv2", limit: "1", featureType: "settlement", "accept-language": "it" });
  const r = await chiama(deps.fetch, `https://nominatim.openstreetmap.org/search?${q}`, { headers: intestazioni(deps) });
  if (!r.ok) throw new Error(`Nominatim: HTTP ${r.status}`);
  const x = ((await jsonSicuro<(RisultatoNominatim & { boundingbox?: string[] })[]>(r)) ?? [])[0];
  const b = x?.boundingbox?.map(Number);
  const lat = Number(x?.lat);
  const lng = Number(x?.lon);
  if (!x || !b || b.length !== 4 || b.some((n) => !Number.isFinite(n)) || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  // Nominatim dà [sud, nord, ovest, est]
  return { nome: x.name || nome, centro: { lat, lng }, box: [b[0]!, b[2]!, b[1]!, b[3]!] };
}

export function queryParole(parole: string[], box: Zona["box"]): string {
  const re = parole.map((p) => p.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).join("|");
  const dentro = `(${box.join(",")})`;
  const chiavi = ["amenity", "tourism", "shop", "leisure"];
  return `[out:json][timeout:20];(\n${chiavi.map((k) => `nwr["name"~"${re}",i]["${k}"]${dentro};`).join("\n")}\n);out center tags 80;`;
}

/** I locali della zona che hanno nel nome almeno una delle parole. */
export async function cercaParoleInZona(parole: string[], zona: Zona, deps: Dipendenze): Promise<Candidato[]> {
  const r = await chiama(
    deps.fetch,
    "https://overpass-api.de/api/interpreter",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...intestazioni(deps) },
      body: `data=${encodeURIComponent(queryParole(parole, zona.box))}`,
    },
    25_000,
  );
  if (!r.ok) throw new Error(`Overpass: HTTP ${r.status}`);
  const j = await jsonSicuro<{ elements?: ElementoOverpass[] }>(r);
  return (j?.elements ?? []).flatMap((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const t = e.tags ?? {};
    if (lat === undefined || lng === undefined || !t.name) return [];
    return [{
      id: `osm:${e.type}/${e.id}`,
      nome: t.name,
      indirizzo: indirizzoOsm({ ...t, "addr:city": t["addr:city"] ?? zona.nome }),
      lat,
      lng,
      categoria: categoriaDaTagOsm(t),
      tipo: etichettaOsm(t),
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      ...contattiOsm(t),
      fonte: "osm" as const,
    }];
  });
}

export interface Geocodificato {
  indirizzo: string;
  lat: number;
  lng: number;
  /** Il numero civico di OpenStreetMap, se il risultato è proprio quel portone. */
  civico?: string;
}

/**
 * Da un indirizzo al punto sulla mappa: gli indirizzi su OpenStreetMap ci sono anche quando il locale manca.
 * campi: { q } per il testo libero, oppure { street, city, postalcode } per la ricerca per campi.
 */
export async function geocodificaOsm(campi: Record<string, string>, deps: Dipendenze): Promise<Geocodificato | undefined> {
  const q = new URLSearchParams({ ...campi, format: "jsonv2", limit: "1", addressdetails: "1", "accept-language": "it" });
  const r = await chiama(deps.fetch, `https://nominatim.openstreetmap.org/search?${q}`, { headers: intestazioni(deps) });
  if (!r.ok) throw new Error(`Nominatim: HTTP ${r.status}`);
  const x = ((await jsonSicuro<RisultatoNominatim[]>(r)) ?? [])[0];
  const lat = Number(x?.lat);
  const lng = Number(x?.lon);
  if (!x || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return { indirizzo: indirizzoNominatim(x) ?? Object.values(campi).join(", "), lat, lng, civico: x.address?.house_number };
}
