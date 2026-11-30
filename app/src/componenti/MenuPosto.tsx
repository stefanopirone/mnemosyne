import { useMemo, useState } from "preact/hooks";
import { vociDaTesto, type VoceLetta } from "../../../servizio/src/menu";
import { ErroreLetturaMenu, api } from "../api";
import { aggiornaMenu, aggiungiFoto, leggiFoto, menuVuoto, nuovoId } from "../archivio";
import { LATO_MENU, preparaFoto } from "../foto";
import { ErroreImportazione, leggiImportazione } from "../importa";
import { porzioni, sostituisci, unisci } from "../menu";
import { ErrorePdf, leggiPdf, scaricaPdf } from "../pdf";
import { formattaData, oggi } from "../formato";
import type { Menu, Posto, VoceMenu } from "../tipi";
import { Icona } from "./Icona";
import { Miniatura } from "./Miniatura";

interface Props {
  posto: Posto;
  onAggiornato: (p: Posto) => void;
  onApriFoto: (ids: string[], indice: number) => void;
}

type Lavoro = { fase: "fermo" } | { fase: "in_corso"; p?: number; messaggio: string } | { fase: "errore"; messaggio: string; link?: string };

const SPIEGAZIONI: Record<ErroreLetturaMenu["motivo"], string> = {
  bloccato: "Questo sito non si lascia leggere dal telefono. Apri il menu, fai uno screenshot e caricalo con “Foto o PDF”: le voci le leggo da lì.",
  pdf: "Il PDF non si lascia scaricare dal telefono. Aprilo, scaricalo e caricalo con “Foto o PDF”.",
  vuoto: "In questa pagina non trovo le voci: forse il menu è un'immagine. Fai uno screenshot e caricalo con “Foto o PDF”.",
  non_trovato: "Il link non porta a una pagina leggibile.",
  rete: "Niente connessione. Riprova quando c'è campo.",
};

/** "13,50" → 13.5 */
const numero = (prezzo?: string) => (prezzo ? Number(prezzo.replace(",", ".")) : NaN);
const euro = (n: number) => `${n.toFixed(2).replace(".", ",").replace(/,00$/, "")} €`;
/** "14" → "14 €"; i prezzi doppi ("5 / 20", calice e bottiglia) restano come sono. */
const mostraPrezzo = (p: string) => (Number.isFinite(numero(p)) ? euro(numero(p)) : /€/.test(p) ? p : `${p} €`);

export function MenuPosto({ posto, onAggiornato, onApriFoto }: Props) {
  const menu: Menu = posto.menu ?? menuVuoto();
  const [lavoro, setLavoro] = useState<Lavoro>({ fase: "fermo" });
  const [linkAperto, setLinkAperto] = useState(false);
  const [link, setLink] = useState(menu.link ?? "");
  const [erroreLink, setErroreLink] = useState<string>();
  const [soloPresi, setSoloPresi] = useState(false);
  const [modifica, setModifica] = useState(false);
  const [importaAperto, setImportaAperto] = useState(false);
  const [testoImporta, setTestoImporta] = useState("");
  const [modoImporta, setModoImporta] = useState<"sostituisci" | "aggiungi">("sostituisci");
  const [erroreImporta, setErroreImporta] = useState<string>();

  const salva = async (modifica: (m: Menu) => Menu) => onAggiornato(await aggiornaMenu(posto.id, modifica));

  const aggiungiVoci = (nuove: VoceLetta[], extra: Partial<Menu> = {}) =>
    salva((m) => ({ ...m, ...extra, voci: unisci(m.voci, nuove), lettoIl: oggi() }));

  const leggiFotoMenu = async (ids: string[], dopo?: Posto) => {
    const immagini = (await Promise.all(ids.map(leggiFoto))).flatMap((f) => (f ? [f.immagine] : []));
    if (!immagini.length) return;
    setLavoro({ fase: "in_corso", p: 0, messaggio: "Preparo il lettore…" });
    try {
      const { leggiTesto } = await import("../ocr");
      const testo = await leggiTesto(immagini, (p, fase) => setLavoro({ fase: "in_corso", p, messaggio: `${fase}…` }));
      const lette = vociDaTesto(testo);
      const prima = (dopo?.menu ?? menu).voci.length;
      const p = await aggiornaMenu(posto.id, (m) => ({ ...m, voci: unisci(m.voci, lette), lettoIl: oggi() }));
      onAggiornato(p);
      const nuove = (p.menu?.voci.length ?? 0) - prima;
      setLavoro(
        lette.length
          ? { fase: "fermo" }
          : { fase: "errore", messaggio: "Non riesco a leggere voci in questa foto. Prova con una foto più dritta e vicina, oppure aggiungile a mano." },
      );
      if (lette.length && !nuove) setLavoro({ fase: "errore", messaggio: "Le voci di questa foto erano già nel menu." });
    } catch (e) {
      setLavoro({ fase: "errore", messaggio: `Lettura non riuscita: ${(e as Error).message}` });
    }
  };

  /** PDF del menu: testo dalle pagine (o OCR se sono immagini), pagine salvate come foto del menu. */
  const elaboraPdf = async (dati: ArrayBuffer, link?: string) => {
    const avanza = (p: number, fase: string) => setLavoro({ fase: "in_corso", p, messaggio: `${fase}…` });
    const pagine = await leggiPdf(dati, avanza);

    avanza(0.9, "Salvo le pagine");
    const pronte = [];
    for (const pg of pagine) pronte.push(await preparaFoto(pg.immagine, undefined, { lato: LATO_MENU, qualita: 0.85 }));
    onAggiornato(await aggiungiFoto(posto.id, pronte, "menu"));

    let testo = pagine.flatMap((pg) => (pg.serveOcr ? [] : pg.righe)).join("\n");
    const daLeggere = pagine.filter((pg) => pg.serveOcr).map((pg) => pg.immagine);
    if (daLeggere.length) {
      const { leggiTesto } = await import("../ocr");
      testo += `\n${await leggiTesto(daLeggere, avanza)}`;
    }
    const lette = vociDaTesto(testo);
    onAggiornato(await aggiornaMenu(posto.id, (m) => ({ ...m, voci: unisci(m.voci, lette), lettoIl: oggi(), link: link ?? m.link })));
    setLavoro(
      lette.length
        ? { fase: "fermo" }
        : { fase: "errore", messaggio: "Ho salvato le pagine del PDF ma non riesco a riconoscere le voci. Puoi scriverle a mano." },
    );
  };

  const caricaFoto = async (files: FileList | null, input: HTMLInputElement) => {
    if (!files?.length) return;
    const tutti = [...files];
    const pdf = tutti.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    const elenco = tutti.filter((f) => !pdf.includes(f));
    for (const f of pdf) {
      try {
        await elaboraPdf(await f.arrayBuffer());
      } catch (e) {
        setLavoro({ fase: "errore", messaggio: `Il PDF non si apre: ${(e as Error).message}` });
      }
    }
    if (!elenco.length) {
      input.value = "";
      return;
    }
    const pronte = [];
    const scartate: string[] = [];
    for (const [i, f] of elenco.entries()) {
      setLavoro({ fase: "in_corso", messaggio: `Preparo la foto${elenco.length > 1 ? ` ${i + 1} di ${elenco.length}` : ""}…` });
      try {
        pronte.push(await preparaFoto(f, (msg) => setLavoro({ fase: "in_corso", messaggio: msg }), { lato: LATO_MENU, qualita: 0.85 }));
      } catch (e) {
        scartate.push((e as Error).message);
      }
    }
    input.value = "";
    if (!pronte.length) return setLavoro({ fase: "errore", messaggio: `La foto non si apre: ${scartate.join(" — ")}` });
    const prima = new Set(menu.foto);
    const p = await aggiungiFoto(posto.id, pronte, "menu");
    onAggiornato(p);
    // Si leggono subito le foto appena aggiunte.
    await leggiFotoMenu((p.menu?.foto ?? []).filter((id) => !prima.has(id)), p);
  };

  const leggiLink = async (e: Event) => {
    e.preventDefault();
    const url = link.trim();
    if (!/^(https?:\/\/|www\.)\S+$/i.test(url)) return setErroreLink("Incolla il link del menu, quello che inizia con https://");
    const completo = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    setErroreLink(undefined);
    setLavoro({ fase: "in_corso", messaggio: "Leggo il menu dal link…" });
    const comePdf = async () => {
      setLavoro({ fase: "in_corso", p: 0.01, messaggio: "Scarico il PDF…" });
      await elaboraPdf(await scaricaPdf(completo), completo);
      setLinkAperto(false);
    };
    try {
      if (/\.pdf($|[?#])/i.test(completo)) {
        await comePdf();
        return;
      }
      try {
        const letto = await api.menu(completo);
        await aggiungiVoci(letto.voci, { link: completo });
        setLinkAperto(false);
        setLavoro({ fase: "fermo" });
      } catch (err) {
        if (err instanceof ErroreLetturaMenu && err.motivo === "pdf") await comePdf();
        else throw err;
      }
    } catch (err) {
      // Il link si salva comunque: almeno resta da aprire.
      await salva((m) => ({ ...m, link: completo }));
      const motivo = err instanceof ErroreLetturaMenu ? err.motivo : err instanceof ErrorePdf ? "pdf" : "non_trovato";
      const messaggio = err instanceof ErrorePdf && err.message !== "bloccato" ? `${SPIEGAZIONI.pdf} (${err.message})` : SPIEGAZIONI[motivo];
      setLavoro({ fase: "errore", messaggio, link: completo });
    }
  };

  const cambiaVoci = (f: (voci: VoceMenu[]) => VoceMenu[]) => salva((m) => ({ ...m, voci: f(m.voci) }));
  const importa = async (contenuto: string) => {
    try {
      const { voci } = leggiImportazione(contenuto);
      await salva((m) => ({
        ...m,
        voci: m.voci.length && modoImporta === "sostituisci" ? sostituisci(m.voci, voci) : unisci(m.voci, voci),
        lettoIl: oggi(),
      }));
      setImportaAperto(false);
      setTestoImporta("");
      setErroreImporta(undefined);
      setLavoro({ fase: "fermo" });
    } catch (e) {
      setErroreImporta(e instanceof ErroreImportazione ? e.message : `Importazione non riuscita: ${(e as Error).message}`);
    }
  };

  /** Porzioni di un piatto, da 0 a 99. */
  const imposta = (id: string, n: number) =>
    cambiaVoci((vs) =>
      vs.map((v) => {
        if (v.id !== id) return v;
        const { preso: _vecchio, ...resto } = v;
        return { ...resto, quantita: Math.max(0, Math.min(99, n)) };
      }),
    );
  const cambiaVoce = (id: string, c: Partial<VoceMenu>) => cambiaVoci((vs) => vs.map((v) => (v.id === id ? { ...v, ...c } : v)));
  const togliVoce = (id: string) => cambiaVoci((vs) => vs.filter((v) => v.id !== id));
  const nuovaVoce = () =>
    cambiaVoci((vs) => [...vs, { id: nuovoId(), nome: "", sezione: vs[vs.length - 1]?.sezione, quantita: 0 }]);

  const presi = menu.voci.filter((v) => porzioni(v) > 0);
  const somma = presi.reduce((t, v) => t + (Number.isFinite(numero(v.prezzo)) ? numero(v.prezzo) * porzioni(v) : 0), 0);
  const totalePorzioni = presi.reduce((t, v) => t + porzioni(v), 0);
  const visibili = soloPresi && !modifica ? presi : menu.voci;

  const sezioni = useMemo(() => {
    const gruppi: { nome?: string; voci: VoceMenu[] }[] = [];
    for (const v of visibili) {
      const g = gruppi[gruppi.length - 1];
      if (g && g.nome === v.sezione) g.voci.push(v);
      else gruppi.push({ nome: v.sezione, voci: [v] });
    }
    return gruppi;
  }, [visibili]);

  const vuoto = !menu.voci.length && !menu.foto.length;

  return (
    <section class="menu-posto" aria-labelledby="titolo-menu">
      <div class="menu-testa">
        <h2 id="titolo-menu">Il menu</h2>
        {menu.lettoIl && <span class="menu-data">salvato il {formattaData(menu.lettoIl)}</span>}
      </div>

      {presi.length > 0 && (
        <div class="comanda" aria-live="polite">
          <p class="comanda-titolo">
            Avete preso{totalePorzioni > presi.length ? ` (${totalePorzioni} porzioni)` : ""}
          </p>
          <ul>
            {presi.map((v) => {
              const n = porzioni(v);
              const unitario = numero(v.prezzo);
              return (
                <li key={v.id}>
                  <span>
                    {n > 1 && <span class="porzioni">{n} × </span>}
                    {v.nome || "Voce senza nome"}
                  </span>
                  {v.prezzo && (
                    <span class="prezzo">{Number.isFinite(unitario) ? euro(unitario * n) : `${n > 1 ? `${n} × ` : ""}${mostraPrezzo(v.prezzo)}`}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {somma > 0 && (
            <p class="comanda-somma">
              <span>Somma dei prezzi</span>
              <span class="prezzo">{euro(somma)}</span>
            </p>
          )}
          {presi.some((v) => v.prezzo && !Number.isFinite(numero(v.prezzo))) && (
            <p class="aiuto comanda-nota">Le voci con più prezzi non sono nella somma: con “Correggi le voci” puoi lasciare quello giusto.</p>
          )}
        </div>
      )}

      {vuoto && (
        <p class="aiuto">
          Da una foto, da un PDF o da un link: le voci vengono salvate qui e restano anche se il menu online cambia. Poi segnate cosa avete preso e quante porzioni.
        </p>
      )}

      <div class="menu-azioni">
        <label class="secondario" for="input-menu" role="button" tabIndex={0}>
          <Icona nome="foto" dim={18} /> Foto o PDF
        </label>
        <button class="secondario" aria-expanded={linkAperto} onClick={() => setLinkAperto(!linkAperto)}>
          <Icona nome="link" dim={18} /> Da un link
        </button>
        <button class="secondario" aria-expanded={importaAperto} onClick={() => setImportaAperto(!importaAperto)}>
          <Icona nome="piu" dim={18} /> Importa
        </button>
        <input
          id="input-menu"
          class="sr-only"
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={(e) => caricaFoto(e.currentTarget.files, e.currentTarget)}
        />
      </div>

      {linkAperto && (
        <form class="menu-link" onSubmit={leggiLink} noValidate>
          <label for="link-menu" class="sr-only">
            Link del menu
          </label>
          <div class="riga-campo">
            <input
              id="link-menu"
              type="url"
              inputMode="url"
              placeholder="https://…/menu"
              value={link}
              aria-invalid={Boolean(erroreLink)}
              onInput={(e) => {
                setLink(e.currentTarget.value);
                setErroreLink(undefined);
              }}
            />
            <button class="primario" type="submit">
              Leggi
            </button>
          </div>
          {erroreLink && <p class="errore-campo">{erroreLink}</p>}
        </form>
      )}

      {importaAperto && (
        <form
          class="importa"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void importa(testoImporta);
          }}
        >
          <label for="testo-importa" class="etichetta">
            Incolla le voci o scegli il file
          </label>
          <p class="aiuto">Il testo o il file che ti ha preparato Claude in chat.</p>
          <textarea
            id="testo-importa"
            rows={5}
            value={testoImporta}
            placeholder='{ "voci": [ { "sezione": "Primi", "nome": "…", "prezzo": "14" } ] }'
            aria-invalid={Boolean(erroreImporta)}
            onInput={(e) => {
              setTestoImporta(e.currentTarget.value);
              setErroreImporta(undefined);
            }}
          />
          {menu.voci.length > 0 && (
            <fieldset class="scelta-importa">
              <legend class="sr-only">Cosa fare con le voci che ci sono già</legend>
              <label>
                <input type="radio" name="modo-importa" checked={modoImporta === "sostituisci"} onChange={() => setModoImporta("sostituisci")} />
                Sostituisci le {menu.voci.length} voci attuali
              </label>
              <label>
                <input type="radio" name="modo-importa" checked={modoImporta === "aggiungi"} onChange={() => setModoImporta("aggiungi")} />
                Aggiungi a quelle attuali
              </label>
              <p class="aiuto">Le spunte restano sui piatti che c'erano già.</p>
            </fieldset>
          )}
          {erroreImporta && <p class="errore-campo">{erroreImporta}</p>}
          <div class="azioni-importa">
            <label class="secondario" for="file-voci" role="button" tabIndex={0}>
              Scegli file
            </label>
            <input
              id="file-voci"
              class="sr-only"
              type="file"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (f) await importa(await f.text());
              }}
            />
            <button class="primario" type="submit">
              Importa il testo
            </button>
          </div>
        </form>
      )}

      {menu.foto.length > 0 && (
        <div class="menu-foto">
          {menu.foto.map((id, i) => (
            <button key={id} class="foto-piccola" onClick={() => onApriFoto(menu.foto, i)} aria-label={`Foto del menu ${i + 1}`}>
              <Miniatura id={id} classe="riempi" />
            </button>
          ))}
          <button class="testuale" onClick={() => leggiFotoMenu(menu.foto)} disabled={lavoro.fase === "in_corso"}>
            Rileggi le foto
          </button>
        </div>
      )}

      {lavoro.fase === "in_corso" && (
        <div class="avanzamento" role="status">
          <div class="avanzamento-barra">
            <span style={{ width: `${Math.round((lavoro.p ?? 0.05) * 100)}%` }} />
          </div>
          <p>{lavoro.messaggio}</p>
        </div>
      )}
      {lavoro.fase === "errore" && (
        <div class="problema">
          <p>{lavoro.messaggio}</p>
          {lavoro.link && (
            <a class="secondario" href={lavoro.link} target="_blank" rel="noopener noreferrer">
              <Icona nome="esterno" dim={18} /> Apri il menu
            </a>
          )}
        </div>
      )}

      {menu.voci.length > 0 && (
        <>
          {!modifica && !presi.length && <p class="aiuto">Con + e − segnate quante porzioni avete preso di ogni piatto.</p>}
          <div class="menu-strumenti">
            {!modifica && (
              <button class="filtro" aria-pressed={soloPresi} onClick={() => setSoloPresi(!soloPresi)}>
                Solo quello che avete preso
              </button>
            )}
            <button class="filtro" aria-pressed={modifica} onClick={() => setModifica(!modifica)}>
              {modifica ? "Fatto" : "Correggi le voci"}
            </button>
          </div>

          {sezioni.map((g, k) => (
            <div key={`${g.nome}-${k}`} class="menu-gruppo">
              {g.nome && <h3 class="menu-sezione">{g.nome}</h3>}
              <ul class="voci-menu">
                {g.voci.map((v) =>
                  modifica ? (
                    <li key={v.id} class="voce-modifica">
                      <input
                        value={v.nome}
                        placeholder="Nome del piatto"
                        aria-label="Nome del piatto"
                        onChange={(e) => cambiaVoce(v.id, { nome: e.currentTarget.value.trim() })}
                      />
                      <input
                        class="prezzo-campo"
                        value={v.prezzo ?? ""}
                        inputMode="decimal"
                        placeholder="€"
                        aria-label="Prezzo"
                        onChange={(e) => cambiaVoce(v.id, { prezzo: e.currentTarget.value.trim().replace(/[€\s]/g, "") || undefined })}
                      />
                      <button class="togli" onClick={() => togliVoce(v.id)} aria-label={`Togli ${v.nome}`}>
                        <Icona nome="cestino" dim={18} />
                      </button>
                    </li>
                  ) : (
                    <VoceOrdinabile key={v.id} voce={v} onCambia={(n) => imposta(v.id, n)} />
                  ),
                )}
              </ul>
            </div>
          ))}
          {modifica && (
            <button class="secondario aggiungi-voce" onClick={nuovaVoce}>
              <Icona nome="piu" dim={18} /> Aggiungi una voce
            </button>
          )}
          {soloPresi && !modifica && !presi.length && <p class="aiuto">Non avete ancora segnato niente.</p>}
        </>
      )}

      {!menu.voci.length && menu.foto.length > 0 && lavoro.fase === "fermo" && (
        <button class="secondario aggiungi-voce" onClick={() => { setModifica(true); nuovaVoce(); }}>
          <Icona nome="piu" dim={18} /> Scrivi le voci a mano
        </button>
      )}

      {menu.link && (
        <a class="testuale link-menu" href={menu.link} target="_blank" rel="noopener noreferrer">
          Apri il menu online
        </a>
      )}
    </section>
  );
}

/** Una voce del menu con le porzioni ordinate: "−", il numero (si può anche scrivere) e "+". */
function VoceOrdinabile({ voce: v, onCambia }: { voce: VoceMenu; onCambia: (n: number) => void }) {
  const n = porzioni(v);
  const nome = v.nome || "Voce senza nome";
  return (
    <li class="voce-menu" data-preso={n > 0}>
      <span class="voce-menu-testo">
        <span class="voce-menu-nome">{nome}</span>
        {v.descrizione && <span class="voce-menu-descrizione">{v.descrizione}</span>}
        {v.prezzo && <span class="prezzo">{mostraPrezzo(v.prezzo)}</span>}
      </span>
      <Porzioni n={n} nome={nome} onCambia={onCambia} />
    </li>
  );
}

function Porzioni({ n, nome, onCambia }: { n: number; nome: string; onCambia: (n: number) => void }) {
  // Il campo può restare vuoto mentre si scrive; vuoto vuol dire zero quando si esce.
  const [vuoto, setVuoto] = useState(false);
  return (
    <div class="contatore" role="group" aria-label={`Porzioni di ${nome}`}>
      <button class="passo" onClick={() => onCambia(n - 1)} disabled={n === 0} aria-label={`Una porzione in meno di ${nome}`}>
        −
      </button>
      <input
        class="porzioni-numero"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        value={vuoto ? "" : String(n)}
        aria-label={`Numero di porzioni di ${nome}`}
        onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => {
          const cifre = e.currentTarget.value.replace(/\D/g, "").slice(0, 2);
          e.currentTarget.value = cifre;
          setVuoto(cifre === "");
          if (cifre !== "") onCambia(Number(cifre));
        }}
        onBlur={() => {
          if (vuoto) onCambia(0);
          setVuoto(false);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <button class="passo" onClick={() => onCambia(n + 1)} disabled={n >= 99} aria-label={`Una porzione in più di ${nome}`}>
        +
      </button>
    </div>
  );
}
