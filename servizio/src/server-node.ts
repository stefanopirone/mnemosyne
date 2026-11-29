import { createServer } from "node:http";
import { configDaEnv } from "./config.js";
import { creaHandler } from "./handler.js";

/** Server locale per provare l'estrattore dal telefono sulla stessa rete: `npm run dev`. */
const handler = creaHandler(configDaEnv(process.env));
const porta = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  const pezzi: Buffer[] = [];
  for await (const p of req) pezzi.push(p as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const metodo = req.method ?? "GET";
  const risposta = await handler(
    new Request(`http://localhost${req.url ?? "/"}`, {
      method: metodo,
      headers,
      body: metodo === "GET" || metodo === "HEAD" ? undefined : Buffer.concat(pezzi),
    }),
  );
  res.writeHead(risposta.status, Object.fromEntries(risposta.headers));
  res.end(Buffer.from(await risposta.arrayBuffer()));
}).listen(porta, () => console.log(`Cassetto estrattore su http://localhost:${porta}`));
