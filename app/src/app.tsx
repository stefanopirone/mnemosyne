import { useCallback, useEffect, useState } from "preact/hooks";
import { aggiornaPosto, chiediPersistenza, elencaPosti } from "./archivio";
import { Aggiungi, type Modo } from "./componenti/Aggiungi";
import { Elenco } from "./componenti/Elenco";
import { Scheda } from "./componenti/Scheda";
import type { Posto } from "./tipi";

export type Sezione = "vissuti" | "desideri";

type Vista = { tipo: "elenco" } | { tipo: "aggiungi"; modo: Modo; desiderato: boolean } | { tipo: "scheda"; id: string; avviso?: string };

/**
 * Navigazione sulla history del browser: il tasto indietro di Android
 * (che in Capacitor fa history.back) torna alla schermata precedente.
 */
export function App() {
  const [vista, setVista] = useState<Vista>({ tipo: "elenco" });
  const [posti, setPosti] = useState<Posto[]>([]);
  // La sezione dell'elenco resta quella scelta anche dopo aver aperto una scheda.
  const [sezione, setSezione] = useState<Sezione>(() => (sessionStorage.getItem("sezione") as Sezione | null) ?? "vissuti");
  const cambiaSezione = (s: Sezione) => {
    setSezione(s);
    try {
      sessionStorage.setItem("sezione", s);
    } catch {
      /* niente memoria di sessione: pazienza */
    }
  };

  const ricarica = useCallback(() => void elencaPosti().then(setPosti), []);
  // Il cuore cambia subito sullo schermo; il salvataggio segue.
  const preferito = useCallback(
    (id: string, valore: boolean) => {
      setPosti((ps) => ps.map((p) => (p.id === id ? { ...p, preferito: valore } : p)));
      void aggiornaPosto(id, { preferito: valore }).finally(ricarica);
    },
    [ricarica],
  );

  useEffect(() => {
    ricarica();
    void chiediPersistenza();
    history.replaceState({ tipo: "elenco" } satisfies Vista, "");
    const torna = (e: PopStateEvent) => setVista((e.state as Vista | null) ?? { tipo: "elenco" });
    window.addEventListener("popstate", torna);
    return () => window.removeEventListener("popstate", torna);
  }, []);

  const vai = (v: Vista, sostituisci = false) => {
    if (sostituisci) history.replaceState(v, "");
    else history.pushState(v, "");
    setVista(v);
    window.scrollTo(0, 0);
  };
  const indietro = () => history.back();

  if (vista.tipo === "aggiungi") {
    return (
      <Aggiungi
        modo={vista.modo}
        desiderato={vista.desiderato}
        onCambiaModo={(modo) => vai({ tipo: "aggiungi", modo, desiderato: vista.desiderato }, true)}
        onIndietro={indietro}
        onScelto={(p, avviso) => {
          ricarica();
          cambiaSezione(p.stato === "desiderato" ? "desideri" : "vissuti");
          // La scheda prende il posto di "Aggiungi": indietro riporta all'elenco.
          vai({ tipo: "scheda", id: p.id, avviso }, true);
        }}
      />
    );
  }
  if (vista.tipo === "scheda") {
    return <Scheda key={vista.id} id={vista.id} avviso={vista.avviso} onIndietro={indietro} onCambiato={ricarica} />;
  }
  return (
    <Elenco
      posti={posti}
      sezione={sezione}
      onSezione={cambiaSezione}
      onApri={(id) => vai({ tipo: "scheda", id })}
      onPreferito={preferito}
      onSonoQui={() => vai({ tipo: "aggiungi", modo: "qui", desiderato: sezione === "desideri" })}
      onAggiungi={() => vai({ tipo: "aggiungi", modo: "nome", desiderato: sezione === "desideri" })}
    />
  );
}
