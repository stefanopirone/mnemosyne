import { chiaveVoce, type VoceLetta } from "../../servizio/src/menu";
import { nuovoId } from "./archivio";
import type { VoceMenu } from "./tipi";

/** Porzioni ordinate di una voce (anche per i dati salvati quando c'era solo la spunta). */
export const porzioni = (v: Pick<VoceMenu, "quantita" | "preso">): number => v.quantita ?? (v.preso ? 1 : 0);

/** Le voci nuove si aggiungono a quelle già salvate: spunte e correzioni fatte a mano restano. */
export function unisci(vecchie: VoceMenu[], nuove: VoceLetta[]): VoceMenu[] {
  const presenti = new Set(vecchie.map((v) => chiaveVoce(v.nome)));
  const aggiunte = nuove
    .filter((v) => !presenti.has(chiaveVoce(v.nome)))
    .map((v) => ({ ...v, id: nuovoId(), quantita: 0 }));
  return [...vecchie, ...aggiunte];
}

/** Le voci importate prendono il posto di quelle lette prima; le porzioni restano sui piatti che c'erano già. */
export function sostituisci(vecchie: VoceMenu[], nuove: VoceLetta[]): VoceMenu[] {
  const ordinate = new Map(vecchie.filter((v) => porzioni(v) > 0).map((v) => [chiaveVoce(v.nome), porzioni(v)]));
  const viste = new Set<string>();
  return nuove.flatMap((v) => {
    const k = chiaveVoce(v.nome);
    if (viste.has(k)) return [];
    viste.add(k);
    return [{ ...v, id: nuovoId(), quantita: ordinate.get(k) ?? 0 }];
  });
}
