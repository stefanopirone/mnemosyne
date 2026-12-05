import { describe, expect, it } from "vitest";
import { leggiAnnuncioAirbnb } from "../src/fonti/anteprima.js";
import { daLink } from "../src/servizi.js";
import { dipendenze, fintoFetch, inizia, json } from "./finto-fetch.js";

// Titoli nella forma delle pagine Airbnb; annunci inventati
describe("anteprima di un annuncio Airbnb", () => {
  it("tipo · zona · voto · stanze, e il titolo dell'annuncio nella descrizione", () => {
    expect(
      leggiAnnuncioAirbnb({
        titolo: "Appartamento con trattamento alberghiero · Borgo di Prova · ★4,89 · Monolocale · 2 letti · 1 bagno",
        descrizione: "Monolocale con vista di prova",
      }),
    ).toEqual({
      nome: "Monolocale con vista di prova",
      zona: "Borgo di Prova",
      dettagli: "Appartamento con trattamento alberghiero: monolocale, 2 letti, 1 bagno. ★4,89 su Airbnb.",
    });
  });

  it("forma \"Appartamento a Roma\" e annuncio nuovo, senza descrizione", () => {
    expect(leggiAnnuncioAirbnb({ titolo: "Appartamento a Roma · Nuovo · 1 camera da letto · 1 letto · 1 bagno" })).toEqual({
      nome: "Appartamento a Roma",
      zona: "Roma",
      dettagli: "Appartamento: 1 camera da letto, 1 letto, 1 bagno.",
    });
  });

  it("una pagina generica non è un annuncio", () => {
    expect(leggiAnnuncioAirbnb({ titolo: "Airbnb: case vacanze, baite, ville e molto altro" })).toBeUndefined();
  });

  it("daLink usa l'anteprima quando è attiva, e se fallisce resta senza nome", async () => {
    const link = "https://www.airbnb.it/rooms/123?check_in=2026-12-08&check_out=2026-12-13";
    const ok = fintoFetch([{
      quando: inizia("https://api.microlink.io/"),
      risposta: () => json({ status: "success", data: { title: "Casa · Borgo di Prova · ★4,95 · 2 camere da letto", description: "Casa di prova sul lago" } }),
    }]);
    const r = await daLink(link, { ...dipendenze(ok.fn, { browser: true }), config: { browser: true, anteprime: true } });
    expect(new URL(ok.chiamate[0]!.url).searchParams.get("url")).toBe(link);
    expect(r.letto).toMatchObject({ nome: "Casa di prova sul lago", zona: "Borgo di Prova", arrivo: "2026-12-08", dettagli: "Casa: 2 camere da letto. ★4,95 su Airbnb." });

    const ko = fintoFetch([{ quando: inizia("https://api.microlink.io/"), risposta: () => new Response("", { status: 429 }) }]);
    const r2 = await daLink(link, { ...dipendenze(ko.fn, { browser: true }), config: { browser: true, anteprime: true } });
    expect(r2.letto?.nome).toBeUndefined();
    expect(r2.note.join(" ")).toContain("limite giornaliero");
  });
});
