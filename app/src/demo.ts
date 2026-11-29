import type { RispostaCandidati } from "./api";
import { distanzaM } from "./geo";
import type { Candidato, Punto } from "./tipi";

/** Posti inventati attorno alla posizione, per provare l'app senza servizio. */
const INTORNO: [string, Candidato["categoria"], string, number, number][] = [
  ["Osteria dell'Esempio", "cibo", "Osteria", 0.00012, 0.00018],
  ["Caffè della Piazza", "cibo", "Bar", -0.0004, 0.0003],
  ["Hotel Esempio", "dormire", "Hotel", 0.0008, -0.0006],
  ["Museo Civico di Esempio", "da_fare", "Museo", -0.0011, -0.0012],
];

const BOLOGNA: Punto = { lat: 44.4938, lng: 11.3426 };
const attesa = (ms: number) => new Promise((r) => setTimeout(r, ms));

const VIE = ["Via del Pratello 12", "Piazza Santo Stefano 4", "Via Castiglione 21", "Strada Maggiore 30", "Via Clavature 7", "Via Galliera 18"];
let n = 0;

function candidato(nome: string, categoria: Candidato["categoria"], tipo: string, lat: number, lng: number, da?: Punto): Candidato {
  return {
    id: `demo:${nome}`,
    nome,
    indirizzo: `${VIE[n++ % VIE.length]}, 40124 Bologna BO, Italia`,
    lat,
    lng,
    categoria,
    tipo,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    distanzaM: da ? distanzaM(da, { lat, lng }) : undefined,
    fonte: "google",
  };
}

export async function rispostaDemo(percorso: string, corpo: Record<string, unknown>): Promise<RispostaCandidati> {
  await attesa(500);
  const qui: Punto = typeof corpo.lat === "number" && typeof corpo.lng === "number" ? { lat: corpo.lat, lng: corpo.lng } : BOLOGNA;

  if (percorso === "/vicino") {
    const candidati = INTORNO.map(([n, c, t, dLat, dLng]) => candidato(n, c, t, qui.lat + dLat, qui.lng + dLng, qui));
    return { candidati: candidati.sort((a, b) => (a.distanzaM ?? 0) - (b.distanzaM ?? 0)), note: ["demo"] };
  }

  const testo = String(percorso === "/link" ? (corpo.url ?? "") : (corpo.testo ?? ""));
  const nome =
    percorso === "/link"
      ? decodeURIComponent(testo.match(/Reviews-([^-]+)-/)?.[1] ?? testo.match(/\/place\/([^/@]+)/)?.[1] ?? "Posto dal link").replace(/[_+]/g, " ")
      : testo.replace(/\b\w/g, (l) => l.toUpperCase());
  const categoria: Candidato["categoria"] = /hotel|b&b|agriturismo|booking|Hotel_Review/i.test(testo) ? "dormire" : /museo|parco|spiaggia/i.test(testo) ? "da_fare" : "cibo";
  return {
    candidati: [
      candidato(nome, categoria, categoria === "dormire" ? "Hotel" : categoria === "cibo" ? "Ristorante" : "Attrazione", BOLOGNA.lat + 0.002, BOLOGNA.lng - 0.001),
      candidato(`${nome} (altra sede)`, categoria, categoria === "dormire" ? "Hotel" : categoria === "cibo" ? "Ristorante" : "Attrazione", BOLOGNA.lat - 0.01, BOLOGNA.lng + 0.012),
    ],
    note: ["demo"],
  };
}
