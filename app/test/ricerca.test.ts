import { describe, expect, it } from "vitest";
import { corrisponde, elencoCitta, ordina, paroleRicerca, stessaCitta, vociTrovate } from "../src/ricerca";
import { localita, via } from "../src/formato";
import type { Posto } from "../src/tipi";

const posto = (x: Partial<Posto>): Posto => ({
  id: x.nome ?? "x",
  nome: "Senza nome",
  categoria: "cibo",
  commento: "",
  foto: [],
  creatoIl: "2026-11-01T10:00:00.000Z",
  aggiornatoIl: "2026-11-01T10:00:00.000Z",
  ...x,
});

const baracca = posto({
  nome: "Baracca e Burattini",
  // indirizzo come lo salvava la versione precedente (display_name di Nominatim)
  indirizzo: "Baracca e Burattini, 39a, Via Irnerio, Zona Universitaria, Santo Stefano, Bologna, Emilia-Romagna, 40126, Italia",
  voto: 4,
  lat: 44.4985,
  lng: 11.3489,
  menu: { voci: [{ id: "1", nome: "Tortellini in brodo di cappone" }, { id: "2", nome: "Caffè" }], foto: [] },
});
const hotel = posto({ nome: "Hotel Porta San Mamolo", categoria: "dormire", tipo: "Hotel", indirizzo: "Vicolo del Falcone 6/8, 40124 Bologna BO, Italia", voto: 5, lat: 44.486, lng: 11.341 });
const roma = posto({ nome: "Roscioli", indirizzo: "Via dei Giubbonari 21, 00186 Roma RM, Italia", stato: "desiderato", nota: "La carbonara" });

describe("indirizzi nell'elenco", () => {
  it("la città non è più il CAP", () => {
    expect(localita(baracca.indirizzo)).toBe("Bologna");
    expect(via(baracca.indirizzo)).toBe("Via Irnerio 39a");
    expect(localita(hotel.indirizzo)).toBe("Bologna");
    expect(via(hotel.indirizzo)).toBe("Vicolo del Falcone 6/8");
  });
});

describe("ricerca", () => {
  it("cerca su piatti, città e note, senza badare ad accenti e maiuscole", () => {
    expect(corrisponde(baracca, paroleRicerca("tortellini"))).toBe(true);
    expect(corrisponde(baracca, paroleRicerca("caffe"))).toBe(true);
    expect(corrisponde(roma, paroleRicerca("CARBONARA"))).toBe(true);
    expect(corrisponde(hotel, paroleRicerca("dormire"))).toBe(true);
  });

  it("tutte le parole devono esserci", () => {
    expect(corrisponde(baracca, paroleRicerca("tortellini bologna"))).toBe(true);
    expect(corrisponde(baracca, paroleRicerca("tortellini roma"))).toBe(false);
  });

  it("dice quale piatto ha fatto trovare il posto", () => {
    expect(vociTrovate(baracca, paroleRicerca("bologna tortellini"))).toEqual(["Tortellini in brodo di cappone"]);
    expect(vociTrovate(baracca, paroleRicerca("bologna"))).toEqual([]);
  });

  it("elenca le città, le più frequenti per prime", () => {
    expect(elencoCitta([baracca, roma, hotel])).toEqual([
      { nome: "Bologna", quanti: 2 },
      { nome: "Roma", quanti: 1 },
    ]);
    expect(stessaCitta(baracca, "bologna")).toBe(true);
    expect(stessaCitta(roma, "Bologna")).toBe(false);
  });

  it("\"preferiti\" trova i posti col segnalibro", () => {
    expect(corrisponde({ ...hotel, preferito: true }, paroleRicerca("preferiti"))).toBe(true);
    expect(corrisponde(hotel, paroleRicerca("preferiti"))).toBe(false);
  });

  it("ordina per voto e per distanza", () => {
    expect(ordina([baracca, roma, hotel], "voto").map((p) => p.nome)).toEqual(["Hotel Porta San Mamolo", "Baracca e Burattini", "Roscioli"]);
    const qui = { lat: 44.4986, lng: 11.349, accuratezza: 10 };
    expect(ordina([hotel, roma, baracca], "vicini", qui).map((p) => p.nome)).toEqual(["Baracca e Burattini", "Hotel Porta San Mamolo", "Roscioli"]);
  });
});
