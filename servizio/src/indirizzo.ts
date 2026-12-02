/**
 * Indirizzi da fonti diverse (Google, Nominatim, Overpass) in una forma sola: via, civico, CAP, città.
 * Serve a mostrare "dove sta" un posto a colpo d'occhio, anche per gli indirizzi già salvati.
 */

export interface IndirizzoScomposto {
  via?: string;
  civico?: string;
  cap?: string;
  citta?: string;
  /** Solo se non è l'Italia. */
  paese?: string;
}

const PAESI = new Set([
  "italia", "italy", "san marino", "città del vaticano", "france", "francia", "españa", "spagna", "spain", "portugal", "portogallo",
  "deutschland", "germania", "germany", "österreich", "austria", "schweiz", "suisse", "svizzera", "switzerland", "ísland", "islanda",
  "iceland", "kenya", "united kingdom", "regno unito", "ελλάδα", "grecia", "greece", "hrvatska", "croazia", "slovenija", "slovenia",
  "nederland", "paesi bassi", "belgique", "belgië", "belgio", "united states", "stati uniti",
]);

const REGIONI = new Set([
  "abruzzo", "basilicata", "calabria", "campania", "emilia-romagna", "friuli-venezia giulia", "friuli venezia giulia", "lazio", "liguria",
  "lombardia", "marche", "molise", "piemonte", "puglia", "sardegna", "sicilia", "toscana", "trentino-alto adige", "trentino-alto adige/südtirol",
  "umbria", "valle d'aosta", "valle d'aosta/vallée d'aoste", "veneto",
]);

const VIA = /^(via|viale|v\.le|piazza|p\.zza|piazzale|corso|c\.so|largo|vicolo|vico|strada|str\.|contrada|c\.da|lungomare|lungotevere|borgo|calle|salita|traversa|località|loc\.|frazione|fraz\.|circonvallazione|rampa|riva|fondamenta|campo|stradone|galleria)\b/i;
const CIVICO = /^\d{1,4}\s*[a-z]?(\s*\/\s*\w+)?$/i;
const CAP_CITTA = /^(\d{5})\s+(.+?)(?:\s+[A-Z]{2})?$/;

export function scomponiIndirizzo(testo: string | undefined): IndirizzoScomposto {
  if (!testo?.trim()) return {};
  const parti = testo.split(",").map((s) => s.trim()).filter(Boolean);
  const out: IndirizzoScomposto = {};

  const ultima = parti[parti.length - 1]?.toLowerCase();
  if (parti.length > 1 && ultima && PAESI.has(ultima)) {
    const paese = parti.pop()!;
    if (!/^(italia|italy)$/i.test(paese)) out.paese = paese;
  }

  // Google e il nostro formato: "40124 Bologna BO"
  const iCapCitta = parti.findIndex((p) => CAP_CITTA.test(p));
  if (iCapCitta >= 0) {
    const m = parti[iCapCitta]!.match(CAP_CITTA)!;
    out.cap = m[1];
    out.citta = m[2]!.trim();
    // TripAdvisor: "00195 Roma Italia", senza virgola prima del paese
    const paese = [...PAESI].find((x) => out.citta!.toLowerCase().endsWith(` ${x}`));
    if (paese) {
      if (!/^(italia|italy)$/i.test(paese)) out.paese = out.citta.slice(-paese.length);
      out.citta = out.citta.slice(0, -paese.length - 1).replace(/\s+[A-Z]{2}$/, "").trim();
    }
  } else {
    // Nominatim: "..., Bologna, Emilia-Romagna, 40126"
    const iCap = parti.findIndex((p) => /^\d{5}$/.test(p));
    if (iCap >= 0) out.cap = parti[iCap];
    // La città è l'ultima parte che non è CAP, regione, civico o via.
    const candidate = parti.filter((p, i) => i !== iCap && !REGIONI.has(p.toLowerCase()) && !CIVICO.test(p) && !VIA.test(p));
    if (candidate.length) out.citta = candidate[candidate.length - 1];
  }

  const iVia = parti.findIndex((p) => VIA.test(p));
  if (iVia >= 0) {
    const via = parti[iVia]!;
    const finale = via.match(/^(.*?)\s+(\d{1,4}\s*[a-z]?(?:\s*\/\s*\w+)?)$/i);
    if (finale && VIA.test(finale[1]!)) {
      out.via = finale[1];
      out.civico = finale[2]!.replace(/\s+/g, "");
    } else {
      out.via = via;
      // Civico prima (Nominatim: "39a, Via Irnerio") o dopo (Google: "Via Irnerio, 39a").
      const prima = parti[iVia - 1];
      const dopo = parti[iVia + 1];
      const civico = [dopo, prima].find((p) => p !== undefined && CIVICO.test(p));
      if (civico) out.civico = civico.replace(/\s+/g, "");
    }
  }
  if (out.citta && out.via && out.citta === out.via) delete out.citta;
  if (!out.citta && !out.via && parti.length === 1) out.citta = parti[0];
  return out;
}

/** "Via Irnerio 39a, 40126 Bologna" (+ paese se fuori dall'Italia). */
export function formattaIndirizzo(i: IndirizzoScomposto): string | undefined {
  const strada = [i.via, i.civico].filter(Boolean).join(" ");
  const luogo = [i.cap, i.citta].filter(Boolean).join(" ");
  const parti = [strada, luogo, i.paese].filter(Boolean);
  return parti.length ? parti.join(", ") : undefined;
}
