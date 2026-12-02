import { describe, expect, it } from "vitest";
import { creaHandler } from "../src/handler.js";
import { cerca, daLink, indirizzo, vicino } from "../src/servizi.js";
import { corpoJson, dipendenze, fintoFetch, header, inizia, json, redirect, type Rotta } from "./finto-fetch.js";

/** Coordinate di prova: centro di Bologna. I posti sono inventati. */
const QUI = { lat: 44.4938, lng: 11.3426 };

const placeGoogle = (nome: string, lat: number, lng: number, tipo = "italian_restaurant", etichetta = "Ristorante italiano") => ({
  id: `ChIJ_${nome.replace(/\W/g, "")}`,
  displayName: { text: nome, languageCode: "it" },
  formattedAddress: `Via ${nome}, Bologna`,
  location: { latitude: lat, longitude: lng },
  primaryType: tipo,
  primaryTypeDisplayName: { text: etichetta, languageCode: "it" },
  googleMapsUri: "https://maps.google.com/?cid=1",
});

const rottaGoogle = (metodo: string, places: unknown[]): Rotta => ({
  quando: inizia(`https://places.googleapis.com/v1/places:${metodo}`),
  risposta: () => json({ places }),
});

describe("Sono qui (/vicino)", () => {
  it("Google: ordinati per distanza, con tipi e cerchio", async () => {
    const f = fintoFetch([
      rottaGoogle("searchNearby", [
        placeGoogle("Osteria dell'Esempio", 44.4939, 11.3427),
        placeGoogle("Hotel Esempio", 44.4945, 11.3430, "hotel", "Hotel"),
      ]),
    ]);
    const r = await vicino(QUI.lat, QUI.lng, 80, dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.candidati.map((c) => [c.nome, c.categoria, c.tipo])).toEqual([
      ["Osteria dell'Esempio", "cibo", "Ristorante italiano"],
      ["Hotel Esempio", "dormire", "Hotel"],
    ]);
    expect(r.candidati[0]!.distanzaM).toBeLessThan(20);
    const corpo = corpoJson(f.chiamate[0]!);
    expect(corpo.rankPreference).toBe("DISTANCE");
    expect(corpo.locationRestriction.circle).toEqual({ center: { latitude: QUI.lat, longitude: QUI.lng }, radius: 80 });
    expect(corpo.includedTypes).toContain("restaurant");
    expect(header(f.chiamate[0]!, "X-Goog-FieldMask")).toContain("places.primaryType");
    expect(header(f.chiamate[0]!, "X-Goog-Api-Key")).toBe("g");
  });

  it("raggio limitato tra 60 e 500 m", async () => {
    const f = fintoFetch([rottaGoogle("searchNearby", [])]);
    await vicino(QUI.lat, QUI.lng, 5, dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    await vicino(QUI.lat, QUI.lng, 9999, dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(f.chiamate.map((c) => corpoJson(c).locationRestriction.circle.radius)).toEqual([60, 500]);
  });

  it("se Google rifiuta un tipo, riprova senza filtro", async () => {
    let n = 0;
    const f = fintoFetch([{
      quando: inizia("https://places.googleapis.com/v1/places:searchNearby"),
      risposta: () => (n++ === 0 ? json({ error: { message: "Unsupported type" } }, 400) : json({ places: [placeGoogle("Bar Esempio", 44.4938, 11.3427, "bar", "Bar")] })),
    }]);
    const r = await vicino(QUI.lat, QUI.lng, 100, dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.candidati[0]!.nome).toBe("Bar Esempio");
    expect(corpoJson(f.chiamate[1]!).includedTypes).toBeUndefined();
    expect(r.note.join()).toContain("riprovo senza filtro");
  });

  it("senza chiave Google: OpenStreetMap (Overpass)", async () => {
    const f = fintoFetch([{
      quando: inizia("https://overpass-api.de/api/interpreter"),
      risposta: () => json({ elements: [
        { type: "way", id: 2, center: { lat: 44.4950, lon: 11.3426 }, tags: { name: "Gelateria Esempio", amenity: "ice_cream" } },
        { type: "node", id: 1, lat: 44.4939, lon: 11.3426, tags: { name: "Trattoria Esempio", amenity: "restaurant", "addr:street": "Via Esempio", "addr:housenumber": "3", "addr:city": "Bologna" } },
        { type: "node", id: 3, lat: 44.494, lon: 11.343, tags: { amenity: "bar" } },
      ] }),
    }]);
    const r = await vicino(QUI.lat, QUI.lng, 150, dipendenze(f.fn));
    expect(r.candidati.map((c) => [c.nome, c.tipo, c.indirizzo])).toEqual([
      ["Trattoria Esempio", "Ristorante", "Via Esempio 3, Bologna"],
      ["Gelateria Esempio", "Gelateria", undefined],
    ]);
    expect(decodeURIComponent(String(f.chiamate[0]!.init?.body))).toContain(`around:150,${QUI.lat},${QUI.lng}`);
  });

  it("posizione non valida → errore di richiesta", async () => {
    await expect(vicino("x", 11, 100, dipendenze(fintoFetch([]).fn))).rejects.toThrow("Posizione non valida");
  });
});

describe("Per nome (/cerca)", () => {
  it("senza chiave: Nominatim con User-Agent", async () => {
    const f = fintoFetch([{
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      risposta: () => json([{ lat: "44.4939", lon: "11.3426", name: "Osteria dell'Esempio", display_name: "Osteria dell'Esempio, Via Esempio, Bologna", category: "amenity", type: "restaurant", osm_type: "node", osm_id: 7 }]),
    }]);
    const r = await cerca("Osteria dell'Esempio Bologna", undefined, undefined, dipendenze(f.fn, { osmUserAgent: "Cassetto/test" }));
    expect(r.candidati[0]).toMatchObject({ id: "osm:node/7", nome: "Osteria dell'Esempio", categoria: "cibo", fonte: "osm" });
    expect(header(f.chiamate[0]!, "user-agent")).toBe("Cassetto/test");
  });

  it("Nominatim con i dettagli: indirizzo corto con via, CAP e città", async () => {
    const f = fintoFetch([{
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      risposta: () => json([{ lat: "44.4985", lon: "11.3466", name: "Baracca e Burattini", category: "amenity", type: "restaurant", osm_type: "node", osm_id: 1,
        display_name: "Baracca e Burattini, 39a, Via Irnerio, Ghetto ebraico, Irnerio, Santo Stefano, Bologna, Emilia-Romagna, 40126, Italia",
        address: { amenity: "Baracca e Burattini", house_number: "39a", road: "Via Irnerio", suburb: "Santo Stefano", city: "Bologna", state: "Emilia-Romagna", postcode: "40126", country: "Italia", country_code: "it" } }]),
    }]);
    const r = await cerca("Baracca e Burattini Bologna", undefined, undefined, dipendenze(f.fn, { browser: true }));
    expect(r.candidati[0]!.indirizzo).toBe("Via Irnerio 39a, 40126 Bologna");
    expect(new URL(f.chiamate[0]!.url).searchParams.get("addressdetails")).toBe("1");
  });

  it("Google in errore → ripiego su OpenStreetMap", async () => {
    const f = fintoFetch([
      { quando: inizia("https://places.googleapis.com/"), risposta: () => json({ error: { message: "API key not valid" } }, 403) },
      { quando: inizia("https://nominatim.openstreetmap.org/"), risposta: () => json([{ lat: "1", lon: "2", name: "X" }]) },
    ]);
    const r = await cerca("Xy", undefined, undefined, dipendenze(f.fn, { googlePlacesApiKey: "rotta" }));
    expect(r.candidati).toHaveLength(1);
    expect(r.note.join()).toContain("403");
  });
});

describe("Da un link (/link)", () => {
  it("TripAdvisor: nome e città dall'URL, nessuna pagina letta", async () => {
    const f = fintoFetch([rottaGoogle("searchText", [placeGoogle("Osteria dell'Esempio", 44.4939, 11.3427)])]);
    const r = await daLink(
      "https://www.tripadvisor.it/Restaurant_Review-g187801-d1234567-Reviews-Osteria_dell_Esempio-Bologna_Province_of_Bologna_Emilia_Romagna.html",
      dipendenze(f.fn, { googlePlacesApiKey: "g" }),
    );
    expect(r.letto).toMatchObject({ tipoLink: "tripadvisor", nome: "Osteria dell Esempio", citta: "Bologna", categoria: "cibo" });
    expect(corpoJson(f.chiamate[0]!).textQuery).toBe("Osteria dell Esempio, Bologna");
    expect(f.chiamate).toHaveLength(1);
    expect(r.candidati[0]!.nome).toBe("Osteria dell'Esempio");
  });

  it("Maps breve: redirect, pin, ricerca vicino al pin", async () => {
    const lungo = "https://www.google.com/maps/place/Osteria+dell'Esempio/@44.49,11.34,17z/data=!4m6!3m5!8m2!3d44.4938!4d11.3426!16s";
    const f = fintoFetch([
      { quando: inizia("https://maps.app.goo.gl/"), risposta: () => redirect(lungo) },
      rottaGoogle("searchText", [
        placeGoogle("Osteria dell'Esempio (altra sede)", 44.51, 11.36),
        placeGoogle("Osteria dell'Esempio", 44.49385, 11.34265),
      ]),
    ]);
    const r = await daLink("https://maps.app.goo.gl/AbCdEf123", dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.letto).toMatchObject({ tipoLink: "google_maps", nome: "Osteria dell'Esempio", lat: 44.4938, lng: 11.3426 });
    expect(r.candidati[0]!.nome).toBe("Osteria dell'Esempio");
    expect(r.candidati[0]!.distanzaM).toBeLessThan(10);
    expect(corpoJson(f.chiamate[1]!).locationBias.circle.radius).toBe(300);
  });

  it("se nessun risultato è vicino al pin, propone il pin del link", async () => {
    const f = fintoFetch([rottaGoogle("searchText", [placeGoogle("Omonimo lontano", 45.4, 9.2)])]);
    const r = await daLink("https://www.google.com/maps/place/Chiosco+Esempio/@44.4938,11.3426,17z", dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.candidati[0]).toMatchObject({ fonte: "link", nome: "Chiosco Esempio", lat: 44.4938, lng: 11.3426 });
    expect(r.candidati[1]!.nome).toBe("Omonimo lontano");
  });

  it("sito della struttura: schema.org → ricerca con nome e indirizzo", async () => {
    const html = `<title>Benvenuti | Agriturismo Esempio</title>
      <script type="application/ld+json">{"@type":"BedAndBreakfast","name":"Agriturismo Esempio","address":{"streetAddress":"Contrada Esempio 4","addressLocality":"Giulianova"}}</script>`;
    const f = fintoFetch([
      { quando: inizia("https://www.agriturismoesempio.it/"), risposta: () => new Response(html, { headers: { "content-type": "text/html" } }) },
      rottaGoogle("searchText", [placeGoogle("Agriturismo Esempio", 42.75, 13.95, "farmstay", "Agriturismo")]),
    ]);
    const r = await daLink("https://www.agriturismoesempio.it/?utm_source=ig", dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(corpoJson(f.chiamate[1]!).textQuery).toBe("Agriturismo Esempio, Contrada Esempio 4, Giulianova");
    expect(r.candidati[0]).toMatchObject({ nome: "Agriturismo Esempio", categoria: "dormire" });
  });

  it("Booking: la categoria del link sostituisce 'altro'", async () => {
    const f = fintoFetch([rottaGoogle("searchText", [placeGoogle("Hotel Esempio", 44.5, 11.3, "establishment", "Struttura")])]);
    const r = await daLink("https://www.booking.com/hotel/it/hotel-esempio.it.html?aid=1", dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.candidati[0]!.categoria).toBe("dormire");
  });

  it("link senza nome né posizione → nessun candidato, nessuna ricerca", async () => {
    const f = fintoFetch([]);
    const r = await daLink("https://www.tripadvisor.it/Tourism-g187801-Bologna.html", dipendenze(f.fn, { googlePlacesApiKey: "g" }));
    expect(r.candidati).toEqual([]);
    expect(f.chiamate).toHaveLength(0);
  });
});

describe("handler HTTP", () => {
  const post = (path: string, corpo: unknown, auth = "Bearer segreto") =>
    new Request(`http://x${path}`, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(corpo) });
  const h = creaHandler({ tokenAccesso: "segreto" }, fintoFetch([]).fn);

  it("token, rotte e validazione", async () => {
    expect((await h(post("/vicino", QUI, "Bearer no"))).status).toBe(401);
    expect((await h(post("/vicino", { lat: "a" }))).status).toBe(400);
    expect((await h(post("/cerca", { testo: "" }))).status).toBe(400);
    expect((await h(post("/estrai", {}))).status).toBe(404);
    expect((await h(new Request("http://x/vicino", { method: "OPTIONS" }))).status).toBe(204);
    const salute = await h(new Request("http://x/salute"));
    expect(await salute.json()).toEqual({ ok: true, google: false });
  });
});

describe("dentro l'app, nel browser", () => {
  it("niente User-Agent (eviterebbe le richieste ad altri siti) e risultati uguali", async () => {
    const f = fintoFetch([{
      quando: inizia("https://overpass-api.de/api/interpreter"),
      risposta: () => json({ elements: [{ type: "node", id: 1, lat: 44.4939, lon: 11.3426, tags: { name: "Trattoria Esempio", amenity: "restaurant" } }] }),
    }]);
    const r = await vicino(QUI.lat, QUI.lng, 100, dipendenze(f.fn, { browser: true }));
    expect(r.candidati[0]!.nome).toBe("Trattoria Esempio");
    expect(header(f.chiamate[0]!, "user-agent")).toBeUndefined();
    expect(header(f.chiamate[0]!, "content-type")).toBe("application/x-www-form-urlencoded");
  });

  it("link breve di Maps: non prova a seguirlo", async () => {
    const f = fintoFetch([]);
    const r = await daLink("https://maps.app.goo.gl/AbCdEf123", dipendenze(f.fn, { browser: true }));
    expect(f.chiamate).toHaveLength(0);
    expect(r.candidati).toEqual([]);
    expect(r.note.join()).toContain("link breve");
  });

  it("TripAdvisor: la regione in coda non fa parte della città", async () => {
    const f = fintoFetch([{ quando: inizia("https://nominatim.openstreetmap.org/search"), risposta: () => json([{ lat: "41.9", lon: "12.5", name: "Trattoria Esempio", category: "amenity", type: "restaurant", osm_type: "node", osm_id: 9 }]) }]);
    const r = await daLink("https://www.tripadvisor.it/Restaurant_Review-g187791-d1-Reviews-Trattoria_Esempio-Rome_Lazio.html", dipendenze(f.fn, { browser: true }));
    expect(r.letto?.citta).toBe("Rome");
    expect(new URL(f.chiamate[0]!.url).searchParams.get("q")).toBe("Trattoria Esempio, Rome");
  });

  describe("nome del link che sulla mappa non c'è", () => {
    // Il link dice "Sakaba di Koji Nakai", OpenStreetMap lo conosce come "Sakaba Ie Koji" (i dati sono di prova)
    const LINK = "https://www.tripadvisor.it/Restaurant_Review-g187791-d34125595-Reviews-Sakaba_di_Koji_Nakai-Rome_Lazio.html";
    const nominatim = (citta: unknown[]): Rotta => ({
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      risposta: (url) => json(new URL(url).searchParams.get("featureType") === "settlement" ? citta : []),
    });
    const ROMA = { lat: "41.8933", lon: "12.4829", name: "Roma", boundingbox: ["41.6556", "42.1410", "12.2344", "12.8558"] };
    const el = (id: number, name: string, tags: Record<string, string>) => ({ type: "node", id, lat: 41.9 + id / 1000, lon: 12.46, tags: { name, ...tags } });

    it("propone i locali della città con parole in comune, poi il posto del link", async () => {
      const f = fintoFetch([
        nominatim([ROMA]),
        {
          quando: inizia("https://overpass-api.de/api/interpreter"),
          risposta: () => json({ elements: [
            el(1, "Koji Parrucchieri", { shop: "hairdresser" }),
            el(2, "Ie Koji", { amenity: "restaurant", "addr:street": "Via Esempio", "addr:housenumber": "3" }),
            el(3, "Sakaba Ie Koji", { amenity: "restaurant" }),
            el(4, "Bar Centrale", { amenity: "bar" }),
          ] }),
        },
      ]);
      const r = await daLink(LINK, dipendenze(f.fn, { browser: true }));
      expect(r.candidati.map((c) => c.nome)).toEqual(["Sakaba Ie Koji", "Ie Koji", "Koji Parrucchieri", "Sakaba di Koji Nakai"]);
      expect(r.candidati[1]!.indirizzo).toBe("Via Esempio 3, Roma");
      const query = decodeURIComponent(String(f.chiamate.find((c) => c.url.includes("overpass"))!.init!.body));
      expect(query).toContain('["name"~"sakaba|koji|nakai",i]["amenity"](41.6556,12.2344,42.141,12.8558)');
      expect(r.candidati.at(-1)).toMatchObject({ fonte: "link", indirizzo: "Roma", categoria: "cibo" });
      expect(r.candidati.at(-1)!.lat).toBeUndefined();
      expect(r.candidati.at(-1)!.mapsUrl).toContain(encodeURIComponent("Sakaba di Koji Nakai, Roma"));
    });

    it("se non trova neanche la città, propone comunque il posto del link", async () => {
      const f = fintoFetch([nominatim([])]);
      const r = await daLink(LINK, dipendenze(f.fn, { browser: true }));
      expect(r.candidati).toEqual([expect.objectContaining({ nome: "Sakaba di Koji Nakai", indirizzo: "Rome", categoria: "cibo", fonte: "link" })]);
    });
  });

  it("TripAdvisor funziona anche dal browser", async () => {
    const f = fintoFetch([{
      quando: inizia("https://nominatim.openstreetmap.org/search"),
      risposta: () => json([{ lat: "44.4939", lon: "11.3426", name: "Osteria dell'Esempio", category: "amenity", type: "restaurant", osm_type: "node", osm_id: 3 }]),
    }]);
    const r = await daLink(
      "https://www.tripadvisor.it/Restaurant_Review-g187801-d1-Reviews-Osteria_dell_Esempio-Bologna_Province_of_Bologna_Emilia_Romagna.html",
      dipendenze(f.fn, { browser: true }),
    );
    expect(r.candidati[0]!.nome).toBe("Osteria dell'Esempio");
    expect(new URL(f.chiamate[0]!.url).searchParams.get("q")).toBe("Osteria dell Esempio, Bologna");
    expect(header(f.chiamate[0]!, "user-agent")).toBeUndefined();
  });
});

describe("indirizzo scritto a mano (/indirizzo)", () => {
  // Dati di prova: una via inventata
  const VIA = { road: "Via di Prova", postcode: "00195", city: "Roma", country_code: "it" };
  const parametri = (c: { url: string }) => Object.fromEntries([...new URL(c.url).searchParams].filter(([k]) => ["q", "street", "city", "postalcode"].includes(k)));
  const nominatim = (rispondi: (p: Record<string, string>) => unknown[]): Rotta => ({
    quando: inizia("https://nominatim.openstreetmap.org/search"),
    risposta: (url) => json(rispondi(parametri({ url }))),
  });

  it("cerca per campi: via e numero, CAP e città (anche copiato da TripAdvisor con \"Italia\" in fondo)", async () => {
    const f = fintoFetch([nominatim(() => [{ lat: "41.9131", lon: "12.4561", address: { ...VIA, house_number: "31" } }])]);
    const r = await indirizzo("Via di Prova 31, 00195 Roma Italia", "Roma", dipendenze(f.fn, { browser: true }));
    expect(parametri(f.chiamate[0]!)).toEqual({ street: "31 Via di Prova", city: "Roma", postalcode: "00195" });
    expect(r.trovato).toEqual({ indirizzo: "Via di Prova 31, 00195 Roma", lat: 41.9131, lng: 12.4561, precisione: "civico" });
  });

  it("aggiunge la città nota se manca", async () => {
    const f = fintoFetch([nominatim(() => [{ lat: "41.9", lon: "12.4", address: { ...VIA, house_number: "14" } }])]);
    await indirizzo("via di prova 14", "Roma", dipendenze(f.fn, { browser: true }));
    expect(parametri(f.chiamate[0]!)).toEqual({ street: "14 via di prova", city: "Roma" });
  });

  it("se il numero civico non c'è, prova senza CAP, poi il testo libero, poi la sola via", async () => {
    const f = fintoFetch([nominatim((p) => (p.street === "Via di Prova" ? [{ lat: "41.913", lon: "12.457", address: VIA }] : []))]);
    const r = await indirizzo("Via di Prova 31, 00195 Roma", "Roma", dipendenze(f.fn, { browser: true }));
    expect(f.chiamate.map(parametri)).toEqual([
      { street: "31 Via di Prova", city: "Roma", postalcode: "00195" },
      { street: "31 Via di Prova", city: "Roma" },
      { q: "Via di Prova 31, 00195 Roma" },
      { street: "Via di Prova", city: "Roma" },
    ]);
    expect(r.trovato).toEqual({ indirizzo: "Via di Prova 31, 00195 Roma", lat: 41.913, lng: 12.457, precisione: "via" });
  });

  it("se non trova nulla lo dice", async () => {
    const f = fintoFetch([nominatim(() => [])]);
    const r = await indirizzo("Vicolo Inesistente 1, Roma", "Roma", dipendenze(f.fn, { browser: true }));
    expect(r.trovato).toBeUndefined();
    expect(f.chiamate).toHaveLength(3);
  });
});
