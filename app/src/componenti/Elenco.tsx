import { useMemo, useState } from "preact/hooks";
import { localita, quandoPosto, via, zona } from "../formato";
import { porzioni } from "../menu";
import { distanzaM, formattaDistanza, posizione, type Posizione } from "../geo";
import { corrisponde, elencoCitta, ordina, paroleRicerca, stessaCitta, vociTrovate, type Ordine } from "../ricerca";
import type { Sezione } from "../app";
import { CATEGORIE, type Categoria, type Posto } from "../tipi";
import { Icona } from "./Icona";
import { Linguetta, VotoIcone } from "./Linguetta";
import { Mappa } from "./Mappa";
import { Miniatura } from "./Miniatura";

interface Props {
  posti: Posto[];
  sezione: Sezione;
  onSezione: (s: Sezione) => void;
  onApri: (id: string) => void;
  onPreferito: (id: string, preferito: boolean) => void;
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
const desiderato = (p: Posto) => p.stato === "desiderato";

export function Elenco({ posti: tutti, sezione, onSezione, onApri, onPreferito, onSonoQui, onAggiungi }: Props) {
  const vissuti = tutti.filter((p) => !desiderato(p));
  const desideri = tutti.filter(desiderato);
  const posti = sezione === "desideri" ? desideri : vissuti;
  const daProvare = sezione === "desideri";
  const [filtro, setFiltro] = useState<Categoria | "tutti">("tutti");
  const [testo, setTesto] = useState("");
  const [soloPreferiti, setSoloPreferiti] = useState(false);
  const [citta, setCitta] = useState("");
  const [vista, setVista] = useState<"lista" | "mappa">("lista");
  const [qui, setQui] = useState<Posizione>();
  const [ordine, setOrdine] = useState<Ordine>("recenti");
  const [avviso, setAvviso] = useState<string>();

  const cercate = useMemo(() => paroleRicerca(testo), [testo]);
  const cercando = cercate.length > 0;
  const citta_ = useMemo(() => elencoCitta(tutti), [tutti]);

  // Quando si scrive qualcosa la ricerca guarda in tutto il cassetto, non solo nella sezione aperta.
  const visibili = useMemo(() => {
    const base = cercando ? tutti : posti;
    const lista = base.filter(
      (p) =>
        (filtro === "tutti" || p.categoria === filtro) &&
        (!soloPreferiti || p.preferito) &&
        (!citta || stessaCitta(p, citta)) &&
        corrisponde(p, cercate),
    );
    return ordina(lista, ordine, qui);
  }, [tutti, posti, cercando, cercate, filtro, soloPreferiti, citta, ordine, qui]);

  const gruppi = useMemo(() => {
    if (!cercando) return [];
    const stati = { titolo: "Ci siamo stati", posti: visibili.filter((p) => !desiderato(p)) };
    const provare = { titolo: "Da provare", posti: visibili.filter(desiderato) };
    return (daProvare ? [provare, stati] : [stati, provare]).filter((g) => g.posti.length > 0);
  }, [cercando, visibili, daProvare]);

  const cambiaOrdine = async (o: Ordine) => {
    if (o !== "vicini") {
      setOrdine(o);
      return;
    }
    setAvviso("Cerco dove sei…");
    try {
      setQui(await posizione());
      setOrdine("vicini");
      setAvviso(undefined);
    } catch (e) {
      setAvviso((e as Error).message);
    }
  };

  const filtriAttivi = filtro !== "tutti" || citta !== "" || soloPreferiti;
  const azzera = () => {
    setFiltro("tutti");
    setSoloPreferiti(false);
    setCitta("");
    setTesto("");
  };

  const scheda = (p: Posto) => (
    <VoceElenco key={p.id} p={p} cercate={cercate} qui={ordine === "vicini" ? qui : undefined} onApri={onApri} onPreferito={onPreferito} />
  );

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
        {tutti.length > 0 && (
          <>
            <label class="campo-cerca">
              <Icona nome="cerca" dim={18} />
              <input
                type="search"
                placeholder="Tortellini, Bologna, hotel…"
                value={testo}
                onInput={(e) => setTesto(e.currentTarget.value)}
                aria-label="Cerca in tutto il cassetto"
              />
            </label>
            <div class="filtri" role="group" aria-label="Categoria">
              {tutti.some((p) => p.preferito) && (
                <button class="filtro filtro-preferiti" aria-pressed={soloPreferiti} onClick={() => setSoloPreferiti(!soloPreferiti)}>
                  <Icona nome="cuore" piena dim={15} /> Preferiti
                </button>
              )}
              <button class="filtro" aria-pressed={filtro === "tutti"} onClick={() => setFiltro("tutti")}>
                Tutti
              </button>
              {CATEGORIE.map((c) => (
                <button key={c.id} class="filtro" data-cat={c.id} aria-pressed={filtro === c.id} onClick={() => setFiltro(c.id)}>
                  {c.nome}
                </button>
              ))}
            </div>
            <div class="affina">
              {citta_.length > 1 && (
                <label class="scelta" data-attiva={citta !== ""}>
                  <span>Città</span>
                  <select value={citta} onChange={(e) => setCitta(e.currentTarget.value)}>
                    <option value="">Tutte</option>
                    {citta_.map((c) => (
                      <option key={c.nome} value={c.nome}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label class="scelta" data-attiva={ordine !== "recenti"}>
                <span>Ordina</span>
                <select value={ordine} onChange={(e) => cambiaOrdine(e.currentTarget.value as Ordine)}>
                  <option value="recenti">Recenti</option>
                  <option value="vicini">Più vicini</option>
                  <option value="voto">Voto</option>
                </select>
              </label>
            </div>
            {avviso && <p class="avviso">{avviso}</p>}
          </>
        )}
      </header>

      {tutti.length > 0 && vista === "mappa" ? (
        <Mappa posti={visibili} qui={qui} onApri={onApri} />
      ) : cercando ? (
        gruppi.length === 0 ? (
          <Nessuno testo={`Niente per “${testo.trim()}”${filtriAttivi ? " con questi filtri" : ""}.`} onAzzera={azzera} />
        ) : (
          gruppi.map((g) => (
            <section key={g.titolo} class="gruppo" aria-label={g.titolo}>
              <h2>
                {g.titolo} <span class="numero">{g.posti.length}</span>
              </h2>
              <ul class="schede">{g.posti.map(scheda)}</ul>
            </section>
          ))
        )
      ) : posti.length === 0 ? (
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
      ) : visibili.length === 0 ? (
        <Nessuno testo="Nessun posto con questi filtri." onAzzera={azzera} />
      ) : (
        <ul class="schede">{visibili.map(scheda)}</ul>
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

function Nessuno({ testo, onAzzera }: { testo: string; onAzzera: () => void }) {
  return (
    <div class="nessuno">
      <p>{testo}</p>
      <button class="testuale" onClick={onAzzera}>
        Togli ricerca e filtri
      </button>
    </div>
  );
}

interface PropsVoce {
  p: Posto;
  cercate: string[];
  qui?: Posizione;
  onApri: (id: string) => void;
  onPreferito: (id: string, preferito: boolean) => void;
}

function VoceElenco({ p, cercate, qui, onApri, onPreferito }: PropsVoce) {
  const daProvare = desiderato(p);
  const citta = localita(p.indirizzo);
  const strada = via(p.indirizzo) ?? zona(p.indirizzo);
  const data = quandoPosto(p);
  const distanza = qui && p.lat !== undefined && p.lng !== undefined ? formattaDistanza(distanzaM(qui, { lat: p.lat, lng: p.lng })) : undefined;
  const presi = p.menu?.voci.filter((v) => porzioni(v) > 0) ?? [];
  const trovate = vociTrovate(p, cercate);

  return (
    <li>
      <button class="voce" data-cat={p.categoria} data-desiderato={daProvare} onClick={() => onApri(p.id)}>
        <Linguetta categoria={p.categoria} testo={p.tipo} />
        <div class="voce-corpo">
          <div class="voce-testo">
            <h3>{p.nome}</h3>
            {(citta || strada || p.indirizzo || distanza) && (
              <p class="voce-dove">
                {citta || strada ? (
                  <>
                    {citta && <strong class="voce-citta">{citta}</strong>}
                    {strada && <span class="voce-via">{strada}</span>}
                  </>
                ) : (
                  p.indirizzo && <span class="voce-via">{p.indirizzo}</span>
                )}
                {distanza && <span class="distanza">{distanza}</span>}
              </p>
            )}
            {(p.voto || data) && (
              <p class="voce-meta">
                <VotoIcone categoria={p.categoria} voto={p.voto} dim={16} />
                {data && <span>{data}</span>}
              </p>
            )}
            {daProvare && p.nota && <p class="voce-commento">{p.nota}</p>}
            {daProvare && p.fonte && <p class="voce-fonte">{eLink(p.fonte) ? `Visto su ${dominio(p.fonte)}` : p.fonte}</p>}
            {!daProvare && p.commento && <p class="voce-commento">{p.commento}</p>}
            {trovate.length > 0 ? (
              <p class="voce-presi">Nel menu: {trovate.join(", ")}</p>
            ) : (
              presi.length > 0 && (
                <p class="voce-presi">
                  Avete preso {presi.map((v) => (porzioni(v) > 1 ? `${v.nome} ×${porzioni(v)}` : v.nome)).join(", ")}
                </p>
              )
            )}
          </div>
          <Miniatura id={p.foto[0]} classe="voce-foto" />
        </div>
      </button>
      {/* Fuori dal pulsante della scheda: un tocco sul cuore non apre il posto */}
      <button class="cuore-voce" aria-pressed={!!p.preferito} aria-label={`Preferito: ${p.nome}`} onClick={() => onPreferito(p.id, !p.preferito)}>
        <Icona nome="cuore" piena={!!p.preferito} dim={24} />
      </button>
    </li>
  );
}
