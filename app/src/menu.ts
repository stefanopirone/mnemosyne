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
