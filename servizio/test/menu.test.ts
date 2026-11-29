import { describe, expect, it } from "vitest";
import { chiaveVoce, leggiMenuDaLink, menuDaHtml, testoDaHtml, vociDaTesto } from "../src/menu.js";
import { dipendenze, fintoFetch, inizia } from "./finto-fetch.js";

describe("voci da testo (come esce dall'OCR di una foto)", () => {
  it("sezioni, prezzi in vari formati, descrizioni sotto il nome", () => {
    const testo = `OSTERIA DELL'ESEMPIO
ANTIPASTI
Tagliere di salumi e formaggi ........ 16,00
Crescentine con squacquerone € 8
PRIMI
Tortellini in brodo
di cappone, ripieno di mortadella 14
Tagliatelle al ragù 13,5
Lasagne verdi E 12
Dolci
Zuppa inglese 6€
Torta di riso
5
Tel. 051 123456 - www.osteriaesempio.it
Coperto 2,50`;
    expect(vociDaTesto(testo)).toEqual([
      { nome: "Tagliere di salumi e formaggi", prezzo: "16", sezione: "Antipasti" },
      { nome: "Crescentine con squacquerone", prezzo: "8", sezione: "Antipasti" },
      { nome: "Tortellini in brodo", descrizione: "di cappone, ripieno di mortadella", prezzo: "14", sezione: "Primi" },
      { nome: "Tagliatelle al ragù", prezzo: "13,50", sezione: "Primi" },
      { nome: "Lasagne verdi", prezzo: "12", sezione: "Primi" },
      { nome: "Zuppa inglese", prezzo: "6", sezione: "Dolci" },
      { nome: "Torta di riso", prezzo: "5", sezione: "Dolci" },
      { nome: "Coperto", prezzo: "2,50", sezione: "Dolci" },
    ]);
  });

  it("descrizione dopo una voce con prezzo, menu senza prezzi, righe sporche", () => {
    const testo = `Pizze
| Margherita 7
pomodoro, mozzarella, basilico
Diavola 8,50
x
Bevande
Acqua naturale
Vino della casa
= 4 =`;
    expect(vociDaTesto(testo)).toEqual([
      { nome: "Margherita", prezzo: "7", descrizione: "pomodoro, mozzarella, basilico", sezione: "Pizze" },
      { nome: "Diavola", prezzo: "8,50", sezione: "Pizze" },
      { nome: "Acqua naturale", sezione: "Bevande" },
      { nome: "Vino della casa", sezione: "Bevande" },
    ]);
  });

  it("niente doppioni da due foto sovrapposte; l'anno non è un prezzo", () => {
    const voci = vociDaTesto("Barolo 2018 45\nTortellini in brodo 14\nTortellini in Brodo 14");
    expect(voci.map((v) => [v.nome, v.prezzo])).toEqual([
      ["Barolo 2018", "45"],
      ["Tortellini in brodo", "14"],
    ]);
    expect(chiaveVoce("Ragù, alla Bolognese!")).toBe("ragu alla bolognese");
  });
});

describe("voci da una pagina web", () => {
  it("schema.org Menu → sezioni e prezzi", () => {
    const html = `<script type="application/ld+json">{"@type":"Restaurant","hasMenu":{"@type":"Menu","hasMenuSection":[
      {"@type":"MenuSection","name":"Primi","hasMenuItem":[
        {"@type":"MenuItem","name":"Tortellini in brodo","description":"di cappone","offers":{"@type":"Offer","price":"14.00","priceCurrency":"EUR"}},
        {"@type":"MenuItem","name":"Tagliatelle al rag&ugrave;","offers":[{"price":13}]}]},
      {"@type":"MenuSection","name":"Dolci","hasMenuItem":{"@type":"MenuItem","name":"Zuppa inglese"}}]}}</script>`;
    expect(menuDaHtml(html)).toEqual({
      fonte: "schema.org",
      note: [],
      voci: [
        { nome: "Tortellini in brodo", descrizione: "di cappone", prezzo: "14", sezione: "Primi" },
        { nome: "Tagliatelle al ragù", descrizione: undefined, prezzo: "13", sezione: "Primi" },
        { nome: "Zuppa inglese", descrizione: undefined, prezzo: undefined, sezione: "Dolci" },
      ],
    });
  });

  it("senza dati strutturati: testo visibile, senza script e navigazione", () => {
    const html = `<nav><a>Home</a><a>Contatti</a></nav><h2>Primi</h2><ul><li>Gramigna salsiccia <b>12 €</b></li><li>Passatelli asciutti<br>con funghi 13</li></ul><script>var x = 99;</script>`;
    expect(testoDaHtml(html)).toBe("Primi\nGramigna salsiccia 12 €\nPassatelli asciutti\ncon funghi 13");
    expect(menuDaHtml(html).voci).toEqual([
      { nome: "Gramigna salsiccia", prezzo: "12", sezione: "Primi" },
      { nome: "Passatelli asciutti", descrizione: "con funghi", prezzo: "13", sezione: "Primi" },
    ]);
  });

  it("link: bloccato, PDF, pagina senza voci", async () => {
    const f = fintoFetch([
      { quando: inizia("https://bloccato.example/"), risposta: () => Promise.reject(new TypeError("Failed to fetch")) },
      { quando: inizia("https://pdf.example/"), risposta: () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }) },
      { quando: inizia("https://vuoto.example/"), risposta: () => new Response("<p>Benvenuti</p>", { headers: { "content-type": "text/html" } }) },
    ]);
    const d = dipendenze(f.fn, { browser: true });
    await expect(leggiMenuDaLink("https://bloccato.example/menu", d)).rejects.toMatchObject({ motivo: "bloccato" });
    await expect(leggiMenuDaLink("https://pdf.example/menu", d)).rejects.toMatchObject({ motivo: "pdf" });
    await expect(leggiMenuDaLink("https://vuoto.example/", d)).rejects.toMatchObject({ motivo: "vuoto" });
  });
});
