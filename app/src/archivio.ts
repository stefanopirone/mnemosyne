import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Foto, Menu, Posto } from "./tipi";

/**
 * Tutto resta sul telefono (IndexedDB): funziona anche senza campo, in fondo a una trattoria.
 * Ogni posto ha id e data di modifica: è già pronto per una futura sincronizzazione tra i due telefoni.
 */

interface CassettoDB extends DBSchema {
  posti: { key: string; value: Posto; indexes: { aggiornatoIl: string; placeId: string } };
  foto: { key: string; value: Foto; indexes: { postoId: string } };
}

let db: Promise<IDBPDatabase<CassettoDB>> | undefined;

export function apri(nome = "cassetto"): Promise<IDBPDatabase<CassettoDB>> {
  db ??= openDB<CassettoDB>(nome, 1, {
    upgrade(d) {
      const posti = d.createObjectStore("posti", { keyPath: "id" });
      posti.createIndex("aggiornatoIl", "aggiornatoIl");
      posti.createIndex("placeId", "placeId");
      d.createObjectStore("foto", { keyPath: "id" }).createIndex("postoId", "postoId");
    },
  });
  return db;
}

/** Solo per i test: riparte da un database nuovo. */
export async function chiudiPerTest() {
  (await db)?.close();
  db = undefined;
}

export const nuovoId = () => crypto.randomUUID();
const adesso = () => new Date().toISOString();

/** I più recenti in cima: data della visita, altrimenti data di inserimento. */
export async function elencaPosti(): Promise<Posto[]> {
  const tutti = await (await apri()).getAll("posti");
  const chiave = (p: Posto) => p.visitatoIl ?? p.creatoIl.slice(0, 10);
  return tutti.sort((a, b) => chiave(b).localeCompare(chiave(a)) || b.creatoIl.localeCompare(a.creatoIl));
}

export async function leggiPosto(id: string): Promise<Posto | undefined> {
  return (await apri()).get("posti", id);
}

export async function trovaPerPlaceId(placeId: string): Promise<Posto | undefined> {
  return (await apri()).getFromIndex("posti", "placeId", placeId);
}

export async function creaPosto(dati: Omit<Posto, "id" | "creatoIl" | "aggiornatoIl" | "foto" | "commento"> & Partial<Pick<Posto, "commento">>): Promise<Posto> {
  const ora = adesso();
  const p: Posto = { commento: "", ...dati, id: nuovoId(), foto: [], creatoIl: ora, aggiornatoIl: ora };
  await (await apri()).put("posti", p);
  return p;
}

export async function aggiornaPosto(id: string, modifiche: Partial<Omit<Posto, "id" | "creatoIl" | "foto">>): Promise<Posto> {
  const d = await apri();
  const tx = d.transaction("posti", "readwrite");
  const p = await tx.store.get(id);
  if (!p) throw new Error("Posto non trovato");
  const nuovo: Posto = { ...p, ...modifiche, aggiornatoIl: adesso() };
  await tx.store.put(nuovo);
  await tx.done;
  return nuovo;
}

/** Modifica il menu partendo da quello salvato adesso (due spunte veloci non si sovrascrivono). */
export async function aggiornaMenu(id: string, modifica: (m: Menu) => Menu): Promise<Posto> {
  const d = await apri();
  const tx = d.transaction("posti", "readwrite");
  const p = await tx.store.get(id);
  if (!p) throw new Error("Posto non trovato");
  const nuovo: Posto = { ...p, menu: modifica(p.menu ?? menuVuoto()), aggiornatoIl: adesso() };
  await tx.store.put(nuovo);
  await tx.done;
  return nuovo;
}

/** Un posto "da provare" diventa un posto dove siete stati, oggi. */
export async function segnaVisitato(id: string, data: string): Promise<Posto> {
  const d = await apri();
  const tx = d.transaction("posti", "readwrite");
  const p = await tx.store.get(id);
  if (!p) throw new Error("Posto non trovato");
  // Le date salvate quando era "da provare" erano solo quelle della ricerca: non sono il soggiorno
  const { stato: _stato, soggiorno: _soggiorno, ...resto } = p;
  const nuovo: Posto = { ...resto, visitatoIl: p.visitatoIl ?? data, aggiornatoIl: adesso() };
  await tx.store.put(nuovo);
  await tx.done;
  return nuovo;
}

export async function eliminaPosto(id: string): Promise<void> {
  const d = await apri();
  const tx = d.transaction(["posti", "foto"], "readwrite");
  const foto = await tx.objectStore("foto").index("postoId").getAllKeys(id);
  await Promise.all([...foto.map((k) => tx.objectStore("foto").delete(k)), tx.objectStore("posti").delete(id)]);
  await tx.done;
}

export type FotoPreparata = Pick<Foto, "immagine" | "miniatura" | "larghezza" | "altezza">;

export const menuVuoto = (): Menu => ({ voci: [], foto: [] });

/** Aggiunge le foto e le accoda al posto (o al suo menu), nella stessa transazione. */
export async function aggiungiFoto(postoId: string, foto: FotoPreparata[], dove: "posto" | "menu" = "posto"): Promise<Posto> {
  const d = await apri();
  const tx = d.transaction(["posti", "foto"], "readwrite");
  const posti = tx.objectStore("posti");
  const p = await posti.get(postoId);
  if (!p) throw new Error("Posto non trovato");
  const ora = adesso();
  const nuove = foto.map((f) => ({ ...f, id: nuovoId(), postoId, creatoIl: ora }));
  for (const f of nuove) await tx.objectStore("foto").put(f);
  const ids = nuove.map((f) => f.id);
  const menu = p.menu ?? menuVuoto();
  const aggiornato: Posto =
    dove === "menu"
      ? { ...p, menu: { ...menu, foto: [...menu.foto, ...ids] }, aggiornatoIl: ora }
      : { ...p, foto: [...p.foto, ...ids], aggiornatoIl: ora };
  await posti.put(aggiornato);
  await tx.done;
  return aggiornato;
}

export async function eliminaFoto(postoId: string, fotoId: string): Promise<Posto> {
  const d = await apri();
  const tx = d.transaction(["posti", "foto"], "readwrite");
  const p = await tx.objectStore("posti").get(postoId);
  if (!p) throw new Error("Posto non trovato");
  await tx.objectStore("foto").delete(fotoId);
  const aggiornato: Posto = {
    ...p,
    foto: p.foto.filter((f) => f !== fotoId),
    menu: p.menu ? { ...p.menu, foto: p.menu.foto.filter((f) => f !== fotoId) } : undefined,
    aggiornatoIl: adesso(),
  };
  await tx.objectStore("posti").put(aggiornato);
  await tx.done;
  return aggiornato;
}

export async function leggiFoto(id: string): Promise<Foto | undefined> {
  return (await apri()).get("foto", id);
}

/** Chiede al sistema di non cancellare i dati quando manca spazio. */
export async function chiediPersistenza(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
