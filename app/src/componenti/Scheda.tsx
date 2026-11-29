import { useEffect, useRef, useState } from "preact/hooks";
import { aggiornaPosto, aggiungiFoto, eliminaFoto, eliminaPosto, leggiPosto } from "../archivio";
import { preparaFoto } from "../foto";
import { formattaData } from "../formato";
import { CATEGORIE, type Categoria, type Posto } from "../tipi";
import { Icona } from "./Icona";
import { Miniatura, useFoto } from "./Miniatura";

interface Props {
  id: string;
  /** Mostrato una volta sola, appena il posto entra nel cassetto. */
  avviso?: string;
  onIndietro: () => void;
  onCambiato: () => void;
}

const ATTESA_SALVATAGGIO = 600;

export function Scheda({ id, avviso, onIndietro, onCambiato }: Props) {
  const [posto, setPosto] = useState<Posto>();
  const [commento, setCommento] = useState("");
  const [statoCommento, setStatoCommento] = useState<"" | "modificato" | "salvato">("");
  const [caricoFoto, setCaricoFoto] = useState<string>();
  const [aperta, setAperta] = useState<number>();
  const inputFoto = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();
  /** Testo scritto ma non ancora salvato. */
  const inSospeso = useRef<string | null>(null);

  useEffect(() => {
    leggiPosto(id).then((p) => {
      setPosto(p);
      setCommento(p?.commento ?? "");
    });
  }, [id]);

  const aggiorna = async (m: Partial<Posto>) => {
    const p = await aggiornaPosto(id, m);
    setPosto(p);
    onCambiato();
    return p;
  };

  const salvaCommento = async (testo: string) => {
    window.clearTimeout(timer.current);
    inSospeso.current = null;
    await aggiorna({ commento: testo });
    setStatoCommento("salvato");
  };

  const scriviCommento = (testo: string) => {
    setCommento(testo);
    setStatoCommento("modificato");
    inSospeso.current = testo;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void salvaCommento(testo), ATTESA_SALVATAGGIO);
  };

  // Se si esce mentre si scrive (anche col tasto indietro del telefono), il commento non va perso.
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (inSospeso.current !== null) void aggiornaPosto(id, { commento: inSospeso.current }).then(onCambiato);
    },
    [id],
  );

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

  const indietro = async () => {
    if (statoCommento === "modificato") await salvaCommento(commento);
    onIndietro();
  };

  const elimina = async () => {
    if (!window.confirm(`Eliminare “${posto.nome}” e le sue foto?`)) return;
    await eliminaPosto(id);
    onCambiato();
    onIndietro();
  };

  const [prima, ...altre] = posto.foto;

  return (
    <div class="pagina scheda" data-cat={posto.categoria}>
      <header class="barra-alta">
        <button class="indietro" onClick={indietro}>
          <Icona nome="indietro" /> Cassetto
        </button>
      </header>

      {avviso && <p class="avviso-scheda">{avviso}</p>}

      <section class="galleria" aria-label="Foto">
        {prima ? (
          <button class="foto-grande" onClick={() => setAperta(0)} aria-label="Apri la foto">
            <Miniatura id={prima} classe="riempi" />
          </button>
        ) : (
          <label class="foto-vuota" for="input-foto" role="button" tabIndex={0} onKeyDown={apriConTastiera}>
            <Icona nome="foto" dim={28} />
            <span>Aggiungi la prima foto</span>
          </label>
        )}
        {prima && (
          <div class="striscia">
            {altre.map((f, i) => (
              <button key={f} class="foto-piccola" onClick={() => setAperta(i + 1)} aria-label={`Apri la foto ${i + 2}`}>
                <Miniatura id={f} classe="riempi" />
              </button>
            ))}
            <label class="foto-piccola aggiungi-foto" for="input-foto" role="button" tabIndex={0} aria-label="Aggiungi foto" onKeyDown={apriConTastiera}>
              <Icona nome="piu" />
            </label>
          </div>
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

      <section class="intestazione">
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
        {posto.tipo && <span class="tipo">{posto.tipo}</span>}
        <input
          class="nome-posto"
          value={posto.nome}
          aria-label="Nome del posto"
          onChange={(e) => {
            const v = e.currentTarget.value.trim();
            if (v) void aggiorna({ nome: v });
          }}
        />
        {posto.indirizzo && <p class="indirizzo">{posto.indirizzo}</p>}
        {posto.lat === undefined && <p class="aiuto">Senza posizione: non compare sulla mappa.</p>}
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
          {posto.link && (
            <a class="secondario" href={posto.link} target="_blank" rel="noopener noreferrer">
              <Icona nome="link" dim={18} /> Apri il link
            </a>
          )}
        </div>
      </section>

      <section class="dettagli">
        <div class="riga-dettaglio">
          <span class="etichetta" id="et-voto">
            Voto
          </span>
          <div class="stelle" role="radiogroup" aria-labelledby="et-voto">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={posto.voto === n}
                aria-label={`${n} su 5`}
                class={posto.voto !== undefined && n <= posto.voto ? "accesa" : ""}
                onClick={() => aggiorna({ voto: posto.voto === n ? undefined : n })}
              >
                <Icona nome="stella" piena={posto.voto !== undefined && n <= posto.voto} dim={26} />
              </button>
            ))}
          </div>
        </div>
        <label class="riga-dettaglio">
          <span class="etichetta">Ci siete stati</span>
          <input
            type="date"
            value={posto.visitatoIl ?? ""}
            aria-description={formattaData(posto.visitatoIl)}
            onChange={(e) => aggiorna({ visitatoIl: e.currentTarget.value || undefined })}
          />
        </label>
      </section>

      <section class="commento">
        <div class="commento-testa">
          <label for="commento">Com'è andata</label>
          <span class="stato-salvataggio" aria-live="polite">
            {statoCommento === "salvato" ? "Salvato" : ""}
          </span>
        </div>
        <textarea
          id="commento"
          class="cartoncino"
          rows={6}
          value={commento}
          placeholder="Cosa avete preso, con chi eravate, cosa rifareste. Il tavolo da chiedere."
          onInput={(e) => scriviCommento(e.currentTarget.value)}
          onBlur={() => statoCommento === "modificato" && void salvaCommento(commento)}
        />
      </section>

      <button class="elimina" onClick={elimina}>
        <Icona nome="cestino" dim={18} /> Elimina dal cassetto
      </button>

      {aperta !== undefined && posto.foto[aperta] && (
        <Visore
          ids={posto.foto}
          indice={aperta}
          onIndice={setAperta}
          onChiudi={() => setAperta(undefined)}
          onElimina={async (fotoId) => {
            const p = await eliminaFoto(id, fotoId);
            setPosto(p);
            onCambiato();
            if (!p.foto.length) setAperta(undefined);
            else setAperta((i) => Math.min(i ?? 0, p.foto.length - 1));
          }}
        />
      )}
    </div>
  );
}

function Visore(props: { ids: string[]; indice: number; onIndice: (i: number) => void; onChiudi: () => void; onElimina: (id: string) => void }) {
  const { ids, indice, onIndice, onChiudi, onElimina } = props;
  const fotoId = ids[indice]!;
  const url = useFoto(fotoId, true);
  const inizioX = useRef<number>();

  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") onChiudi();
      if (e.key === "ArrowRight" && indice < ids.length - 1) onIndice(indice + 1);
      if (e.key === "ArrowLeft" && indice > 0) onIndice(indice - 1);
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [indice, ids.length]);

  return (
    <div
      class="visore"
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${indice + 1} di ${ids.length}`}
      onTouchStart={(e) => (inizioX.current = e.touches[0]?.clientX)}
      onTouchEnd={(e) => {
        const dx = (e.changedTouches[0]?.clientX ?? 0) - (inizioX.current ?? 0);
        if (dx < -50 && indice < ids.length - 1) onIndice(indice + 1);
        if (dx > 50 && indice > 0) onIndice(indice - 1);
      }}
    >
      <div class="visore-barra">
        <button onClick={onChiudi} aria-label="Chiudi">
          <Icona nome="chiudi" />
        </button>
        <span>
          {indice + 1} di {ids.length}
        </span>
        <button
          onClick={() => window.confirm("Eliminare questa foto?") && onElimina(fotoId)}
          aria-label="Elimina la foto"
        >
          <Icona nome="cestino" />
        </button>
      </div>
      {url && <img src={url} alt="" />}
    </div>
  );
}
