import { describe, expect, it } from "vitest";
import { leggiUrlMaps } from "../src/fonti/maps.js";
import { analizzaHtml } from "../src/fonti/web.js";
import { sbloccaMuro } from "../src/http.js";

describe("Google Maps", () => {
  it("preferisce il pin !3d!4d al centro della mappa", () => {
    const url =
      "https://www.google.com/maps/place/Osteria+dell'Esempio/@44.4900,11.3400,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d44.4938!4d11.3426!16s";
    expect(leggiUrlMaps(url)).toEqual({ nome: "Osteria dell'Esempio", lat: 44.4938, lng: 11.3426 });
  });

  it("q=lat,lng e ricerca testuale", () => {
    expect(leggiUrlMaps("https://maps.google.com/?q=44.4938,11.3426")).toEqual({ lat: 44.4938, lng: 11.3426 });
    expect(leggiUrlMaps("https://www.google.com/maps/search/?api=1&query=Osteria+Esempio+Bologna")).toEqual({
      nome: "Osteria Esempio Bologna",
    });
  });
});

describe("pagine web", () => {
  it("legge schema.org Restaurant dentro @graph", () => {
    const html = `<html><head>
      <title>Osteria dell&#39;Esempio | Bologna</title>
      <meta property="og:description" content="Tortellini in brodo e tagliatelle al rag&ugrave; dal 1962">
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
        {"@type":"WebSite","name":"Sito"},
        {"@type":["Restaurant","LocalBusiness"],"name":"Osteria dell'Esempio",
         "address":{"@type":"PostalAddress","streetAddress":"Via dell'Esempio 12","postalCode":"40124","addressLocality":"Bologna","addressCountry":{"name":"IT"}},
         "geo":{"@type":"GeoCoordinates","latitude":"44.4938","longitude":11.3426}}]}</script>
    </head></html>`;
    expect(analizzaHtml(html)).toEqual({
      titolo: "Osteria dell'Esempio | Bologna",
      descrizione: "Tortellini in brodo e tagliatelle al ragù dal 1962",
      sito: undefined,
      luogo: { nome: "Osteria dell'Esempio", indirizzo: "Via dell'Esempio 12, 40124 Bologna, IT", lat: 44.4938, lng: 11.3426 },
    });
  });

  it("coordinate dai meta tag se manca JSON-LD, e JSON-LD rotto ignorato", () => {
    const html = `<meta name="geo.position" content="44.49;11.34"><meta property="og:title" content='Hotel Esempio'>
      <script type="application/ld+json">{ rotto </script>`;
    expect(analizzaHtml(html).luogo).toEqual({ lat: 44.49, lng: 11.34 });
    expect(analizzaHtml(html).titolo).toBe("Hotel Esempio");
  });
});

describe("muri di login e consenso", () => {
  it("estrae la destinazione da ?next= e ?continue=", () => {
    expect(sbloccaMuro("https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2Fosteriaesempio%2Fvideos%2F9%2F")).toEqual({
      url: "https://www.facebook.com/osteriaesempio/videos/9/",
      eraMuro: true,
    });
    expect(sbloccaMuro("https://www.instagram.com/accounts/login/?next=%2Freel%2FDabc%2F")).toEqual({
      url: "https://www.instagram.com/reel/Dabc/",
      eraMuro: true,
    });
    expect(sbloccaMuro("https://consent.google.com/ml?continue=https://www.google.com/maps/place/X/@1,2,3z")).toEqual({
      url: "https://www.google.com/maps/place/X/@1,2,3z",
      eraMuro: true,
    });
    expect(sbloccaMuro("https://www.facebook.com/osteriaesempio/")).toEqual({
      url: "https://www.facebook.com/osteriaesempio/",
      eraMuro: false,
    });
  });
});

describe("nomi dagli URL di TripAdvisor, Booking, TheFork", () => {
  it("TripAdvisor: nome, città, categoria", async () => {
    const { leggiTripAdvisor } = await import("../src/fonti/siti.js");
    expect(
      leggiTripAdvisor(
        "https://www.tripadvisor.it/Restaurant_Review-g187801-d1234567-Reviews-Osteria_dell_Esempio-Bologna_Province_of_Bologna_Emilia_Romagna.html",
      ),
    ).toEqual({ nome: "Osteria dell Esempio", citta: "Bologna", categoria: "cibo" });
    expect(leggiTripAdvisor("https://www.tripadvisor.com/Hotel_Review-g1-d2-Reviews-or10-Hotel_Esempio-Giulianova_Province_of_Teramo_Abruzzo.html")).toEqual({
      nome: "Hotel Esempio", citta: "Giulianova", categoria: "dormire",
    });
    expect(leggiTripAdvisor("https://www.tripadvisor.it/Tourism-g187801-Bologna.html")).toEqual({});
  });

  it("Booking e TheFork", async () => {
    const { leggiBooking, leggiTheFork } = await import("../src/fonti/siti.js");
    expect(leggiBooking("https://www.booking.com/hotel/it/hotel-esempio-bologna.it.html")).toEqual({ nome: "hotel esempio bologna", categoria: "dormire" });
    expect(leggiTheFork("https://www.thefork.it/ristorante/osteria-dell-esempio-r123456")).toEqual({ nome: "osteria dell esempio", categoria: "cibo" });
  });

  it("nome dal titolo di un sito", async () => {
    const { nomeDaTitolo } = await import("../src/fonti/web.js");
    expect(nomeDaTitolo("Hotel Esempio | Sito ufficiale – Bologna")).toBe("Hotel Esempio");
    expect(nomeDaTitolo("Agriturismo Esempio - Camere e ristorante")).toBe("Agriturismo Esempio");
  });
});

describe("categorie", () => {
  it("da Google e da OpenStreetMap", async () => {
    const { categoriaDaTipoGoogle, categoriaDaTagOsm, distanzaM } = await import("../src/luoghi/categorie.js");
    expect(categoriaDaTipoGoogle("italian_restaurant")).toBe("cibo");
    expect(categoriaDaTipoGoogle("bed_and_breakfast")).toBe("dormire");
    expect(categoriaDaTipoGoogle("museum")).toBe("da_fare");
    expect(categoriaDaTipoGoogle("ski_resort")).toBe("da_fare");
    expect(categoriaDaTipoGoogle("pharmacy")).toBe("altro");
    expect(categoriaDaTagOsm({ amenity: "restaurant" })).toBe("cibo");
    expect(categoriaDaTagOsm({ tourism: "guest_house" })).toBe("dormire");
    expect(distanzaM({ lat: 44.4938, lng: 11.3426 }, { lat: 44.4947, lng: 11.3426 })).toBe(100);
  });
});
