import { UA, chiama } from "../http.js";
import type { Dipendenze, Letto } from "../tipi.js";

interface LuogoDichiarato {
  nome?: string;
  indirizzo?: string;
  lat?: number;
  lng?: number;
}

const MAX_HTML = 1_500_000;

const TIPI_LUOGO =
  /^(Restaurant|FoodEstablishment|Hotel|LodgingBusiness|BedAndBreakfast|Hostel|Resort|Motel|LocalBusiness|TouristAttraction|Place|Winery|Brewery|BarOrPub|CafeOrCoffeeShop|Bakery|IceCreamShop|Museum|LandmarksOrHistoricalBuildings|Park|Beach|Campground|Distillery|FastFoodRestaurant)$/;

const ENTITA: Record<string, string> = {
  quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", amp: "&", euro: "€", laquo: "«", raquo: "»",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", middot: "·",
  agrave: "à", aacute: "á", egrave: "è", eacute: "é", igrave: "ì", iacute: "í", ograve: "ò", oacute: "ó",
  ugrave: "ù", uacute: "ú", Agrave: "À", Egrave: "È", Eacute: "É", Igrave: "Ì", Ograve: "Ò", Ugrave: "Ù",
  ccedil: "ç", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß",
};

export function decodificaEntita(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (tutto, nome: string) => ENTITA[nome] ?? tutto);
}

function attributo(tag: string, nome: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  const v = m ? (m[1] ?? m[2] ?? m[3]) : undefined;
  return v === undefined ? undefined : decodificaEntita(v).trim();
}

export interface PaginaAnalizzata {
  titolo?: string;
  descrizione?: string;
  sito?: string;
  luogo?: LuogoDichiarato;
}

type Nodo = Record<string, unknown>;

function tipi(n: Nodo): string[] {
  const t = n["@type"];
  return Array.isArray(t) ? t.map(String) : t ? [String(t)] : [];
}

function indirizzoDa(a: unknown): string | undefined {
  if (typeof a === "string") return a.trim() || undefined;
  if (a && typeof a === "object") {
    const o = a as Nodo;
    const paese = typeof o.addressCountry === "object" && o.addressCountry ? (o.addressCountry as Nodo).name : o.addressCountry;
    const parti = [o.streetAddress, [o.postalCode, o.addressLocality].filter(Boolean).join(" "), o.addressRegion, paese]
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean);
    return parti.join(", ") || undefined;
  }
  return undefined;
}

function numero(v: unknown): number | undefined {
  const x = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(x) ? x : undefined;
}

/** Cerca nei blocchi JSON-LD un oggetto schema.org che descrive un posto (Restaurant, Hotel...). */
function luogoDaJsonLd(blocchi: unknown[]): LuogoDichiarato | undefined {
  const candidati: { luogo: LuogoDichiarato; punti: number }[] = [];
  const visita = (x: unknown, profondita: number): void => {
    if (profondita > 6 || !x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach((y) => visita(y, profondita + 1));
    const n = x as Nodo;
    const eLuogo = tipi(n).some((t) => TIPI_LUOGO.test(t));
    if (eLuogo) {
      const geo = (n.geo ?? {}) as Nodo;
      const luogo: LuogoDichiarato = {
        nome: typeof n.name === "string" ? decodificaEntita(n.name).trim() : undefined,
        indirizzo: indirizzoDa(n.address),
        lat: numero(geo.latitude),
        lng: numero(geo.longitude),
      };
      const punti = (luogo.lat !== undefined && luogo.lng !== undefined ? 2 : 0) + (luogo.indirizzo ? 1 : 0) + (luogo.nome ? 1 : 0);
      if (punti > 0) candidati.push({ luogo, punti });
    }
    for (const v of Object.values(n)) if (v && typeof v === "object") visita(v, profondita + 1);
  };
  visita(blocchi, 0);
  candidati.sort((a, b) => b.punti - a.punti);
  return candidati[0]?.luogo;
}

export function analizzaHtml(html: string): PaginaAnalizzata {
  const meta: Record<string, string> = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const chiave = (attributo(tag, "property") ?? attributo(tag, "name") ?? attributo(tag, "itemprop"))?.toLowerCase();
    const valore = attributo(tag, "content");
    if (chiave && valore && !(chiave in meta)) meta[chiave] = valore;
  }

  const blocchi: unknown[] = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      blocchi.push(JSON.parse(m[1]!.trim()));
    } catch {
      /* JSON-LD malformato: capita spesso, si ignora */
    }
  }

  let luogo = luogoDaJsonLd(blocchi);

  // Coordinate nei meta tag (Open Graph "place", geo.position, ICBM).
  const lat = numero(meta["place:location:latitude"]) ?? numero(meta["og:latitude"]);
  const lng = numero(meta["place:location:longitude"]) ?? numero(meta["og:longitude"]);
  const pos = (meta["geo.position"] ?? meta["icbm"])?.split(/[;,]/).map((s) => numero(s.trim()));
  const [mLat, mLng] = lat !== undefined && lng !== undefined ? [lat, lng] : pos?.length === 2 ? pos : [undefined, undefined];
  if (mLat !== undefined && mLng !== undefined && (luogo?.lat === undefined || luogo.lng === undefined)) {
    luogo = { ...luogo, lat: mLat, lng: mLng };
  }

  const titoloTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return {
    titolo: meta["og:title"] ?? (titoloTag ? decodificaEntita(titoloTag).replace(/\s+/g, " ").trim() : undefined),
    descrizione: meta["og:description"] ?? meta["description"] ?? meta["twitter:description"],
    sito: meta["og:site_name"],
    luogo,
  };
}

/** Da "Hotel Esempio | Sito ufficiale – Bologna" tiene "Hotel Esempio". */
export function nomeDaTitolo(titolo: string): string {
  return titolo.split(/\s+[|–—·•]\s+|\s+-\s+/)[0]!.trim();
}

/** Legge il sito della struttura: dati schema.org (nome, indirizzo, coordinate) o, in mancanza, titolo e sito. */
export async function leggiWeb(url: string, deps: Dipendenze, note: string[]): Promise<Omit<Letto, "tipoLink" | "url">> {
  try {
    const r = await chiama(
      deps.fetch,
      url,
      deps.config.browser
        ? {}
        : { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "it-IT,it;q=0.9,en;q=0.6" } },
    );
    if (!r.ok) {
      note.push(`pagina: HTTP ${r.status}`);
      return {};
    }
    const tipo = r.headers.get("content-type") ?? "";
    if (tipo && !/html|xml/i.test(tipo)) {
      note.push(`pagina non HTML (${tipo})`);
      return {};
    }
    const p = analizzaHtml((await r.text()).slice(0, MAX_HTML));
    const nome = p.luogo?.nome ?? p.sito ?? (p.titolo ? nomeDaTitolo(p.titolo) : undefined);
    return {
      urlFinale: r.url && r.url !== url ? r.url : undefined,
      nome: nome || undefined,
      indirizzo: p.luogo?.indirizzo,
      lat: p.luogo?.lat,
      lng: p.luogo?.lng,
    };
  } catch (e) {
    note.push(`pagina non raggiungibile: ${String(e)}`);
    return {};
  }
}
