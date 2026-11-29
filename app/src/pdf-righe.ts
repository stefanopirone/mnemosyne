/**
 * Ricostruisce le righe di testo di una pagina PDF dai pezzi che dà pdf.js (testo + posizione).
 * Nei menu il prezzo sta a destra, staccato dal nome: resta sulla sua riga.
 * Nei menu a due colonne la colonna di destra va letta dopo quella di sinistra.
 */

export interface Pezzo {
  str: string;
  /** x e y del punto di partenza (y cresce verso l'alto, come nei PDF). */
  x: number;
  y: number;
  larghezza: number;
  altezza: number;
}

const iniziaConLettera = (s: string) => /^\p{L}/u.test(s.trim());

/** Pezzi alla stessa altezza (con tolleranza) = stessa riga, dall'alto in basso. */
function inRighe(pezzi: Pezzo[]): Pezzo[][] {
  const ordinati = [...pezzi].sort((a, b) => b.y - a.y || a.x - b.x);
  const righe: Pezzo[][] = [];
  for (const p of ordinati) {
    const r = righe[righe.length - 1];
    const tolleranza = Math.max(2, Math.min(p.altezza, r?.[0]?.altezza ?? p.altezza) * 0.45);
    if (r && Math.abs(r[0]!.y - p.y) <= tolleranza) r.push(p);
    else righe.push([p]);
  }
  for (const r of righe) r.sort((a, b) => a.x - b.x);
  return righe;
}

/**
 * Dove comincia la seconda colonna, se c'è: in almeno tre righe un testo (non un prezzo)
 * parte, staccato da quello che ha a sinistra, dalla stessa x nella metà destra della pagina.
 */
export function confineColonne(righe: Pezzo[][], larghezzaPagina: number): number | undefined {
  const partenze: number[] = [];
  for (const r of righe) {
    for (let k = 0; k < r.length; k++) {
      const p = r[k]!;
      const prima = r[k - 1];
      // Conta anche le righe che iniziano già nella colonna destra (le colonne non sono sempre allineate in altezza).
      const staccato = !prima || p.x - (prima.x + prima.larghezza) > p.altezza * 0.8;
      if (p.x >= larghezzaPagina * 0.35 && iniziaConLettera(p.str) && staccato) partenze.push(p.x);
    }
  }
  let migliore: { x: number; n: number } | undefined;
  for (const x of partenze) {
    const vicine = partenze.filter((y) => Math.abs(y - x) <= 6);
    if (!migliore || vicine.length > migliore.n) migliore = { x: Math.min(...vicine), n: vicine.length };
  }
  return migliore && migliore.n >= 3 ? migliore.x - 2 : undefined;
}

/** Unisce i pezzi di una riga: spazio solo dove c'è aria (pdf.js a volte spezza le parole). */
function unisci(pezzi: Pezzo[]): string {
  let testo = "";
  let fine = -Infinity;
  for (const p of pezzi) {
    const spazio = testo && p.x - fine > p.altezza * 0.15 && !testo.endsWith(" ") && !p.str.startsWith(" ") ? " " : "";
    testo += spazio + p.str;
    fine = p.x + p.larghezza;
  }
  return testo.replace(/\s+/g, " ").trim();
}

export function righeDaPezzi(pezzi: Pezzo[], larghezzaPagina: number): string[] {
  const righe = inRighe(pezzi.filter((p) => p.str.trim()));
  if (!righe.length) return [];
  const confine = confineColonne(righe, larghezzaPagina);
  const colonne = confine === undefined ? [() => true] : [(p: Pezzo) => p.x < confine, (p: Pezzo) => p.x >= confine];
  return colonne.flatMap((nellaColonna) => righe.map((r) => unisci(r.filter(nellaColonna))).filter(Boolean));
}
