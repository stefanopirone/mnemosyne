import { useMemo, useState } from "preact/hooks";
import { vociDaTesto, type VoceLetta } from "../../../servizio/src/menu";
import { ErroreLetturaMenu, api } from "../api";
import { aggiornaMenu, aggiungiFoto, leggiFoto, menuVuoto, nuovoId } from "../archivio";
import { LATO_MENU, preparaFoto } from "../foto";
import { unisci } from "../menu";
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
  bloccato: "Questo sito non si lascia leggere dal telefono. Apri il menu, fai uno screenshot e caricalo con “Foto del menu”: le voci le leggo da lì.",
  pdf: "Il menu è un PDF. Aprilo, fai uno screenshot per pagina e caricali con “Foto del menu”.",
  vuoto: "In questa pagina non trovo le voci: forse il menu è un'immagine. Fai uno screenshot e caricalo con “Foto del menu”.",
  non_trovato: "Il link non porta a una pagina leggibile.",
  rete: "Niente connessione. Riprova quando c'è campo.",
};

/** "13,50" → 13.5 */
const numero = (prezzo?: string) => (prezzo ? Number(prezzo.replace(",", ".")) : NaN);
const euro = (n: number) => `${n.toFixed(2).replace(".", ",").replace(/,00$/, "")} €`;

export function MenuPosto({ posto, onAggiornato, onApriFoto }: Props) {
  const menu: Menu = posto.menu ?? menuVuoto();
  const [lavoro, setLavoro] = useState<Lavoro>({ fase: "fermo" });
  const [linkAperto, setLinkAperto] = useState(false);
  const [link, setLink] = useState(menu.link ?? "");
  const [erroreLink, setErroreLink] = useState<string>();
  const [soloPresi, setSoloPresi] = useState(false);
  const [modifica, setModifica] = useState(false);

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

  const caricaFoto = async (files: FileList | null, input: HTMLInputElement) => {
    if (!files?.length) return;
    const elenco = [...files];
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
    try {
      const letto = await api.menu(completo);
      await aggiungiVoci(letto.voci, { link: completo });
      setLinkAperto(false);
      setLavoro({ fase: "fermo" });
    } catch (err) {
      // Il link si salva comunque: almeno resta da aprire.
      await salva((m) => ({ ...m, link: completo }));
      const motivo = err instanceof ErroreLetturaMenu ? err.motivo : "non_trovato";
      setLavoro({ fase: "errore", messaggio: SPIEGAZIONI[motivo], link: completo });
    }
  };

  const cambiaVoci = (f: (voci: VoceMenu[]) => VoceMenu[]) => salva((m) => ({ ...m, voci: f(m.voci) }));
  const spunta = (id: string) => cambiaVoci((vs) => vs.map((v) => (v.id === id ? { ...v, preso: !v.preso } : v)));
  const cambiaVoce = (id: string, c: Partial<VoceMenu>) => cambiaVoci((vs) => vs.map((v) => (v.id === id ? { ...v, ...c } : v)));
  const togliVoce = (id: string) => cambiaVoci((vs) => vs.filter((v) => v.id !== id));
  const nuovaVoce = () =>
    cambiaVoci((vs) => [...vs, { id: nuovoId(), nome: "", sezione: vs[vs.length - 1]?.sezione, preso: false }]);

  const presi = menu.voci.filter((v) => v.preso);
  const somma = presi.reduce((t, v) => t + (Number.isFinite(numero(v.prezzo)) ? numero(v.prezzo) : 0), 0);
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
          <p class="comanda-titolo">Avete preso</p>
          <ul>
            {presi.map((v) => (
              <li key={v.id}>
                <span>{v.nome || "Voce senza nome"}</span>
                {v.prezzo && <span class="prezzo">{euro(numero(v.prezzo))}</span>}
              </li>
            ))}
          </ul>
          {somma > 0 && (
            <p class="comanda-somma">
              <span>Somma dei prezzi</span>
              <span class="prezzo">{euro(somma)}</span>
            </p>
          )}
        </div>
      )}

      {vuoto && <p class="aiuto">Salva le voci del menu: restano qui anche se il menu online cambia. Poi spunta cosa avete preso.</p>}

      <div class="menu-azioni">
        <label class="secondario" for="input-menu" role="button" tabIndex={0}>
          <Icona nome="foto" dim={18} /> Foto del menu
        </label>
        <button class="secondario" aria-expanded={linkAperto} onClick={() => setLinkAperto(!linkAperto)}>
          <Icona nome="link" dim={18} /> Da un link
        </button>
        <input
          id="input-menu"
          class="sr-only"
          type="file"
          accept="image/*"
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
                    <li key={v.id}>
                      <label class="voce-menu" data-preso={v.preso}>
                        <input type="checkbox" checked={v.preso} onChange={() => spunta(v.id)} />
                        <span class="spunta" aria-hidden="true">
                          <svg viewBox="0 0 24 24" width="16" height="16">
                            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
                          </svg>
                        </span>
                        <span class="voce-menu-testo">
                          <span class="voce-menu-nome">{v.nome || "Voce senza nome"}</span>
                          {v.descrizione && <span class="voce-menu-descrizione">{v.descrizione}</span>}
                        </span>
                        {v.prezzo && <span class="prezzo">{Number.isFinite(numero(v.prezzo)) ? euro(numero(v.prezzo)) : v.prezzo}</span>}
                      </label>
                    </li>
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
          {soloPresi && !modifica && !presi.length && <p class="aiuto">Non avete ancora spuntato niente.</p>}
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
