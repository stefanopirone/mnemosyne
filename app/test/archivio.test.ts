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

describe("menu del posto", () => {
  it("foto del menu separate da quelle del posto; spunte che non si perdono", async () => {
    const { unisci } = await import("../src/menu");
    const p = await a.creaPosto({ nome: "Osteria dell'Esempio", categoria: "cibo" });
    const conMenu = await a.aggiungiFoto(p.id, [foto(), foto()], "menu");
    expect(conMenu.foto).toEqual([]);
    expect(conMenu.menu?.foto).toHaveLength(2);

    await a.aggiornaMenu(p.id, (m) => ({ ...m, voci: unisci(m.voci, [{ nome: "Tortellini in brodo", prezzo: "14" }, { nome: "Zuppa inglese", prezzo: "6" }]) }));
    const letto = await a.leggiPosto(p.id);
    const tortellini = letto!.menu!.voci[0]!;
    // due spunte "contemporanee": entrambe restano
    // due tocchi "contemporanei" su piatti diversi: restano entrambi
    await Promise.all([
      a.aggiornaMenu(p.id, (m) => ({ ...m, voci: m.voci.map((v) => (v.id === tortellini.id ? { ...v, quantita: 3 } : v)) })),
      a.aggiornaMenu(p.id, (m) => ({ ...m, voci: m.voci.map((v) => (v.nome === "Zuppa inglese" ? { ...v, quantita: 1 } : v)) })),
    ]);
    // una nuova lettura con una voce già presente (scritta diversa) non la duplica e non toglie le porzioni
    const dopo = await a.aggiornaMenu(p.id, (m) => ({ ...m, voci: unisci(m.voci, [{ nome: "TORTELLINI IN BRODO", prezzo: "14" }, { nome: "Lasagne", prezzo: "12" }]) }));
    expect(dopo.menu!.voci.map((v) => [v.nome, v.quantita])).toEqual([
      ["Tortellini in brodo", 3],
      ["Zuppa inglese", 1],
      ["Lasagne", 0],
    ]);

    const senzaFoto = await a.eliminaFoto(p.id, conMenu.menu!.foto[0]!);
    expect(senzaFoto.menu!.foto).toEqual([conMenu.menu!.foto[1]]);
  });
});

describe("importazione nel menu", () => {
  it("sostituisci: voci pulite al posto di quelle lette male, porzioni conservate (anche dai dati con la vecchia spunta)", async () => {
    const { sostituisci, porzioni } = await import("../src/menu");
    const vecchie = [
      { id: "a", nome: "Tagliere di", prezzo: "18", preso: false },
      { id: "b", nome: "Tagliatelle al ragù", prezzo: "14", preso: true },
      { id: "c", nome: "Caffè", prezzo: "1,50", quantita: 2 },
    ];
    const nuove = sostituisci(vecchie, [
      { nome: "Tagliere di mortadella", prezzo: "18", sezione: "Taglieri" },
      { nome: "Tagliatelle al ragù", prezzo: "14", sezione: "Paste fatte in casa" },
      { nome: "Tagliatelle al ragù", prezzo: "14" },
      { nome: "Caffè", prezzo: "1,50", sezione: "Bar" },
    ]);
    expect(nuove.map((v) => [v.nome, porzioni(v), v.sezione])).toEqual([
      ["Tagliere di mortadella", 0, "Taglieri"],
      ["Tagliatelle al ragù", 1, "Paste fatte in casa"],
      ["Caffè", 2, "Bar"],
    ]);
  });
});

describe("posti da provare", () => {
  it("restano da provare finché non ci siete stati; poi prendono la data e tengono nota e fonte", async () => {
    const p = await a.creaPosto({ nome: "Trattoria da provare", categoria: "cibo", stato: "desiderato", nota: "Il bollito", fonte: "https://www.instagram.com/p/x" });
    expect(p.stato).toBe("desiderato");
    expect(p.visitatoIl).toBeUndefined();
    const v = await a.segnaVisitato(p.id, "2026-11-30");
    expect(v.stato).toBeUndefined();
    expect("stato" in v).toBe(false);
    expect(v.visitatoIl).toBe("2026-11-30");
    expect([v.nota, v.fonte]).toEqual(["Il bollito", "https://www.instagram.com/p/x"]);
    // una data già scelta a mano non viene sovrascritta
    const q = await a.creaPosto({ nome: "Altro", categoria: "cibo", stato: "desiderato", visitatoIl: "2026-11-01" });
    expect((await a.segnaVisitato(q.id, "2026-11-30")).visitatoIl).toBe("2026-11-01");
  });
});
