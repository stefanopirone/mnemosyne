import type { Worker } from "tesseract.js";

/**
 * Lettura del testo dalle foto del menu, tutta sul telefono (Tesseract, lingua italiana).
 * Al primo uso scarica circa 6 MB (motore e dizionario), poi restano in cache.
 */

let lettore: Promise<Worker> | undefined;
let notifica: ((p: number, msg: string) => void) | undefined;

const indirizzo = (file: string) => new URL(`ocr/${file}`, document.baseURI).href;

const FASI: Record<string, string> = {
  "loading tesseract core": "Preparo il lettore",
  "initializing tesseract": "Preparo il lettore",
  "loading language traineddata": "Scarico il dizionario italiano",
  "loading language traineddata (from cache)": "Preparo il dizionario",
  "initializing api": "Preparo il lettore",
  "recognizing text": "Leggo il menu",
};

function avvia(): Promise<Worker> {
  lettore ??= import("tesseract.js").then(({ createWorker, OEM }) =>
    createWorker("ita", OEM.LSTM_ONLY, {
      workerPath: indirizzo("worker.min.js"),
      corePath: new URL("ocr/", document.baseURI).href,
      langPath: new URL("ocr/", document.baseURI).href,
      logger: (m: { status: string; progress: number }) => notifica?.(m.progress, FASI[m.status] ?? "Preparo il lettore"),
    }),
  );
  lettore.catch(() => (lettore = undefined));
  return lettore;
}

/** Testo di ogni foto, nell'ordine. avanzamento(0..1, fase) per la barra. */
export async function leggiTesto(immagini: Blob[], avanzamento: (p: number, fase: string) => void): Promise<string> {
  const testi: string[] = [];
  for (const [i, img] of immagini.entries()) {
    const quale = immagini.length > 1 ? ` (foto ${i + 1} di ${immagini.length})` : "";
    notifica = (p, fase) => avanzamento((i + (fase === "Leggo il menu" ? p : 0)) / immagini.length, `${fase}${quale}`);
    const w = await avvia();
    const { data } = await w.recognize(img);
    testi.push(data.text);
  }
  notifica = undefined;
  return testi.join("\n");
}
