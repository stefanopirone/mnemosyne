import { useEffect, useRef, useState } from "preact/hooks";
import { Icona } from "./Icona";
import { useFoto } from "./Miniatura";

function FotoIntera({ id, adatta }: { id: string; adatta: "cover" | "contain" }) {
  const url = useFoto(id, true);
  return url ? <img src={url} alt="" style={{ objectFit: adatta }} draggable={false} /> : <div class="riempi vuota" />;
}

/** Indice della foto visibile, letto dallo scorrimento orizzontale. */
function useIndice(pista: { current: HTMLDivElement | null }, iniziale = 0) {
  const [i, setI] = useState(iniziale);
  const aggiorna = () => {
    const el = pista.current;
    if (el && el.clientWidth) setI(Math.round(el.scrollLeft / el.clientWidth));
  };
  const vai = (n: number, liscio = true) => {
    const el = pista.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: liscio ? "smooth" : "auto" });
  };
  return { i, aggiorna, vai };
}

/** Foto che scorrono di lato, una alla volta (scroll-snap nativo: col dito, coi tasti freccia o coi bottoni). */
export function Carosello(props: { ids: string[]; etichetta: string; onApri?: (i: number) => void; adatta?: "cover" | "contain" }) {
  const { ids, etichetta, onApri, adatta = "cover" } = props;
  const pista = useRef<HTMLDivElement>(null);
  const { i, aggiorna, vai } = useIndice(pista);
  const n = ids.length;

  // Una foto appena aggiunta va in fondo: ci si porta lì.
  const prima = useRef(n);
  useEffect(() => {
    if (n > prima.current) vai(n - 1);
    prima.current = n;
  }, [n]);

  return (
    <div class="carosello" role="region" aria-roledescription="carosello" aria-label={etichetta}>
      <div
        class="carosello-pista"
        ref={pista}
        onScroll={aggiorna}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") vai(Math.min(n - 1, i + 1));
          if (e.key === "ArrowLeft") vai(Math.max(0, i - 1));
        }}
      >
        {ids.map((id, k) => (
          <button key={id} class="carosello-foto" onClick={() => onApri?.(k)} aria-label={`Foto ${k + 1} di ${n}: apri a schermo intero`}>
            <FotoIntera id={id} adatta={adatta} />
          </button>
        ))}
      </div>
      {n > 1 && (
        <>
          <span class="carosello-conto">
            {Math.min(i + 1, n)} / {n}
          </span>
          {i > 0 && (
            <button class="carosello-freccia sinistra" onClick={() => vai(i - 1)} aria-label="Foto precedente">
              <Icona nome="indietro" />
            </button>
          )}
          {i < n - 1 && (
            <button class="carosello-freccia destra" onClick={() => vai(i + 1)} aria-label="Foto successiva">
              <Icona nome="avanti" />
            </button>
          )}
          <div class="carosello-punti" aria-hidden="true">
            {ids.map((id, k) => (
              <span key={id} data-on={k === i} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Le stesse foto a schermo intero, sempre a carosello. */
export function Visore(props: { ids: string[]; indice: number; onChiudi: () => void; onElimina: (id: string) => void }) {
  const { ids, indice, onChiudi, onElimina } = props;
  const pista = useRef<HTMLDivElement>(null);
  const { i, aggiorna, vai } = useIndice(pista, indice);
  const n = ids.length;

  useEffect(() => {
    vai(indice, false);
  }, []);

  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") onChiudi();
      if (e.key === "ArrowRight") vai(Math.min(n - 1, i + 1));
      if (e.key === "ArrowLeft") vai(Math.max(0, i - 1));
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [i, n]);

  const corrente = ids[Math.min(i, n - 1)];

  return (
    <div class="visore" role="dialog" aria-modal="true" aria-label={`Foto ${i + 1} di ${n}`}>
      <div class="visore-barra">
        <button onClick={onChiudi} aria-label="Chiudi">
          <Icona nome="chiudi" />
        </button>
        <span>
          {Math.min(i + 1, n)} di {n}
        </span>
        <button onClick={() => corrente && window.confirm("Eliminare questa foto?") && onElimina(corrente)} aria-label="Elimina la foto">
          <Icona nome="cestino" />
        </button>
      </div>
      <div class="visore-pista" ref={pista} onScroll={aggiorna}>
        {ids.map((id) => (
          <div key={id} class="visore-foto">
            <FotoIntera id={id} adatta="contain" />
          </div>
        ))}
      </div>
    </div>
  );
}
