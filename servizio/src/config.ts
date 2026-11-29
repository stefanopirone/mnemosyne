import type { Config } from "./tipi.js";

export interface ConfigServizio extends Config {
  /** Token condiviso con l'app: senza, chiunque trovi l'URL consuma la tua quota Google. */
  tokenAccesso?: string;
  /** Origine ammessa per CORS (la WebView di Capacitor). Default "*". */
  origineCors?: string;
}

/** Legge la configurazione da process.env (Node) o dall'env di un Cloudflare Worker. */
export function configDaEnv(env: Record<string, string | undefined>): ConfigServizio {
  return {
    googlePlacesApiKey: env.GOOGLE_PLACES_API_KEY || undefined,
    osmUserAgent: env.OSM_USER_AGENT || undefined,
    tokenAccesso: env.CASSETTO_TOKEN || undefined,
    origineCors: env.ORIGINE_CORS || undefined,
  };
}
