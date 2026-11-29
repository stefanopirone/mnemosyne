import { configDaEnv } from "./config.js";
import { creaHandler } from "./handler.js";

/** Punto d'ingresso per Cloudflare Workers (`npx wrangler deploy`). */
export default {
  fetch(req: Request, env: Record<string, string | undefined>): Promise<Response> {
    return creaHandler(configDaEnv(env))(req);
  },
};
