import { describe, expect, it } from "vitest";
import { formattaPeriodo, quandoPosto } from "../src/formato";

describe("date del soggiorno", () => {
  it("stesso mese, mesi diversi, anni diversi", () => {
    expect(formattaPeriodo("2026-12-08", "2026-12-13")).toBe("8–13 dicembre 2026");
    expect(formattaPeriodo("2026-11-28", "2026-12-03")).toBe("28 novembre – 3 dicembre 2026");
    expect(formattaPeriodo("2026-12-28", "2027-01-03")).toBe("28 dicembre 2026 – 3 gennaio 2027");
  });
  it("una data sola", () => {
    expect(formattaPeriodo("2026-12-08", undefined)).toBe("8 dicembre 2026");
    expect(formattaPeriodo(undefined, "2026-12-13")).toBe("fino al 13 dicembre 2026");
  });
  it("vissuti: dalla visita alla partenza; da provare: le date previste", () => {
    expect(quandoPosto({ visitatoIl: "2026-12-08", soggiorno: { partenza: "2026-12-13" } })).toBe("8–13 dicembre 2026");
    expect(quandoPosto({ stato: "desiderato", soggiorno: { arrivo: "2026-12-08", partenza: "2026-12-13" } })).toBe("8–13 dicembre 2026");
    expect(quandoPosto({ stato: "desiderato", visitatoIl: "2026-01-01" })).toBeUndefined();
  });
});
