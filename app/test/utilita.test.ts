import { describe, expect, it } from "vitest";
import { primoLink, sembraLink } from "../src/api";
import { formattaData, localita } from "../src/formato";
import { formattaDistanza, raggioPer } from "../src/geo";

describe("formati", () => {
  it("date in italiano", () => {
    expect(formattaData("2026-11-28")).toBe("28 novembre 2026");
    expect(formattaData(undefined)).toBeUndefined();
  });

  it("località dall'indirizzo", () => {
    expect(localita("Via dell'Esempio, 12, 40124 Bologna BO, Italia")).toBe("Bologna");
    expect(localita("Osteria, Via Esempio, Giulianova")).toBe("Via Esempio");
    expect(localita("Bologna")).toBe("Bologna");
  });

  it("distanze e raggio di ricerca", () => {
    expect(formattaDistanza(23)).toBe("25 m");
    expect(formattaDistanza(1234)).toBe("1,2 km");
    expect(formattaDistanza(23456)).toBe("23 km");
    expect(raggioPer(10)).toBe(80);
    expect(raggioPer(100)).toBe(150);
    expect(raggioPer(2000)).toBe(500);
  });

  it("nome o link", () => {
    expect(sembraLink("Trattoria da Gianni Bologna")).toBe(false);
    expect(sembraLink("https://maps.app.goo.gl/abc")).toBe(true);
    expect(sembraLink("Guarda maps.app.goo.gl/abc")).toBe(true);
    expect(primoLink("Ecco: https://www.tripadvisor.it/Restaurant_Review-x.html.")).toBe("https://www.tripadvisor.it/Restaurant_Review-x.html");
  });
});
