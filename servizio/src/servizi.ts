import { leggiUrlMaps } from "./fonti/maps.js";
import { leggiAirbnb, leggiBooking, leggiRicercaGoogle, leggiTheFork, leggiTripAdvisor } from "./fonti/siti.js";
import { leggiWeb } from "./fonti/web.js";
import { leggiTestoCondiviso } from "./fonti/condiviso.js";
import { leggiAnnuncioAirbnb, leggiAnteprima } from "./fonti/anteprima.js";
import { seguiRedirect } from "./http.js";
import { categoriaDaTesto, distanzaM } from "./luoghi/categorie.js";
import { cercaGoogle, vicinoGoogle } from "./luoghi/google.js";
import { cercaOsm, cercaParoleInZona, geocodificaOsm, trovaCitta, vicinoOsm } from "./luoghi/osm.js";
import { normalizzaTesto, paroleDistintive, paroleInComune } from "./luoghi/parole.js";
import { formattaIndirizzo, scomponiIndirizzo } from "./indirizzo.js";
import { normalizza, type LinkNormalizzato } from "./normalizza.js";
import type { Candidato, Dipendenze, Letto, Punto, Risposta } from "./tipi.js";

export class ErroreRichiesta extends Error {}

/** Entro questa distanza dal punto letto nel link, un risultato è lo stesso posto. */
const STESSO_POSTO_M = 150;

function punto(lat: unknown, lng: unknown): Punto | undefined {
  return typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

/** Cerca per nome con Google o, senza chiave, con OpenStreetMap. Se Google fallisce si ripiega su OSM. */
async function cercaNome(testo: string, deps: Dipendenze, note: string[], vicinoA?: Punto, raggioM?: number): Promise<Candidato[]> {
  const chiave = deps.config.googlePlacesApiKey;
  if (chiave) {
    try {
      return await cercaGoogle(testo, chiave, deps, vicinoA, raggioM);
    } catch (e) {
      note.push(`${String(e)} — ripiego su OpenStreetMap`);
    }
  }
  try {
    return await cercaOsm(testo, deps, vicinoA);
  } catch (e) {
    note.push(String(e));
    return [];
  }
}

/** POST /cerca { testo, lat?, lng? } */
export async function cerca(testo: unknown, lat: unknown, lng: unknown, deps: Dipendenze): Promise<Risposta> {
  if (typeof testo !== "string" || testo.trim().length < 2) throw new ErroreRichiesta("Scrivi il nome del posto");
  const note: string[] = [];
  const candidati = await cercaNome(testo.trim(), deps, note, punto(lat, lng));
  return { candidati, note };
}

export interface RispostaIndirizzo {
  /** Assente se l'indirizzo sulla mappa non si trova: si tiene quello scritto. */
  trovato?: {
    indirizzo: string;
    lat: number;
    lng: number;
    /** "via": il numero civico non c'è su OpenStreetMap, il punto è sulla via. */
    precisione: "civico" | "via";
  };
  note: string[];
}

/**
 * POST /indirizzo { testo, citta? } — l'indirizzo scritto a mano diventa un punto sulla mappa.
 * Si prova per campi (via e numero, CAP, città), poi senza CAP, poi la sola via, infine il testo libero:
 * basta un pezzo che OpenStreetMap scrive diversamente (CAP, "RM", "Italia") per non trovare nulla.
 */
export async function indirizzo(testo: unknown, citta: unknown, deps: Dipendenze): Promise<RispostaIndirizzo> {
  if (typeof testo !== "string" || testo.trim().length < 3) throw new ErroreRichiesta("Scrivi l'indirizzo");
  const t = testo.trim();
  const nota = typeof citta === "string" ? citta.trim() : "";
  const parti = scomponiIndirizzo(t);
  // "Via Esempio 3" in un posto di Roma: la città la si aggiunge, se non l'hai scritta.
  const luogo = parti.citta && parti.citta !== parti.via ? parti.citta : nota;
  const conCitta = luogo && !normalizzaTesto(t).includes(normalizzaTesto(luogo)) ? `${t}, ${luogo}` : t;

  const tentativi: Record<string, string>[] = [];
  if (parti.via && luogo) {
    const base = { city: luogo, ...(parti.paese ? { country: parti.paese } : {}) };
    const strada = parti.civico ? `${parti.civico} ${parti.via}` : parti.via;
    if (parti.cap) tentativi.push({ ...base, street: strada, postalcode: parti.cap });
    tentativi.push({ ...base, street: strada });
  }
  tentativi.push({ q: conCitta });
  // Ultima prova: la sola via, se il numero civico su OpenStreetMap non c'è
  if (parti.via && luogo && parti.civico) tentativi.push({ city: luogo, street: parti.via });

  const note: string[] = [];
  for (const [n, campi] of tentativi.entries()) {
    if (n > 0) await pausa(deps, 1100); // Nominatim: non più di una richiesta al secondo
    try {
      const g = await geocodificaOsm(campi, deps);
      if (!g) {
        note.push(`non trovato: ${JSON.stringify(campi)}`);
        continue;
      }
      // Senza il civico nel risultato, l'indirizzo da mostrare è quello scritto (in ordine), non quello della sola via.
      const esatto = Boolean(g.civico) || !parti.civico;
      const indirizzo = esatto ? g.indirizzo : formattaIndirizzo({ ...parti, citta: luogo || parti.citta }) ?? g.indirizzo;
      return { trovato: { indirizzo, lat: g.lat, lng: g.lng, precisione: esatto ? "civico" : "via" }, note };
    } catch (e) {
      note.push(String(e));
      return { note };
    }
  }
  return { note };
}

/** POST /vicino { lat, lng, raggio? } — "Sono qui". */
export async function vicino(lat: unknown, lng: unknown, raggio: unknown, deps: Dipendenze): Promise<Risposta> {
  const p = punto(lat, lng);
  if (!p) throw new ErroreRichiesta("Posizione non valida");
  // Il GPS al chiuso sbaglia di decine di metri: raggio tra 60 e 500 m.
  const raggioM = Math.min(500, Math.max(60, typeof raggio === "number" && Number.isFinite(raggio) ? raggio : 120));
  const note: string[] = [];
  const chiave = deps.config.googlePlacesApiKey;
  if (chiave) {
    try {
      return { candidati: await vicinoGoogle(p, raggioM, chiave, deps, note), note };
    } catch (e) {
      note.push(`${String(e)} — ripiego su OpenStreetMap`);
    }
  }
  try {
    return { candidati: await vicinoOsm(p, raggioM, deps), note };
  } catch (e) {
    note.push(String(e));
    return { candidati: [], note };
  }
}

/** Legge il link senza AI: URL, redirect e, solo per i siti delle strutture, la pagina. */
export async function leggiLink(url: string, deps: Dipendenze, note: string[]): Promise<Letto> {
  let n: LinkNormalizzato;
  try {
    n = normalizza(url);
  } catch {
    throw new ErroreRichiesta("Link non valido");
  }
  const originale = n.url;
  if (n.serveRedirect && deps.config.browser) {
    note.push("link breve: dal browser non si può aprire per leggerne la destinazione");
  } else if (n.serveRedirect) {
    const r = await seguiRedirect(n.url, deps.fetch, 6, (u) => {
      try {
        return !normalizza(u).serveRedirect;
      } catch {
        return false;
      }
    });
    note.push(r.catena.length > 1 ? `redirect: ${r.catena.join(" → ")}` : "redirect: link breve non risolto");
    try {
      n = normalizza(r.urlFinale);
    } catch {
      /* resta il link originale */
    }
  }

  const base: Letto = { tipoLink: n.tipo, url: originale, urlFinale: n.url !== originale ? n.url : undefined };
  switch (n.tipo) {
    case "google_maps":
      return { ...base, ...leggiUrlMaps(n.url) };
    case "google_ricerca":
      return { ...base, ...leggiRicercaGoogle(n.url) };
    case "tripadvisor":
      return { ...base, ...leggiTripAdvisor(n.url) };
    case "booking":
      return { ...base, ...leggiBooking(n.url) };
    case "airbnb":
      return { ...base, ...leggiAirbnb(n.url) };
    case "thefork":
      return { ...base, ...leggiTheFork(n.url) };
    default: {
      const letto = await leggiWeb(n.url, deps, note);
      return { ...base, ...letto, urlFinale: letto.urlFinale ?? base.urlFinale };
    }
  }
}

/**
 * POST /link { url, testo? } — dal link ai candidati sulla mappa.
 * testo: quello che accompagnava il link (condiviso da Google Maps: nome e indirizzo).
 */
export async function daLink(url: unknown, deps: Dipendenze, testo?: unknown): Promise<Risposta> {
  if (typeof url !== "string" || !url.trim()) throw new ErroreRichiesta("Manca il link");
  const note: string[] = [];
  const letto = await leggiLink(url, deps, note);
  const condiviso = leggiTestoCondiviso(typeof testo === "string" ? testo : undefined);
  if (condiviso.nome || condiviso.indirizzo) {
    note.push(`dal testo condiviso: ${JSON.stringify(condiviso)}`);
    letto.nome ??= condiviso.nome;
    letto.indirizzo ??= condiviso.indirizzo;
    letto.tipo ??= condiviso.tipo;
    letto.citta ??= scomponiIndirizzo(condiviso.indirizzo).citta;
    letto.categoria ??= categoriaDaTesto(condiviso.tipo) ?? categoriaDaTesto(letto.nome);
  }
  // Un annuncio Airbnb sulla mappa non c'è (e l'indirizzo esatto Airbnb lo dà solo a chi prenota):
  // nome e zona si leggono dall'anteprima della pagina, quando si può; chi salva li conferma o li scrive.
  if (letto.tipoLink === "airbnb") {
    if (deps.config.anteprime) {
      try {
        const a = await leggiAnteprima(letto.urlFinale ?? letto.url, deps);
        const annuncio = a && leggiAnnuncioAirbnb(a);
        if (annuncio) {
          letto.nome ??= annuncio.nome;
          letto.zona = annuncio.zona;
          letto.dettagli = annuncio.dettagli;
        }
        note.push(annuncio ? `anteprima Airbnb: ${JSON.stringify(annuncio)}` : "anteprima Airbnb vuota");
      } catch (e) {
        note.push(String(e));
      }
    }
    return { candidati: [], letto, note };
  }
  const p = punto(letto.lat, letto.lng);

  if (!letto.nome && !p) {
    note.push("dal link non si ricava né un nome né una posizione");
    return { candidati: [], letto, note };
  }

  const query = [letto.nome, letto.indirizzo ?? letto.citta].filter(Boolean).join(", ");
  let candidati = query ? await cercaNome(query, deps, note, p, p ? 300 : undefined) : [];

  if (p) {
    // Con le coordinate del link si tiene in testa il risultato più vicino al pin.
    candidati = candidati
      .map((c) => ({ ...c, distanzaM: c.lat !== undefined && c.lng !== undefined ? distanzaM(p, { lat: c.lat, lng: c.lng }) : undefined }))
      .sort((a, b) => (a.distanzaM ?? 0) - (b.distanzaM ?? 0));
    const vicinoAlPin = candidati[0] && (candidati[0].distanzaM ?? Infinity) <= STESSO_POSTO_M;
    if (!vicinoAlPin) {
      candidati.unshift({
        id: `link:${p.lat},${p.lng}`,
        nome: letto.nome ?? "Posto dal link",
        indirizzo: letto.indirizzo,
        lat: p.lat,
        lng: p.lng,
        categoria: letto.categoria ?? "altro",
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`,
        fonte: "link",
      });
    }
  }

  if (!p && candidati.length === 0 && letto.nome && letto.indirizzo) {
    // Il locale sulla mappa non c'è, ma l'indirizzo sì: il posto va lì, con il nome del link.
    await pausa(deps, 1100);
    const r = await indirizzo(letto.indirizzo, letto.citta, deps);
    note.push(...r.note);
    if (r.trovato) candidati = [{ ...postoDalLink(letto), indirizzo: r.trovato.indirizzo, lat: r.trovato.lat, lng: r.trovato.lng }];
  }
  if (!p && candidati.length === 0 && letto.nome) {
    // Il nome del link non c'è sulla mappa (locale nuovo, o registrato con un altro nome):
    // si cercano nella città i locali con parole del nome in comune, e in fondo si propone il posto così com'è nel link.
    const { simili, citta } = await similiNellaCitta(letto, deps, note);
    candidati = [...simili, postoDalLink(letto, citta)];
  }
  if (letto.tipo) candidati = candidati.map((c) => (c.fonte === "link" ? { ...c, tipo: c.tipo ?? letto.tipo } : c));

  // La categoria letta dal link (es. Hotel_Review su TripAdvisor) vince su un "altro" generico.
  if (letto.categoria) {
    candidati = candidati.map((c) => (c.categoria === "altro" ? { ...c, categoria: letto.categoria! } : c));
  }
  return { candidati, letto, note };
}

const pausa = (deps: Dipendenze, ms: number) => (deps.pausa ?? ((n: number) => new Promise<void>((ok) => setTimeout(ok, n))))(ms);

/** Locali della città con parole del nome in comune, i più somiglianti per primi. */
async function similiNellaCitta(letto: Letto, deps: Dipendenze, note: string[]): Promise<{ simili: Candidato[]; citta?: string }> {
  if (!letto.citta || !letto.nome) return { simili: [] };
  const parole = paroleDistintive(letto.nome, letto.citta);
  try {
    await pausa(deps, 1100); // Nominatim: non più di una richiesta al secondo
    const zona = await trovaCitta(letto.citta, deps);
    if (!zona) {
      note.push(`città non trovata: ${letto.citta}`);
      return { simili: [] };
    }
    if (parole.length === 0) return { simili: [], citta: zona.nome };
    const trovati = await cercaParoleInZona(parole, zona, deps);
    const simili = trovati
      .map((c) => ({ c, punti: paroleInComune(c.nome, parole) * 2 + (letto.categoria && c.categoria === letto.categoria ? 1 : 0) }))
      .filter((x) => x.punti >= 2)
      .sort((a, b) => b.punti - a.punti)
      .slice(0, 6)
      .map((x) => x.c);
    note.push(`nome non trovato: cercate in ${zona.nome} le parole ${parole.join(", ")} (${simili.length} simili)`);
    return { simili, citta: zona.nome };
  } catch (e) {
    note.push(String(e));
    return { simili: [] };
  }
}

/** Il posto come lo descrive il link: nome, città (o indirizzo) e categoria, senza un punto sulla mappa. */
function postoDalLink(letto: Letto, citta?: string): Candidato {
  const dove = (letto.indirizzo ? formattaIndirizzo(scomponiIndirizzo(letto.indirizzo)) : undefined) ?? citta ?? letto.citta;
  const nome = letto.nome ?? "Posto dal link";
  return {
    id: `link:${letto.url}`,
    nome,
    indirizzo: dove,
    categoria: letto.categoria ?? "altro",
    tipo: letto.tipo,
    // Un link di Google Maps apre proprio quel posto; altrimenti lo si cerca per nome
    mapsUrl:
      letto.tipoLink === "google_maps"
        ? letto.url
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([nome, dove].filter(Boolean).join(", "))}`,
    fonte: "link",
  };
}
