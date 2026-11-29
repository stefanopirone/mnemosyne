import { describe, expect, it } from "vitest";
import { leggiImportazione } from "../src/importa";

describe("importazione delle voci", () => {
  it("JSON con locale, prezzi in vari formati, campi in inglese", () => {
    const r = leggiImportazione(`\`\`\`json
{ "cassetto": "menu", "locale": "Osteria di prova", "voci": [
  { "sezione": "Primi", "nome": "Tortellini in brodo", "descrizione": "di cappone", "prezzo": "14,00" },
  { "section": "Primi", "name": "Tagliatelle al ragù", "price": 13.5 },
  { "sezione": "Dolci", "nome": "Zuppa inglese", "prezzo": "€ 6" },
  { "nome": "Acqua", "prezzo": "s.q." },
  { "descrizione": "senza nome: scartata" }
]}
\`\`\``);
    expect(r).toEqual({
      formato: "json",
      locale: "Osteria di prova",
      voci: [
        { nome: "Tortellini in brodo", descrizione: "di cappone", prezzo: "14", sezione: "Primi" },
        { nome: "Tagliatelle al ragù", descrizione: undefined, prezzo: "13,50", sezione: "Primi" },
        { nome: "Zuppa inglese", descrizione: undefined, prezzo: "6", sezione: "Dolci" },
        { nome: "Acqua", descrizione: undefined, prezzo: "s.q.", sezione: undefined },
      ],
    });
  });

  it("solo l'elenco", () => {
    expect(leggiImportazione(`[{"nome":"Margherita","prezzo":7}, "Diavola"]`).voci).toEqual([
      { nome: "Margherita", descrizione: undefined, prezzo: "7", sezione: undefined },
      { nome: "Diavola" },
    ]);
  });

  it("testo in Markdown", () => {
    const r = leggiImportazione("## Primi\n- **Tortellini in brodo** — 14\n- Lasagne verdi 12\n## Dolci\n- Zuppa inglese 6 €");
    expect(r.formato).toBe("testo");
    expect(r.voci.map((v) => [v.sezione, v.nome, v.prezzo])).toEqual([
      ["Primi", "Tortellini in brodo", "14"],
      ["Primi", "Lasagne verdi", "12"],
      ["Dolci", "Zuppa inglese", "6"],
    ]);
  });

  it("errori comprensibili", () => {
    expect(() => leggiImportazione("")).toThrow("Non c'è niente");
    expect(() => leggiImportazione('{"voci": [ {"nome": "Tortel')).toThrow("non è completo");
    expect(() => leggiImportazione('{"piatti": []}')).toThrow("non trovo l'elenco");
  });
});
