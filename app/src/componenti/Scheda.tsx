import { useEffect, useRef, useState } from "preact/hooks";
import { aggiornaPosto, aggiungiFoto, eliminaFoto, eliminaPosto, leggiPosto } from "../archivio";
import { preparaFoto } from "../foto";
import { formattaData } from "../formato";
import { CATEGORIE, type Categoria, type Posto } from "../tipi";
import { Icona } from "./Icona";
import { Carosello, Visore } from "./Carosello";
import { MenuPosto } from "./MenuPosto";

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
  /** Foto aperte a schermo intero: quelle del posto o quelle del menu. */
  const [aperta, setAperta] = useState<{ ids: string[]; indice: number }>();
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


  return (
    <div class="pagina scheda" data-cat={posto.categoria}>
      <header class="barra-alta">
        <button class="indietro" onClick={indietro}>
          <Icona nome="indietro" /> Cassetto
        </button>
      </header>

      {avviso && <p class="avviso-scheda">{avviso}</p>}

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
