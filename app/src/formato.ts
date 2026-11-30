import { scomponiIndirizzo } from "../../servizio/src/indirizzo";

const DATA = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });

/** "2026-11-28" → "28 novembre 2026" */
export function formattaData(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const [a, m, g] = iso.slice(0, 10).split("-").map(Number);
  if (!a || !m || !g) return undefined;
  return DATA.format(new Date(a, m - 1, g));
}

export function oggi(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Città dell'indirizzo, qualunque sia la fonte (Google, OpenStreetMap, indirizzi già salvati). */
export function localita(indirizzo: string | undefined): string | undefined {
  return scomponiIndirizzo(indirizzo).citta;
}

/** Via e civico, senza CAP e città. */
export function via(indirizzo: string | undefined): string | undefined {
  const i = scomponiIndirizzo(indirizzo);
  return [i.via, i.civico].filter(Boolean).join(" ") || undefined;
}
