import type { Config, Dipendenze } from "../src/tipi.js";

/**
 * fetch simulato: ogni rotta risponde come risponderebbe il servizio vero.
 * Le risposte sono costruite a mano: nomi di posti e didascalie sono inventati per i test.
 */
export interface Rotta {
  quando: (url: string, init?: RequestInit) => boolean;
  risposta: (url: string, init?: RequestInit) => Response | Promise<Response>;
}

export interface Chiamata {
  url: string;
  init?: RequestInit;
}

export function fintoFetch(rotte: Rotta[]) {
  const chiamate: Chiamata[] = [];
  const fn = async (url: string, init?: RequestInit): Promise<Response> => {
    chiamate.push({ url, init });
    const r = rotte.find((x) => x.quando(url, init));
    if (!r) throw new Error(`Chiamata di rete non prevista nel test: ${url}`);
    return r.risposta(url, init);
  };
  return { fn, chiamate };
}

export const json = (dati: unknown, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { "content-type": "application/json" } });

export const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } });

export const inizia = (prefisso: string) => (url: string) => url.startsWith(prefisso);

export function dipendenze(fetchFn: Dipendenze["fetch"], config: Partial<Config> = {}): Dipendenze {
  return { fetch: fetchFn, config: { ...config }, pausa: async () => {} };
}

export function corpoJson(c: { init?: RequestInit }): Record<string, any> {
  return JSON.parse(String(c.init?.body));
}

export function header(c: { init?: RequestInit }, nome: string): string | undefined {
  const h = c.init?.headers as Record<string, string> | undefined;
  if (!h) return undefined;
  const k = Object.keys(h).find((x) => x.toLowerCase() === nome.toLowerCase());
  return k ? h[k] : undefined;
}
