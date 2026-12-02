import { describe, expect, it } from "vitest";
import { leggiTestoCondiviso } from "../src/fonti/condiviso.js";
import { daLink } from "../src/servizi.js";
import { dipendenze, fintoFetch, inizia, json } from "./finto-fetch.js";

// Testi come li prepara la condivisione di un luogo da Google Maps; nomi e indirizzi di prova
describe("testo condiviso insieme al link", () => {
  it("nome e indirizzo su righe diverse", () => {
    expect(leggiTestoCondiviso("Osteria di Prova\nVia di Prova, 31, 00195 Roma RM\nhttps://maps.app.goo.gl/abc123")).toEqual({
      nome: "Osteria di Prova",
      indirizzo: "Via di Prova, 31, 00195 Roma RM",
    });
  });

  it("sulla stessa riga, con voto e tipo", () => {
    expect(leggiTestoCondiviso("Osteria di Prova · 4,6 ★ (120) · Ristorante giapponese · Via di Prova 31, 00195 Roma https://maps.app.goo.gl/abc")).toEqual({
      nome: "Osteria di Prova",
      indirizzo: "Via di Prova 31, 00195 Roma",
      tipo: "Ristorante giapponese",
    });
  });

  it("frasi di contorno e solo link", () => {
    expect(leggiTestoCondiviso("Dai un'occhiata a Osteria di Prova su Google Maps: https://maps.app.goo.gl/abc")).toEqual({ nome: "Osteria di Prova" });
    expect(leggiTestoCondiviso("https://maps.app.goo.gl/abc")).toEqual({});
  });

  it("link breve di Maps dal telefono: il posto va all'indirizzo del testo, con il link di Maps", async () => {
    const f = fintoFetch([{
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      // il locale non c'è, la via sì
      risposta: (url) => json(new URL(url).searchParams.get("street") ? [{ lat: "41.9131", lon: "12.4561", address: { road: "Via di Prova", house_number: "31", postcode: "00195", city: "Roma", country_code: "it" } }] : []),
    }]);
    const r = await daLink(
      "https://maps.app.goo.gl/abc123",
      dipendenze(f.fn, { browser: true }),
      "Osteria di Prova\nRistorante giapponese\nVia di Prova, 31, 00195 Roma RM\nhttps://maps.app.goo.gl/abc123",
    );
    expect(r.candidati).toEqual([expect.objectContaining({
      nome: "Osteria di Prova",
      indirizzo: "Via di Prova 31, 00195 Roma",
      lat: 41.9131,
      lng: 12.4561,
      categoria: "cibo",
      tipo: "Ristorante giapponese",
      mapsUrl: "https://maps.app.goo.gl/abc123",
      fonte: "link",
    })]);
  });
});
