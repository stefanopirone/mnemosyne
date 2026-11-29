import { chiaveVoce, type VoceLetta } from "../../servizio/src/menu";
import { nuovoId } from "./archivio";
import type { VoceMenu } from "./tipi";

/** Le voci nuove si aggiungono a quelle già salvate: spunte e correzioni fatte a mano restano. */
export function unisci(vecchie: VoceMenu[], nuove: VoceLetta[]): VoceMenu[] {
  const presenti = new Set(vecchie.map((v) => chiaveVoce(v.nome)));
  const aggiunte = nuove
    .filter((v) => !presenti.has(chiaveVoce(v.nome)))
    .map((v) => ({ ...v, id: nuovoId(), preso: false }));
  return [...vecchie, ...aggiunte];
}

/** Le voci importate prendono il posto di quelle lette prima; la spunta resta sui piatti che c'erano già. */
export function sostituisci(vecchie: VoceMenu[], nuove: VoceLetta[]): VoceMenu[] {
  const presi = new Set(vecchie.filter((v) => v.preso).map((v) => chiaveVoce(v.nome)));
  const viste = new Set<string>();
  return nuove.flatMap((v) => {
    const k = chiaveVoce(v.nome);
    if (viste.has(k)) return [];
    viste.add(k);
    return [{ ...v, id: nuovoId(), preso: presi.has(k) }];
  });
}
