import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import * as a from "../src/archivio";

const blob = (n: number) => new Blob([new Uint8Array(n)], { type: "image/jpeg" });
const foto = () => ({ immagine: blob(300), miniatura: blob(30), larghezza: 1600, altezza: 1200 });

beforeEach(async () => {
  await a.chiudiPerTest();
  await new Promise((ok) => {
    const r = indexedDB.deleteDatabase("cassetto");
    r.onsuccess = r.onerror = ok;
  });
});

describe("archivio sul telefono", () => {
  it("crea, legge, aggiorna un posto", async () => {
    const p = await a.creaPosto({ nome: "Osteria dell'Esempio", categoria: "cibo", lat: 44.49, lng: 11.34, placeId: "ChIJ_x", visitatoIl: "2026-11-28" });
    expect(p.commento).toBe("");
    expect(p.foto).toEqual([]);
    const q = await a.aggiornaPosto(p.id, { commento: "Tortellini in brodo", voto: 5 });
    expect(q.aggiornatoIl >= p.aggiornatoIl).toBe(true);
    expect((await a.leggiPosto(p.id))?.commento).toBe("Tortellini in brodo");
    expect((await a.trovaPerPlaceId("ChIJ_x"))?.id).toBe(p.id);
  });

  it("ordine: visita più recente prima", async () => {
    await a.creaPosto({ nome: "Vecchio", categoria: "cibo", visitatoIl: "2025-06-01" });
    await a.creaPosto({ nome: "Nuovo", categoria: "dormire", visitatoIl: "2026-11-28" });
    await a.creaPosto({ nome: "Senza data", categoria: "altro" });
    expect((await a.elencaPosti()).map((p) => p.nome)).toEqual(["Senza data", "Nuovo", "Vecchio"]);
  });

  it("foto: aggiunta in ordine, eliminazione, e cancellazione a cascata", async () => {
    const p = await a.creaPosto({ nome: "Hotel Esempio", categoria: "dormire" });
    const conFoto = await a.aggiungiFoto(p.id, [foto(), foto(), foto()]);
    expect(conFoto.foto).toHaveLength(3);
    const f = await a.leggiFoto(conFoto.foto[1]!);
    expect(f?.postoId).toBe(p.id);
    expect(f?.larghezza).toBe(1600);

    const due = await a.eliminaFoto(p.id, conFoto.foto[1]!);
    expect(due.foto).toEqual([conFoto.foto[0], conFoto.foto[2]]);
    expect(await a.leggiFoto(conFoto.foto[1]!)).toBeUndefined();

    await a.eliminaPosto(p.id);
    expect(await a.leggiPosto(p.id)).toBeUndefined();
    expect(await a.leggiFoto(conFoto.foto[0]!)).toBeUndefined();
  });
});
