import type { FotoPreparata } from "./archivio";

const LATO_IMMAGINE = 1600;
const LATO_MINIATURA = 360;
export const LATO_MENU = 2600;

type Sorgente = ImageBitmap | HTMLImageElement;

export class ErroreFoto extends Error {}

const mb = (byte: number) => `${(byte / 1_048_576).toFixed(1).replace(".", ",")} MB`;

const MARCHI_HEIF = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "avci"];

/** HEIC/HEIF: il formato delle foto di iPhone e di molti Android. Il browser non lo legge da solo. */
export async function forseHeic(file: Blob): Promise<boolean> {
  const nome = file instanceof File ? file.name.toLowerCase() : "";
  if (/image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/.test(nome)) return true;
  try {
    const testa = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const tipo = String.fromCharCode(...testa.slice(4, 8));
    const marchio = String.fromCharCode(...testa.slice(8, 12));
    return tipo === "ftyp" && MARCHI_HEIF.includes(marchio);
  } catch {
    return false;
  }
}

/** Il convertitore pesa qualche MB: si scarica solo alla prima foto HEIC, poi resta in cache. */
async function decodificaHeic(file: Blob): Promise<ImageBitmap> {
  const { heicTo } = await import("heic-to");
  return heicTo({ blob: file, type: "bitmap" });
}

/** Carica la foto come <img>: dà le dimensioni senza decodificare subito tutti i pixel. */
function caricaImmagine(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise<HTMLImageElement>((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new ErroreFoto("formato non leggibile"));
    img.src = url;
  }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 60_000));
}

/**
 * Decodifica la foto già ridotta. Le foto dei telefoni arrivano a 50 megapixel:
 * decodificarle intere chiede centinaia di MB e il browser del telefono può rifiutarsi.
 */
async function decodifica(file: Blob, lato: number, avanzamento?: (msg: string) => void): Promise<Sorgente> {
  const tentativi: string[] = [];
  if (await forseHeic(file)) {
    try {
      avanzamento?.("Converto la foto HEIC…");
      return await decodificaHeic(file);
    } catch (e) {
      tentativi.push(`HEIC: ${(e as Error).message}`);
    }
  }
  let img: HTMLImageElement | undefined;
  try {
    img = await caricaImmagine(file);
  } catch (e) {
    tentativi.push(String((e as Error).message));
  }

  if (typeof createImageBitmap === "function") {
    if (img && img.naturalWidth && img.naturalHeight) {
      const { naturalWidth: w, naturalHeight: h } = img;
      const s = lato / Math.max(w, h);
      if (s < 1) {
        // Si fissa un solo lato: l'altro segue le proporzioni, comunque sia ruotata la foto.
        const lato = w >= h ? { resizeWidth: Math.round(w * s) } : { resizeHeight: Math.round(h * s) };
        try {
          return await createImageBitmap(file, { imageOrientation: "from-image", resizeQuality: "high", ...lato });
        } catch (e) {
          tentativi.push(`ridotta: ${(e as Error).message}`);
        }
      }
    }
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (e) {
      tentativi.push(`intera: ${(e as Error).message}`);
    }
  }

  if (img) {
    try {
      await img.decode();
      return img;
    } catch (e) {
      tentativi.push(`img: ${(e as Error).message}`);
    }
  }
  throw new ErroreFoto(tentativi.join("; ") || "nessun metodo di lettura disponibile");
}

function ridimensiona(sorgente: Sorgente, lato: number, qualita: number): Promise<{ blob: Blob; w: number; h: number }> {
  const w0 = sorgente instanceof HTMLImageElement ? sorgente.naturalWidth : sorgente.width;
  const h0 = sorgente instanceof HTMLImageElement ? sorgente.naturalHeight : sorgente.height;
  const s = Math.min(1, lato / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s));
  const h = Math.max(1, Math.round(h0 * s));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ErroreFoto("canvas non disponibile");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sorgente, 0, 0, w, h);
  return new Promise((ok, ko) =>
    canvas.toBlob((b) => (b ? ok({ blob: b, w, h }) : ko(new ErroreFoto("conversione in JPEG non riuscita"))), "image/jpeg", qualita),
  );
}

/** Una foto del telefono pesa 3-15 MB: la si riduce a ~300 KB più una miniatura. */
export async function preparaFoto(
  file: File | Blob,
  avanzamento?: (msg: string) => void,
  /** Le foto del menu restano più grandi: il testo piccolo deve restare leggibile. */
  { lato = LATO_IMMAGINE, qualita = 0.82 }: { lato?: number; qualita?: number } = {},
): Promise<FotoPreparata> {
  const nome = file instanceof File ? file.name : "foto";
  try {
    const sorgente = await decodifica(file, lato, avanzamento);
    const grande = await ridimensiona(sorgente, lato, qualita);
    const mini = await ridimensiona(sorgente, LATO_MINIATURA, 0.75);
    if ("close" in sorgente) sorgente.close();
    return { immagine: grande.blob, miniatura: mini.blob, larghezza: grande.w, altezza: grande.h };
  } catch (e) {
    const tipo = file.type || nome.split(".").pop() || "tipo sconosciuto";
    const dettaglio = e instanceof ErroreFoto ? e.message : String(e);
    throw new ErroreFoto(`${nome} (${tipo}, ${mb(file.size)}): ${dettaglio}`);
  }
}
