import { decodificaEntita } from "./fonti/web.js";
import { UA, chiama } from "./http.js";
import type { Dipendenze } from "./tipi.js";

/**
 * Dal menu (testo letto da una foto, o pagina web) alle voci.
 * Niente AI: regole sulla forma tipica dei menu italiani — sezioni ("Primi", "Dolci"),
 * piatto con prezzo in fondo alla riga, descrizione in minuscolo sotto il nome.
 * Il risultato è una bozza: nell'app le voci si correggono a mano.
 */

export interface VoceLetta {
  nome: string;
  prezzo?: string;
  descrizione?: string;
  sezione?: string;
}

export interface MenuLetto {
  voci: VoceLetta[];
  fonte: "schema.org" | "testo" | "nessuna";
  note: string[];
}

const SEZIONI_NOTE =
  /^(antipast[oi]|primi( piatti)?|secondi( piatti)?|contorni|dolci|dessert|pizze?( bianche| rosse| speciali| classiche| gourmet)?|bevande|vini( rossi| bianchi)?|birre|bollicine|insalat[ae]|piatti unici|carne|pesce|di terra|di mare|crudi|fritti|taglieri|panini|focacce|caffetteria|caffè|amari|liquori|cocktails?|aperitiv[oi]|menu( degustazione| bambini| del giorno)?|degustazione|bambini|specialità|i nostri piatti|stuzzichini|zuppe|bruschette|salumi e formaggi|formaggi|gelati|soft drinks?|analcolici|acque?)\b/i;

const RUMORE = /(\btel\b|\btel\.|telefono|cell\.|www\.|https?:|@|p\.\s?iva|partita iva|orari|aperto|chiuso il|prenotazion|seguici|instagram|facebook|wi-?fi|allergen|surgelat|abbattut|\*\s*prodotto)/i;

/** Prezzo in fondo alla riga: "14", "14,50", "€ 14", "14€", "E 14" (l'OCR legge spesso € come E). */
const RE_PREZZO = /(?:^|[\s.·_-])(?:[€Ee]\s?)?(\d{1,3}(?:[.,]\d{1,2})?)\s?(?:€|euro|eur)?\s*[.,-]*$/i;

const lettere = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

function normalizzaPrezzo(p: string): string {
  const [intero, dec] = p.replace(".", ",").split(",");
  if (!dec || /^0+$/.test(dec)) return intero!;
  return `${intero},${dec.padEnd(2, "0")}`;
}

/** Pulisce una riga di OCR: puntini di guida, caratteri spuri ai bordi, spazi. */
function pulisci(riga: string): string {
  return riga
    .replace(/[|¦]/g, " ")
    .replace(/(\.\s?){3,}|_{2,}|-{3,}|…+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s•·*\-–—>]+/, "")
    .trim();
}

function eSezione(riga: string): boolean {
  if (riga.length > 40 || /[,;]$/.test(riga) || lettere(riga) < 3) return false;
  if (SEZIONI_NOTE.test(riga)) return true;
  const l = riga.match(/\p{L}/gu) ?? [];
  const maiuscole = l.filter((c) => c === c.toUpperCase() && c !== c.toLowerCase()).length;
  return l.length >= 4 && maiuscole / l.length > 0.8;
}

const iniziaMinuscola = (s: string) => /^[\p{Ll}(]/u.test(s);

/** "ANTIPASTI" → "Antipasti" */
function nomeSezione(s: string): string {
  const t = s.replace(/[:.]+$/, "").trim();
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
}

export function vociDaTesto(testo: string): VoceLetta[] {
  const voci: VoceLetta[] = [];
  let sezione: string | undefined;
  let sospeso: string | undefined; // nome letto senza prezzo, in attesa di capire cosa segue

  const aggiungi = (v: VoceLetta) => {
    const nome = v.nome.replace(/[:.\s-]+$/, "").trim();
    if (lettere(nome) < 3 || nome.length > 90) return;
    if (lettere(nome) / nome.length < 0.5) return;
    voci.push({ ...v, nome, sezione });
  };
  const chiudiSospeso = () => {
    if (sospeso) aggiungi({ nome: sospeso });
    sospeso = undefined;
  };

  for (const grezza of testo.split(/\r?\n/)) {
    const riga = pulisci(grezza);
    if (!riga || RUMORE.test(riga)) continue;

    const m = riga.match(RE_PREZZO);
    const prezzo = m ? normalizzaPrezzo(m[1]!) : undefined;
    const resto = m ? riga.slice(0, m.index).replace(/[\s€-]+$/, "").trim() : riga;

    // Righe con meno di tre lettere e senza prezzo: rumore dell'OCR.
    if (!prezzo && lettere(riga) < 3) continue;

    if (prezzo && !resto) {
      // Solo un prezzo: va alla voce sospesa, o all'ultima voce che non ce l'ha.
      if (sospeso) {
        aggiungi({ nome: sospeso, prezzo });
        sospeso = undefined;
      } else {
        const ultima = voci[voci.length - 1];
        if (ultima && !ultima.prezzo) ultima.prezzo = prezzo;
      }
      continue;
    }

    if (prezzo) {
      if (sospeso && iniziaMinuscola(resto)) {
        aggiungi({ nome: sospeso, descrizione: resto, prezzo });
        sospeso = undefined;
      } else {
        chiudiSospeso();
        aggiungi({ nome: resto, prezzo });
      }
      continue;
    }

    if (eSezione(riga)) {
      chiudiSospeso();
      sezione = nomeSezione(riga);
      continue;
    }

    if (iniziaMinuscola(riga)) {
      // Descrizione: della voce sospesa o dell'ultima aggiunta.
      if (sospeso) sospeso = `${sospeso} ${riga}`;
      else {
        const ultima = voci[voci.length - 1];
        if (ultima) ultima.descrizione = ultima.descrizione ? `${ultima.descrizione} ${riga}` : riga;
      }
      continue;
    }

    chiudiSospeso();
    sospeso = riga;
  }
  chiudiSospeso();

  // Stessa voce letta due volte (foto sovrapposte): si tiene la prima.
  const viste = new Set<string>();
  return voci.filter((v) => {
    const k = chiaveVoce(v.nome);
    if (viste.has(k)) return false;
    viste.add(k);
    return true;
  });
}

/** Per riconoscere la stessa voce tra due letture: minuscole, senza accenti e punteggiatura. */
export function chiaveVoce(nome: string): string {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

type Nodo = Record<string, unknown>;
const tipiDi = (n: Nodo) => (Array.isArray(n["@type"]) ? (n["@type"] as unknown[]).map(String) : [String(n["@type"] ?? "")]);

function prezzoDa(offerte: unknown): string | undefined {
  const o = (Array.isArray(offerte) ? offerte[0] : offerte) as Nodo | undefined;
  const p = o?.price ?? o?.lowPrice;
  if (typeof p === "number") return normalizzaPrezzo(String(p));
  if (typeof p === "string" && /\d/.test(p)) return normalizzaPrezzo(p.replace(/[^\d.,]/g, ""));
  return undefined;
}

/** Menu in schema.org (Menu → MenuSection → MenuItem): quando il sito lo pubblica, è il dato più pulito. */
export function vociDaJsonLd(blocchi: unknown[]): VoceLetta[] {
  const voci: VoceLetta[] = [];
  const visita = (x: unknown, sezione: string | undefined, prof: number): void => {
    if (prof > 12 || !x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach((y) => visita(y, sezione, prof + 1));
    const n = x as Nodo;
    const tipi = tipiDi(n);
    if (tipi.includes("MenuItem") && typeof n.name === "string") {
      voci.push({
        nome: decodificaEntita(n.name).trim(),
        descrizione: typeof n.description === "string" ? decodificaEntita(n.description).trim() || undefined : undefined,
        prezzo: prezzoDa(n.offers),
        sezione,
      });
      return;
    }
    const nuovaSezione = tipi.includes("MenuSection") && typeof n.name === "string" ? decodificaEntita(n.name).trim() : sezione;
    for (const v of Object.values(n)) if (v && typeof v === "object") visita(v, nuovaSezione, prof + 1);
  };
  visita(blocchi, undefined, 0);
  return voci;
}

/** Testo visibile di una pagina, una riga per blocco. */
export function testoDaHtml(html: string): string {
  return decodificaEntita(
    html
      .replace(/<(script|style|noscript|svg|head|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|dt|dd|td|th)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((r) => r.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function menuDaHtml(html: string): MenuLetto {
  const blocchi: unknown[] = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      blocchi.push(JSON.parse(m[1]!.trim()));
    } catch {
      /* JSON-LD rotto: si ignora */
    }
  }
  const strutturate = vociDaJsonLd(blocchi);
  if (strutturate.length) return { voci: strutturate, fonte: "schema.org", note: [] };
  // In una pagina c'è tanto altro testo: si tengono solo le righe con un prezzo, e solo se sono un menu.
  const conPrezzo = vociDaTesto(testoDaHtml(html)).filter((v) => v.prezzo);
  const voci = conPrezzo.length >= 2 ? conPrezzo : [];
  return { voci, fonte: voci.length ? "testo" : "nessuna", note: [] };
}

export class ErroreMenu extends Error {
  constructor(
    public motivo: "bloccato" | "pdf" | "non_trovato" | "vuoto",
    messaggio: string,
  ) {
    super(messaggio);
  }
}

/** POST /menu { url } — legge le voci da una pagina web. */
export async function leggiMenuDaLink(url: unknown, deps: Dipendenze): Promise<MenuLetto> {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url.trim())) throw new ErroreMenu("non_trovato", "Link non valido");
  let r: Response;
  try {
    r = await chiama(
      deps.fetch,
      url.trim(),
      deps.config.browser ? {} : { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "it-IT,it;q=0.9" } },
      12_000,
    );
  } catch {
    throw new ErroreMenu("bloccato", "Il sito non si lascia leggere dal telefono.");
  }
  if (!r.ok) throw new ErroreMenu("non_trovato", `Il sito ha risposto ${r.status}.`);
  const tipo = r.headers.get("content-type") ?? "";
  if (/pdf/i.test(tipo) || /\.pdf($|\?)/i.test(url)) throw new ErroreMenu("pdf", "Il menu è un PDF.");
  const menu = menuDaHtml((await r.text()).slice(0, 2_000_000));
  if (!menu.voci.length) throw new ErroreMenu("vuoto", "In questa pagina non trovo le voci del menu.");
  return menu;
}
