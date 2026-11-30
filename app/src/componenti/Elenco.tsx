import { useMemo, useState } from "preact/hooks";
import { formattaData, localita } from "../formato";
import { porzioni } from "../menu";
import { distanzaM, formattaDistanza, posizione, type Posizione } from "../geo";
import type { Sezione } from "../app";
import { CATEGORIE, type Categoria, type Posto } from "../tipi";
import { Icona } from "./Icona";
import { Linguetta, Stelle } from "./Linguetta";
import { Mappa } from "./Mappa";
import { Miniatura } from "./Miniatura";

interface Props {
  posti: Posto[];
  sezione: Sezione;
  onSezione: (s: Sezione) => void;
  onApri: (id: string) => void;
  onSonoQui: () => void;
  onAggiungi: () => void;
}

const dominio = (s: string) => {
  try {
    return new URL(/^https?:/i.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, "");
  } catch {
    return s;
  }
};
const eLink = (s: string) => /^(https?:\/\/|www\.)\S+$/i.test(s.trim());

export function Elenco({ posti: tutti, sezione, onSezione, onApri, onSonoQui, onAggiungi }: Props) {
  const vissuti = tutti.filter((p) => p.stato !== "desiderato");
  const desideri = tutti.filter((p) => p.stato === "desiderato");
  const posti = sezione === "desideri" ? desideri : vissuti;
  const daProvare = sezione === "desideri";
  const [filtro, setFiltro] = useState<Categoria | "tutti">("tutti");
  const [testo, setTesto] = useState("");
  const [vista, setVista] = useState<"lista" | "mappa">("lista");
  const [qui, setQui] = useState<Posizione>();
  const [ordine, setOrdine] = useState<"recenti" | "vicini">("recenti");
  const [avviso, setAvviso] = useState<string>();

  const visibili = useMemo(() => {
    const t = testo.trim().toLowerCase();
    let lista = posti.filter(
      (p) =>
        (filtro === "tutti" || p.categoria === filtro) &&
        (!t ||
          `${p.nome} ${p.indirizzo ?? ""} ${p.commento} ${p.nota ?? ""} ${p.fonte ?? ""} ${p.tipo ?? ""} ${p.menu?.voci.map((v) => v.nome).join(" ") ?? ""}`
            .toLowerCase()
            .includes(t)),
    );
    if (ordine === "vicini" && qui) {
      const d = (p: Posto) => (p.lat === undefined || p.lng === undefined ? Infinity : distanzaM(qui, { lat: p.lat, lng: p.lng }));
      lista = [...lista].sort((a, b) => d(a) - d(b));
    }
    return lista;
  }, [posti, filtro, testo, ordine, qui]);

  const piuVicini = async () => {
    if (ordine === "vicini") return setOrdine("recenti");
    setAvviso("Cerco dove sei…");
    try {
      setQui(await posizione());
      setOrdine("vicini");
      setAvviso(undefined);
    } catch (e) {
      setAvviso((e as Error).message);
    }
  };

  return (
    <div class="pagina elenco">
      <header class="testata">
        <div class="testata-riga">
          <h1>Cassetto</h1>
          <div class="interruttore" role="group" aria-label="Vista">
            <button aria-pressed={vista === "lista"} onClick={() => setVista("lista")} aria-label="Lista">
              <Icona nome="lista" />
            </button>
            <button aria-pressed={vista === "mappa"} onClick={() => setVista("mappa")} aria-label="Mappa">
              <Icona nome="mappa" />
            </button>
          </div>
        </div>
        <div class="sezioni" role="tablist" aria-label="Sezione">
          <button role="tab" aria-selected={!daProvare} onClick={() => onSezione("vissuti")}>
            Ci siamo stati <span class="numero">{vissuti.length}</span>
          </button>
          <button role="tab" aria-selected={daProvare} onClick={() => onSezione("desideri")}>
            Da provare <span class="numero">{desideri.length}</span>
          </button>
        </div>
        {posti.length > 0 && (
          <>
            <label class="campo-cerca">
              <Icona nome="cerca" dim={18} />
              <input
                type="search"
                placeholder="Tortellini, Bologna, hotel…"
                value={testo}
                onInput={(e) => setTesto(e.currentTarget.value)}
                aria-label="Cerca nel cassetto"
              />
            </label>
            <div class="filtri" role="group" aria-label="Categoria">
              <button class="filtro" aria-pressed={filtro === "tutti"} onClick={() => setFiltro("tutti")}>
                Tutti
              </button>
              {CATEGORIE.map((c) => (
                <button key={c.id} class="filtro" data-cat={c.id} aria-pressed={filtro === c.id} onClick={() => setFiltro(c.id)}>
                  {c.nome}
                </button>
              ))}
              <button class="filtro" aria-pressed={ordine === "vicini"} onClick={piuVicini}>
                Più vicini
              </button>
            </div>
            {avviso && <p class="avviso">{avviso}</p>}
          </>
        )}
      </header>

      {posti.length === 0 ? (
        daProvare ? (
          <section class="vuoto">
            <h2>I posti dove volete andare</h2>
            <p>
              Un locale visto in un post, letto in un articolo o consigliato da qualcuno: salvalo con il nome o il link. Quando ci
              andate, tocca “Ci siamo stati”.
            </p>
          </section>
        ) : (
          <section class="vuoto">
            <h2>Il primo posto da non dimenticare</h2>
            <p>Quando siete in un locale che vi piace, tocca “Sono qui”. Per un posto già visitato, scrivi il nome o incolla il link.</p>
          </section>
        )
      ) : vista === "mappa" ? (
        <Mappa posti={visibili} qui={qui} onApri={onApri} />
      ) : visibili.length === 0 ? (
        <p class="nessuno">Nessun posto con questi filtri.</p>
      ) : (
        <ul class="schede">
          {visibili.map((p) => (
            <li key={p.id}>
              <button class="voce" data-cat={p.categoria} data-desiderato={daProvare} onClick={() => onApri(p.id)}>
                <Linguetta categoria={p.categoria} testo={p.tipo} />
                <div class="voce-corpo">
                  <div class="voce-testo">
                    <h3>{p.nome}</h3>
                    <p class="voce-dove">
                      {[localita(p.indirizzo), formattaData(p.visitatoIl)].filter(Boolean).join(", ")}
                      {ordine === "vicini" && qui && p.lat !== undefined && p.lng !== undefined && (
                        <span class="distanza">{formattaDistanza(distanzaM(qui, { lat: p.lat, lng: p.lng }))}</span>
                      )}
                    </p>
                    <Stelle voto={p.voto} />
                    {daProvare && p.nota && <p class="voce-commento">{p.nota}</p>}
                    {daProvare && p.fonte && <p class="voce-fonte">{eLink(p.fonte) ? `Visto su ${dominio(p.fonte)}` : p.fonte}</p>}
                    {!daProvare && p.commento && <p class="voce-commento">{p.commento}</p>}
                    {p.menu?.voci.some((v) => porzioni(v) > 0) && (
                      <p class="voce-presi">
                        Avete preso{" "}
                        {p.menu.voci
                          .filter((v) => porzioni(v) > 0)
                          .map((v) => (porzioni(v) > 1 ? `${v.nome} ×${porzioni(v)}` : v.nome))
                          .join(", ")}
                      </p>
                    )}
                  </div>
                  <Miniatura id={p.foto[0]} classe="voce-foto" />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <nav class="barra">
        {daProvare ? (
          <>
            <button class="primario" onClick={onAggiungi}>
              <Icona nome="piu" /> Da provare
            </button>
            <button class="secondario" onClick={onSonoQui} aria-label="Salva da provare il posto dove sei">
              <Icona nome="qui" /> Sono qui
            </button>
          </>
        ) : (
          <>
            <button class="primario" onClick={onSonoQui}>
              <Icona nome="qui" /> Sono qui
            </button>
            <button class="secondario" onClick={onAggiungi}>
              <Icona nome="piu" /> Aggiungi
            </button>
          </>
        )}
      </nav>
    </div>
  );
}
