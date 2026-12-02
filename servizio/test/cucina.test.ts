import { describe, expect, it } from "vitest";
import { contattiOsm, etichettaOsm } from "../src/luoghi/categorie.js";
import { cerca } from "../src/servizi.js";
import { dipendenze, fintoFetch, inizia, json } from "./finto-fetch.js";

describe("tipo di cucina da OpenStreetMap", () => {
  it("accorda la cucina con il tipo di locale e accoda i piatti", () => {
    expect(etichettaOsm({ amenity: "restaurant", cuisine: "japanese;sushi;ramen" })).toBe("Ristorante giapponese, sushi, ramen");
    expect(etichettaOsm({ amenity: "ice_cream", cuisine: "italian" })).toBe("Gelateria italiana");
    expect(etichettaOsm({ amenity: "restaurant", cuisine: "pizza;italian" })).toBe("Pizzeria italiana");
    expect(etichettaOsm({ amenity: "restaurant", cuisine: "regional" })).toBe("Ristorante tipico");
    expect(etichettaOsm({ amenity: "restaurant", cuisine: "qualcosa_di_nuovo" })).toBe("Ristorante");
    expect(etichettaOsm({ amenity: "restaurant" })).toBe("Ristorante");
  });

  it("telefono e sito, anche nella forma contact:*", () => {
    expect(contattiOsm({ phone: "+39 06 1234567;+39 333 1234567", website: "www.esempio.it" })).toEqual({ telefono: "+39 06 1234567", sito: "https://www.esempio.it" });
    expect(contattiOsm({ "contact:website": "https://esempio.it/" })).toEqual({ sito: "https://esempio.it/" });
    expect(contattiOsm({})).toEqual({});
  });

  it("la ricerca per nome li chiede a Nominatim (extratags) e li riporta", async () => {
    const f = fintoFetch([{
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      risposta: () => json([{
        lat: "41.9", lon: "12.46", name: "Osteria di Prova", category: "amenity", type: "restaurant", osm_type: "node", osm_id: 1,
        extratags: { cuisine: "japanese;ramen", phone: "+39 06 000000", website: "https://osteria.example" },
      }]),
    }]);
    const r = await cerca("Osteria di Prova Roma", undefined, undefined, dipendenze(f.fn, { browser: true }));
    expect(new URL(f.chiamate[0]!.url).searchParams.get("extratags")).toBe("1");
    expect(r.candidati[0]).toMatchObject({ tipo: "Ristorante giapponese, ramen", telefono: "+39 06 000000", sito: "https://osteria.example" });
  });
});
