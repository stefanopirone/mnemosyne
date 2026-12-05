import { ErroreMenu, leggiMenuDaLink, type MenuLetto } from "../../servizio/src/menu";
import { cerca as cercaDiretto, daLink as linkDiretto, indirizzo as indirizzoDiretto, vicino as vicinoDiretto, type RispostaIndirizzo } from "../../servizio/src/servizi";
import type { Dipendenze } from "../../servizio/src/tipi";
import { rispostaDemo } from "./demo";
import type { Candidato, Punto } from "./tipi";

const SERVIZIO = (import.meta.env.VITE_SERVIZIO_URL as string | undefined)?.replace(/\/$/, "");
const TOKEN = import.meta.env.VITE_CASSETTO_TOKEN as string | undefined;

/** Modalità dimostrativa: posti inventati, nessuna rete (npm run demo, oppure ?demo nell'URL). */
export const inDemo =
  import.meta.env.VITE_DEMO === "1" || (typeof location !== "undefined" && new URLSearchParams(location.search).has("demo"));

/**
 * Tre modi di trovare i posti:
 * - demo: posti inventati;
 * - servizio: se VITE_SERVIZIO_URL è impostato (Google Places, chiave al sicuro sul server);
 * - diretto: altrimenti. La stessa logica del servizio gira nel telefono e interroga OpenStreetMap.
 */
export const modo: "demo" | "servizio" | "diretto" = inDemo ? "demo" : SERVIZIO ? "servizio" : "diretto";

export interface RispostaCandidati {
  candidati: Candidato[];
  /** Solo per i link: cosa si è capito dal link. */
  letto?: {
    url?: string;
    nome?: string;
    categoria?: Candidato["categoria"];
    tipoLink?: string;
    tipo?: string;
    /** Airbnb: zona dell'annuncio e riassunto (tipo, stanze, voto). */
    zona?: string;
    dettagli?: string;
    /** Date del soggiorno scritte nel link (Airbnb, Booking). */
    arrivo?: string;
    partenza?: string;
  };
  note: string[];
}

export class ErroreServizio extends Error {}

const NIENTE_RETE = "Niente connessione. Puoi aggiungere il posto a mano e sistemarlo dopo.";

// anteprime: gli annunci Airbnb si leggono dall'anteprima di Microlink (il link passa da lì)
const depsDirette: Dipendenze = { fetch: (u, init) => fetch(u, init), config: { browser: true, anteprime: true } };

async function diretto(percorso: string, c: Record<string, unknown>): Promise<RispostaCandidati> {
  try {
    if (percorso === "/vicino") return await vicinoDiretto(c.lat, c.lng, c.raggio, depsDirette);
    if (percorso === "/cerca") return await cercaDiretto(c.testo, c.lat, c.lng, depsDirette);
    return await linkDiretto(c.url, depsDirette, c.testo);
  } catch (e) {
    throw new ErroreServizio(navigator.onLine === false ? NIENTE_RETE : (e as Error).message);
  }
}

async function remoto(percorso: string, corpo: Record<string, unknown>): Promise<RispostaCandidati> {
  let r: Response;
  try {
    r = await fetch(`${SERVIZIO}${percorso}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new ErroreServizio(NIENTE_RETE);
  }
  const j = (await r.json().catch(() => ({}))) as Partial<RispostaCandidati> & { errore?: string };
  if (!r.ok) throw new ErroreServizio(j.errore ?? `Il servizio ha risposto ${r.status}`);
  return { candidati: j.candidati ?? [], letto: j.letto, note: j.note ?? [] };
}

function post(percorso: string, corpo: Record<string, unknown>): Promise<RispostaCandidati> {
  if (modo === "demo") return rispostaDemo(percorso, corpo);
  if (modo === "servizio") return remoto(percorso, corpo);
  return diretto(percorso, corpo);
}

export type MotivoMenu = ErroreMenu["motivo"] | "rete";

export class ErroreLetturaMenu extends Error {
  constructor(
    public motivo: MotivoMenu,
    messaggio: string,
  ) {
    super(messaggio);
  }
}

const MENU_DEMO: MenuLetto = {
  fonte: "schema.org",
  note: ["demo"],
  voci: [
    { nome: "Tagliere di salumi e formaggi", prezzo: "16", sezione: "Antipasti" },
    { nome: "Tortellini in brodo", descrizione: "di cappone", prezzo: "14", sezione: "Primi" },
    { nome: "Tagliatelle al ragù", prezzo: "13", sezione: "Primi" },
    { nome: "Zuppa inglese", prezzo: "6", sezione: "Dolci" },
  ],
};

async function menu(url: string): Promise<MenuLetto> {
  if (modo === "demo") return new Promise((ok) => setTimeout(() => ok(MENU_DEMO), 500));
  if (modo === "diretto") {
    try {
      return await leggiMenuDaLink(url, depsDirette);
    } catch (e) {
      if (e instanceof ErroreMenu) throw new ErroreLetturaMenu(e.motivo, e.message);
      throw new ErroreLetturaMenu("rete", NIENTE_RETE);
    }
  }
  let r: Response;
  try {
    r = await fetch(`${SERVIZIO}/menu`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new ErroreLetturaMenu("rete", NIENTE_RETE);
  }
  const j = (await r.json().catch(() => ({}))) as Partial<MenuLetto> & { errore?: string; motivo?: MotivoMenu };
  if (!r.ok) throw new ErroreLetturaMenu(j.motivo ?? "non_trovato", j.errore ?? `Il servizio ha risposto ${r.status}`);
  return { voci: j.voci ?? [], fonte: j.fonte ?? "testo", note: j.note ?? [] };
}

/** L'indirizzo scritto a mano diventa un punto sulla mappa (OpenStreetMap). */
async function indirizzo(testo: string, citta?: string): Promise<RispostaIndirizzo> {
  if (modo === "demo") {
    await new Promise((ok) => setTimeout(ok, 300));
    return { trovato: { indirizzo: citta && !testo.includes(citta) ? `${testo}, ${citta}` : testo, lat: 44.4949, lng: 11.3431, precisione: "civico" }, note: ["demo"] };
  }
  if (modo === "servizio") {
    let r: Response;
    try {
      r = await fetch(`${SERVIZIO}/indirizzo`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
        body: JSON.stringify({ testo, citta }),
      });
    } catch {
      throw new ErroreServizio(NIENTE_RETE);
    }
    const j = (await r.json().catch(() => ({}))) as Partial<RispostaIndirizzo> & { errore?: string };
    if (!r.ok) throw new ErroreServizio(j.errore ?? `Il servizio ha risposto ${r.status}`);
    return { trovato: j.trovato, note: j.note ?? [] };
  }
  try {
    return await indirizzoDiretto(testo, citta, depsDirette);
  } catch (e) {
    throw new ErroreServizio(navigator.onLine === false ? NIENTE_RETE : (e as Error).message);
  }
}

export const api = {
  menu,
  indirizzo,
  vicino: (p: Punto, raggio: number) => post("/vicino", { lat: p.lat, lng: p.lng, raggio }),
  cerca: (testo: string, vicinoA?: Punto) => post("/cerca", { testo, lat: vicinoA?.lat, lng: vicinoA?.lng }),
  /** testo: quello che accompagnava il link (da Google Maps: nome e indirizzo). */
  link: (url: string, testo?: string) => post("/link", { url, testo }),
};

/** Un link o un nome? Decide quale chiamata fare dal campo "Nome o link". */
export function sembraLink(testo: string): boolean {
  return /^(https?:\/\/|www\.)/i.test(testo.trim()) || /\b(maps\.app\.goo\.gl|share\.google)\b/i.test(testo);
}

export function primoLink(testo: string): string | undefined {
  return testo.match(/(https?:\/\/|www\.)[^\s<>"']+/i)?.[0]?.replace(/[).,;:!?]+$/, "");
}

/** I link brevi di Maps non dicono il nome del posto: dal telefono non si possono aprire per leggerlo. */
export function eLinkBreve(testo: string): boolean {
  return /\b(maps\.app\.goo\.gl|goo\.gl\/maps|share\.google|g\.co)\//i.test(testo);
}
