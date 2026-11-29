import { righeDaPezzi, type Pezzo } from "./pdf-righe";

/**
 * Lettura di un menu in PDF, tutta sul telefono con pdf.js (scaricato solo al primo PDF).
 * - Testo: preso direttamente dalla pagina, se il PDF lo contiene.
 * - Immagine di ogni pagina: salvata come foto del menu (resta anche se il PDF online cambia)
 *   e usata per l'OCR quando la pagina non ha testo (PDF fatti di sole immagini).
 */

const MAX_PAGINE = 12;
const LATO_PAGINA = 2600;

export interface PaginaLetta {
  righe: string[];
  immagine: Blob;
  /** true se la pagina non ha testo leggibile: va passata all'OCR. */
  serveOcr: boolean;
}

export class ErrorePdf extends Error {}

export function ePdf(dati: ArrayBuffer): boolean {
  const testa = new Uint8Array(dati.slice(0, 5));
  return String.fromCharCode(...testa) === "%PDF-";
}

export async function leggiPdf(dati: ArrayBuffer, avanzamento: (p: number, fase: string) => void): Promise<PaginaLetta[]> {
  avanzamento(0.02, "Preparo il lettore di PDF");
  const [pdfjs, { default: worker }] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker;

  const caricamento = pdfjs.getDocument({ data: new Uint8Array(dati) });
  let doc;
  try {
    doc = await caricamento.promise;
  } catch (e) {
    throw new ErrorePdf(`PDF non leggibile: ${(e as Error).message}`);
  }
  const n = Math.min(doc.numPages, MAX_PAGINE);
  const pagine: PaginaLetta[] = [];

  for (let i = 1; i <= n; i++) {
    avanzamento((i - 1) / n, `Leggo la pagina ${i} di ${n}`);
    const pagina = await doc.getPage(i);
    const base = pagina.getViewport({ scale: 1 });

    const contenuto = await pagina.getTextContent();
    const pezzi: Pezzo[] = [];
    for (const it of contenuto.items) {
      if (!("str" in it) || !it.str) continue;
      const [, , , , x, y] = it.transform as number[];
      pezzi.push({ str: it.str, x: x ?? 0, y: y ?? 0, larghezza: it.width, altezza: it.height || Math.abs((it.transform as number[])[3] ?? 10) });
    }
    const righe = righeDaPezzi(pezzi, base.width);
    const lettere = righe.join("").replace(/[^\p{L}]/gu, "").length;

    const scala = Math.min(3, LATO_PAGINA / Math.max(base.width, base.height));
    const viewport = pagina.getViewport({ scale: scala });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await pagina.render({ canvas, viewport, background: "#ffffff" }).promise;
    const immagine = await new Promise<Blob>((ok, ko) =>
      canvas.toBlob((b) => (b ? ok(b) : ko(new ErrorePdf("pagina non convertibile in immagine"))), "image/jpeg", 0.85),
    );
    pagina.cleanup();
    pagine.push({ righe, immagine, serveOcr: lettere < 40 });
  }
  const totale = doc.numPages;
  await caricamento.destroy();
  if (totale > MAX_PAGINE) avanzamento(1, `Lette le prime ${MAX_PAGINE} pagine di ${totale}`);
  return pagine;
}

/** Scarica il PDF dal link. Molti server lo permettono, altri no (allora: scaricalo e caricalo a mano). */
export async function scaricaPdf(url: string): Promise<ArrayBuffer> {
  let r: Response;
  try {
    r = await fetch(url);
  } catch {
    throw new ErrorePdf("bloccato");
  }
  if (!r.ok) throw new ErrorePdf(`Il server ha risposto ${r.status}`);
  const dati = await r.arrayBuffer();
  if (!ePdf(dati)) throw new ErrorePdf("Il link non porta a un PDF");
  return dati;
}
