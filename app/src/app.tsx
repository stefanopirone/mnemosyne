import { useCallback, useEffect, useState } from "preact/hooks";
import { chiediPersistenza, elencaPosti } from "./archivio";
import { Aggiungi, type Modo } from "./componenti/Aggiungi";
import { Elenco } from "./componenti/Elenco";
import { Scheda } from "./componenti/Scheda";
import type { Posto } from "./tipi";

type Vista = { tipo: "elenco" } | { tipo: "aggiungi"; modo: Modo } | { tipo: "scheda"; id: string; avviso?: string };

/**
 * Navigazione sulla history del browser: il tasto indietro di Android
 * (che in Capacitor fa history.back) torna alla schermata precedente.
 */
export function App() {
  const [vista, setVista] = useState<Vista>({ tipo: "elenco" });
  const [posti, setPosti] = useState<Posto[]>([]);

  const ricarica = useCallback(() => void elencaPosti().then(setPosti), []);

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
        onCambiaModo={(modo) => vai({ tipo: "aggiungi", modo }, true)}
        onIndietro={indietro}
        onScelto={(p, esistente) => {
          ricarica();
          // La scheda prende il posto di "Aggiungi": indietro riporta all'elenco.
          vai({ tipo: "scheda", id: p.id, avviso: esistente ? "Era già nel cassetto." : undefined }, true);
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
      onApri={(id) => vai({ tipo: "scheda", id })}
      onSonoQui={() => vai({ tipo: "aggiungi", modo: "qui" })}
      onAggiungi={() => vai({ tipo: "aggiungi", modo: "nome" })}
    />
  );
}
