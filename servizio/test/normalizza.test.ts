import { describe, expect, it } from "vitest";
import { estraiUrl, normalizza, sembraUrl } from "../src/normalizza.js";

describe("riconoscimento dei link", () => {
  it("Google Maps, anche breve", () => {
    expect(normalizza("https://maps.app.goo.gl/AbCdEf123")).toEqual({ tipo: "google_maps", url: "https://maps.app.goo.gl/AbCdEf123", serveRedirect: true });
    expect(normalizza("https://www.google.com/maps/place/Osteria/@44.49,11.34,17z")).toMatchObject({ tipo: "google_maps", serveRedirect: false });
  });

  it("ricerca Google e link brevi dell'app Google", () => {
    expect(normalizza("https://www.google.it/search?q=osteria+esempio+bologna")).toMatchObject({ tipo: "google_ricerca", serveRedirect: false });
    expect(normalizza("https://share.google/AbC123")).toMatchObject({ tipo: "google_ricerca", serveRedirect: true });
  });

  it("TripAdvisor, Booking, TheFork senza tracciamento", () => {
    expect(normalizza("https://www.tripadvisor.it/Hotel_Review-g1-d2-Reviews-X-Y.html?utm_source=app")).toEqual({
      tipo: "tripadvisor", url: "https://www.tripadvisor.it/Hotel_Review-g1-d2-Reviews-X-Y.html", serveRedirect: false,
    });
    expect(normalizza("https://www.booking.com/hotel/it/esempio.it.html?aid=123&label=x&checkin=2026-12-01").url).toBe(
      "https://www.booking.com/hotel/it/esempio.it.html?checkin=2026-12-01",
    );
    expect(normalizza("https://www.thefork.it/ristorante/osteria-esempio-r123").tipo).toBe("thefork");
  });

  it("sito della struttura, anche senza https://", () => {
    expect(normalizza("www.hotelesempio.it/camere?utm_medium=x")).toEqual({ tipo: "web", url: "https://www.hotelesempio.it/camere", serveRedirect: false });
  });

  it("scarta il ponte google.com/url", () => {
    expect(normalizza(`https://www.google.com/url?q=${encodeURIComponent("https://www.osteria-esempio.it/?fbclid=a")}&sa=U`).url).toBe("https://www.osteria-esempio.it/");
  });

  it("distingue un link da un nome", () => {
    expect(sembraUrl("Osteria dell'Esempio Bologna")).toBe(false);
    expect(sembraUrl("https://maps.app.goo.gl/x")).toBe(true);
    expect(sembraUrl("www.hotelesempio.it")).toBe(true);
    expect(estraiUrl("Guarda qui! https://maps.app.goo.gl/AbC. Bello")).toBe("https://maps.app.goo.gl/AbC");
  });
});
