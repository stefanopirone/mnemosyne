import { useEffect, useRef, useState } from "preact/hooks";
import { api, eLinkBreve, inDemo, modo as modoRicerca, primoLink, sembraLink, type RispostaCandidati } from "../api";
import { aggiornaPosto, creaPosto, segnaVisitato, trovaPerPlaceId } from "../archivio";
import { formattaPeriodo, oggi } from "../formato";
import { formattaDistanza, posizione, raggioPer, type Posizione } from "../geo";
import type { Candidato, Posto } from "../tipi";
import { Icona } from "./Icona";
import { Linguetta } from "./Linguetta";

export type Modo = "qui" | "nome";

function dominio(link: string): string {
  try {
    return new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

interface Props {
  modo: Modo;
  /** true = si aggiunge tra i posti da provare. */
  desiderato: boolean;
  /** Testo arrivato da "Condividi" di un'altra app (es. Google Maps): si cerca subito. */
  testoIniziale?: string;
  onCambiaModo: (m: Modo) => void;
  onIndietro: () => void;
  /** Posto creato o già presente: si apre la sua scheda, con un eventuale avviso. */
  onScelto: (posto: Posto, avviso?: string) => void;
}

type Stato =
  | { fase: "attesa" }
  | { fase: "carico"; messaggio: string }
  | { fase: "risultati"; candidati: Candidato[]; suggerimento?: string }
  | { fase: "errore"; messaggio: string }
  /** Un link da cui il posto non si ricava né si cerca (Airbnb): nome e zona li scrive chi salva. */
  | { fase: "completa"; letto: NonNullable<RispostaCandidati["letto"]>; link: string };

type Letto = NonNullable<RispostaCandidati["letto"]>;

/**
 * Date del soggiorno lette dal link, solo per i posti dove siete stati (l'arrivo è la data della visita).
 * Per i posti da provare le date nel link sono solo quelle della ricerca su Airbnb o Booking: non servono.
 */
function dateDalLink(l: Letto | undefined, desiderato: boolean): Partial<Posto> {
  if (desiderato || (!l?.arrivo && !l?.partenza)) return {};
  return { visitatoIl: l.arrivo, soggiorno: { partenza: l.partenza } };
}

/** Il campo è su una riga: gli a capo (nome, indirizzo, link condivisi da Maps) diventano " · ", che il servizio sa dividere. */
const suUnaRiga = (t: string) => t.trim().split(/\s*\n+\s*/).join(" · ");

export function Aggiungi({ modo, desiderato, testoIniziale, onCambiaModo, onIndietro, onScelto }: Props) {
  const [stato, setStato] = useState<Stato>({ fase: "attesa" });
  const [qui, setQui] = useState<Posizione>();
  const [testo, setTesto] = useState("");
  const [erroreCampo, setErroreCampo] = useState<string>();
  const campo = useRef<HTMLInputElement>(null);
  const linkUsato = useRef<string>();
  const lettoUsato = useRef<Letto>();
  /** Link da cui non si è ricavato il posto: resta da salvare nella scheda del posto che si sceglierà cercando per nome. */
  const [linkInSospeso, setLinkInSospeso] = useState<string>();

  const cercaQui = async () => {
    setStato({ fase: "carico", messaggio: "Cerco dove sei…" });
    try {
      const p = await posizione();
      setQui(p);
      setStato({ fase: "carico", messaggio: "Cerco i posti intorno a te…" });
      const r = await api.vicino(p, raggioPer(p.accuratezza));
      setStato({ fase: "risultati", candidati: r.candidati });
    } catch (e) {
      setStato({ fase: "errore", messaggio: (e as Error).message });
    }
  };

  useEffect(() => {
    linkUsato.current = undefined;
    lettoUsato.current = undefined;
    setLinkInSospeso(undefined);
    setStato({ fase: "attesa" });
    if (modo === "qui") void cercaQui();
    else if (testoIniziale) {
      setTesto(suUnaRiga(testoIniziale));
      void cercaNomeOLink(undefined, suUnaRiga(testoIniziale));
    } else setTimeout(() => campo.current?.focus(), 50);
  }, [modo]);

  const cercaNomeOLink = async (e?: Event, forzato?: string) => {
    e?.preventDefault();
    const t = (forzato ?? testo).trim();
    if (t.length < 2) return setErroreCampo("Scrivi il nome del posto o incolla un link.");
    setErroreCampo(undefined);
    const link = sembraLink(t) ? primoLink(t) ?? t : undefined;
    linkUsato.current = link ?? linkInSospeso;
    setStato({ fase: "carico", messaggio: link ? "Leggo il link…" : "Cerco…" });
    try {
      // Con il link va anche il resto del testo: condividendo da Google Maps ci sono nome e indirizzo
      const r = link ? await api.link(link, t !== link ? t : undefined) : await api.cerca(t);
      lettoUsato.current = r.letto;
      if (link && r.letto?.tipoLink === "airbnb") {
        setStato({ fase: "completa", letto: r.letto, link: r.letto.url ?? link });
        return;
      }
      if (link && r.candidati.length === 0) {
        // Dal link non si ricava il posto: lo si tiene da parte e si chiede il nome.
        setLinkInSospeso(link);
        setTesto("");
        setStato({
          fase: "risultati",
          candidati: [],
          suggerimento: eLinkBreve(link)
            ? "Nei link brevi di Maps il nome del posto non c'è. Scrivi il nome qui sopra: il link resta salvato nella scheda."
            : desiderato
              ? "Da questo link non ricavo il posto. Scrivi il nome qui sopra: il link resta salvato come fonte."
              : "Da questo link non ricavo il posto. Scrivi il nome qui sopra: il link resta salvato nella scheda.",
        });
        campo.current?.focus();
        return;
      }
      setStato({ fase: "risultati", candidati: r.candidati });
    } catch (err) {
      setStato({ fase: "errore", messaggio: (err as Error).message });
    }
  };

  const scegli = async (c: Candidato) => {
    if (c.fonte === "google") {
      const gia = await trovaPerPlaceId(c.id);
      if (gia?.stato === "desiderato" && !desiderato) {
        // Era tra i posti da provare e ora ci siete: diventa un posto vissuto, con la data di oggi.
        return onScelto(await segnaVisitato(gia.id, oggi()), "Era tra i posti da provare: ora è tra quelli dove siete stati.");
      }
      if (gia) return onScelto(gia, gia.stato === "desiderato" ? "È già tra i posti da provare." : desiderato ? "Ci siete già stati: è nel cassetto." : "Era già nel cassetto.");
    }
    const posto = await creaPosto({
      nome: c.nome,
      indirizzo: c.indirizzo,
      lat: c.lat,
      lng: c.lng,
      categoria: c.categoria,
      tipo: c.tipo,
      placeId: c.fonte === "google" ? c.id : undefined,
      mapsUrl: c.mapsUrl,
      telefono: c.telefono,
      sito: c.sito,
      // Un link da cui non si ricava il posto (un post, un articolo) per i posti da provare è la fonte.
      link: desiderato && linkInSospeso ? undefined : linkUsato.current,
      fonte: desiderato ? linkInSospeso : undefined,
      stato: desiderato ? "desiderato" : undefined,
      // "Sono qui" vuol dire oggi; un posto aggiunto dopo ha la data da scegliere (o quella del link).
      visitatoIl: modo === "qui" && !desiderato ? oggi() : undefined,
      ...(modo === "nome" ? dateDalLink(lettoUsato.current, desiderato) : {}),
    });
    onScelto(posto);
  };

  /** Annuncio Airbnb: nome e zona scritti a mano; la zona, se si trova, mette il posto sulla mappa. */
  const salvaAnnuncio = async (l: Letto, link: string, nome: string, dove: string) => {
    setStato({ fase: "carico", messaggio: dove ? "Cerco la zona sulla mappa…" : "Salvo…" });
    let posizione: Partial<Posto> = {};
    let avviso: string | undefined;
    if (dove) {
      posizione = { indirizzo: dove, mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dove)}` };
      try {
        const r = await api.indirizzo(dove);
        if (r.trovato) posizione = { ...posizione, lat: r.trovato.lat, lng: r.trovato.lng };
        else avviso = "La zona sulla mappa non la trovo: il posto è salvato senza punto. Puoi correggere l'indirizzo qui sotto.";
      } catch {
        avviso = "Salvato senza punto sulla mappa: non riesco a cercare la zona adesso.";
      }
    }
    const posto = await creaPosto({
      nome: nome || "Alloggio Airbnb",
      categoria: l.categoria ?? "dormire",
      tipo: l.tipo ?? "Airbnb",
      link,
      nota: l.dettagli,
      stato: desiderato ? "desiderato" : undefined,
      ...dateDalLink(l, desiderato),
      ...posizione,
    });
    onScelto(posto, avviso);
  };

  const aMano = async () => {
    const t = testo.trim();
    const link = (t && sembraLink(t) ? primoLink(t) ?? t : undefined) ?? linkInSospeso;
    const nome = !t || sembraLink(t) ? "Posto senza nome" : t;
    const posto = await creaPosto({
      nome,
      categoria: lettoUsato.current?.categoria ?? "altro",
      // Senza posizione, "Apri in Maps" lo cerca per nome
      mapsUrl: modo !== "qui" && nome !== "Posto senza nome" ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nome)}` : undefined,
      link: desiderato ? undefined : link,
      fonte: desiderato ? link : undefined,
      stato: desiderato ? "desiderato" : undefined,
      lat: modo === "qui" ? qui?.lat : undefined,
      lng: modo === "qui" ? qui?.lng : undefined,
      visitatoIl: modo === "qui" && !desiderato ? oggi() : undefined,
      ...(modo === "nome" ? dateDalLink(lettoUsato.current, desiderato) : {}),
    });
    onScelto(posto);
  };

  return (
    <div class="pagina aggiungi">
      <header class="barra-alta">
        <button class="indietro" onClick={onIndietro}>
          <Icona nome="indietro" /> Cassetto
        </button>
      </header>

      {desiderato && <h1 class="titolo-aggiungi">Da provare</h1>}

      <div class="schede-modo" role="tablist">
        <button role="tab" aria-selected={modo === "qui"} onClick={() => onCambiaModo("qui")}>
          <Icona nome="qui" dim={18} /> Sono qui
        </button>
        <button role="tab" aria-selected={modo === "nome"} onClick={() => onCambiaModo("nome")}>
          <Icona nome="link" dim={18} /> Nome o link
        </button>
      </div>

      {modo === "nome" && (
        <form class="cerca-nome" onSubmit={cercaNomeOLink} noValidate>
          <label for="nome-link">Nome del posto o link</label>
          <div class="riga-campo">
            <input
              id="nome-link"
              ref={campo}
              value={testo}
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Trattoria da Gianni Bologna"
              aria-invalid={Boolean(erroreCampo)}
              aria-describedby={erroreCampo ? "errore-campo" : "aiuto-campo"}
              onInput={(e) => {
                setTesto(e.currentTarget.value);
                setErroreCampo(undefined);
              }}
              onPaste={(e) => {
                const incollato = e.clipboardData?.getData("text") ?? "";
                if (!/\n/.test(incollato.trim())) return;
                e.preventDefault();
                setTesto(suUnaRiga(incollato));
                setErroreCampo(undefined);
              }}
            />
            <button class="primario" type="submit">
              Cerca
            </button>
          </div>
          {erroreCampo ? (
            <p id="errore-campo" class="errore-campo">
              {erroreCampo}
            </p>
          ) : linkInSospeso ? (
            <p id="aiuto-campo" class="aiuto">
              Link da salvare: {dominio(linkInSospeso)}
            </p>
          ) : desiderato ? (
            <p id="aiuto-campo" class="aiuto">
              Hai visto il posto in un post o in un articolo? Incolla il link: lo salvo come fonte e ti chiedo il nome.
            </p>
          ) : (
            <p id="aiuto-campo" class="aiuto">
              {modoRicerca === "diretto"
                ? "Funzionano i link di Google Maps, TripAdvisor, Booking, Airbnb e TheFork."
                : "Vanno bene i link di Google Maps, TripAdvisor, Booking, Airbnb, TheFork o il sito della struttura."}
            </p>
          )}
        </form>
      )}

      {modo === "qui" && qui && stato.fase === "risultati" && (
        <p class="aiuto precisione">Posizione precisa a circa {formattaDistanza(qui.accuratezza)}.</p>
      )}

      <section class="risultati" aria-live="polite">
        {stato.fase === "carico" && <p class="caricamento">{stato.messaggio}</p>}
        {stato.fase === "errore" && (
          <div class="problema">
            <p>{stato.messaggio}</p>
            <div class="azioni-problema">
              {modo === "qui" ? (
                <>
                  <button class="secondario" onClick={cercaQui}>
                    Riprova
                  </button>
                  <button class="secondario" onClick={() => onCambiaModo("nome")}>
                    Cerca per nome
                  </button>
                </>
              ) : (
                <button class="secondario" onClick={() => cercaNomeOLink()}>
                  Riprova
                </button>
              )}
            </div>
          </div>
        )}
        {stato.fase === "completa" && (
          <CompletaAnnuncio
            letto={stato.letto}
            conDate={!desiderato}
            onSalva={(nome, dove) => salvaAnnuncio(stato.letto, stato.link, nome, dove)}
          />
        )}
        {stato.fase === "risultati" && (
          <>
            {stato.candidati.length === 0 ? (
              <p class="nessuno">
                {stato.suggerimento ?? (modo === "qui" ? "Qui intorno non trovo posti." : "Nessun risultato.")}
              </p>
            ) : (
              <>
                <h2 class="titolo-risultati">{modo === "qui" ? "Dove sei?" : "È uno di questi?"}</h2>
                <ul class="candidati">
                  {stato.candidati.map((c) => (
                    <li key={c.id}>
                      <button class="candidato" onClick={() => scegli(c)}>
                        <div class="candidato-testo">
                          <span class="candidato-nome">{c.nome}</span>
                          <span class="candidato-indirizzo">{c.indirizzo ?? "Posizione dal link"}</span>
                          {c.lat === undefined && <span class="candidato-nota">Com'è nel link, senza punto sulla mappa</span>}
                          <Linguetta categoria={c.categoria} testo={c.tipo} />
                        </div>
                        {c.distanzaM !== undefined && <span class="distanza">{formattaDistanza(c.distanzaM)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button class="testuale" onClick={aMano}>
              {modo === "qui" ? "Non è nessuno di questi: aggiungilo a mano qui" : "Non lo trovo: aggiungilo a mano"}
            </button>
          </>
        )}
      </section>
      {inDemo && <p class="demo">Modalità dimostrativa: i posti proposti sono inventati.</p>}
    </div>
  );
}

/** Il link Airbnb non dice né il nome dell'annuncio né dove si trova: due campi, e le date se c'erano. */
function CompletaAnnuncio({ letto, conDate, onSalva }: { letto: Letto; conDate: boolean; onSalva: (nome: string, dove: string) => void }) {
  const [nome, setNome] = useState(letto.nome ?? "");
  const [dove, setDove] = useState(letto.zona ?? "");
  const date = conDate ? formattaPeriodo(letto.arrivo, letto.partenza) : undefined;
  const letta = Boolean(letto.zona || letto.dettagli);
  const primo = useRef<HTMLInputElement>(null);
  // Con nome e zona già letti non serve aprire la tastiera
  useEffect(() => {
    if (!letto.nome) primo.current?.focus();
  }, []);
  return (
    <form
      class="completa-annuncio"
      onSubmit={(e) => {
        e.preventDefault();
        onSalva(nome.trim(), dove.trim());
      }}
    >
      <h2 class="titolo-risultati">Un alloggio Airbnb</h2>
      {letta ? (
        <p class="aiuto">
          Dall'annuncio ho letto nome e zona: controlla e salva. L'indirizzo esatto Airbnb lo dà solo a chi prenota, quindi sulla mappa
          il posto va nella zona. Il link resta nella scheda.
        </p>
      ) : (
        <p class="aiuto">
          Non sono riuscito a leggere l'annuncio: scrivi un nome e la zona (città o quartiere). L'indirizzo esatto Airbnb lo dà solo a chi
          prenota. Il link resta nella scheda.
        </p>
      )}
      {letto.dettagli && <p class="dettagli-annuncio">{letto.dettagli}</p>}
      {date && <p class="date-dal-link">Soggiorno: {date}</p>}
      <label>
        <span class="etichetta">Nome</span>
        <input ref={primo} value={nome} onInput={(e) => setNome(e.currentTarget.value)} placeholder="Es. Loft a Trastevere" autocomplete="off" />
      </label>
      <label>
        <span class="etichetta">Dove</span>
        <input value={dove} onInput={(e) => setDove(e.currentTarget.value)} placeholder="Città o zona, es. Trastevere, Roma" autocomplete="off" enterKeyHint="done" />
      </label>
      <button class="primario" type="submit">
        Salva
      </button>
    </form>
  );
}
