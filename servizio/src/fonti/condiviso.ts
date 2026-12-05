import { scomponiIndirizzo } from "../indirizzo.js";

/**
 * Il testo che accompagna un link condiviso, es. da Google Maps sul telefono:
 *   "Sakaba Ie Koji\nVia Emilio Faà di Bruno, 31, 00195 Roma RM\nhttps://maps.app.goo.gl/…"
 * Il link breve dal telefono non si può aprire, ma nome e indirizzo sono già qui.
 */
export interface Condiviso {
  nome?: string;
  indirizzo?: string;
  /** Es. "Ristorante giapponese", quando il testo lo dice. */
  tipo?: string;
}

const URL_RE = /(https?:\/\/|www\.)[^\s<>"']+/gi;
const RUMORE = /★|⭐|\brecensioni\b|\breviews?\b|^\(?\d+([.,]\d+)?\)?$|^\d[.,]\d\b|google maps$|\bairbnb\b|booking\.com/i;
const TIPO = /^(ristorante|pizzeria|trattoria|osteria|hostaria|bar|caff[eè]|pub|bistrot|enoteca|gelateria|pasticceria|panetteria|forno|braceria|sushi|steakhouse|birreria|cocktail bar|wine bar|hotel|albergo|b&b|bed and breakfast|ostello|agriturismo|residence|museo|parco|galleria|teatro|spiaggia|cantina)\b/i;

const sembraIndirizzo = (s: string) => {
  const i = scomponiIndirizzo(s);
  return Boolean(i.via && (i.civico || i.cap || i.citta)) || /\b\d{5}\b/.test(s);
};

export function leggiTestoCondiviso(testo: string | undefined): Condiviso {
  if (!testo?.trim()) return {};
  const parti = testo
    .replace(URL_RE, "\n")
    .split(/\n/)
    .flatMap((r) => r.split(/\s+[·•|]\s+/))
    .map((s) =>
      s
        .trim()
        .replace(/[:\-–]+$/, "")
        .replace(/^(dai un'occhiata a|guarda|check out)\s+/i, "")
        .replace(/\s+(su|on) google maps$/i, "")
        .trim(),
    )
    .filter((s) => s.length > 1);
  const out: Condiviso = {};
  for (const p of parti) {
    if (RUMORE.test(p)) continue;
    if (!out.indirizzo && sembraIndirizzo(p)) out.indirizzo = p;
    else if (!out.nome) out.nome = p;
    else if (!out.tipo && TIPO.test(p)) out.tipo = p;
  }
  return out;
}
