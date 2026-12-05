import { describe, expect, it } from "vitest";
import { normalizza } from "../src/normalizza.js";
import { leggiBooking } from "../src/fonti/siti.js";
import { leggiTestoCondiviso } from "../src/fonti/condiviso.js";
import { daLink } from "../src/servizi.js";
import { dipendenze, fintoFetch } from "./finto-fetch.js";

const AIRBNB = "https://www.airbnb.it/rooms/670859292300877481?check_out=2026-12-13&viralityEntryPoint=154&s=76&check_in=2026-12-08&adults=1";

describe("Airbnb", () => {
  it("riconosce il link e toglie il tracciamento della condivisione", () => {
    expect(normalizza(AIRBNB)).toEqual({
      tipo: "airbnb",
      url: "https://www.airbnb.it/rooms/670859292300877481?check_out=2026-12-13&check_in=2026-12-08&adults=1",
      serveRedirect: false,
    });
    expect(normalizza("https://abnb.me/xyz").serveRedirect).toBe(true);
  });

  it("niente ricerca sulla mappa: categoria, tipo e date dal link", async () => {
    const f = fintoFetch([]);
    const r = await daLink(AIRBNB, dipendenze(f.fn, { browser: true }));
    expect(f.chiamate).toHaveLength(0);
    expect(r.candidati).toEqual([]);
    expect(r.letto).toMatchObject({ tipoLink: "airbnb", categoria: "dormire", tipo: "Airbnb", arrivo: "2026-12-08", partenza: "2026-12-13" });
  });

  it("dal testo condiviso tiene il titolo dell'annuncio, non la frase di Airbnb", async () => {
    expect(leggiTestoCondiviso(`Dai un'occhiata a questo alloggio su Airbnb: ${AIRBNB}`)).toEqual({});
    const r = await daLink(AIRBNB, dipendenze(fintoFetch([]).fn, { browser: true }), `Loft luminoso a Trastevere\n${AIRBNB}`);
    expect(r.letto?.nome).toBe("Loft luminoso a Trastevere");
  });
});

describe("Booking: date del soggiorno", () => {
  it("checkin=AAAA-MM-GG", () => {
    expect(leggiBooking("https://www.booking.com/hotel/it/palazzo-di-prova.it.html?checkin=2026-12-08&checkout=2026-12-13&group_adults=2")).toEqual({
      nome: "Palazzo di Prova",
      categoria: "dormire",
      arrivo: "2026-12-08",
      partenza: "2026-12-13",
    });
  });
  it("checkin_year / checkin_month / checkin_monthday", () => {
    expect(
      leggiBooking("https://www.booking.com/hotel/it/palazzo-di-prova.html?checkin_year=2026&checkin_month=12&checkin_monthday=8&checkout_year=2026&checkout_month=12&checkout_monthday=13"),
    ).toMatchObject({ arrivo: "2026-12-08", partenza: "2026-12-13" });
  });
  it("senza date, solo il nome", () => {
    expect(leggiBooking("https://www.booking.com/hotel/it/palazzo-di-prova.it.html")).toEqual({ nome: "Palazzo di Prova", categoria: "dormire" });
  });
});
