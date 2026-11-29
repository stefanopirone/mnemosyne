import type { FetchFn } from "./tipi.js";

export const UA = "Mozilla/5.0 (compatible; Cassetto/0.1; estrattore personale)";

/** fetch con timeout: in un "Condividi" l'utente non deve aspettare all'infinito. */
export function chiama(fetchFn: FetchFn, url: string, init: RequestInit = {}, ms = 8000): Promise<Response> {
  return fetchFn(url, { ...init, signal: AbortSignal.timeout(ms) });
}

/** Legge il corpo come JSON senza esplodere se non lo è. */
export async function jsonSicuro<T>(r: Response): Promise<T | undefined> {
  try {
    return (await r.json()) as T;
  } catch {
    return undefined;
  }
}

/**
 * Se un redirect porta a una pagina di login o di consenso cookie, la destinazione vera
 * di solito è nel parametro next/continue: la si estrae invece di fermarsi al muro.
 */
export function sbloccaMuro(url: string): { url: string; eraMuro: boolean } {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    const isLogin = /\/(login|accounts\/login|checkpoint)\b/.test(u.pathname);
    const isConsenso = h.startsWith("consent.");
    if (!isLogin && !isConsenso) return { url, eraMuro: false };
    const dest = u.searchParams.get("next") ?? u.searchParams.get("continue");
    if (!dest) return { url, eraMuro: true };
    return { url: new URL(dest, u.origin).toString(), eraMuro: true };
  } catch {
    return { url, eraMuro: false };
  }
}

/** Segue i redirect a mano, senza leggere le pagine: serve a scoprire dove porta un link breve. */
export async function seguiRedirect(
  url: string,
  fetchFn: FetchFn,
  maxSalti = 6,
  /** Smette di seguire appena l'URL è già quello buono (es. non più un link breve). */
  fermaSe: (url: string) => boolean = () => false,
): Promise<{ urlFinale: string; catena: string[] }> {
  const catena = [url];
  let corrente = url;
  for (let i = 0; i < maxSalti; i++) {
    let r: Response;
    try {
      r = await chiama(fetchFn, corrente, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html" } });
    } catch {
      break;
    }
    try {
      await r.body?.cancel();
    } catch {
      /* corpo già chiuso */
    }
    if (r.status < 300 || r.status >= 400) break;
    const loc = r.headers.get("location");
    if (!loc) break;
    const { url: prossimo, eraMuro } = sbloccaMuro(new URL(loc, corrente).toString());
    if (prossimo === corrente) break;
    catena.push(prossimo);
    corrente = prossimo;
    // Dopo un muro di login, riprovare porterebbe di nuovo al login.
    if (eraMuro || fermaSe(prossimo)) break;
  }
  return { urlFinale: corrente, catena };
}
