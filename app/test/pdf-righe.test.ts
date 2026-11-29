import { describe, expect, it } from "vitest";
import { righeDaPezzi, type Pezzo } from "../src/pdf-righe";

const W = 600;
const pz = (str: string, x: number, y: number, larghezza = str.length * 7, altezza = 12): Pezzo => ({ str, x, y, larghezza, altezza });

describe("righe da un PDF", () => {
  it("prezzo a destra riattaccato al piatto, parole spezzate riunite", () => {
    const righe = righeDaPezzi(
      [
        pz("PRIMI", 60, 700),
        pz("Tortel", 60, 670, 42),
        pz("lini in brodo", 102, 670.5),
        pz("€ 14,00", 480, 670),
        pz("di cappone", 70, 655, 70, 9),
        pz("Tagliatelle al ragù", 60, 630),
        pz("13,50", 490, 631),
      ],
      W,
    );
    expect(righe).toEqual(["PRIMI", "Tortellini in brodo € 14,00", "di cappone", "Tagliatelle al ragù 13,50"]);
  });

  it("menu a due colonne: prima la sinistra, poi la destra", () => {
    const righe = righeDaPezzi(
      [
        pz("PRIMI", 40, 700), pz("DOLCI", 330, 700),
        pz("Tortellini in brodo 14", 40, 680), pz("Zuppa inglese 6", 330, 680),
        pz("Lasagne 12", 40, 660), pz("Torta di riso 5", 330, 660),
        pz("Gramigna 11", 40, 640), pz("Mascarpone 6", 330, 640),
        pz("Passatelli 13", 40, 620),
      ],
      W,
    );
    expect(righe).toEqual([
      "PRIMI", "Tortellini in brodo 14", "Lasagne 12", "Gramigna 11", "Passatelli 13",
      "DOLCI", "Zuppa inglese 6", "Torta di riso 5", "Mascarpone 6",
    ]);
  });

  it("pagina senza testo (PDF fatto di immagini)", () => {
    expect(righeDaPezzi([pz(" ", 10, 10)], W)).toEqual([]);
  });
});

describe("colonne vicine (come nei PDF fatti con impaginazione a colonne)", () => {
  it("colonne non allineate in altezza (dati veri di un PDF a colonne)", () => {
    // Pezzi come li dà pdf.js per una pagina impaginata a due colonne.
    const righe = righeDaPezzi(
      [
        pz("SECONDI", 37, 801, 122, 22), pz("Cotoletta alla bolognese", 37, 763, 184, 15), pz("18", 257, 763, 19, 15),
        pz("Friggione", 37, 740, 74, 15), pz("15", 257, 740, 19, 15), pz("Bollito misto", 37, 718, 96, 15), pz("19", 257, 718, 19, 15),
        pz("DOLCI", 321, 822, 83, 22), pz("Zuppa inglese", 321, 784, 107, 15), pz("6", 549, 784, 10, 15),
        pz("Torta di riso", 321, 761, 93, 15), pz("5", 549, 761, 10, 15), pz("Pere al vino", 321, 739, 90, 15), pz("6", 549, 739, 10, 15),
      ],
      596,
    );
    expect(righe).toEqual([
      "SECONDI", "Cotoletta alla bolognese 18", "Friggione 15", "Bollito misto 19",
      "DOLCI", "Zuppa inglese 6", "Torta di riso 5", "Pere al vino 6",
    ]);
  });

  it("prezzo della colonna sinistra a pochi punti dalla colonna destra", () => {
    // Colonne strette: tra il prezzo di sinistra (fine a 270) e il testo di destra (330) ci sono 60 punti.
    const righe = righeDaPezzi(
      [
        pz("SECONDI", 50, 700), pz("DOLCI", 330, 700),
        pz("Cotoletta alla bolognese", 50, 680), pz("18", 256, 680, 14), pz("Zuppa inglese", 330, 680), pz("6", 540, 680, 7),
        pz("Friggione", 50, 660), pz("15", 256, 660, 14), pz("Torta di riso", 330, 660), pz("5", 540, 660, 7),
        pz("Bollito misto", 50, 640), pz("19", 256, 640, 14), pz("Pere al vino", 330, 640), pz("6", 540, 640, 7),
      ],
      W,
    );
    expect(righe).toEqual([
      "SECONDI", "Cotoletta alla bolognese 18", "Friggione 15", "Bollito misto 19",
      "DOLCI", "Zuppa inglese 6", "Torta di riso 5", "Pere al vino 6",
    ]);
  });

  it("nomi lunghi spezzati da pdf.js non creano una colonna finta", () => {
    const righe = righeDaPezzi(
      [
        pz("Tagliere di salumi", 50, 700, 126), pz("e formaggi", 180, 700, 70), pz("16", 540, 700, 14),
        pz("Crescentine con", 50, 680, 105), pz("squacquerone", 159, 680, 84), pz("8", 540, 680, 7),
        pz("Tortellini in brodo di", 50, 660, 154), pz("cappone", 208, 660, 49), pz("14", 540, 660, 14),
      ],
      W,
    );
    expect(righe).toEqual(["Tagliere di salumi e formaggi 16", "Crescentine con squacquerone 8", "Tortellini in brodo di cappone 14"]);
  });
});
