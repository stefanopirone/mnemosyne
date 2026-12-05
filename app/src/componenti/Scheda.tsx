import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { aggiornaPosto, aggiungiFoto, eliminaFoto, eliminaPosto, leggiPosto, segnaVisitato } from "../archivio";
import { preparaFoto } from "../foto";
import { formattaData, oggi, zona } from "../formato";
import { CATEGORIE, type Categoria, type Posto } from "../tipi";
import { Icona } from "./Icona";
import { Carosello, Visore } from "./Carosello";
import { MenuPosto } from "./MenuPosto";
import { TestoAutosalvato } from "./TestoAutosalvato";
import { VotoScelta } from "./Linguetta";
import { scomponiIndirizzo } from "../../../servizio/src/indirizzo";
import { api } from "../api";

interface Props {
  id: string;
  /** Mostrato una volta sola, appena il posto entra nel cassetto. */
  avviso?: string;
  onIndietro: () => void;
  onCambiato: () => void;
}

/** "Dove l'avete visto": un link si apre, un testo resta testo. */
const eLink = (s: string) => /^(https?:\/\/|www\.)\S+$/i.test(s.trim());
const dominio = (s: string) => {
  try {
    return new URL(/^https?:/i.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, "");
  } catch {
    return s;
  }
};

export function Scheda({ id, avviso, onIndietro, onCambiato }: Props) {
  const [posto, setPosto] = useState<Posto>();
  const [caricoFoto, setCaricoFoto] = useState<string>();
  /** Appena passato da "da provare" a "ci siamo stati". */
  const [nuovo, setNuovo] = useState(false);
  /** Foto aperte a schermo intero: quelle del posto o quelle del menu. */
  const [aperta, setAperta] = useState<{ ids: string[]; indice: number }>();
  const inputFoto = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void leggiPosto(id).then(setPosto);
  }, [id]);

  const aggiorna = async (m: Partial<Posto>) => {
    const p = await aggiornaPosto(id, m);
    setPosto(p);
    onCambiato();
    return p;
  };

  const caricaFoto = async (files: FileList | null) => {
    if (!files?.length) return;
    const elenco = [...files];
    const pronte = [];
    const scartate: string[] = [];
    try {
      // Una foto che non si apre non blocca le altre.
      for (const [i, f] of elenco.entries()) {
        const quale = elenco.length > 1 ? ` (${i + 1} di ${elenco.length})` : "";
        setCaricoFoto(`Preparo la foto${quale}…`);
        try {
          pronte.push(await preparaFoto(f, (msg) => setCaricoFoto(`${msg.replace(/…$/, "")}${quale}…`)));
        } catch (e) {
          scartate.push((e as Error).message);
        }
      }
      if (pronte.length) {
        try {
          setPosto(await aggiungiFoto(id, pronte));
          onCambiato();
        } catch (e) {
          setCaricoFoto(`Le foto sono pronte ma non riesco a salvarle sul telefono: ${(e as Error).message}`);
          return;
        }
      }
      setCaricoFoto(
        scartate.length
          ? `${scartate.length === 1 ? "Questa foto non si apre" : `${scartate.length} foto non si aprono`}: ${scartate.join(" — ")}`
          : undefined,
      );
    } finally {
      if (inputFoto.current) inputFoto.current.value = "";
    }
  };

  const apriConTastiera = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputFoto.current?.click();
    }
  };

  if (!posto) return <div class="pagina scheda" />;

  const indietro = onIndietro;
  const desiderato = posto.stato === "desiderato";

  const ciSiamoStati = async () => {
    const arrivo = posto.soggiorno?.arrivo;
    setPosto(await segnaVisitato(id, arrivo && arrivo <= oggi() ? arrivo : oggi()));
    onCambiato();
    setNuovo(true);
    window.scrollTo(0, 0);
  };

  const elimina = async () => {
    if (!window.confirm(desiderato ? `Togliere “${posto.nome}” dai posti da provare?` : `Eliminare “${posto.nome}” e le sue foto?`)) return;
    await eliminaPosto(id);
    onCambiato();
    onIndietro();
  };


  return (
    <div class="pagina scheda" data-cat={posto.categoria}>
      <header class="barra-alta">
        <button class="indietro" onClick={indietro}>
          <Icona nome="indietro" /> Cassetto
        </button>
        <button
          class="segna-preferito"
          aria-pressed={!!posto.preferito}
          onClick={() => aggiorna({ preferito: !posto.preferito })}
        >
          <Icona nome="cuore" piena={!!posto.preferito} dim={20} />
          {posto.preferito ? "Tra i preferiti" : "Preferito"}
        </button>
      </header>

      {nuovo ? (
        <p class="avviso-scheda">Ora è tra i posti dove siete stati: aggiungete foto, menu e com'è andata.</p>
      ) : (
        avviso && <p class="avviso-scheda">{avviso}</p>
      )}

      {desiderato && <p class="da-provare-etichetta">Da provare</p>}

      {!desiderato && (
      <section class="galleria" aria-label="Foto">
        {posto.foto.length ? (
          <Carosello ids={posto.foto} etichetta="Foto del posto" onApri={(i) => setAperta({ ids: posto.foto, indice: i })} />
        ) : (
          <label class="foto-vuota" for="input-foto" role="button" tabIndex={0} onKeyDown={apriConTastiera}>
            <Icona nome="foto" dim={28} />
            <span>Aggiungi la prima foto</span>
          </label>
        )}
        {posto.foto.length > 0 && (
          <label class="aggiungi-altre" for="input-foto" role="button" tabIndex={0} onKeyDown={apriConTastiera}>
            <Icona nome="piu" dim={18} /> Aggiungi foto
          </label>
        )}
        {/* Input reale ma invisibile, aperto dalle etichette: più affidabile di un click via codice nelle app installate. */}
        <input
          ref={inputFoto}
          id="input-foto"
          class="sr-only"
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => caricaFoto(e.currentTarget.files)}
        />
        {caricoFoto && <p class="aiuto">{caricoFoto}</p>}
      </section>
      )}

      <section class="intestazione">
        <div class="riga-categoria">
          <label class="linguetta-scelta" data-cat={posto.categoria}>
            <span class="sr-only">Categoria</span>
            <select value={posto.categoria} onChange={(e) => aggiorna({ categoria: e.currentTarget.value as Categoria })}>
              {CATEGORIE.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <input
            class="tipo-posto"
            value={posto.tipo ?? ""}
            placeholder="Che tipo? Es. giapponese"
            aria-label="Tipo di posto o di cucina"
            onChange={(e) => void aggiorna({ tipo: e.currentTarget.value.trim() || undefined })}
          />
        </div>
        <input
          class="nome-posto"
          value={posto.nome}
          aria-label="Nome del posto"
          onChange={(e) => {
            const v = e.currentTarget.value.trim();
            if (v) void aggiorna({ nome: v });
          }}
        />
        <CampoIndirizzo posto={posto} aggiorna={aggiorna} />
        <div class="azioni">
          {(posto.mapsUrl || posto.lat !== undefined) && (
            <a
              class="secondario"
              href={posto.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${posto.lat},${posto.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icona nome="esterno" dim={18} /> Apri in Maps
            </a>
          )}
          {posto.sito && (
            <a class="secondario" href={posto.sito} target="_blank" rel="noopener noreferrer">
              <Icona nome="esterno" dim={18} /> Sito
            </a>
          )}
          {posto.telefono && (
            <a class="secondario" href={`tel:${posto.telefono.replace(/[^\d+]/g, "")}`}>
              <Icona nome="telefono" dim={18} /> Chiama
            </a>
          )}
          {posto.link && (
            <a class="secondario" href={posto.link} target="_blank" rel="noopener noreferrer">
              <Icona nome="link" dim={18} /> Apri il link
            </a>
          )}
        </div>
      </section>

      {desiderato ? (
        <>
      {(posto.categoria === "dormire" || posto.soggiorno) && (
        <section class="dettagli">
          <label class="riga-dettaglio">
            <span class="etichetta">Arrivo</span>
            <input
              type="date"
              value={posto.soggiorno?.arrivo ?? ""}
              onChange={(e) => aggiorna({ soggiorno: { ...posto.soggiorno, arrivo: e.currentTarget.value || undefined } })}
            />
          </label>
          <label class="riga-dettaglio">
            <span class="etichetta">Partenza</span>
            <input
              type="date"
              value={posto.soggiorno?.partenza ?? ""}
              min={posto.soggiorno?.arrivo}
              onChange={(e) => aggiorna({ soggiorno: { ...posto.soggiorno, partenza: e.currentTarget.value || undefined } })}
            />
          </label>
        </section>
      )}

      <TestoAutosalvato
        postoId={id}
        campo="nota"
        iniziale={posto.nota ?? ""}
        etichetta="Perché ci volete andare"
        placeholder={
          posto.categoria === "dormire"
            ? "Perché vi piace, chi ve l'ha consigliato, cosa c'è da vedere vicino."
            : "Il piatto da provare, chi ve l'ha consigliato, quando andarci."
        }
        righe={4}
        onSalvato={(p) => {
          setPosto(p);
          onCambiato();
        }}
      />

      <section class="fonte">
        <label for="campo-fonte" class="etichetta">
          Dove l'avete visto
        </label>
        <input
          id="campo-fonte"
          value={posto.fonte ?? ""}
          placeholder="Link del post o dell'articolo, oppure “consigliato da…”"
          onChange={(e) => aggiorna({ fonte: e.currentTarget.value.trim() || undefined })}
        />
        {posto.fonte && eLink(posto.fonte) && <Fonte valore={posto.fonte} />}
      </section>

      <button class="primario ci-siamo-stati" onClick={ciSiamoStati}>
        <Icona nome="qui" /> Ci siamo stati
      </button>
      <p class="aiuto centrato">
        Passa tra i posti dove siete stati,{" "}
        {posto.soggiorno?.arrivo && posto.soggiorno.arrivo <= oggi() ? "con la data di arrivo" : "con la data di oggi"}: lì aggiungete foto,
        menu e voto.
      </p>

        </>
      ) : (
        <>
      <section class="dettagli">
        <div class="riga-dettaglio">
          <span class="etichetta">Voto</span>
          <VotoScelta categoria={posto.categoria} voto={posto.voto} onCambia={(voto) => aggiorna({ voto })} />
        </div>
        <label class="riga-dettaglio">
          <span class="etichetta">{posto.categoria === "dormire" ? "Arrivo" : "Ci siete stati"}</span>
          <input
            type="date"
            value={posto.visitatoIl ?? ""}
            aria-description={formattaData(posto.visitatoIl)}
            onChange={(e) => aggiorna({ visitatoIl: e.currentTarget.value || undefined })}
          />
        </label>
        {posto.categoria === "dormire" && (
          <label class="riga-dettaglio">
            <span class="etichetta">Partenza</span>
            <input
              type="date"
              value={posto.soggiorno?.partenza ?? ""}
              min={posto.visitatoIl}
              onChange={(e) => aggiorna({ soggiorno: { ...posto.soggiorno, partenza: e.currentTarget.value || undefined } })}
            />
          </label>
        )}
      </section>

      {(posto.categoria === "cibo" || posto.menu) && (
        <MenuPosto
          posto={posto}
          onAggiornato={(p) => {
            setPosto(p);
            onCambiato();
          }}
          onApriFoto={(ids, indice) => setAperta({ ids, indice })}
        />
      )}

      {posto.nota && (
        <div class="nota-origine">
          <p class="etichetta">Lo volevate provare perché</p>
          <p>{posto.nota}</p>
          {posto.fonte && <Fonte valore={posto.fonte} />}
        </div>
      )}

      <TestoAutosalvato
        postoId={id}
        campo="commento"
        iniziale={posto.commento}
        etichetta="Com'è andata"
        placeholder="Cosa avete preso, con chi eravate, cosa rifareste. Il tavolo da chiedere."
        onSalvato={(p) => {
          setPosto(p);
          onCambiato();
        }}
      />

        </>
      )}

      <button class="elimina" onClick={elimina}>
        <Icona nome="cestino" dim={18} /> Elimina dal cassetto
      </button>

      {aperta && aperta.ids.length > 0 && (
        <Visore
          key={aperta.ids.join()}
          ids={aperta.ids}
          indice={Math.min(aperta.indice, aperta.ids.length - 1)}
          onChiudi={() => setAperta(undefined)}
          onElimina={async (fotoId) => {
            const p = await eliminaFoto(id, fotoId);
            setPosto(p);
            onCambiato();
            const resto = aperta.ids.filter((f) => f !== fotoId);
            const prima = aperta.ids.indexOf(fotoId);
            setAperta(resto.length ? { ids: resto, indice: Math.min(prima, resto.length - 1) } : undefined);
          }}
        />
      )}
    </div>
  );
}

function Fonte({ valore }: { valore: string }) {
  return eLink(valore) ? (
    <a class="fonte-link" href={/^https?:/i.test(valore) ? valore : `https://${valore}`} target="_blank" rel="noopener noreferrer">
      <Icona nome="esterno" dim={16} /> Visto su {dominio(valore)}
    </a>
  ) : (
    <p class="aiuto">{valore}</p>
  );
}

/** Città in evidenza, via sotto; se l'indirizzo non si lascia scomporre resta com'è. */
function Indirizzo({ testo }: { testo: string }) {
  const i = scomponiIndirizzo(testo);
  if (!i.citta && !i.via) return <p class="indirizzo">{testo}</p>;
  return (
    <p class="indirizzo" title={testo}>
      {i.citta && <strong class="citta">{i.citta}</strong>}
      {i.via || i.cap ? (
        <span class="via">{[[i.via, i.civico].filter(Boolean).join(" "), i.cap].filter(Boolean).join(", ")}</span>
      ) : (
        // Una zona scritta a mano ("Trastevere, Roma"): quello che non è la città
        zona(testo) && <span class="via">{zona(testo)}</span>
      )}
    </p>
  );
}



type StatoIndirizzo = { fase: "vista"; esito?: string } | { fase: "modifica" } | { fase: "cerco" };

/**
 * Indirizzo del posto, modificabile. Quello scritto a mano si cerca su OpenStreetMap:
 * se c'è, il posto prende il suo punto sulla mappa.
 */
function CampoIndirizzo({ posto, aggiorna }: { posto: Posto; aggiorna: (m: Partial<Posto>) => Promise<Posto> }) {
  const [stato, setStato] = useState<StatoIndirizzo>({ fase: "vista" });
  const i = scomponiIndirizzo(posto.indirizzo);
  // Se l'indirizzo è solo la città (posto preso da un link), si parte dal campo vuoto
  const iniziale = i.via ? posto.indirizzo ?? "" : "";
  const [testo, setTesto] = useState(iniziale);
  const senzaPunto = posto.lat === undefined;
  const campo = useRef<HTMLInputElement>(null);
  // Subito dopo il tocco, così sul telefono si apre la tastiera
  useLayoutEffect(() => {
    if (stato.fase === "modifica") campo.current?.focus();
  }, [stato.fase]);

  const salva = async (e: Event) => {
    e.preventDefault();
    const t = testo.trim();
    if (t.length < 3) return;
    setStato({ fase: "cerco" });
    let esito: string;
    try {
      const r = await api.indirizzo(t, i.citta);
      if (r.trovato) {
        const { indirizzo, lat, lng } = r.trovato;
        await aggiorna({
          indirizzo,
          lat,
          lng,
          // Su Google Maps nome e indirizzo portano alla scheda del locale; un link Google già salvato resta
          mapsUrl: posto.placeId ? posto.mapsUrl : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${posto.nome}, ${indirizzo}`)}`,
        });
        esito =
          r.trovato.precisione === "via"
            ? "Il numero civico sulla mappa non c'è: il punto è sulla via, non proprio al portone."
            : senzaPunto
              ? "Trovato: ora è sulla mappa."
              : "Indirizzo aggiornato, anche sulla mappa.";
      } else {
        await aggiorna({ indirizzo: i.citta && !t.toLowerCase().includes(i.citta.toLowerCase()) ? `${t}, ${i.citta}` : t });
        esito = "Salvato, ma questo indirizzo sulla mappa non lo trovo: controlla via e numero.";
      }
    } catch (err) {
      await aggiorna({ indirizzo: t });
      esito = `Salvato senza punto sulla mappa: ${(err as Error).message}`;
    }
    setStato({ fase: "vista", esito });
  };

  if (stato.fase !== "vista") {
    return (
      <form class="campo-indirizzo" onSubmit={salva}>
        <label>
          <span class="etichetta">Indirizzo</span>
          <input
            value={testo}
            onInput={(e) => setTesto(e.currentTarget.value)}
            placeholder="Via e numero civico"
            autocomplete="off"
            enterKeyHint="done"
            disabled={stato.fase === "cerco"}
            ref={campo}
          />
        </label>
        {i.citta && !i.via && <p class="aiuto">La città, {i.citta}, la aggiungo io.</p>}
        <div class="azioni">
          <button class="primario" type="submit" disabled={stato.fase === "cerco" || testo.trim().length < 3}>
            {stato.fase === "cerco" ? "Cerco sulla mappa…" : "Salva"}
          </button>
          <button class="secondario" type="button" onClick={() => setStato({ fase: "vista" })} disabled={stato.fase === "cerco"}>
            Annulla
          </button>
        </div>
      </form>
    );
  }

  const apri = () => {
    setTesto(iniziale);
    setStato({ fase: "modifica" });
  };
  return (
    <div class="blocco-indirizzo">
      {posto.indirizzo && <Indirizzo testo={posto.indirizzo} />}
      {stato.esito && <p class="esito-indirizzo" role="status">{stato.esito}</p>}
      {senzaPunto && !stato.esito && <p class="aiuto">Senza posizione: non compare sulla mappa.</p>}
      {senzaPunto && !i.via ? (
        <button class="secondario aggiungi-indirizzo" onClick={apri}>
          <Icona nome="qui" dim={18} /> Scrivi l'indirizzo
        </button>
      ) : (
        <button class="testuale" onClick={apri}>
          Correggi l'indirizzo
        </button>
      )}
    </div>
  );
}
