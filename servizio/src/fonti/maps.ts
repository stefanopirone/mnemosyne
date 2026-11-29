import type { Letto } from "../tipi.js";

const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";
const RE_PIN = new RegExp(`!3d${NUM}!4d${NUM}`);
const RE_VISTA = new RegExp(`@${NUM},${NUM}`);
const RE_COORDINATE = new RegExp(`^\\s*${NUM}\\s*,\\s*${NUM}\\s*$`);

const decodifica = (s: string) => decodeURIComponent(s.replace(/\+/g, " ")).trim();

/** Un link Google Maps contiene già nome e coordinate. */
export function leggiUrlMaps(url: string): Omit<Letto, "tipoLink" | "url"> {
  const u = new URL(url);
  const out: Omit<Letto, "tipoLink" | "url"> = {};

  const posto = u.pathname.match(/\/maps\/place\/([^/]+)/)?.[1];
  const ricerca = u.pathname.match(/\/maps\/search\/([^/]+)/)?.[1];
  if (posto) out.nome = decodifica(posto);

  // !3d!4d è il pin del posto; @lat,lng è il centro della mappa (va bene solo per /place/).
  const pin = url.match(RE_PIN);
  const vista = u.pathname.match(RE_VISTA);
  if (pin) {
    out.lat = Number(pin[1]);
    out.lng = Number(pin[2]);
  } else if (vista && posto) {
    out.lat = Number(vista[1]);
    out.lng = Number(vista[2]);
  }

  const q = u.searchParams.get("q") ?? u.searchParams.get("query") ?? u.searchParams.get("ll") ?? (ricerca && decodifica(ricerca));
  if (q) {
    const c = q.match(RE_COORDINATE);
    if (c && out.lat === undefined) {
      out.lat = Number(c[1]);
      out.lng = Number(c[2]);
    } else if (!c) {
      out.nome ??= q;
    }
  }
  return out;
}
