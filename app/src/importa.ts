import { vociDaTesto, type VoceLetta } from "../../servizio/src/menu";

/**
 * Voci del menu preparate fuori dall'app (per esempio da Claude in chat) e importate.
 *
 * Formato consigliato (JSON):
 *   { "cassetto": "menu", "locale": "Nome del locale", "voci": [
 *       { "sezione": "Primi", "nome": "Tortellini in brodo", "descrizione": "di cappone", "prezzo": "14" } ] }
 * Va bene anche solo l'elenco [ {...}, {...} ], oppure del testo semplice:
 * in quel caso si usano le stesse regole della lettura delle foto.
 */

export interface Importazione {
  voci: VoceLetta[];
  locale?: string;
  formato: "json" | "testo";
}

export class ErroreImportazione extends Error {}

const testo = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function prezzo(v: unknown): string | undefined {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  const s = testo(v)?.replace(/[€\s]|euro/gi, "");
  if (!s || !/^\d{1,4}([.,]\d{1,2})?$/.test(s)) return testo(v);
  const [intero, dec] = s.replace(".", ",").split(",");
  return !dec || /^0+$/.test(dec) ? intero : `${intero},${dec.padEnd(2, "0")}`;
}

function daJson(dati: unknown): Importazione {
  const radice = dati as { voci?: unknown; items?: unknown; locale?: unknown };
  const elenco = Array.isArray(dati) ? dati : Array.isArray(radice?.voci) ? radice.voci : Array.isArray(radice?.items) ? radice.items : undefined;
  if (!elenco) throw new ErroreImportazione("Nel file non trovo l'elenco delle voci.");
  const voci = elenco.flatMap((x): VoceLetta[] => {
    if (typeof x === "string") return testo(x) ? [{ nome: x.trim() }] : [];
    const o = (x ?? {}) as Record<string, unknown>;
    const nome = testo(o.nome) ?? testo(o.name);
    if (!nome) return [];
    return [{
      nome,
      descrizione: testo(o.descrizione) ?? testo(o.description),
      prezzo: prezzo(o.prezzo ?? o.price),
      sezione: testo(o.sezione) ?? testo(o.section),
    }];
  });
  if (!voci.length) throw new ErroreImportazione("Il file non contiene voci con un nome.");
  return { voci, locale: testo(radice?.locale), formato: "json" };
}

export function leggiImportazione(contenuto: string): Importazione {
  const pulito = contenuto.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  if (!pulito) throw new ErroreImportazione("Non c'è niente da importare.");
  if (/^[[{]/.test(pulito)) {
    let dati: unknown;
    try {
      dati = JSON.parse(pulito);
    } catch {
      throw new ErroreImportazione("Il testo sembra JSON ma non è completo: copialo tutto, dalla prima all'ultima parentesi.");
    }
    return daJson(dati);
  }
  // Testo semplice: titoli Markdown ("## Primi") e trattini diventano sezioni e voci.
  const righe = pulito.split(/\r?\n/).map((r) => r.replace(/^#{1,6}\s*/, "").replace(/\*\*/g, "").replace(/\s+[—–-]\s+(?=\d)/, " "));
  const voci = vociDaTesto(righe.join("\n"));
  if (!voci.length) throw new ErroreImportazione("In questo testo non riconosco voci di menu.");
  return { voci, formato: "testo" };
}
