/**
 * Parole che distinguono un locale dagli altri: "Sakaba di Koji Nakai" → sakaba, koji, nakai.
 * Servono quando il nome scritto nel link non è quello che c'è sulla mappa ("Sakaba Ie Koji").
 */

const VUOTE = new Set([
  "il", "lo", "la", "le", "gli", "un", "una", "di", "da", "del", "dello", "della", "dei", "degli", "delle", "dal", "dalla", "al", "allo", "alla",
  "ai", "agli", "alle", "in", "con", "per", "e", "ed", "the", "of", "and", "de", "du", "des", "les", "el", "los", "las", "y",
  "ristorante", "trattoria", "osteria", "hostaria", "pizzeria", "enoteca", "locanda", "bistrot", "bistro", "bar", "caffe", "cafe", "pub",
  "restaurant", "hotel", "albergo", "residence", "resort", "agriturismo", "bed", "breakfast", "b&b", "bb", "camere", "rooms", "museo", "museum",
]);

export const normalizzaTesto = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const tokens = (s: string) => normalizzaTesto(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Al più quattro parole, di almeno tre lettere, senza articoli e nomi generici; le parole della città non contano. */
export function paroleDistintive(nome: string, citta?: string): string[] {
  const escluse = new Set(citta ? tokens(citta) : []);
  const viste = new Set<string>();
  return tokens(nome)
    .filter((t) => t.length >= 3 && !VUOTE.has(t) && !escluse.has(t) && /\p{L}/u.test(t) && !viste.has(t) && viste.add(t))
    .slice(0, 4);
}

/** Quante delle parole cercate sono l'inizio di una parola del nome. */
export function paroleInComune(nome: string, parole: string[]): number {
  const t = tokens(nome);
  return parole.filter((p) => t.some((x) => x.startsWith(p))).length;
}
