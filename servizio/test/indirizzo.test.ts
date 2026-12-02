import { describe, expect, it } from "vitest";
import { formattaIndirizzo, scomponiIndirizzo } from "../src/indirizzo.js";

describe("indirizzi da fonti diverse", () => {
  it("Nominatim (come quello già salvato di Baracca e Burattini)", () => {
    expect(
      scomponiIndirizzo(
        "Baracca e Burattini, 39a, Via Irnerio, Ghetto ebraico, Irnerio, Santo Stefano, Bologna, Emilia-Romagna, 40126, Italia",
      ),
    ).toEqual({ via: "Via Irnerio", civico: "39a", cap: "40126", citta: "Bologna" });
  });

  it("Google", () => {
    expect(scomponiIndirizzo("Via dell'Esempio, 12, 40124 Bologna BO, Italia")).toEqual({ via: "Via dell'Esempio", civico: "12", cap: "40124", citta: "Bologna" });
    expect(scomponiIndirizzo("Piazza Maggiore, 1/a, 40124 Bologna BO, Italia")).toMatchObject({ via: "Piazza Maggiore", civico: "1/a", citta: "Bologna" });
    expect(scomponiIndirizzo("Lungomare Zara, 64021 Giulianova TE, Italia")).toEqual({ via: "Lungomare Zara", cap: "64021", citta: "Giulianova" });
  });

  it("Overpass, il nostro formato, solo città, estero", () => {
    expect(scomponiIndirizzo("Via Esempio 3, Bologna")).toEqual({ via: "Via Esempio", civico: "3", citta: "Bologna" });
    expect(scomponiIndirizzo("Via del Pratello 12, 40124 Bologna BO, Italia")).toEqual({ via: "Via del Pratello", civico: "12", cap: "40124", citta: "Bologna" });
    expect(scomponiIndirizzo("Bologna")).toEqual({ citta: "Bologna" });
    expect(scomponiIndirizzo("Laugavegur 20, 101 Reykjavík, Ísland").paese).toBe("Ísland");
    expect(scomponiIndirizzo(undefined)).toEqual({});
  });

  it("formato unico", () => {
    expect(formattaIndirizzo({ via: "Via Irnerio", civico: "39a", cap: "40126", citta: "Bologna" })).toBe("Via Irnerio 39a, 40126 Bologna");
    expect(formattaIndirizzo({ citta: "Bologna" })).toBe("Bologna");
    expect(formattaIndirizzo({})).toBeUndefined();
  });

  it("TripAdvisor: il paese senza virgola dopo la città", () => {
    expect(scomponiIndirizzo("Via di Prova 31, 00195 Roma Italia")).toEqual({ via: "Via di Prova", civico: "31", cap: "00195", citta: "Roma" });
    expect(scomponiIndirizzo("Rue de Test 4, 75004 Paris France")).toMatchObject({ cap: "75004", citta: "Paris", paese: "France" });
  });
});
