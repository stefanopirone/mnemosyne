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

const MESE_ANNO = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" });
const GIORNO_MESE = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" });
const daIso = (iso: string) => {
  const [a, m, g] = iso.slice(0, 10).split("-").map(Number);
  return a && m && g ? new Date(a, m - 1, g) : undefined;
};

/** "8–13 dicembre 2026", "28 novembre – 3 dicembre 2026", "28 dicembre 2026 – 3 gennaio 2027". */
export function formattaPeriodo(dal: string | undefined, al: string | undefined): string | undefined {
  const a = dal ? daIso(dal) : undefined;
  const b = al ? daIso(al) : undefined;
  if (!a) return formattaData(al) && `fino al ${formattaData(al)}`;
  if (!b || b.getTime() <= a.getTime()) return formattaData(dal);
  if (a.getFullYear() !== b.getFullYear()) return `${formattaData(dal)} – ${formattaData(al)}`;
  if (a.getMonth() !== b.getMonth()) return `${GIORNO_MESE.format(a)} – ${GIORNO_MESE.format(b)} ${b.getFullYear()}`;
  return `${a.getDate()}–${b.getDate()} ${MESE_ANNO.format(b)}`;
}

/** Quando: per i posti vissuti la visita (e la partenza), per quelli da provare le date previste. */
export function quandoPosto(p: { stato?: string; visitatoIl?: string; soggiorno?: { arrivo?: string; partenza?: string } }): string | undefined {
  return p.stato === "desiderato"
    ? p.soggiorno?.arrivo || p.soggiorno?.partenza
      ? formattaPeriodo(p.soggiorno.arrivo, p.soggiorno.partenza)
      : undefined
    : formattaPeriodo(p.visitatoIl, p.soggiorno?.partenza);
}

/** Una zona scritta a mano ("Trastevere, Roma"): quello che non è la città, quando la via non c'è. */
export function zona(indirizzo: string | undefined): string | undefined {
  if (!indirizzo) return undefined;
  const i = scomponiIndirizzo(indirizzo);
  if (i.via || i.cap) return undefined;
  return (
    indirizzo
      .split(",")
      .map((x) => x.trim())
      .filter((x) => x && x !== i.citta && !/^(italia|italy)$/i.test(x))
      .join(", ") || undefined
  );
}
