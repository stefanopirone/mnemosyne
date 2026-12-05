import { chiama, jsonSicuro } from "../http.js";
import type { Dipendenze } from "../tipi.js";

/**
 * Anteprima di una pagina (titolo, descrizione, immagine), letta da Microlink: lo stesso tipo di
 * riquadro che WhatsApp mostra sotto un link. Serve per le pagine che dal telefono non si leggono
 * (il browser blocca la lettura di siti altrui) e che non hanno API pubbliche, come Airbnb.
 * Senza chiave: 50 richieste al giorno.
 */
export interface Anteprima {
  titolo?: string;
  descrizione?: string;
  immagine?: string;
}

export async function leggiAnteprima(url: string, deps: Dipendenze): Promise<Anteprima | undefined> {
  const r = await chiama(deps.fetch, `https://api.microlink.io/?url=${encodeURIComponent(url)}`, {}, 20_000);
  if (r.status === 429) throw new Error("Anteprima: superato il limite giornaliero di Microlink");
  if (!r.ok) throw new Error(`Anteprima: HTTP ${r.status}`);
  const j = await jsonSicuro<{ status?: string; data?: { title?: string | null; description?: string | null; image?: { url?: string } | null } }>(r);
  if (j?.status !== "success" || !j.data) return undefined;
  return {
    titolo: j.data.title?.trim() || undefined,
    descrizione: j.data.description?.trim() || undefined,
    immagine: j.data.image?.url || undefined,
  };
}

export interface AnnuncioAirbnb {
  nome?: string;
  /** Il paese o il quartiere che Airbnb mostra; l'indirizzo esatto lo vede solo chi prenota. */
  zona?: string;
  /** Es. "Appartamento: monolocale, 2 letti, 1 bagno. ★4,89 su Airbnb." */
  dettagli?: string;
}

/**
 * Airbnb mette nel titolo della pagina tipo, zona, voto e stanze, e nella descrizione il titolo dell'annuncio:
 *   og:title       "Appartamento · Borgo · ★4,89 · Monolocale · 2 letti · 1 bagno"  (oppure "Appartamento a Roma · ★4,93 · …")
 *   og:description "Il titolo scelto dall'host"
 */
export function leggiAnnuncioAirbnb(a: Anteprima): AnnuncioAirbnb | undefined {
  const parti = (a.titolo ?? "").split(/\s+·\s+/).map((s) => s.trim()).filter(Boolean);
  // Una pagina generica di Airbnb (annuncio sparito, accesso bloccato) non ha le parti separate da "·"
  if (parti.length < 2) return undefined;
  let tipo = parti[0]!;
  let zona: string | undefined;
  let resto = parti.slice(1);
  if (resto[0] && !/★|^\d|^nuovo$/i.test(resto[0])) {
    zona = resto[0];
    resto = resto.slice(1);
  } else {
    const m = tipo.match(/^(.+?)\s+(?:a|ad|in)\s+(.+)$/i);
    if (m) {
      tipo = m[1]!;
      zona = m[2]!;
    }
  }
  const voto = resto.find((p) => /★/.test(p))?.replace(/\s+/g, "");
  const stanze = resto.filter((p) => !/★/.test(p) && !/^nuovo$/i.test(p)).map((p) => p.charAt(0).toLowerCase() + p.slice(1));
  const descrizione = a.descrizione && a.descrizione !== a.titolo && a.descrizione.length <= 120 ? a.descrizione : undefined;
  return {
    nome: descrizione ?? (zona ? `${tipo} a ${zona}` : tipo),
    zona,
    dettagli: `${tipo}${stanze.length ? `: ${stanze.join(", ")}` : ""}.${voto ? ` ${voto} su Airbnb.` : ""}`,
  };
}
