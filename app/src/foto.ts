import type { FotoPreparata } from "./archivio";

const LATO_IMMAGINE = 1600;
const LATO_MINIATURA = 360;

async function bitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // L'orientamento EXIF viene applicato: le foto verticali restano verticali.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function ridimensiona(sorgente: ImageBitmap | HTMLImageElement, lato: number, qualita: number): Promise<{ blob: Blob; w: number; h: number }> {
  const w0 = "naturalWidth" in sorgente ? sorgente.naturalWidth : sorgente.width;
  const h0 = "naturalHeight" in sorgente ? sorgente.naturalHeight : sorgente.height;
  const s = Math.min(1, lato / Math.max(w0, h0));
  const w = Math.round(w0 * s);
  const h = Math.round(h0 * s);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas non disponibile");
  ctx.drawImage(sorgente, 0, 0, w, h);
  return new Promise((ok, ko) =>
    canvas.toBlob((b) => (b ? ok({ blob: b, w, h }) : ko(new Error("Conversione non riuscita"))), "image/jpeg", qualita),
  );
}

/** Una foto del telefono pesa 3-8 MB: la si riduce a ~300 KB più una miniatura. */
export async function preparaFoto(file: Blob): Promise<FotoPreparata> {
  const sorgente = await bitmap(file);
  const grande = await ridimensiona(sorgente, LATO_IMMAGINE, 0.82);
  const mini = await ridimensiona(sorgente, LATO_MINIATURA, 0.75);
  if ("close" in sorgente) sorgente.close();
  return { immagine: grande.blob, miniatura: mini.blob, larghezza: grande.w, altezza: grande.h };
}
