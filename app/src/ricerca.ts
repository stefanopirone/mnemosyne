import { formattaIndirizzo, scomponiIndirizzo } from "../../servizio/src/indirizzo";
import { distanzaM, type Posizione } from "./geo";
import { nomeCategoria, type Posto } from "./tipi";

export type Ordine = "recenti" | "vicini" | "voto";

/** Minuscolo e senza accenti: "città" trova "Citta", "caffe" trova "caffè". */
export const normalizza = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const SEPARATORI = /[^\p{L}\p{N}]+/u;

/** Le parole cercate; un posto deve contenerle tutte. */
export const paroleRicerca = (testo: string) => normalizza(testo).split(SEPARATORI).filter(Boolean);

/** Le parole di un testo, già normalizzate. */
const parole = (...testi: (string | undefined)[]) => normalizza(testi.filter(Boolean).join(" ")).split(SEPARATORI).filter(Boolean);

/** Ogni parola cercata deve essere l'inizio di una parola del posto: "bolo" trova Bologna, "roma" non trova Emilia-Romagna. */
const contiene = (tutte: string[], cercate: string[]) => cercate.every((w) => tutte.some((t) => t.startsWith(w)));

/** Dell'indirizzo conta la forma pulita (via, CAP, città): regioni e quartieri di OpenStreetMap darebbero falsi risultati. */
const indirizzoPulito = (s: string | undefined) => formattaIndirizzo(scomponiIndirizzo(s)) ?? s;

const paroleBase = (p: Posto) =>
  parole(p.nome, indirizzoPulito(p.indirizzo), p.commento, p.nota, p.fonte, p.tipo, nomeCategoria(p.categoria), p.preferito ? "preferito preferiti" : undefined);

const paroleMenu = (p: Posto) => parole(...(p.menu?.voci ?? []).flatMap((v) => [v.nome, v.sezione, v.descrizione]));

export function corrisponde(p: Posto, cercate: string[]): boolean {
  if (cercate.length === 0) return true;
  return contiene([...paroleBase(p), ...paroleMenu(p)], cercate);
}

/** I piatti che hanno fatto uscire il posto dalla ricerca (solo per le parole che non stanno già nel nome o nell'indirizzo). */
export function vociTrovate(p: Posto, cercate: string[]): string[] {
  const base = paroleBase(p);
  const nelMenu = cercate.filter((w) => !contiene(base, [w]));
  if (nelMenu.length === 0) return [];
  return (p.menu?.voci ?? []).filter((v) => nelMenu.some((w) => contiene(parole(v.nome, v.descrizione), [w]))).map((v) => v.nome);
}

export const cittaDi = (p: Posto) => scomponiIndirizzo(p.indirizzo).citta;

/** Le città presenti nel cassetto, le più frequenti per prime. */
export function elencoCitta(posti: Posto[]): { nome: string; quanti: number }[] {
  const conta = new Map<string, { nome: string; quanti: number }>();
  for (const p of posti) {
    const c = cittaDi(p);
    if (!c) continue;
    const k = normalizza(c);
    const x = conta.get(k);
    if (x) x.quanti++;
    else conta.set(k, { nome: c, quanti: 1 });
  }
  return [...conta.values()].sort((a, b) => b.quanti - a.quanti || a.nome.localeCompare(b.nome, "it"));
}

export const stessaCitta = (p: Posto, citta: string) => {
  const c = cittaDi(p);
  return c !== undefined && normalizza(c) === normalizza(citta);
};

/** "recenti" lascia l'ordine dell'archivio (dal più recente). */
export function ordina(lista: Posto[], ordine: Ordine, qui?: Posizione): Posto[] {
  if (ordine === "voto") return [...lista].sort((a, b) => (b.voto ?? 0) - (a.voto ?? 0));
  if (ordine === "vicini" && qui) {
    const d = (p: Posto) => (p.lat === undefined || p.lng === undefined ? Infinity : distanzaM(qui, { lat: p.lat, lng: p.lng }));
    return [...lista].sort((a, b) => d(a) - d(b));
  }
  return lista;
}
